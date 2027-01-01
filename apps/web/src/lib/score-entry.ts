/**
 * What a keystroke does to a score box, and the counts and filters of the session score table (v2 page 03, mockup
 * docs/design/v2/table-edit.js). Browser safe and pure: the table and the group panel both use it.
 */
import { TINGKAT, l1Tampil } from "./nilai-rubrik";
import type { Lang } from "./kelas";
import type { NilaiAnggota, NilaiKelompok } from "../components/console/types";

const FROM_DIGIT: Record<string, number> = { "0": 0, "4": 45, "6": 65, "8": 80, "9": 90 };

/**
 * A key in a level box. `typed` is what was typed since the box took focus, so "4" then "5" still matches 45.
 * `value` is the new box text, or undefined when the box keeps its value.
 */
export function typeLevel(typed: string, key: string): { value?: string; typed: string; refused: boolean } {
    if (key === "Backspace" || key === "Delete") return { value: "", typed: "", refused: false };
    if (!/^\d$/.test(key)) return { typed, refused: false };
    const more = typed + key;
    const cont = TINGKAT.find((n) => String(n).startsWith(more));
    const pick = cont ?? FROM_DIGIT[key];
    const next = cont !== undefined ? more : key;
    return pick === undefined ? { typed: next, refused: true } : { value: String(pick), typed: next, refused: false };
}

/** A number box's text after input: digits only, at most three; `over` above the maximum. */
export function typeNumber(raw: string, max: number): { value: string; over: boolean } {
    const value = raw.replace(/\D/g, "").slice(0, 3);
    return { value, over: value !== "" && Number(value) > max };
}

const NOTES: Record<Lang, { over: (p: string, max: number) => string; level: (p: string) => string }> = {
    id: {
        over: (p, max) => `${p}: maksimal ${max}.`,
        level: (p) => `${p}: pilih 0, 45, 65, 80 atau 90 (ketik 0, 4, 6, 8 atau 9).`,
    },
    en: {
        over: (p, max) => `${p}: at most ${max}.`,
        level: (p) => `${p}: pick 0, 45, 65, 80 or 90 (type 0, 4, 6, 8 or 9).`,
    },
};

/** Why a box refused or flagged a value. */
export function boxNote(lang: Lang, part: string, problem: "over" | "level", max = 0): string {
    return problem === "over" ? NOTES[lang].over(part, max) : NOTES[lang].level(part);
}

/** Parts still empty for one member (L1 as shown counts as filled; a Tidak Hadir member has none). */
export function emptyParts(a: NilaiAnggota, komponen: string[], l1: number): number {
    if (a.absen) return 0;
    return komponen.filter((c) => (c === "L1" ? l1Tampil(a.skor.L1, false, l1) : a.skor[c]) == null).length;
}

/** A group's empty boxes: what still stops Kirim Nilai. */
export const emptyLeft = (g: NilaiKelompok, komponen: string[]) =>
    g.anggota.reduce((n, a) => n + emptyParts(a, komponen, g.l1), 0);

type MemberKind = "absen" | "lengkap" | "kurang";

export function memberStatus(a: NilaiAnggota, komponen: string[], l1: number): { kind: MemberKind; empty: number } {
    if (a.absen) return { kind: "absen", empty: 0 };
    const empty = emptyParts(a, komponen, l1);
    return { kind: empty ? "kurang" : "lengkap", empty };
}

export type ScoreFilter = {
    q: string;
    status: "semua" | "kurang" | "lengkap";
    group: number | null;
};

/** The groups and members the filter bar leaves; a group with nobody left is dropped. */
export function filterScores(k: NilaiKelompok[], f: ScoreFilter, komponen: string[]): NilaiKelompok[] {
    const q = f.q.trim().toLowerCase();
    return k
        .filter((g) => f.group === null || g.nomor === f.group)
        .map((g) => ({
            ...g,
            anggota: g.anggota.filter(
                (a) =>
                    (!q || a.nama.toLowerCase().includes(q) || a.nim.includes(q)) &&
                    (f.status === "semua" || memberStatus(a, komponen, g.l1).kind === f.status),
            ),
        }))
        .filter((g) => g.anggota.length > 0);
}

/** The status seg's counts; a Tidak Hadir member counts in Semua only. */
export function statusCounts(k: NilaiKelompok[], komponen: string[]) {
    const c = { semua: 0, kurang: 0, lengkap: 0 };
    for (const g of k)
        for (const a of g.anggota) {
            c.semua++;
            const kind = memberStatus(a, komponen, g.l1).kind;
            if (kind !== "absen") c[kind]++;
        }
    return c;
}

/** A group's blank counts: the live roster's when there is one (it moves during a session; the scores response's is
 *  from when the page loaded), else the scores response's. */
export function blankOf(
    k: { blank?: { benar: number; total: number } },
    live: { benar: number; total: number } | undefined,
): { benar: number; total: number } | undefined {
    return live ? { benar: live.benar, total: live.total } : k.blank;
}

/** The groups I may type in: mine, or held by nobody (the server's rule, bolehIsiNilai). */
export const canEditGroup = (pemilik: Record<string, string>, kelompokId: number, meNim: string) =>
    !pemilik[kelompokId] || pemilik[kelompokId] === meNim;
