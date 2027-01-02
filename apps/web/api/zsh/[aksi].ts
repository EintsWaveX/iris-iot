/**
 * /api/zsh/:aksi, the master account's one door. POST only. Every call passes the locks in
 * api/_lib/zsh/gate.ts first; `perlu` below says how many of them an action needs. A change needs a code of the
 * last ten minutes, and is written together with its audit row (api/_lib/zsh/database.ts, `ubah`).
 */
import { batalkanSemuaCache } from "../../src/lib/single-cache.js";
import { TOPIK, type Topik } from "../../src/lib/live/topics.js";
import { eq } from "drizzle-orm";
import { getDb } from "../../src/lib/db.js";
import { BATAS_PC_AWAL, batasPcSah, KUNCI_BATAS_PC } from "../../src/lib/pc/server-facts.js";
import { asisten, pengaturan } from "../../src/lib/schema.js";
import { clientIp, jsonBody, noStore, parseCookies, type ApiRequest, type ApiResponse } from "../_lib/shared/http.js";
import { keadaanPembaruan } from "../_lib/pc/updates.js";
import { siarkan } from "../_lib/shared/broadcast.js";
import { buatPemeriksaAkses } from "../_lib/zsh/access.js";
import {
    daftarAkun,
    daftarOnline,
    JENIS_AKUN,
    keluarkan,
    orangZsh,
    siapkanLihat,
    tautanSandi,
    ubahOrangZsh,
    type JenisAkun,
} from "../_lib/zsh/accounts.js";
import {
    barisTabel,
    catatLalu,
    daftarTabel,
    GalatZsh,
    struktur,
    tanya,
    tulisSql,
    ubah,
    urung,
    type Baris,
    type Basis,
    type Ubahan,
} from "../_lib/zsh/database.js";
import { setelanZsh, tolakan, type Perlu } from "../_lib/zsh/gate.js";
import { bacaLihat, buatLihat, KUE_LIHAT, LIHAT_MENIT } from "../_lib/zsh/view-as.js";
import { server } from "../_lib/zsh/server.js";
import {
    catatAktif,
    DIAM_MENIT,
    keadaanSesi,
    keluarZsh,
    kodeSegar,
    KUE_ZSH,
    kunciZsh,
    masukZsh,
    sesiDari,
    TULIS_MENIT,
    type RahasiaZsh,
    type SesiZsh,
} from "../_lib/zsh/session.js";
import {
    aturBagian,
    aturPengumuman,
    aturPerawatan,
    aturSaklar,
    batalTugas,
    keadaanSistem,
    mintaPembaruanZsh,
    mintaTabel,
    mintaTugas,
    ringkasan,
} from "../_lib/zsh/system.js";
import { bacaKeadaanSitus } from "../_lib/zsh/site.js";
import { readHealth } from "../../server/health.js";
import { runningMaintenance } from "../../src/lib/site-state.js";
import { BANTUAN, uraiPerintah } from "../_lib/zsh/terminal.js";

interface Konteks {
    req: ApiRequest;
    res: ApiResponse;
    isi: Record<string, unknown>;
    ip: string;
    basis: Basis;
    rahasia: RahasiaZsh;
    sesi: SesiZsh | null;
}
interface Aksi {
    perlu: Perlu;
    /** Topics the open pages hear about afterwards. */
    siar?: readonly Topik[];
    jalan(k: Konteks): Promise<Record<string, unknown>>;
}

const teks = (v: unknown, maks = 20_000): string => {
    if (typeof v !== "string" || v.length > maks) throw new GalatZsh("format_salah");
    return v;
};
const jenisAkun = (v: unknown): JenisAkun => {
    const j = JENIS_AKUN.find((x) => x === v);
    if (!j) throw new GalatZsh("format_salah");
    return j;
};
/** Column to text or NULL, and nothing else. */
const barisDari = (v: unknown): Baris => {
    if (!v || typeof v !== "object" || Array.isArray(v)) throw new GalatZsh("format_salah");
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === null ? null : teks(x, 1_000_000)]));
};
const ubahanDari = (v: unknown): Ubahan[] => {
    if (!Array.isArray(v)) throw new GalatZsh("format_salah");
    return v.map((u: Record<string, unknown>) => {
        const jenis = (["ubah", "tambah", "hapus"] as const).find((j) => j === u?.jenis);
        if (!jenis) throw new GalatZsh("format_salah");
        return {
            jenis,
            tabel: teks(u.tabel, 100),
            kunci: barisDari(u.kunci),
            lama: barisDari(u.lama),
            baru: barisDari(u.baru),
        };
    });
};

const kue = (nama: string, nilai: string, detik: number) =>
    `${nama}=${nilai}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${detik}`;

async function resetSandi(k: Konteks, nim: string) {
    const token = await tautanSandi(nim);
    await catatLalu(
        k.basis,
        { area: "akun", sasaran: nim, isi: "Atur Ulang Sandi: tautan 30 menit", ip: k.ip },
        async () => {},
    );
    // In the fragment, so it is in no log.
    return { tautan: `${k.req.headers.origin}/new-password#${token}` };
}
const catatanServer = async () => ((await server()?.log()) ?? []).sort((a, b) => b.pada - a.pada).slice(0, 300);

const AKSI: Record<string, Aksi> = {
    masuk: {
        perlu: "akses",
        async jalan({ rahasia, isi, ip, res }) {
            const h = await masukZsh(rahasia, isi.sandi, isi.kode, ip);
            if (!h.ok) throw new GalatZsh((h as { kode: string }).kode);
            res.setHeader("Set-Cookie", kue(KUE_ZSH, h.token, 12 * 3600));
            return {};
        },
    },
    buka: {
        perlu: "sesi",
        async jalan({ rahasia, sesi, isi, ip }) {
            const h = await kodeSegar(rahasia, sesi!, isi.kode, ip);
            if (!h.ok) throw new GalatZsh((h as { kode: string }).kode);
            return {};
        },
    },
    kunci: { perlu: "sesi", jalan: async ({ sesi }) => (await kunciZsh(sesi!), {}) },
    keluar: {
        perlu: "sesi",
        async jalan({ sesi, res }) {
            await keluarZsh(sesi!);
            res.setHeader("Set-Cookie", [kue(KUE_ZSH, "", 0), kue(KUE_LIHAT, "", 0)]);
            return {};
        },
    },
    keadaan: {
        perlu: "sesi",
        async jalan({ req, sesi }) {
            const kini = Date.now();
            const l = bacaLihat(parseCookies(req)[KUE_LIHAT]);
            const terakhir = Math.max(sesi!.aktif.getTime(), sesi!.kodePada.getTime());
            return {
                keadaan: keadaanSesi(sesi!, kini),
                diamMs: Math.max(0, terakhir + DIAM_MENIT * 60_000 - kini),
                tulisMs: Math.max(0, sesi!.kodePada.getTime() + TULIS_MENIT * 60_000 - kini),
                lihat:
                    l && l.zid === sesi!.id && l.sampai > kini ? { nama: l.siapa.nama, sisaMs: l.sampai - kini } : null,
                perawatan: runningMaintenance((await bacaKeadaanSitus()).situs, kini) !== null,
            };
        },
    },

    ringkas: { perlu: "baca", jalan: async ({ basis }) => ({ ringkas: await ringkasan(basis) }) },
    audit: {
        perlu: "baca",
        async jalan({ basis, isi }) {
            const sebelum = Number(isi.sebelum) || 2 ** 31 - 1;
            const r = await tanya(
                basis,
                `select id, pada, area, sasaran, isi, ip, bisa_urung and not exists (select from audit_zsh u where u.urung_dari = a.id) bisa
         from audit_zsh a where id < ${Math.trunc(sebelum)} order by id desc`,
                Math.min(Number(isi.banyak) || 50, 200),
            );
            return {
                audit: r.baris.map((b) => Object.fromEntries(r.kolom.map((x, i) => [x, b[i]]))),
                lebih: r.lebih,
            };
        },
    },
    log: { perlu: "baca", jalan: async () => ({ log: await catatanServer() }) },
    kesehatan: {
        perlu: "baca",
        async jalan() {
            const limits = getDb().select({ nilai: pengaturan.nilai }).from(pengaturan);
            const [b] = await limits.where(eq(pengaturan.kunci, KUNCI_BATAS_PC));
            return { titik: await readHealth(), batasCpu: (batasPcSah(b?.nilai) ?? BATAS_PC_AWAL).cpu };
        },
    },

    "db-tabel": { perlu: "baca", jalan: async ({ basis }) => ({ tabel: await daftarTabel(basis) }) },
    "db-struktur": {
        perlu: "baca",
        jalan: async ({ basis, isi }) => ({ struktur: await struktur(basis, teks(isi.tabel, 100)) }),
    },
    "db-baris": {
        perlu: "baca",
        jalan: ({ basis, isi }) =>
            barisTabel(basis, {
                tabel: teks(isi.tabel, 100),
                saring: teks(isi.saring ?? ""),
                urut: typeof isi.urut === "string" ? isi.urut : null,
                turun: isi.turun === true,
                mulai: Number(isi.mulai) || 0,
                banyak: Number(isi.banyak) || 50,
            }) as unknown as Promise<Record<string, unknown>>,
    },
    "db-tanya": {
        perlu: "baca",
        jalan: ({ basis, isi }) => tanya(basis, teks(isi.sql)) as unknown as Promise<Record<string, unknown>>,
    },
    // The review runs the change and takes it back, so it needs what the change needs.
    "db-tinjau": {
        perlu: "tulis",
        jalan: async ({ basis, isi, ip }) => ({
            hasil: await ubah(basis, ubahanDari(isi.ubahan), { area: "db", ip }, true),
        }),
    },
    "db-simpan": {
        perlu: "tulis",
        siar: TOPIK,
        jalan: async ({ basis, isi, ip }) => ({
            hasil: await ubah(basis, ubahanDari(isi.ubahan), { area: "db", ip }, false),
        }),
    },
    "sql-tinjau": {
        perlu: "tulis",
        jalan: async ({ basis, isi, ip }) => ({
            hasil: await tulisSql(basis, teks(isi.sql), ip, true),
        }),
    },
    "sql-jalan": {
        perlu: "tulis",
        siar: TOPIK,
        jalan: async ({ basis, isi, ip }) => ({
            hasil: await tulisSql(basis, teks(isi.sql), ip, false),
        }),
    },
    urung: {
        perlu: "tulis",
        siar: TOPIK,
        jalan: async ({ basis, isi, ip }) => ({
            hasil: await urung(basis, Number(isi.id) || 0, ip, false),
        }),
    },

    akun: {
        perlu: "baca",
        jalan: ({ basis, isi }) =>
            daftarAkun(basis, isi.jenis ? jenisAkun(isi.jenis) : null, teks(isi.cari ?? "", 100)),
    },
    online: {
        perlu: "baca",
        jalan: async ({ basis }) => ({ orang: await daftarOnline(basis, (await server()?.online()) ?? []) }),
    },
    lihat: {
        perlu: "baca",
        async jalan({ basis, isi, ip, sesi, res }) {
            const siapa = await siapkanLihat(jenisAkun(isi.jenis), teks(isi.nim, 40));
            await catatLalu(
                basis,
                { area: "akun", sasaran: siapa.nim, isi: `Lihat Sebagai ${siapa.nama} (hanya lihat)`, ip },
                async () => {},
            );
            const nilai = buatLihat({ zid: sesi!.id, sampai: Date.now() + LIHAT_MENIT * 60_000, siapa });
            res.setHeader("Set-Cookie", kue(KUE_LIHAT, nilai, LIHAT_MENIT * 60));
            return { jenis: siapa.jenis };
        },
    },
    // The person pressed something. Nothing else moves the idle clock (a code does, too): what the panel asks for by itself,
    // or again and again, cannot keep it open.
    aktif: { perlu: "baca", jalan: async ({ sesi }) => (await catatAktif(sesi!), {}) },
    "lihat-selesai": {
        // Also when locked or signed out: ending a view gives nothing away.
        perlu: "akses",
        jalan: async ({ res }) => (res.setHeader("Set-Cookie", kue(KUE_LIHAT, "", 0)), {}),
    },
    "akun-sandi": { perlu: "tulis", jalan: (k) => resetSandi(k, teks(k.isi.nim, 40)) },
    "akun-keluar": {
        perlu: "tulis",
        async jalan({ basis, isi, ip }) {
            await keluarkan(basis, jenisAkun(isi.jenis), teks(isi.nim, 40), ip);
            return {};
        },
    },

    "akun-orang": {
        perlu: "baca",
        jalan: async ({ basis, isi }) => ({ orang: await orangZsh(basis, teks(isi.nim, 40)) }),
    },
    "akun-ubah": {
        perlu: "tulis",
        siar: ["tim", "jadwal"],
        jalan: async ({ basis, isi, ip }) => (await ubahOrangZsh(basis, isi, ip), {}),
    },

    pembaruan: { perlu: "baca", jalan: () => keadaanPembaruan() },
    "pembaruan-minta": {
        perlu: "tulis",
        jalan: async ({ basis, isi, ip }) => ({
            id: await mintaPembaruanZsh(basis, isi.aksi, isi.ref, ip),
        }),
    },

    sistem: { perlu: "baca", jalan: async ({ basis }) => ({ sistem: await keadaanSistem(basis) }) },
    situs: { perlu: "baca", jalan: async () => ({ situs: (await bacaKeadaanSitus()).situs }) },
    perawatan: {
        perlu: "tulis",
        async jalan({ basis, isi, ip }) {
            await aturPerawatan(basis, isi, teks(isi.pesan ?? "", 1000), ip);
            return {};
        },
    },
    pengumuman: { perlu: "tulis", jalan: async ({ basis, isi, ip }) => (await aturPengumuman(basis, isi, ip), {}) },
    bagian: { perlu: "tulis", jalan: async ({ basis, isi, ip }) => (await aturBagian(basis, isi, ip), {}) },
    saklar: {
        perlu: "tulis",
        siar: ["seelabs"],
        async jalan({ basis, isi, ip }) {
            await aturSaklar(basis, teks(isi.nama, 60), isi.nyala === true, ip);
            return {};
        },
    },
    "mulai-ulang": {
        perlu: "tulis",
        jalan: async ({ basis, isi, ip }) => {
            const arg = teks(isi.nama, 40);
            return {
                id: await mintaTugas(basis, { aksi: "mulai-ulang", arg }, `Mulai Ulang ${arg}`, ip),
            };
        },
    },
    cadang: {
        perlu: "tulis",
        jalan: async ({ basis, ip }) => ({
            id: await mintaTugas(basis, { aksi: "cadang" }, "Cadangkan Sekarang", ip),
        }),
    },
    pulihkan: {
        perlu: "tulis",
        jalan: async ({ basis, isi, ip }) => {
            const arg = teks(isi.nama, 60);
            return { id: await mintaTugas(basis, { aksi: "pulihkan", arg }, `Pulihkan ${arg}`, ip) };
        },
    },
    "tabel-banding": {
        perlu: "tulis",
        jalan: async ({ basis, isi, ip }) => ({ id: await mintaTabel(basis, isi, false, ip) }),
    },
    "tabel-pulihkan": {
        perlu: "tulis",
        jalan: async ({ basis, isi, ip }) => ({ id: await mintaTabel(basis, isi, true, ip) }),
    },
    "tugas-batal": { perlu: "tulis", jalan: async ({ basis, ip }) => (await batalTugas(basis, ip), {}) },
    "uji-setel": {
        perlu: "tulis",
        jalan: async ({ basis, ip }) => ({
            id: await mintaTugas(basis, { aksi: "uji-setel" }, "Setel Ulang Salinan Uji", ip),
        }),
    },
};

/** One typed line becomes one of the actions above, with that action's own locks. */
async function terminal(k: Konteks): Promise<{ aksi: string; isi: Record<string, unknown> } | string> {
    const c = uraiPerintah(teks(k.isi.teks, 5000));
    if ("galat" in c)
        return c.galat === "hanya_select" ? "db q hanya menerima SELECT" : "perintah tidak dikenal, ketik help";
    switch (c.p) {
        case "help":
            return BANTUAN;
        case "db tables":
            return (await daftarTabel(k.basis)).map((t) => t.nama).join("  ");
        case "db q": {
            const r = await tanya(k.basis, c.sql, 100);
            const isi = [r.kolom, ...r.baris.map((b) => b.map((x) => (x ?? "NULL").slice(0, 80)))];
            return `${isi.map((b) => b.join(" | ")).join("\n")}\n(${r.baris.length}${r.lebih ? "+" : ""} baris, ${r.ms} ms)`;
        }
        case "user find": {
            const { akun } = await daftarAkun(k.basis, null, c.cari);
            return akun.map((a) => [a.kode ?? a.nim, a.nama, a.peran, a.status].join("  ")).join("\n") || "tidak ada";
        }
        case "log tail":
            return (
                (await catatanServer())
                    .slice(0, 15)
                    .reverse()
                    .map((b) => `${new Date(b.pada).toISOString().slice(11, 19)}Z ${b.tingkat} ${b.isi}`)
                    .join("\n") || "kosong"
            );
        case "user reset": {
            const [a] = await getDb().select({ nim: asisten.nim }).from(asisten).where(eq(asisten.kode, c.kode));
            if (!a) return `tidak ada Asisten ${c.kode}`;
            return { aksi: "akun-sandi", isi: { nim: a.nim } };
        }
        case "flag":
            return { aksi: "saklar", isi: { nama: c.nama, nyala: c.nyala } };
        case "backup now":
            return { aksi: "cadang", isi: {} };
    }
}

let akses: ReturnType<typeof buatPemeriksaAkses> | undefined;

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
    noStore(res);
    const set = setelanZsh(process.env);
    if (set) akses ??= buatPemeriksaAkses(set.akses);
    const sesi = set ? await sesiDari(parseCookies(req)[KUE_ZSH]) : null;
    const kunci = {
        nyala: !!set,
        metode: req.method,
        asal: req.headers.origin,
        host: req.headers.host,
        akses: !!set && (await akses!(req.headers["cf-access-jwt-assertion"])),
        sesi,
    };
    const lewat = (perlu: Perlu) => {
        const t = tolakan(kunci, perlu, Date.now());
        if (t) res.status(t.status).json({ ok: false, kode: t.kode });
        return !t;
    };

    let nama = String(req.query?.aksi ?? "");
    const k: Konteks = {
        req,
        res,
        isi: jsonBody(req),
        ip: clientIp(req),
        basis: set?.basis as Basis,
        rahasia: set?.rahasia as RahasiaZsh,
        sesi,
    };
    try {
        if (nama === "terminal") {
            if (!lewat("baca")) return;
            const h = await terminal(k);
            if (typeof h === "string") return void res.status(200).json({ ok: true, teks: h });
            nama = h.aksi;
            k.isi = h.isi;
        }
        const a = Object.hasOwn(AKSI, nama) ? AKSI[nama] : undefined;
        // The locks first: which actions exist is nobody else's business.
        if (!lewat(a?.perlu ?? "baca")) return;
        if (!a) return void res.status(404).json({ ok: false, kode: "tidak_ditemukan" });
        const hasil = await a.jalan(k);
        if (a.siar) {
            batalkanSemuaCache();
            await siarkan(a.siar);
        }
        res.status(200).json({ ok: true, ...hasil });
    } catch (e) {
        if (e instanceof GalatZsh) return void res.status(200).json({ ok: false, kode: e.kode, ...e.rinci });
        console.error(`[api/zsh/${nama}]`, e);
        res.status(200).json({ ok: false, kode: "galat_server" });
    }
}
