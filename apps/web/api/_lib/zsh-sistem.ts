/** ZSH's Sistem and Ringkas tabs: maintenance, switches, services, backups, the test copy. */
import { randomBytes } from "node:crypto";
import { access, readdir, readFile, stat, writeFile, constants } from "node:fs/promises";
import { loadavg, totalmem, freemem, cpus, uptime } from "node:os";
import { join } from "node:path";
import { ACTIONS } from "../../deploy/upgrade-lib.mjs";
import { LAYANAN, NAMA_CADANGAN, type Tugas } from "../../deploy/zsh-job.mjs";
import { KUNCI_ROBOT } from "../../src/lib/seelabs-robot.js";
import { mintaPembaruan } from "./pembaruan.js";
import { KUNCI_SET_GERBANG } from "./seelabs-giliran.js";
import { catatLalu, GalatZsh, tanya, ubah, type Basis, type HasilUbah } from "./zsh-db.js";
import { server } from "./zsh-server.js";
import { KUNCI_PERAWATAN } from "./zsh-situs.js";

/** Switches that already do something in IRIS, by the setting that holds them. */
const SAKLAR: Record<string, { kunci: string; bawaan: boolean }> = {
    ROBOT_SEELABS: { kunci: KUNCI_ROBOT.robot, bawaan: true },
    GERBANG_SEELABS: { kunci: KUNCI_SET_GERBANG, bawaan: false },
};

async function setelan(basis: Basis, kunci: string): Promise<string | null> {
    const r = await tanya(basis, `select nilai from pengaturan where kunci = '${kunci}'`);
    return r.baris[0]?.[0] ?? null;
}
/** Changes some fields of a setting and keeps the rest, through the one audited way. */
async function ubahSetelan(
    basis: Basis,
    kunci: string,
    isi: Record<string, unknown>,
    catatan: string,
    ip: string,
): Promise<HasilUbah[]> {
    const lama = await setelan(basis, kunci);
    const nilai = JSON.stringify({ ...(JSON.parse(lama ?? "{}") as object), ...isi });
    const baru = { nilai, diubah_oleh: "ZSH", diubah_pada: new Date().toISOString() };
    return ubah(
        basis,
        [
            lama === null
                ? { jenis: "tambah", tabel: "pengaturan", kunci: {}, lama: {}, baru: { kunci, ...baru } }
                : { jenis: "ubah", tabel: "pengaturan", kunci: { kunci }, lama: { nilai: lama }, baru },
        ],
        { area: "sistem", sasaran: kunci, isi: catatan, ip },
        false,
    );
}

export const aturPerawatan = (basis: Basis, nyala: boolean, pesan: string, ip: string) =>
    ubahSetelan(
        basis,
        KUNCI_PERAWATAN,
        { nyala, pesan: pesan.trim().slice(0, 300) },
        `Mode Perawatan ${nyala ? "nyala" : "mati"}`,
        ip,
    );

export async function aturSaklar(basis: Basis, nama: string, nyala: boolean, ip: string) {
    if (!Object.hasOwn(SAKLAR, nama)) throw new GalatZsh("saklar_tidak_ada");
    return ubahSetelan(basis, SAKLAR[nama].kunci, { nyala }, `${nama} ${nyala ? "nyala" : "mati"}`, ip);
}

// ---------- the machine (deploy/zsh-job.mjs does the work) ----------

const dir = () => process.env.ZSH_DIR || "/var/lib/iris-web/zsh";
const dirCadangan = () => process.env.IRIS_BACKUP_DIR || "/var/lib/iris-backup";
const ada = (p: string, mode: number = constants.F_OK) =>
    access(p, mode).then(
        () => true,
        () => false,
    );

export async function mintaTugas(basis: Basis, t: Omit<Tugas, "id">, isi: string, ip: string): Promise<string> {
    if (!(await ada(dir(), constants.W_OK))) throw new GalatZsh("tugas_tidak_ada");
    const id = randomBytes(8).toString("hex");
    await catatLalu(basis, { area: "sistem", sasaran: t.arg ?? t.aksi, isi, ip }, () =>
        // "wx": a request that still waits is not replaced.
        writeFile(join(dir(), "request.json"), JSON.stringify({ id, pada: Date.now(), ...t }), {
            flag: "wx",
        }).catch((e) => {
            throw new GalatZsh((e as NodeJS.ErrnoException).code === "EEXIST" ? "tugas_sibuk" : "tugas_tidak_ada");
        }),
    );
    return id;
}

/** The same request the Server page's update card makes, under ZSH's name and in its audit. */
export async function mintaPembaruanZsh(basis: Basis, aksi: unknown, ref: unknown, ip: string) {
    const a = ACTIONS.find((x) => x === aksi);
    if (!a) throw new GalatZsh("format_salah");
    const isi = `Pembaruan web: ${a}${typeof ref === "string" ? ` ${ref.slice(0, 40)}` : ""}`;
    return catatLalu(basis, { area: "sistem", sasaran: a, isi, ip }, async () => {
        const r = await mintaPembaruan(a, ref, "ZSH");
        if (!r.ok) throw new GalatZsh(r.kode);
        return r.id;
    });
}

async function daftarCadangan() {
    const nama = await readdir(dirCadangan()).catch(() => []);
    const isi = await Promise.all(
        nama
            .filter((n) => NAMA_CADANGAN.test(n))
            .map(async (n) => {
                const s = await stat(join(dirCadangan(), n));
                return { nama: n, ukuran: s.size, pada: s.mtimeMs };
            }),
    );
    return isi.sort((a, b) => b.pada - a.pada);
}

export async function keadaanSistem(basis: Basis) {
    const [perawatan, cadangan, tugas, pasang, uji, pgMulai, ...saklar] = await Promise.all([
        setelan(basis, KUNCI_PERAWATAN),
        daftarCadangan(),
        readFile(join(dir(), "status.json"), "utf8").catch(() => "null"),
        ada(dir(), constants.W_OK),
        ada("/etc/iris-web/uji.env"),
        tanya(basis, "select extract(epoch from now() - pg_postmaster_start_time())::int"),
        ...Object.values(SAKLAR).map((s) => setelan(basis, s.kunci)),
    ]);
    const p = JSON.parse(perawatan ?? "{}") as { nyala?: boolean; pesan?: string };
    return {
        perawatan: { nyala: p.nyala === true, pesan: p.pesan ?? "" },
        saklar: Object.entries(SAKLAR).map(([nama, s], i) => ({
            nama,
            nyala: (JSON.parse(saklar[i] ?? "{}") as { nyala?: boolean }).nyala ?? s.bawaan,
        })),
        layanan: LAYANAN.map((nama) => ({
            nama,
            detik:
                nama === "iris-web"
                    ? Math.round(process.uptime())
                    : nama === "postgresql"
                      ? Number(pgMulai.baris[0][0])
                      : null,
        })),
        cadangan,
        tugas: JSON.parse(tugas) as Record<string, unknown> | null,
        pasang,
        uji,
    };
}

/** The first tab: six facts, each from where it is known. */
export async function ringkasan(basis: Basis) {
    const [db, metrik] = await Promise.all([
        tanya(
            basis,
            `select pg_database_size(current_database()), (select count(*) from pg_stat_activity where datname = current_database()),
         current_setting('max_connections'),
         (select count(*) from asisten where terakhir_aktif > now() - interval '3 minutes'),
         (select count(*) from seelabs_tugas where status in ('antre', 'diambil')),
         (select nilai ->> 'nyala' from pengaturan where kunci = '${KUNCI_ROBOT.robot}')`,
        ),
        server()?.metrik() ?? null,
    ]);
    const [ukuran, koneksi, maks, asisten, antre, robot] = db.baris[0];
    const galat = (metrik?.rute ?? []).filter((r) => r.galat > 0);
    return {
        pc: {
            beban: loadavg()[0] / cpus().length,
            ram: totalmem() - freemem(),
            ramTotal: totalmem(),
            detik: Math.round(uptime()),
        },
        db: { ukuran: Number(ukuran), koneksi: Number(koneksi), maks: Number(maks) },
        galat: {
            sejakDetik: metrik?.sejakDetik ?? null,
            jumlah: galat.reduce((n, r) => n + r.galat, 0),
            rute: galat
                .sort((a, b) => b.galat - a.galat)
                .slice(0, 3)
                .map((r) => ({ rute: r.rute, n: r.galat })),
        },
        masuk: { asisten: Number(asisten), halaman: metrik?.soket.siaran ?? null },
        robot: { nyala: robot !== "false", antre: Number(antre) },
        versi: process.env.IRIS_BUILD_SHA ?? null,
    };
}
