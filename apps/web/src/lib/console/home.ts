/** The Konsol home's facts and rules: each of today's slots, what may start, and what waits for me. The server enforces every one of them; this only says it ahead of time. */
import { jumlahkan, type PotonganBaris, type Unit } from "../team/payments";
import { akhirSesiMaks, instanWib } from "../team/teaching-attendance";
import { hariDariTanggal } from "../schedule/parser";
import { SESI_CAP_MENIT, SLOT_MULAI } from "../schedule/timetable";
import type { Kelas } from "../language";
import type { LupaSaya, NilaiSaya } from "../reports/missing-scores";
import type { GantiKursi, KursiSaya } from "../schedule/week";
import { jamDariMenit, jendelaSlot, menitDariJam } from "../session/start-rules";

export interface SlotHariIni {
    slot: number;
    kelas: Kelas;
    /** Today's status: a holiday or No Practicum shows here too. */
    status: "aktif" | "segera" | "libur" | "kosong";
    /** One code per group today ("" for an open seat). */
    asisten: string[];
    /** Covers and volunteers helping without a group, and who is excused. */
    bantu?: string[];
    /** Code -> their cover today (kind, whose seat): not on the list. */
    ganti?: Record<string, GantiKursi>;
    izin?: string[];
    pengganti: { kode: string }[];
    jumlahKelompok: number;
    jendelaMulaiMenit: number | null;
    jendelaDiaturOleh: string | null;
    roster: { kelompok: number; praktikan: number };
    /** The lab clock starts the slot by itself: at which minute of the day, and why it refused today. */
    otomatis: { menit: number; tolak: string | null };
}

/** What a slot ran today. */
export interface Jalan {
    sesiId: number;
    modul: number;
    status: string;
    selesaiPada: string | null;
    kelompok: number;
    hadir: number;
    orang: number;
    kirim: number;
}

export interface Beranda {
    tanggal: string;
    hari: number;
    jendelaDefault: number;
    hariIni: SlotHariIni[];
    mingguSaya: {
        hari: number;
        slot: number;
        kelas: Kelas;
        kelompok: number[];
        /** Each group's SeeLabs KLP, aligned with kelompok. */
        klp?: (string | null)[];
        /** Each group's seat that date (a cover, or mine handed over), aligned. */
        kursi?: KursiSaya[];
        /** There only as a cover or helper, not on the slot's semester list. */
        ganti?: boolean;
        /** How that date stands: a holiday shows here. */
        status?: string;
    }[];
    terbuka: number[];
    /** Today's module when open, else the latest open one. */
    modulKini?: number | null;
    /** The module this date teaches, open or not; the slot starts by itself with it. */
    modulHari: number | null;
    modeTot: boolean;
    presentasiAktif: { nama: string; jenis: string } | null;
    skemaAktif?: { modul: number; gambar: "unggahan" | "bawaan" | null; tautan: boolean } | null;
    server: {
        id: number;
        nama: string;
        denyutPada: string | null;
        siap: { lulus: boolean; gagal: number; waktu: string | null } | null;
    } | null;
    perluNilai: {
        sesiId: number;
        modul: number;
        tanggal: string;
        slot: number | null;
        mulai: string;
        kelompok: { nomor: number; tanpaNilai: number }[];
    }[];
    jalan?: Record<string, Jalan>;
    belumKirim?: {
        sesiId: number;
        modul: number;
        tanggal: string;
        slot: number | null;
        kelompok: { nomor: number; id: number }[];
    }[];
    /** Lupa Input Nilai: sent but not saved in SeeLabs, my missed records, and the open groups of sessions I am PJ of today. */
    belumSimpan?: NilaiSaya[];
    lupa?: LupaSaya[];
    pjBelum?: NilaiSaya[];
    /** Sessions whose groups are stored after another session's (src/lib/session/parallel.ts): how many to take off for the number people read. */
    kelompokDari?: Record<string, number>;
}

const SLOTS = [1, 2, 3, 4];
const baris = (b: Beranda, slot: number) => b.hariIni.find((r) => r.slot === slot);
/** Everyone teaching a slot today, once each: the seats, then helpers. */
const kodeSlot = (r: SlotHariIni) => [
    ...new Set([...r.asisten, ...(r.bantu ?? [])].map((k) => k.toUpperCase()).filter(Boolean)),
];
/** The status alone: a slot nobody holds yet still starts by itself. */
export const adaPraktikum = (r?: SlotHariIni) => r?.status === "aktif";

export type DayState = "done" | "now" | "live" | "next" | "later";

/** Done, Window open, Running, Next or Later for each slot, from the clock and what ran: the first upcoming slot with a practicum is Next. */
function dayStates(
    slots: { slot: number; win: number; kosong: boolean; jalan: "berjalan" | "selesai" | null }[],
    now: number,
): Record<number, DayState> {
    const out: Record<number, DayState> = {};
    const upcoming: number[] = [];
    for (const s of slots) {
        const a = menitDariJam(SLOT_MULAI[s.slot]);
        if (s.jalan === "berjalan") out[s.slot] = "live";
        else if (s.jalan === "selesai" || now >= a + SESI_CAP_MENIT) out[s.slot] = "done";
        else if (now >= a - s.win) out[s.slot] = "now";
        else {
            out[s.slot] = "later";
            upcoming.push(s.slot);
        }
    }
    const next = upcoming.find((n) => !slots.find((s) => s.slot === n)?.kosong) ?? upcoming[0];
    if (next) out[next] = "next";
    return out;
}

export interface SlotHari {
    slot: number;
    state: DayState;
    /** I teach or help in it today. */
    mine: boolean;
    /** Mine, or I am a listed substitute: then I may start it too. */
    boleh: boolean;
    /** Why there is no practicum, or null when there is one. */
    kosong: "libur" | "segera" | "kosong" | null;
    kelas: Kelas;
    codes: string[];
    ganti: Record<string, GantiKursi>;
    ran: Jalan | null;
    /** Its start window: minutes before the slot, and from when until when it may start. */
    jendela: number;
    buka: string;
    tutup: string;
    /** How far the running class is, 0 to 1. */
    maju: number;
}

export function hariKonsol(b: Beranda, menit: number, kode: string): SlotHari[] {
    const aku = kode.toUpperCase();
    const jendela = (n: number) => baris(b, n)?.jendelaMulaiMenit ?? b.jendelaDefault;
    const states = dayStates(
        SLOTS.map((slot) => {
            const st = b.jalan?.[slot]?.status;
            return {
                slot,
                win: jendela(slot),
                kosong: !adaPraktikum(baris(b, slot)),
                jalan: st === "berjalan" || st === "selesai" ? st : null,
            };
        }),
        menit,
    );
    return SLOTS.map((slot) => {
        const r = baris(b, slot);
        const codes = r ? kodeSlot(r) : [];
        const state = states[slot]!;
        const { buka, tutup } = jendelaSlot(SLOT_MULAI[slot]!, jendela(slot), menit);
        return {
            slot,
            state,
            mine: codes.includes(aku),
            boleh: codes.includes(aku) || !!r?.pengganti.some((p) => p.kode.toUpperCase() === aku),
            kosong: adaPraktikum(r) ? null : r?.status === "libur" || r?.status === "segera" ? r.status : "kosong",
            kelas: r?.kelas ?? "reguler",
            codes,
            ganti: r?.ganti ?? {},
            ran: b.jalan?.[slot] ?? null,
            jendela: jendela(slot),
            buka,
            tutup,
            maju:
                state === "live"
                    ? Math.min(1, Math.max(0, (menit - menitDariJam(SLOT_MULAI[slot]!)) / SESI_CAP_MENIT))
                    : 0,
        };
    });
}

/** The slot the page opens on: running or open now, else my next, else one of mine still unsent, else what comes next. */
export function slotAwal(hari: SlotHari[]): number {
    const akhir = [...hari].reverse();
    const datang = (s: SlotHari) => s.state === "next" || s.state === "later";
    const s =
        hari.find((x) => (x.state === "now" || x.state === "live") && !x.kosong && x.mine) ??
        hari.find((x) => x.state === "live") ??
        hari.find((x) => datang(x) && x.mine) ??
        akhir.find((x) => x.mine && x.state === "done" && x.ran && x.ran.kirim < x.ran.kelompok) ??
        hari.find((x) => x.state === "now" && !x.kosong) ??
        hari.find((x) => datang(x) && !x.kosong) ??
        akhir.find((x) => x.mine && x.state === "done");
    return s?.slot ?? 4;
}

/** Whether I may start this slot by hand now, and if not, why: the server's own order. */
export function bolehMulai(
    s: SlotHari,
    b: Beranda,
    modul: number | null,
    penuh: boolean,
): "ya" | "belum" | "lewat" | "kosong" | "bukan" | "tot" | "modul" {
    if (s.state === "done" || s.state === "live") return "lewat";
    if (s.state !== "now") return "belum";
    if (s.kosong && !(penuh && s.kosong === "segera")) return "kosong";
    if (!penuh && !s.boleh) return "bukan";
    if (b.modeTot) return "tot";
    return modul !== null && b.terbuka.includes(modul) ? "ya" : "modul";
}

type AlasanDiam = "modul_tidak_diketahui" | "modul_tertutup" | "mode_tot" | "dibatalkan" | "telat" | "lain";
const DIKETAHUI = ["modul_tidak_diketahui", "modul_tertutup", "mode_tot"];

/** When the lab clock starts this slot by itself, or why it will not; null when there is nothing to start.
 *  A stored refusal counts only for a cause this page cannot see: the others are judged as they stand now, since the clock tries again every minute. */
export function mulaiSendiri(b: Beranda, slot: number, menit = 0): { jam: string } | { alasan: AlasanDiam } | null {
    const r = baris(b, slot);
    if (!r || !adaPraktikum(r) || b.jalan?.[slot]) return null;
    if (b.modeTot) return { alasan: "mode_tot" };
    if (b.modulHari === null) return { alasan: "modul_tidak_diketahui" };
    if (!b.terbuka.includes(b.modulHari)) return { alasan: "modul_tertutup" };
    if (r.otomatis.tolak === "dibatalkan") return { alasan: "dibatalkan" };
    if (r.otomatis.tolak && !DIKETAHUI.includes(r.otomatis.tolak)) return { alasan: "lain" };
    // The clock tries every minute: some minutes late means it is not running.
    if (menit > r.otomatis.menit + 3) return { alasan: "telat" };
    return { jam: jamDariMenit(r.otomatis.menit) };
}

/** The longest a session started at `menit` may run: the next slot starts by itself after it. */
export const lamaMaks = (tanggal: string, slot: number, menit: number) =>
    akhirSesiMaks(tanggal, slot, instanWib(tanggal, menit));

/** `tanggal` plus n days, as an ISO date. */
export function tambahHari(tanggal: string, n: number): string {
    const d = new Date(`${tanggal}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
}

/** My next entry after today and how many days off; a week on when none is left this week. */
function entriBerikut(b: Beranda) {
    const maju = (hari: number) => (hari - hariDariTanggal(b.tanggal) + 7) % 7 || 7;
    // Each entry says how its date this week stands; today's lands a week on, where only my own slots count.
    const punyaku = (w: Beranda["mingguSaya"][number]) =>
        maju(w.hari) === 7
            ? !w.ganti
            : (w.status ?? "aktif") === "aktif" && !(w.kursi?.length && w.kursi.every((k) => k.lepas));
    const w = b.mingguSaya.filter(punyaku).sort((x, y) => maju(x.hari) - maju(y.hari) || x.slot - y.slot)[0];
    return w ? { w, lagi: maju(w.hari) } : null;
}

/** My next slot after today; a week on when none is left this week. */
export function slotBerikut(b: Beranda): { tanggal: string; slot: number } | null {
    const e = entriBerikut(b);
    return e && { tanggal: tambahHari(b.tanggal, e.lagi), slot: e.w.slot };
}

/** My slot now or next, with its class and the groups I hold: today's until it ends, then the one after. */
export function slotKini(b: Beranda, hari: SlotHari[]) {
    const kini = hari.find((s) => s.mine && !s.kosong && s.state !== "done");
    const w = kini && b.mingguSaya.find((x) => x.hari === b.hari && x.slot === kini.slot);
    const e = kini ? { w, lagi: 0 } : entriBerikut(b);
    if (!e) return null;
    // A cover, or a seat handed over, is this week's; a week on each group is its own asisten's again.
    const ini = e.lagi < 7;
    const kursi = e.w?.kursi?.filter((k) => (ini ? !k.lepas : !k.ganti));
    return {
        tanggal: tambahHari(b.tanggal, e.lagi),
        slot: kini?.slot ?? e.w!.slot,
        lagi: e.lagi,
        kelas: kini?.kelas ?? e.w!.kelas,
        kelompok: kursi?.map((k) => k.nomor) ?? e.w?.kelompok ?? [],
        kursi: ini ? (kursi ?? []) : [],
    };
}

interface SesiTunggu {
    sesiId: number;
    modul: number;
    tanggal: string;
    slot: number | null;
    nomor: number[];
}
export type Tunggu = SesiTunggu &
    (
        | { k: "kirim"; grup: { nomor: number; id: number }[] }
        | { k: "nilai"; kosong: number }
        | { k: "simpan"; akun: boolean; antre: boolean }
        | { k: "pj"; pemegang: string[] }
        | { k: "lupa"; kurang: ("kirim" | "seelabs")[] }
    );

/** What waits for me, one row per session, the most urgent first. A failed robot job is the robot's own row, so its groups are left out here. */
export function tunggu(b: Beranda): { hariIni: Tunggu[]; lalu: Tunggu[] } {
    const perSesi = <G extends { sesiId: number }>(rows: G[] = []) =>
        [...new Set(rows.map((r) => r.sesiId))].map((id) => rows.filter((r) => r.sesiId === id));
    const dasar = (x: Omit<SesiTunggu, "nomor">, nomor: number[]): SesiTunggu => ({
        sesiId: x.sesiId,
        modul: x.modul,
        tanggal: x.tanggal,
        slot: x.slot,
        nomor: [...new Set(nomor.map((n) => n - dari(x.sesiId)))].sort((p, q) => p - q),
    });
    const dari = (sesiId: number) => b.kelompokDari?.[sesiId] ?? 0;
    const grup = (g: { nomor: number }[]) => g.map((x) => x.nomor);
    const semua: Tunggu[] = [
        ...(b.belumKirim ?? []).map((x) => ({
            k: "kirim" as const,
            ...dasar(x, grup(x.kelompok)),
            grup: x.kelompok.map((g) => ({ ...g, nomor: g.nomor - dari(x.sesiId) })),
        })),
        ...b.perluNilai.map((x) => ({
            k: "nilai" as const,
            ...dasar(x, grup(x.kelompok)),
            kosong: x.kelompok.reduce((a, g) => a + g.tanpaNilai, 0),
        })),
        ...perSesi(b.belumSimpan?.filter((g) => g.robot !== "gagal")).map((g) => ({
            k: "simpan" as const,
            ...dasar(g[0]!, grup(g)),
            akun: g.some((x) => x.butuhAkun),
            antre: g.some((x) => x.robot === "antre"),
        })),
        ...perSesi(b.pjBelum).map((g) => ({
            k: "pj" as const,
            ...dasar(g[0]!, grup(g)),
            pemegang: [...new Set(g.map((x) => x.pemegangKode).filter(Boolean))],
        })),
        ...perSesi(b.lupa?.filter((g) => !g.menyusulPada)).map((g) => ({
            k: "lupa" as const,
            ...dasar(g[0]!, grup(g)),
            kurang: [...new Set(g.flatMap((x) => x.kurang))],
        })),
    ];
    return {
        hariIni: semua.filter((x) => x.tanggal === b.tanggal),
        lalu: semua.filter((x) => x.tanggal !== b.tanggal),
    };
}

type UnitBulan = Pick<Unit, "kelas" | "kotor" | "kas" | "bersih" | "tanggal"> & {
    nimPenilai: string;
    kasPersen: number;
};

/** My month of pay: what it adds up to, by week, and against the month before. `tanggal` is the server's day. */
export function bulanSaya(
    data: {
        units: UnitBulan[];
        potongan: (PotonganBaris & { nolkan: boolean })[];
        kas: { persenSaya: number };
    },
    nim: string,
    tanggal: string,
) {
    const ini = tanggal.slice(0, 7);
    const lalu = tambahHari(`${ini}-01`, -1).slice(0, 7);
    const mingguKe = (t: string) => Math.ceil(Number(t.slice(8, 10)) / 7);
    const saya = (bulan: string) => ({
        unit: data.units.filter((u) => u.nimPenilai === nim && u.tanggal.startsWith(bulan)),
        potong: data.potongan.filter((c) => !c.nolkan && c.nim === nim && c.tanggal.startsWith(bulan)),
    });
    const { unit, potong } = saya(ini);
    const sebelum = saya(lalu);
    const r = jumlahkan(unit, potong);
    return {
        ...r,
        ini,
        lalu,
        beda: r.bersih - jumlahkan(sebelum.unit, sebelum.potong).bersih,
        /** Every rate this month used; mine now when nothing came in yet. */
        kasPersen: [...new Set(unit.map((u) => `${u.kasPersen}%`))].join(", ") || `${data.kas.persenSaya}%`,
        // The week's cuts come off its bar, so the bars add up to the month.
        minggu: [1, 2, 3, 4, 5].map((w) => {
            const us = unit.filter((u) => mingguKe(u.tanggal) === w);
            const cut = potong.filter((c) => mingguKe(c.tanggal) === w).reduce((a, c) => a + c.jumlah, 0);
            return { n: us.length, rp: Math.max(0, us.reduce((a, u) => a + u.bersih, 0) - cut) };
        }),
    };
}
