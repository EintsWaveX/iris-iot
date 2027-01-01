/**
 * The Konsol's side (mockup 04): what needs doing now (Untuk Dikerjakan) and what happened in the class (Riwayat Kelas).
 * Only what no single desk already says becomes a task: people, accounts, and what spans groups. Pure: Console gathers
 * the facts, Todo and Riwayat draw them.
 */
import { dict, localeOf } from "./app";
import type { Lang } from "./kelas";
import { berhenti, type Lens } from "./konsol-room";
import { kelompokLabel } from "./labels";
import { tampil } from "./nomor-tampil";

/** The four parts of a group's page. */
export type Part = Exclude<Lens, "semua">;

export type Aksi =
    | { k: "umumkan"; blank: string }
    | { k: "hadir"; nim: string; nama: string }
    | { k: "buka"; g: number; part: Part; soal?: string }
    | { k: "absensi" };

export interface Tugas {
    /** The same trouble keeps its id. */
    id: string;
    /** Whom or what it is about: a ticked task opens again when something new joins, not when it shrinks. */
    isi: string[];
    mine: boolean;
    warn: boolean;
    title: string;
    why: string;
    /** A wrong answer, set in mono after the reason. */
    kode?: string;
    aksi: Aksi;
}

export interface TugasFacts {
    desks: {
        id: number;
        nomor: number;
        mine: boolean;
        aktif: boolean;
        /** The assistant's code; null when nobody holds the group. */
        owner: string | null;
        ownerAbsent: boolean;
        butuhAkun: boolean;
        members: { nim: string; nama: string; hadir: boolean }[];
        /** Blanks checked wrong and not right yet. */
        wrong: { soal: string; label: string; isi: string }[];
    }[];
    /** Assistants offering to help in this slot. */
    tawaran: { kode: string; nama: string }[];
    meKode: string;
    /** Minutes since the session started. */
    menit: number;
    /** Half of the students are in (roomOf): before that an empty seat is normal. */
    halfIn: boolean;
    /** I may announce to this class. */
    umumkan: boolean;
}

/** Blank tasks at once: past three, one announcement each stops being help. */
const BLANK_MAKS = 3;
export const NANTI_MENIT = 10;

const T = dict({
    id: {
        blank: (b: string, g: string) => `Blank ${b} salah di Kelompok ${g}`,
        entered: "Yang masuk",
        out: (n: string, g: string) => `${n} (${g}) belum masuk`,
        since: (m: number) => `Sudah ${m} menit sejak mulai.`,
        held: (g: string, k: string) => `${g} dipegang ${k}.`,
        nobody: "Belum ada yang memegangnya.",
        account: (g: string) => `${g} butuh akun SeeLabs pinjaman`,
        used: (k: string, g: string) => `Akun ${k} sudah dipakai ${g}.`,
        full: (k: string) => `Akun ${k} sudah dipakai dua sesi hari ini.`,
        alone: (g: string) => `${g} belum ada asisten`,
        absent: (k: string) => `${k} belum hadir`,
        offers: (n: string) => `${n} menawarkan diri.`,
        start: "Sesi dimulai",
        firstRight: "blank benar pertama di kelas",
        wrong: (n: number, b: string) => `salah ${n} kali di ${b}:`,
        done: (n: number) => `${n} dari ${n} blank benar`,
        firstData: "papan mengirim data pertama di kelas",
        sends: "papan mulai mengirim",
        stopped: "papan berhenti mengirim",
        in: (n: string, a: number, b: number) => `${n} masuk; ${a} dari ${b} praktikan sudah masuk`,
    },
    en: {
        blank: (b: string, g: string) => `Blank ${b} is wrong in Groups ${g}`,
        entered: "They entered",
        out: (n: string, g: string) => `${n} (${g}) not signed in`,
        since: (m: number) => `${m} minutes since the start.`,
        held: (g: string, k: string) => `${g} is held by ${k}.`,
        nobody: "Nobody holds it yet.",
        account: (g: string) => `${g} needs a borrowed SeeLabs account`,
        used: (k: string, g: string) => `${k}'s account is already used by ${g}.`,
        full: (k: string) => `${k}'s account already carries two sessions today.`,
        alone: (g: string) => `${g} has no assistant`,
        absent: (k: string) => `${k} isn't here yet`,
        offers: (n: string) => `${n} offers to help.`,
        start: "Session started",
        firstRight: "first blank right in the class",
        wrong: (n: number, b: string) => `wrong ${n} times on ${b}:`,
        done: (n: number) => `${n} of ${n} blanks right`,
        firstData: "the class's first board data",
        sends: "board started sending",
        stopped: "board stopped sending",
        in: (n: string, a: number, b: number) => `${n} signed in; ${a} of ${b} students are in`,
    },
});

const dan = (xs: string[], lang: Lang) => new Intl.ListFormat(localeOf(lang), { type: "conjunction" }).format(xs);
export const depan = (nama: string) => nama.split(" ")[0];
/** The value that occurs most; the first one on a tie. */
function terbanyak(xs: string[]): string | undefined {
    const n = new Map<string, number>();
    for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
    return [...n].reduce<[string, number] | null>((a, b) => (a && a[1] >= b[1] ? a : b), null)?.[0];
}

/** The open work, mine first, and in each part what is urgent first. */
export function tugasDari(f: TugasFacts, lang: Lang): Tugas[] {
    const t = T[lang];
    const desks = f.desks.filter((d) => d.aktif && d.members.length > 0).sort((a, b) => a.nomor - b.nomor);
    const out: Tugas[] = [];

    const blanks = new Map<string, { label: string; at: typeof desks; isi: string[] }>();
    for (const d of desks)
        for (const w of d.wrong) {
            const b = blanks.get(w.soal) ?? { label: w.label, at: [], isi: [] };
            b.at.push(d);
            if (w.isi.trim()) b.isi.push(w.isi.trim());
            blanks.set(w.soal, b);
        }
    const luas = [...blanks].filter(([, b]) => b.at.length >= 2).sort((a, b) => b[1].at.length - a[1].at.length);
    for (const [soal, b] of luas.slice(0, BLANK_MAKS)) {
        const kode = terbanyak(b.isi);
        out.push({
            id: `blank:${soal}`,
            isi: b.at.map((d) => String(d.nomor)),
            mine: b.at.some((d) => d.mine),
            warn: true,
            title: t.blank(
                b.label,
                dan(
                    b.at.map((d) => String(tampil(d.nomor))),
                    lang,
                ),
            ),
            why: kode ? t.entered : "",
            kode,
            aksi: f.umumkan
                ? { k: "umumkan", blank: b.label }
                : { k: "buka", g: (b.at.find((d) => d.mine) ?? b.at[0]).id, part: "blank", soal },
        });
    }

    const pertama = desks.find((d) => d.mine);
    for (const d of desks) {
        const nama = kelompokLabel(d.nomor, lang);
        const belum = f.halfIn ? d.members.filter((m) => !m.hadir) : [];
        if (belum.length)
            out.push({
                id: `masuk:${d.id}`,
                isi: belum.map((m) => m.nim),
                mine: d.mine,
                warn: false,
                title: t.out(
                    dan(
                        belum.map((m) => depan(m.nama)),
                        lang,
                    ),
                    nama,
                ),
                why: d.mine ? t.since(f.menit) : d.owner ? t.held(nama, d.owner) : t.nobody,
                aksi:
                    belum.length === 1
                        ? { k: "hadir", nim: belum[0].nim, nama: belum[0].nama }
                        : { k: "buka", g: d.id, part: "anggota" },
            });
        if (d.mine && d.butuhAkun)
            out.push({
                id: `akun:${d.id}`,
                isi: [],
                mine: true,
                warn: false,
                title: t.account(nama),
                why: d === pertama ? t.full(f.meKode) : t.used(f.meKode, kelompokLabel(pertama!.nomor, lang)),
                aksi: { k: "buka", g: d.id, part: "nilai" },
            });
        if (!d.owner || d.ownerAbsent) {
            const tawar = f.tawaran.length
                ? t.offers(
                      dan(
                          f.tawaran.map((x) => `${x.nama} (${x.kode})`),
                          lang,
                      ),
                  )
                : "";
            out.push({
                id: `asisten:${d.id}`,
                isi: [d.owner ?? ""],
                mine: false,
                warn: true,
                title: t.alone(nama),
                why: !d.owner
                    ? [t.nobody, tawar].filter(Boolean).join(" ")
                    : tawar
                      ? `${t.absent(d.owner)}; ${tawar}`
                      : `${t.absent(d.owner)}.`,
                aksi: d.owner ? { k: "absensi" } : { k: "buka", g: d.id, part: "blank" },
            });
        }
    }
    return out.sort((a, b) => Number(b.mine) - Number(a.mine) || Number(b.warn) - Number(a.warn));
}

/** What this person ticked and put off, by task id. */
export interface Simpan {
    beres: Record<string, { title: string; pada: number; isi: string[]; lepas?: true }>;
    /** Until when it stays away. */
    nanti: Record<string, { sampai: number; isi: string[] }>;
}

/** Whom it is about was all there when it was ticked: a task that only got smaller is not new work. */
const tercakup = (t: Tugas, isi: string[]) => t.isi.every((x) => isi.includes(x));

/** Ticked tasks that have settled let go of their id, so the same trouble later is new work. Only for a list that is fully read. */
export function lepas(list: Tugas[], s: Simpan): Simpan {
    const selesai = Object.entries(s.beres).filter(([id, b]) => !b.lepas && !list.some((t) => t.id === id));
    if (!selesai.length) return s;
    return {
        ...s,
        beres: {
            ...s.beres,
            ...Object.fromEntries(selesai.map(([id, b]) => [id, { ...b, lepas: true as const }])),
        },
    };
}

export function susun(list: Tugas[], s: Simpan, now: number) {
    const sisa = list.filter((t) => {
        const b = s.beres[t.id];
        return !b || b.lepas || !tercakup(t, b.isi);
    });
    const nanti = (t: Tugas) => {
        const n = s.nanti[t.id];
        return !!n && n.sampai > now && tercakup(t, n.isi);
    };
    return {
        buka: sisa.filter((t) => !nanti(t)),
        nanti: sisa.filter(nanti).map((t) => ({ ...t, sampai: s.nanti[t.id].sampai })),
        beres: Object.entries(s.beres)
            .map(([id, b]) => ({ id, ...b }))
            .sort((a, b) => b.pada - a.pada),
    };
}

export interface Catat {
    /** ISO. */
    t: string;
    tone: "" | "ok" | "warn";
    tag: "sesi" | "blank" | "selesai" | "data" | "umumkan" | "masuk";
    /** The group's number, and the part of its page that shows it. */
    g: number | null;
    text: string;
    kode?: string;
    part?: Part;
    soal?: string;
}

export interface RiwayatFacts {
    mulai: string | null;
    pengumuman: { pada: string; teks: string } | null;
    groups: {
        nomor: number;
        id: number;
        /** Blanks in this module. */
        total: number;
        cells: {
            soal: string;
            label: string;
            benar: boolean;
            isi: string;
            salah: number;
            pada: string | null;
        }[];
        members: { nama: string; masukPada: string | null }[];
        data: { pertama: string | null; terakhir: string | null } | null;
    }[];
    /** Now, on the server's clock. */
    now: number;
}

/** The class's story from what the Konsol already knows, newest first. */
export function riwayatDari(f: RiwayatFacts, lang: Lang): Catat[] {
    const t = T[lang];
    const out: Catat[] = [];
    const awal = (xs: { t: string; g: number; soal?: string }[]) => xs.sort((a, b) => a.t.localeCompare(b.t))[0];
    if (f.mulai) out.push({ t: f.mulai, tone: "", tag: "sesi", g: null, text: t.start });
    if (f.pengumuman) out.push({ t: f.pengumuman.pada, tone: "", tag: "umumkan", g: null, text: f.pengumuman.teks });

    const benar = awal(
        f.groups.flatMap((g) =>
            g.cells.filter((c) => c.benar && c.pada).map((c) => ({ t: c.pada!, g: g.nomor, soal: c.soal })),
        ),
    );
    if (benar) out.push({ ...benar, tone: "", tag: "blank", text: t.firstRight, part: "blank" });
    const kirim = awal(f.groups.flatMap((g) => (g.data?.pertama ? [{ t: g.data.pertama, g: g.nomor }] : [])));

    for (const g of f.groups) {
        for (const c of g.cells)
            if (!c.benar && c.salah >= 2 && c.pada)
                out.push({
                    t: c.pada,
                    tone: "warn",
                    tag: "blank",
                    g: g.nomor,
                    text: t.wrong(c.salah, c.label),
                    kode: c.isi.trim() || undefined,
                    part: "blank",
                    soal: c.soal,
                });
        const b = g.cells.filter((c) => c.benar);
        const akhir = b
            .map((c) => c.pada ?? "")
            .sort()
            .at(-1);
        if (g.total > 0 && b.length >= g.total && akhir)
            out.push({
                t: akhir,
                tone: "ok",
                tag: "selesai",
                g: g.nomor,
                text: t.done(g.total),
                part: "nilai",
            });
        if (g.data?.pertama)
            out.push({
                t: g.data.pertama,
                tone: "",
                tag: "data",
                g: g.nomor,
                text: kirim.g === g.nomor ? t.firstData : t.sends,
                part: "data",
            });
        if (berhenti(g.data?.terakhir, f.now))
            out.push({
                t: g.data!.terakhir!,
                tone: "warn",
                tag: "data",
                g: g.nomor,
                text: t.stopped,
                part: "data",
            });
    }

    const semua = f.groups.flatMap((g) => g.members.map((m) => ({ ...m, g: g.nomor })));
    semua
        .filter((m) => m.masukPada)
        .sort((a, b) => a.masukPada!.localeCompare(b.masukPada!))
        .forEach((m, i) =>
            out.push({
                t: m.masukPada!,
                tone: "",
                tag: "masuk",
                g: m.g,
                text: t.in(depan(m.nama), i + 1, semua.length),
                part: "anggota",
            }),
        );
    return out.sort((a, b) => b.t.localeCompare(a.t));
}
