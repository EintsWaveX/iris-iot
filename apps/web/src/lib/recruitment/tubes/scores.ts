/**
 * The score of Tubes, pure and browser safe, from the committee's workbook "Penilaian Tubes IRIS": two examiners each score a
 * group alone; the mean per criterion comes first, then a total per member = Pemahaman, Pengerjaan and Sistem IoT by weight,
 * with the Bonus on top. Whoever was not there has Pemahaman 0. A gap between examiners is settled before the recap goes on.
 */
import { isObj, wholeIn } from "../../guards.js";
import { bi, IV_PRIOS, type Bi, type IvPrio } from "../interview/interview.js";

export interface TanyaTb {
    id: string;
    prio: IvPrio;
    text: Bi;
    /** What a good answer has in it */
    cari: Bi;
}
/** Questions about one group's own topic: only its examiners and the committee read them */
export const TANYA_GRUP_MAX = 20;

export interface AturTubes {
    /** Percent: p Pemahaman, k Pengerjaan, s Sistem IoT (100 together) and b the Bonus on top */
    bobot: { p: number; k: number; s: number; b: number };
    tingkat: number[];
    tingkatBonus: number[];
    /** One text per level */
    rubrik: { pemahaman: Bi[]; pengerjaan: Bi[]; bonus: Bi[] };
    /** What the group is scored on; Sistem IoT is their mean */
    kriteria: { key: string; label: Bi; ciri: Bi[] }[];
    /** a for the group, b for each member */
    bank: { a: TanyaTb[]; b: TanyaTb[] };
    /** How many to ask of each part */
    ambil: { a: number; b: number; c: number };
    /** Two scores further apart than this have to be settled */
    selisih: number;
    /** Examiners a group needs */
    penguji: number;
    minutes: number;
    /** The minute a turn is stopped */
    henti: number;
    /** Minutes between two turns of a table */
    jeda: number;
    rencana: { label: Bi; menit: number }[];
}

export type Hadir = "hadir" | "izin" | "alpa";
export const HADIR = ["hadir", "izin", "alpa"] as const;

/** The description of a group's system, one point per line. */
export interface DeskripsiTb {
    deskripsi: string;
    usulan: string[];
    request: string[];
    qna: string[];
}

export const DESKRIPSI_MAX = 4000;
export const BARIS_BANYAK = 20;
export const BARIS_MAX = 400;

/** What one examiner writes about one group; a member stands under their candidate id. */
export interface IsiTb {
    g: Record<string, number>;
    b: number | null;
    m: Record<string, { p?: number; k?: number }>;
    /** Lines of the description that were seen in the demo */
    cek: string[];
    /** Questions that were asked */
    tanya: string[];
    note: string;
}
export const ISI_KOSONG: IsiTb = { g: {}, b: null, m: {}, cek: [], tanya: [], note: "" };

/** A change to a sheet, by key; null or false takes one away. */
export interface TambalTb {
    g?: Record<string, number | null>;
    b?: number | null;
    m?: Record<string, { p?: number | null; k?: number | null }>;
    cek?: Record<string, boolean>;
    tanya?: Record<string, boolean>;
    note?: string;
}

const lapis = <T>(kini: Record<string, T>, ubah: Record<string, T | null> = {}) =>
    Object.fromEntries(Object.entries({ ...kini, ...ubah }).filter((x): x is [string, T] => x[1] !== null));
const centang = (kini: string[], ubah: Record<string, boolean> = {}) => [
    ...kini.filter((x) => ubah[x] !== false),
    ...Object.keys(ubah).filter((x) => ubah[x] && !kini.includes(x)),
];

/** The sheet with a change laid over it. */
export const terap = (isi: IsiTb, t: TambalTb): IsiTb => ({
    g: lapis(isi.g, t.g),
    b: t.b === undefined ? isi.b : t.b,
    m: {
        ...isi.m,
        ...Object.fromEntries(Object.entries(t.m ?? {}).map(([id, m]) => [id, lapis<number>({ ...isi.m[id] }, m)])),
    },
    cek: centang(isi.cek, t.cek),
    tanya: centang(isi.tanya, t.tanya),
    note: t.note ?? isi.note,
});

/** Two changes as one, the later on top. */
export function satukan(a: TambalTb, b: TambalTb): TambalTb {
    const out: TambalTb = { ...a, ...b };
    if (a.g && b.g) out.g = { ...a.g, ...b.g };
    if (a.cek && b.cek) out.cek = { ...a.cek, ...b.cek };
    if (a.tanya && b.tanya) out.tanya = { ...a.tanya, ...b.tanya };
    if (a.m && b.m)
        out.m = {
            ...a.m,
            ...Object.fromEntries(Object.entries(b.m).map(([id, m]) => [id, { ...a.m![id], ...m }])),
        };
    return out;
}

/**
 * The rules with other levels: `baris` is each level and which of the old ones its texts come from. The levels of the
 * scores are shared by Pemahaman, Pengerjaan and every criterion; the Bonus has its own.
 */
export function gantiTingkat(
    a: AturTubes,
    jenis: "tingkat" | "tingkatBonus",
    baris: readonly { nilai: number; dari: number }[],
): AturTubes {
    const urut = [...baris].sort((x, y) => x.nilai - y.nilai);
    const susun = (teks: Bi[]) => urut.map((x) => teks[x.dari]!);
    const { pemahaman, pengerjaan, bonus } = a.rubrik;
    const angka = urut.map((x) => x.nilai);
    if (jenis === "tingkatBonus") return { ...a, tingkatBonus: angka, rubrik: { ...a.rubrik, bonus: susun(bonus) } };
    return {
        ...a,
        tingkat: angka,
        rubrik: { pemahaman: susun(pemahaman), pengerjaan: susun(pengerjaan), bonus },
        kriteria: a.kriteria.map((k) => ({ ...k, ciri: susun(k.ciri) })),
    };
}

const dua = (n: number) => Math.round(n * 100) / 100;
const rata = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** The mean of the group criteria, or null while one has no level. */
export function sistemIot(g: Record<string, number>, a: Pick<AturTubes, "kriteria">): number | null {
    const v = a.kriteria.map((k) => g[k.key]);
    return v.some((x) => x === undefined) ? null : rata(v);
}

export function totalAnggota(
    m: { p: number; k: number; hadir: Hadir },
    sistem: number,
    bonus: number,
    { bobot }: Pick<AturTubes, "bobot">,
): number {
    const p = m.hadir === "hadir" ? m.p : 0;
    return Math.min(100, dua((bobot.p * p + bobot.k * m.k + bobot.s * sistem + bobot.b * bonus) / 100));
}

/** What a sheet still owes before it can be sent, in the order it stands on the page. */
export function kurangTb(
    isi: IsiTb,
    anggota: readonly { id: number; hadir: Hadir | null }[],
    a: Pick<AturTubes, "kriteria">,
): string[] {
    return [
        ...anggota.flatMap(({ id, hadir }) => [
            ...(hadir ? [] : [`hadir:${id}`]),
            ...(isi.m[id]?.p === undefined && (hadir ?? "hadir") === "hadir" ? [`p:${id}`] : []),
            ...(isi.m[id]?.k === undefined ? [`k:${id}`] : []),
        ]),
        ...a.kriteria.filter((k) => isi.g[k.key] === undefined).map((k) => `g:${k.key}`),
        ...(isi.b === null ? ["b"] : []),
    ];
}

/** Every score of a sheet under one name each: `g:<criterion>`, `b`, `p:<member>`, `k:<member>`. */
export const datar = (isi: IsiTb): Record<string, number> =>
    Object.fromEntries([
        ...Object.entries(isi.g).map(([k, v]) => [`g:${k}`, v]),
        ...(isi.b === null ? [] : [["b", isi.b]]),
        ...Object.entries(isi.m).flatMap(([id, m]) =>
            (["p", "k"] as const).flatMap((x) => (m[x] === undefined ? [] : [[`${x}:${id}`, m[x]]])),
        ),
    ]);

/** The examiners' scores as one: the mean of each, or what was agreed; and the ones too far apart. */
export function gabung(
    sheets: Record<string, IsiTb>,
    sepakat: Record<string, number>,
    { selisih }: Pick<AturTubes, "selisih">,
) {
    const semua = Object.entries(sheets).map(([siapa, isi]) => [siapa, datar(isi)] as const);
    const nilai: Record<string, number> = {};
    const beda: { key: string; oleh: Record<string, number> }[] = [];
    for (const key of new Set(semua.flatMap(([, d]) => Object.keys(d)))) {
        const oleh = Object.fromEntries(semua.flatMap(([s, d]) => (key in d ? [[s, d[key]]] : [])));
        const v = Object.values(oleh);
        nilai[key] = sepakat[key] ?? rata(v);
        if (sepakat[key] === undefined && Math.max(...v) - Math.min(...v) > selisih) beda.push({ key, oleh });
    }
    return { nilai, beda };
}

/** When the i-th turn of a table is, counted from 0. */
export function jamGiliran(
    mulai: Date,
    i: number,
    { minutes, jeda }: Pick<AturTubes, "minutes" | "jeda">,
): [Date, Date] {
    const a = mulai.getTime() + i * (minutes + jeda) * 60_000;
    return [new Date(a), new Date(a + minutes * 60_000)];
}

export type MasalahPlot =
    | { jenis: "tanpaMeja"; grup: [number] }
    | { jenis: "kurang"; grup: [number]; n: number }
    | { jenis: "bentrok"; grup: [number, number]; siapa: string };

/** What keeps a plotting from being locked. */
export function masalahPlot(
    groups: readonly { id: number; penguji: string[]; giliran: [Date, Date] | null }[],
    min: number,
): MasalahPlot[] {
    const out: MasalahPlot[] = [];
    groups.forEach((g, i) => {
        const siapa = new Set(g.penguji);
        if (!g.giliran) out.push({ jenis: "tanpaMeja", grup: [g.id] });
        if (siapa.size < min) out.push({ jenis: "kurang", grup: [g.id], n: min - siapa.size });
        for (const h of groups.slice(i + 1)) {
            if (!g.giliran || !h.giliran) continue;
            if (g.giliran[0] >= h.giliran[1] || h.giliran[0] >= g.giliran[1]) continue;
            for (const s of siapa)
                if (h.penguji.includes(s)) out.push({ jenis: "bentrok", siapa: s, grup: [g.id, h.id] });
        }
    });
    return out;
}

/* ------------------------------------------------------------ the check */

const KEY = /^[a-z][a-z0-9_]{0,23}$/;

export const TINGKAT_BANYAK = [2, 8] as const;
export const KRITERIA_MAX = 8;
export const BANK_MAX = 40;
export const RENCANA_MAX = 8;

/** Rising levels between 0 and 100. */
function cekTingkat(v: unknown): number[] | null {
    if (!Array.isArray(v) || v.length < TINGKAT_BANYAK[0] || v.length > TINGKAT_BANYAK[1]) return null;
    const out = v.map((x) => wholeIn(x, 0, 100));
    return out.every((x, i) => x !== null && (i === 0 || x > out[i - 1]!)) ? (out as number[]) : null;
}

function cekCiri(v: unknown, n: number): Bi[] | null {
    if (!Array.isArray(v) || v.length !== n) return null;
    const out = v.map((x) => bi(x, 600));
    return out.every((x) => x !== null) ? (out as Bi[]) : null;
}

/** Trimmed, without empty lines; null when a part is too long. */
export function cekDeskripsi(v: unknown): DeskripsiTb | null {
    if (!isObj(v) || typeof v.deskripsi !== "string") return null;
    const deskripsi = v.deskripsi.trim();
    const [usulan, request, qna] = [v.usulan, v.request, v.qna].map((x) => {
        if (!Array.isArray(x) || x.some((t) => typeof t !== "string")) return null;
        const baris = (x as string[]).map((t) => t.trim()).filter(Boolean);
        return baris.length > BARIS_BANYAK || baris.some((t) => t.length > BARIS_MAX) ? null : baris;
    });
    if (deskripsi.length > DESKRIPSI_MAX || !usulan || !request || !qna) return null;
    return { deskripsi, usulan, request, qna };
}

export function cekTanya(v: unknown, max: number): TanyaTb[] | null {
    if (!Array.isArray(v) || v.length > max) return null;
    const out: TanyaTb[] = [];
    for (const q of v) {
        if (!isObj(q) || typeof q.id !== "string" || !KEY.test(q.id)) return null;
        const text = bi(q.text, 600);
        // The hint may be left out: empty in both languages.
        const kosong = isObj(q.cari) && q.cari.id === "" && q.cari.en === "";
        const cari = kosong ? { id: "", en: "" } : bi(q.cari, 400);
        const prio = IV_PRIOS.find((p) => p === q.prio);
        if (!text || !cari || !prio || out.some((o) => o.id === q.id)) return null;
        out.push({ id: q.id, prio, text, cari });
    }
    return out;
}

export function cekTubesNilai(v: unknown): AturTubes | null {
    if (!isObj(v) || !isObj(v.bobot) || !isObj(v.rubrik) || !isObj(v.bank) || !isObj(v.ambil)) return null;
    const [p, k, s, b] = ["p", "k", "s", "b"].map((x) => wholeIn((v.bobot as Record<string, unknown>)[x], 0, 100));
    if (p === null || k === null || s === null || b === null || p + k + s !== 100) return null;
    const tingkat = cekTingkat(v.tingkat);
    const tingkatBonus = cekTingkat(v.tingkatBonus);
    if (!tingkat || !tingkatBonus) return null;
    const pemahaman = cekCiri(v.rubrik.pemahaman, tingkat.length);
    const pengerjaan = cekCiri(v.rubrik.pengerjaan, tingkat.length);
    const bonus = cekCiri(v.rubrik.bonus, tingkatBonus.length);
    if (!pemahaman || !pengerjaan || !bonus) return null;
    if (!Array.isArray(v.kriteria) || v.kriteria.length < 1 || v.kriteria.length > KRITERIA_MAX) return null;
    const kriteria: AturTubes["kriteria"] = [];
    for (const r of v.kriteria) {
        if (!isObj(r) || typeof r.key !== "string" || !KEY.test(r.key)) return null;
        const label = bi(r.label, 60);
        const ciri = cekCiri(r.ciri, tingkat.length);
        if (!label || !ciri || kriteria.some((o) => o.key === r.key)) return null;
        kriteria.push({ key: r.key, label, ciri });
    }
    const a = cekTanya(v.bank.a, BANK_MAX);
    const bb = cekTanya(v.bank.b, BANK_MAX);
    if (!a || !bb || a.some((x) => bb.some((y) => y.id === x.id))) return null;
    const [na, nb, nc] = ["a", "b", "c"].map((x) => wholeIn((v.ambil as Record<string, unknown>)[x], 0, 20));
    const selisih = wholeIn(v.selisih, 0, 100);
    const penguji = wholeIn(v.penguji, 1, 4);
    const minutes = wholeIn(v.minutes, 5, 240);
    const henti = wholeIn(v.henti, 5, 300);
    const jeda = wholeIn(v.jeda, 0, 120);
    if (na === null || nb === null || nc === null || selisih === null || penguji === null) return null;
    if (minutes === null || henti === null || henti < minutes || jeda === null) return null;
    if (!Array.isArray(v.rencana) || v.rencana.length > RENCANA_MAX) return null;
    const rencana: AturTubes["rencana"] = [];
    for (const r of v.rencana) {
        const label = isObj(r) ? bi(r.label, 80) : null;
        const menit = isObj(r) ? wholeIn(r.menit, 1, 240) : null;
        if (!label || menit === null) return null;
        rencana.push({ label, menit });
    }
    return {
        bobot: { p, k, s, b },
        tingkat,
        tingkatBonus,
        rubrik: { pemahaman, pengerjaan, bonus },
        kriteria,
        bank: { a, b: bb },
        ambil: { a: na, b: nb, c: nc },
        selisih,
        penguji,
        minutes,
        henti,
        jeda,
        rencana,
    };
}
