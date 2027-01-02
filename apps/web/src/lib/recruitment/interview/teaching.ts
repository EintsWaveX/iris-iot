/**
 * Mengajar (Tes Teaching), pure and browser safe: what its form has beyond an interview's, the code variants of a session,
 * and what a sheet still owes. Its own notes live in the shared sheet's `answers` under keys that no question can have:
 * `_s:<row>` a score, `_t:<question>` asked, `_j:<group>` the answers of a group, `_n:<id>` a note with its time,
 * `_info`, and `_jeda` the pauses of the clock.
 */
import { isObj, wholeIn } from "../../guards.js";
import {
    bi,
    checkTemplate,
    daftarBi,
    str,
    type Bi,
    type IvGroup,
    type IvOnly,
    type IvParam,
    type IvTemplate,
    type Verdict,
} from "./interview.js";

type Nama = Pick<IvGroup, "key" | "label">;

/** One line of a module: a piece of code, a sentence, or a question to ask */
export type IsiModul = { kode: string } | { teks: Bi } | { tanya: Bi };

export interface Peran extends Nama {
    /** How many a session wants */
    n: number;
}

export interface Ajar {
    /** The groups the rows stand under */
    rubrik: Nama[];
    /** Whether a sheet needs a score on every row */
    wajibNilai: boolean;
    /** What Lolos, Ragu-ragu and Cut are called */
    hasil: [Bi, Bi, Bi];
    /** The plan of the turn */
    rencana: { label: Bi; menit: number }[];
    /** Everybody is there this many minutes before the session */
    datang: number;
    /** The letters of the code variants */
    varian: string;
    /** Dealt at random; otherwise in order */
    acak: boolean;
    /** Reasons that turn an Izin into Susulan */
    alasan: Nama[];
    bukti: boolean;
    /** Jobs of a session besides examining. `pj_luar` holds the QR screen, `pj_dalam` may stand in for an examiner. */
    peran: Peran[];
    modul: { key: string; judul: Bi; isi: IsiModul[] }[];
    aturan: Bi[];
    /** Above the questions of the second part */
    catatanKedua: Bi;
    /** What to remind the CaAs of at the end */
    pesan: Bi;
}

export interface VarianSetting {
    isi: Record<string, string>;
}
export const VARIAN_MAX = 600;

const KEY = /^[a-z][a-z0-9_]{0,23}$/;
/** Jobs that are something else already */
const BUKAN_PERAN = ["penguji", "pengawas", "siaga"];

function bernama<T>(v: unknown, banyak: number, max: number, lain: (r: Record<string, unknown>) => T | null) {
    if (!Array.isArray(v) || v.length > banyak) return null;
    const out: (Nama & T)[] = [];
    for (const r of v) {
        if (!isObj(r) || typeof r.key !== "string" || !KEY.test(r.key)) return null;
        const label = bi(r.label, max);
        const x = lain(r);
        if (!label || !x || out.some((o) => o.key === r.key)) return null;
        out.push({ key: r.key, label, ...x });
    }
    return out;
}

/** A sentence that may be left out: empty in both languages. */
const biKosong = (v: unknown, max: number): Bi | null =>
    isObj(v) && v.id === "" && v.en === "" ? { id: "", en: "" } : bi(v, max);

function cekModul(v: unknown): Ajar["modul"] | null {
    if (!Array.isArray(v) || v.length > 12) return null;
    const out: Ajar["modul"] = [];
    for (const m of v) {
        if (!isObj(m) || typeof m.key !== "string" || !KEY.test(m.key)) return null;
        const judul = bi(m.judul, 160);
        if (!judul || !Array.isArray(m.isi) || m.isi.length > 40 || out.some((o) => o.key === m.key)) return null;
        const isi: IsiModul[] = [];
        for (const x of m.isi) {
            if (!isObj(x)) return null;
            if (typeof x.kode === "string") {
                if (!x.kode.trim() || x.kode.length > 4000) return null;
                isi.push({ kode: x.kode });
                continue;
            }
            const teks = bi(x.teks, 1000);
            const tanya = bi(x.tanya, 1000);
            if (tanya) isi.push({ tanya });
            else if (teks) isi.push({ teks });
            else return null;
        }
        out.push({ key: m.key, judul, isi });
    }
    return out;
}

function cekAjar(v: unknown, params: readonly IvParam[]): Ajar | null {
    if (!isObj(v)) return null;
    const rubrik = bernama(v.rubrik, 8, 80, () => ({}));
    const hasil = daftarBi(v.hasil, 3, 40);
    const datang = wholeIn(v.datang, 0, 240);
    const varian = str(v.varian, 26);
    const alasan = bernama(v.alasan, 12, 60, () => ({}));
    const peran = bernama(v.peran, 8, 40, (r) => {
        const n = wholeIn(r.n, 0, 10);
        return n === null || BUKAN_PERAN.includes(String(r.key)) ? null : { n };
    });
    const rencana: Ajar["rencana"] = [];
    for (const r of Array.isArray(v.rencana) ? v.rencana : []) {
        const label = isObj(r) ? bi(r.label, 80) : null;
        const menit = isObj(r) ? wholeIn(r.menit, 1, 600) : null;
        if (!label || menit === null) return null;
        rencana.push({ label, menit });
    }
    const modul = cekModul(v.modul);
    const aturan = daftarBi(v.aturan, 40, 600);
    const catatanKedua = biKosong(v.catatanKedua, 400);
    const pesan = biKosong(v.pesan, 400);
    if (!rubrik || !params.every((p) => rubrik.some((g) => g.key === p.g))) return null;
    if (hasil?.length !== 3 || rencana.length > 8 || datang === null || !alasan || !peran) return null;
    if (!varian || !/^[A-Z]+$/.test(varian) || new Set(varian).size !== varian.length) return null;
    if (!modul || !aturan || !catatanKedua || !pesan) return null;
    return {
        rubrik,
        wajibNilai: v.wajibNilai === true,
        hasil: hasil as Ajar["hasil"],
        rencana,
        datang,
        varian,
        acak: v.acak !== false,
        alasan,
        bukti: v.bukti !== false,
        peran,
        modul,
        aturan,
        catatanKedua,
        pesan,
    };
}

/** The cleaned template of Mengajar, or null: also for one saved before v2, which had another shape. */
export function cekMengajar(v: unknown): IvTemplate | null {
    const t = checkTemplate(v);
    const ajar = t?.mode === "booth" && isObj(v) ? cekAjar(v.ajar, t.params) : null;
    if (!t || !ajar) return null;
    const n = (key: string) => ajar.peran.find((p) => p.key === key)?.n ?? 0;
    return { ...t, pjOut: n("pj_luar"), pjIn: n("pj_dalam"), ajar };
}

export function cekVarian(v: unknown): VarianSetting | null {
    if (!isObj(v) || !isObj(v.isi)) return null;
    const isi: Record<string, string> = {};
    for (const [huruf, teks] of Object.entries(v.isi)) {
        if (!/^[A-Z]$/.test(huruf) || typeof teks !== "string" || teks.length > VARIAN_MAX) return null;
        if (teks.trim()) isi[huruf] = teks.trim();
    }
    return { isi };
}

/* ------------------------------------------------------------ the variants of one session */

interface Kursi {
    id: number;
    varian: string | null;
}

/** Everybody whose letter somebody else in the session has too. */
export function hurufGanda(rows: readonly Kursi[]): Set<number> {
    return new Set(
        rows.filter((r) => r.varian && rows.some((x) => x.id !== r.id && x.varian === r.varian)).map((r) => r.id),
    );
}

/**
 * New letters for whoever has none, has one that is gone, or has one a CaAs before them has. No letter comes back
 * before all are dealt; with more CaAs than letters a double is unavoidable, and one that is there already stays.
 */
export function bagiVarian(rows: readonly Kursi[], huruf: string, acak: boolean): Map<number, string> {
    const pakai = new Map([...huruf].map((h) => [h, 0]));
    const paling = () => Math.min(...pakai.values());
    const batas = Math.ceil(rows.length / huruf.length);
    const perlu: number[] = [];
    for (const r of rows) {
        const n = r.varian ? pakai.get(r.varian) : undefined;
        if (r.varian && n !== undefined && n < batas) pakai.set(r.varian, n + 1);
        else perlu.push(r.id);
    }
    return new Map(
        perlu.map((id) => {
            const bebas = [...pakai].filter(([, n]) => n === paling()).map(([h]) => h);
            const h = bebas[acak ? Math.floor(Math.random() * bebas.length) : 0];
            pakai.set(h, pakai.get(h)! + 1);
            return [id, h];
        }),
    );
}

/* ------------------------------------------------------------ the sheet */

type Kondisi = { fm: boolean; a24: boolean | null; te: boolean | null };
/** Whether something for `only` is for this CaAs; when the form did not say, it is. */
export const berlaku = (only: IvOnly | null | undefined, k: Kondisi): boolean =>
    !only || only === "lab" || k[only] !== false;

interface KelompokKurang {
    key: string;
    ditanya: number;
    perlu: number;
    /** The numbers still open, where all of them are owed */
    nomor: number[];
}

/** The groups of Tahap Kedua that a sheet has asked too little of. */
export function keduaKurang(
    t: Pick<IvTemplate, "groups" | "questions">,
    answers: Readonly<Record<string, string>>,
    k: Kondisi,
): KelompokKurang[] {
    return t.groups.flatMap((g) => {
        if (!berlaku(g.only, k) || g.aturan === undefined) return [];
        const soal = t.questions.filter((q) => q.g === g.key).map((q, i) => ({ q, no: i + 1 }));
        const sudah = (q: { id: string }) => !!answers[`_t:${q.id}`];
        // Bisa dilewati is only for some CaAs: which ones, the examiner knows.
        const wajib = soal.filter(({ q }) => q.prio !== "lewat" && berlaku(q.only, k));
        const ditanya = soal.filter(({ q }) => sudah(q)).length;
        if (typeof g.aturan === "string") {
            const nomor = wajib.filter(({ q }) => !sudah(q)).map((x) => x.no);
            return nomor.length ? [{ key: g.key, ditanya, perlu: wajib.length, nomor }] : [];
        }
        const perlu = Math.min(g.aturan, wajib.length);
        return ditanya < perlu ? [{ key: g.key, ditanya, perlu, nomor: [] }] : [];
    });
}

export function skorDari(
    answers: Readonly<Record<string, string>>,
    params: readonly IvParam[],
): Record<string, number> {
    const out: Record<string, number> = {};
    for (const p of params) {
        const n = Number(answers[`_s:${p.key}`] || NaN);
        if (Number.isInteger(n) && n >= p.min && n <= p.max) out[p.key] = n;
    }
    return out;
}

export interface CatatanAjar {
    id: string;
    /** Minutes and seconds into the turn */
    t: string;
    text: string;
}
/** The notes of a turn in order. Kept as `_n:<id>`; one that is taken away is an empty answer. */
export function catatanAjar(answers: Readonly<Record<string, string>>): CatatanAjar[] {
    return Object.entries(answers)
        .flatMap(([id, v]) => {
            if (!id.startsWith("_n:") || !v) return [];
            try {
                const o = JSON.parse(v);
                return typeof o?.t === "string" && typeof o.text === "string"
                    ? [{ id, t: o.t as string, text: o.text as string }]
                    : [];
            } catch {
                return [];
            }
        })
        .sort((a, b) => parseInt(a.t) - parseInt(b.t) || a.t.localeCompare(b.t) || a.id.localeCompare(b.id));
}

/** What a sent sheet says, for the recap and the Cutting. */
export interface RingkasAjar {
    kesimpulan: string;
    tambahan: string;
    info: string;
    baris: { label: Bi; skor: number | null; teks: string }[];
    catatan: CatatanAjar[];
}
export function ringkasAjar(
    params: readonly IvParam[],
    s: {
        answers: Readonly<Record<string, string>>;
        concl: Readonly<Record<string, string>>;
        other: string;
        ba: string;
    },
): RingkasAjar {
    const skor = skorDari(s.answers, params);
    return {
        kesimpulan: s.other.trim(),
        tambahan: s.ba.trim(),
        info: (s.answers._info ?? "").trim(),
        baris: params.map((p) => ({
            label: p.label,
            skor: skor[p.key] ?? null,
            teks: (s.concl[p.key] ?? "").trim(),
        })),
        catatan: catatanAjar(s.answers),
    };
}

export interface RekapRow {
    id: number;
    nim: string;
    nama: string;
    kode: string | null;
    room: string | null;
    startsAt: string | null;
    penguji: string[];
    /** These two and `lembar` only once the sheet is sent */
    verdict: Verdict | null;
    dikirim: { at: string; by: string } | null;
    lembar: RingkasAjar | null;
    case: {
        kind: string;
        status: "susulan" | "gugur" | null;
        minutes?: number;
        why?: string;
    } | null;
    /** Rows with a score, of how many */
    diisi: number;
    dari: number;
}
/** GET mg-rekap (Ketua, Akademik, Admin): Mengajar's results before and after they go to the Cutting. */
export interface RekapResponse {
    ok: true;
    /** What Lolos, Ragu-ragu and Cut are called, and the reasons of an Izin */
    hasil: Ajar["hasil"];
    alasan: Ajar["alasan"];
    terkirim: { at: string; by: string } | null;
    /** The Cutting of Mengajar is locked: the recap stays there */
    terkunci: boolean;
    /** Practice: the recap goes to the Cutting also with sheets missing */
    latihan?: true;
    /** Who is at Mengajar without a session or a sheet, by name */
    tanpaSesi: string[];
    rows: RekapRow[];
}

/* ------------------------------------------------------------ the clock both examiners see */

/** `<milliseconds paused before>|<when the pause that is on began>` */
function bacaJeda(jeda: string | undefined): { lalu: number; sejak: number | null } {
    const m = /^(\d{1,12})\|(\d{0,15})$/.exec(jeda ?? "");
    return { lalu: m ? Number(m[1]) : 0, sejak: m?.[2] ? Number(m[2]) : null };
}

export function jamAjar(
    mulai: string | null,
    jeda: string | undefined,
    kini: number,
): { lewat: number; jalan: boolean } {
    if (!mulai) return { lewat: 0, jalan: false };
    const { lalu, sejak } = bacaJeda(jeda);
    return {
        lewat: Math.max(0, (sejak ?? kini) - Date.parse(mulai) - lalu),
        jalan: sejak === null,
    };
}

/** The mark after pressing Jeda or Lanjut. */
export function jedaKe(jeda: string | undefined, kini: number): string {
    const { lalu, sejak } = bacaJeda(jeda);
    return sejak === null ? `${lalu}|${kini}` : `${lalu + Math.max(0, kini - sejak)}|`;
}
