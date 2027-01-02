/** ZSH's Situs, Sistem and Ringkas tabs: maintenance, the announcement, closed parts, switches, services, backups, the test copy. */
import { randomBytes } from "node:crypto";
import { access, readdir, readFile, rm, stat, writeFile, constants } from "node:fs/promises";
import { loadavg, totalmem, freemem, cpus, uptime } from "node:os";
import { join } from "node:path";
import { ACTIONS } from "../../../deploy/upgrade-lib.mjs";
import { LAYANAN, NAMA_CADANGAN, type Tugas } from "../../../deploy/zsh-job.mjs";
import { KUNCI_ROBOT } from "../../../src/lib/seelabs/robot.js";
import { mintaPembaruan } from "../pc/updates.js";
import { KUNCI_SET_GERBANG } from "../seelabs/gate-turns.js";
import { catatLalu, GalatZsh, tanya, ubah, type Basis, type HasilUbah } from "./database.js";
import { server } from "./server.js";
import { AUDIENCES, PARTS, SITE_KEYS, TONES } from "../../../src/lib/site-state.js";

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

/** A moment the panel sent: null, or one that is still to come, within three months. */
function nanti(v: unknown, kini = Date.now()): number | null {
    if (v === null || v === undefined) return null;
    if (typeof v !== "number" || !Number.isInteger(v) || v <= kini || v > kini + 90 * 86_400_000)
        throw new GalatZsh("waktu_salah");
    return v;
}
const salahSatu = <T extends string>(daftar: readonly T[], v: unknown): T => {
    const x = daftar.find((d) => d === v);
    if (!x) throw new GalatZsh("format_salah");
    return x;
};
const wib = (ms: number | null) =>
    ms === null ? "dengan tangan" : new Date(ms + 7 * 3_600_000).toISOString().slice(0, 16);

/** On now or at `mulai`, off at `sampai` or by hand. */
export async function aturPerawatan(basis: Basis, isi: Record<string, unknown>, pesan: string, ip: string) {
    const nyala = isi.nyala === true;
    const [mulai, sampai] = nyala ? [nanti(isi.mulai), nanti(isi.sampai)] : [null, null];
    if (sampai !== null && sampai <= (mulai ?? 0)) throw new GalatZsh("waktu_salah");
    const kapan = `${mulai === null ? "sekarang" : wib(mulai)}, selesai ${wib(sampai)}`;
    return ubahSetelan(
        basis,
        SITE_KEYS.maintenance,
        { nyala, pesan: pesan.trim().slice(0, 300), mulai, sampai },
        `Mode Perawatan ${nyala ? `nyala: ${kapan}` : "mati"}`,
        ip,
    );
}

/** One text for everybody, or for one role, until its time; without a text the one there is ends. */
export async function aturPengumuman(basis: Basis, isi: Record<string, unknown>, ip: string) {
    const t = (v: unknown) => {
        if (typeof v !== "string" || v.length > 200) throw new GalatZsh("format_salah");
        return v.trim();
    };
    const teks = { id: t(isi.id ?? ""), en: t(isi.en ?? "") };
    if (!teks.id) return ubahSetelan(basis, SITE_KEYS.announcement, { sampai: null }, "Pengumuman diakhiri", ip);
    const sampai = nanti(isi.sampai);
    if (sampai === null) throw new GalatZsh("waktu_salah");
    const baru = { isi: teks, nada: salahSatu(TONES, isi.nada), untuk: salahSatu(AUDIENCES, isi.untuk), sampai };
    const catatan = `Pengumuman untuk ${baru.untuk} sampai ${wib(sampai)}: ${teks.id}`;
    return ubahSetelan(basis, SITE_KEYS.announcement, { ...baru, dibuat: Date.now() }, catatan, ip);
}

export async function aturBagian(basis: Basis, isi: Record<string, unknown>, ip: string) {
    const nama = salahSatu(Object.keys(PARTS), isi.nama);
    const tutup = isi.tutup === true ? { sampai: nanti(isi.sampai) } : null;
    const catatan = `Bagian ${nama} ${tutup ? `ditutup, buka ${wib(tutup.sampai)}` : "dibuka"}`;
    return ubahSetelan(basis, SITE_KEYS.closed, { [nama]: tutup }, catatan, ip);
}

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

/**
 * One table from a backup: first only compared (`tabel-banding`); put back only after that very comparison, and after
 * its name was typed. Which tables may be is decided by the job, from what ZSH's own login may change.
 */
export async function mintaTabel(basis: Basis, isi: Record<string, unknown>, pulihkan: boolean, ip: string) {
    const { nama: arg, tabel } = isi;
    if (typeof arg !== "string" || !NAMA_CADANGAN.test(arg) || typeof tabel !== "string" || !/^\w{1,63}$/.test(tabel))
        throw new GalatZsh("format_salah");
    if (!pulihkan)
        return mintaTugas(basis, { aksi: "tabel-banding", arg, tabel }, `Bandingkan ${tabel} dengan ${arg}`, ip);
    if (isi.ketik !== tabel) throw new GalatZsh("nama_beda");
    const tugas = await bacaTugas();
    const sama =
        tugas?.aksi === "tabel-banding" && tugas.keadaan === "ok" && tugas.arg === arg && tugas.tabel === tabel;
    if (!sama) throw new GalatZsh("belum_dibandingkan");
    return mintaTugas(basis, { aksi: "tabel-pulihkan", arg, tabel }, `Pulihkan tabel ${tabel} dari ${arg}`, ip);
}

/** Takes back a request that the job on the PC has not picked up. */
export async function batalTugas(basis: Basis, ip: string): Promise<void> {
    await catatLalu(basis, { area: "sistem", sasaran: "tugas", isi: "Batalkan permintaan ke PC Server", ip }, () =>
        rm(join(dir(), "request.json")).catch(() => {
            throw new GalatZsh("tugas_diambil");
        }),
    );
}

export interface KeadaanTugas {
    id: string | null;
    aksi?: string;
    /** `menunggu`: nobody has picked the request up; `macet`: it was, and then the job fell silent. */
    keadaan: "menunggu" | "jalan" | "macet" | "ok" | "gagal";
    sejak: number | null;
    [lain: string]: unknown;
}
/** systemd ends the job after 30 minutes (iris-zsh.service). */
const MACET_MS = 31 * 60_000;
/** Where the machine job stands, from the two files it is asked and answers with. */
export function keadaanTugas(permintaan: string | null, status: string | null, kini: number): KeadaanTugas | null {
    const urai = (s: string | null) => {
        try {
            return JSON.parse(s ?? "null") as Record<string, unknown> | null;
        } catch {
            return null;
        }
    };
    const p = urai(permintaan);
    if (p) return { id: String(p.id), aksi: String(p.aksi), keadaan: "menunggu", sejak: Number(p.pada) };
    const s = urai(status);
    if (!s) return null;
    const macet = s.keadaan === "jalan" && kini - Number(s.mulai) > MACET_MS;
    return { ...s, keadaan: macet ? "macet" : s.keadaan, sejak: s.selesai ?? s.mulai ?? null } as KeadaanTugas;
}

async function bacaTugas(): Promise<KeadaanTugas | null> {
    const baca = (nama: string) => readFile(join(dir(), nama), "utf8").catch(() => null);
    const [permintaan, status] = await Promise.all([baca("request.json"), baca("status.json")]);
    return keadaanTugas(permintaan, status, Date.now());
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
                // The nightly backup removes the oldest one, maybe just now.
                const s = await stat(join(dirCadangan(), n)).catch(() => null);
                return s && { nama: n, ukuran: s.size, pada: s.mtimeMs };
            }),
    );
    return isi.filter((x) => x !== null).sort((a, b) => b.pada - a.pada);
}

export async function keadaanSistem(basis: Basis) {
    const [cadangan, tugas, pasang, uji, pgMulai, ...saklar] = await Promise.all([
        daftarCadangan(),
        bacaTugas(),
        ada(dir(), constants.W_OK),
        ada("/etc/iris-web/uji.env"),
        tanya(basis, "select extract(epoch from now() - pg_postmaster_start_time())::int"),
        ...Object.values(SAKLAR).map((s) => setelan(basis, s.kunci)),
    ]);
    return {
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
        tugas,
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
