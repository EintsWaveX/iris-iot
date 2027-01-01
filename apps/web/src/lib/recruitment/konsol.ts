/**
 * What the Master's console decides on its own (phase 3i): the setting behind its quick choices, the activity
 * put together from the room's log and the seats, and which calls for an Asisten are still open. Pure.
 */
import { isObj } from "../guards.js";
import type { PartKey, PartRun, RoomState } from "./exam-types.js";
import { heldRunMs, seatLeft } from "./room.js";
import type { ConsoleSeat, RoomLogLine } from "./room-api.js";

/* ------------------------------------------------------------ the setting */

export interface KonsolSetting {
    /** Extra time offered for one seat, minutes */
    kursiMenit: number[];
    /** Time offered when a part is opened again, minutes */
    ulangMenit: number[];
    /** Steps of the room's time, seconds */
    ruangDetik: number[];
    /** Ready-made messages to a seat; null: the built-in ones, in the reader's language */
    pesan: string[] | null;
    /** Why a seat gets another Live Coding hand; null: the built-in reasons */
    alasan: string[] | null;
}

export const KONSOL_DEFAULT: KonsolSetting = {
    kursiMenit: [1, 3, 5, 10],
    ulangMenit: [1, 2, 5],
    ruangDetik: [10, 30],
    pesan: null,
    alasan: null,
};
/** The most each number may be: what `act()` accepts for it. */
export const KONSOL_MAKS = { kursiMenit: 30, ulangMenit: 30, ruangDetik: 600 } as const;
const KONSOL_PILIHAN_MAKS = 6;
const KONSOL_PESAN_MAKS = 8;

export function checkKonsol(v: unknown): KonsolSetting | null {
    if (!isObj(v)) return null;
    const s = { ...KONSOL_DEFAULT, ...v } as Record<keyof KonsolSetting, unknown>;
    const out = {} as KonsolSetting;
    for (const k of ["kursiMenit", "ulangMenit", "ruangDetik"] as const) {
        const a = s[k];
        if (!Array.isArray(a) || !a.length || a.length > KONSOL_PILIHAN_MAKS) return null;
        if (new Set(a).size !== a.length) return null;
        if (!a.every((n) => Number.isInteger(n) && n >= 1 && n <= KONSOL_MAKS[k])) return null;
        out[k] = (a as number[]).slice().sort((x, y) => x - y);
    }
    for (const k of ["pesan", "alasan"] as const) {
        const a = s[k];
        out[k] = null;
        if (a === null) continue;
        if (!Array.isArray(a) || a.length > KONSOL_PESAN_MAKS) return null;
        const teks = a.map((x) => (typeof x === "string" ? x.trim() : ""));
        if (!teks.length || !teks.every((x) => x && x.length <= (k === "pesan" ? 300 : 100))) return null;
        out[k] = teks;
    }
    return out;
}

/* --------------------------------------------------------------- one seat */

/** The seat is working now: its own time runs, which with extra minutes goes on after the room's. */
export function bekerja(state: RoomState, s: ConsoleSeat, now: number): boolean {
    const run = state.cur ? state.runs[state.cur] : undefined;
    if (!run || run.state !== "running" || s.seatId === null || !s.checkedIn) return false;
    return s.outSince === null && s.done[state.cur!] === undefined && seatLeft(run, s.seatId, now) > 0;
}

/** This violation is the one the seat is out on now. One left open by a page that closed is not. */
export const masihKeluar = (s: ConsoleSeat, k: { at: number; backAt: number | null }): boolean =>
    k.backAt === null && k.at === s.outSince;

/** What a seat's own clock still had when it handed in an ended part. A pause does not count, nor what others got. */
export function sisaKumpul(run: PartRun, seatId: number, kumpul: number, log: readonly RoomLogLine[]): number {
    const urut = [...log].sort((a, b) => a.at - b.at || a.id - b.id);
    const terpakai = run.usedMs - heldRunMs(kumpul, run, urut, run.endedAt ?? kumpul);
    return Math.max(0, run.durMs + (run.extra[String(seatId)] ?? 0) - terpakai);
}

/* ----------------------------------------------------------- the activity */

export interface Baris {
    id: string;
    at: number;
    tone: "" | "ok" | "warn";
    /** An act of the log, or `kejadian`, `peringatan`, `pesan` from a seat */
    jenis: string;
    candidateId: number | null;
    part: PartKey | null;
    /** Who did it, for the acts of a person */
    nama: string;
    data: Record<string, unknown>;
}

/** Everything that happened in the room, newest first. Every line keeps the part it was about. */
export function aktivitas(log: readonly RoomLogLine[], seats: readonly ConsoleSeat[]): Baris[] {
    const dariKursi = new Map(seats.map((s) => [s.seatId, s.candidateId]));
    const out: Baris[] = [];
    for (const l of log) {
        const p = isObj(l.params) ? l.params : {};
        // The release says itself how much time went back.
        if (l.act === "seat-time" && p.held) continue;
        out.push({
            id: `l${l.id}`,
            at: l.at,
            tone: l.act === "panggil" ? "warn" : "",
            jenis: l.act,
            candidateId: Number(p.candidateId) || (dariKursi.get(Number(p.seatId)) ?? null),
            part: (p.part as PartKey) ?? null,
            nama: l.nama,
            data: p,
        });
    }
    for (const s of seats) {
        const isi = { candidateId: s.candidateId, nama: "" };
        // Forgiving one is a line of the log, so it is not told again here.
        for (const k of s.kejadian)
            out.push({
                ...isi,
                id: `k${k.id}`,
                at: k.at,
                tone: "warn",
                jenis: "kejadian",
                part: k.part,
                data: {
                    kinds: k.kinds,
                    ms: k.backAt === null ? null : k.backAt - k.at,
                    masih: masihKeluar(s, k),
                },
            });
        for (const w of s.warnings)
            out.push({
                ...isi,
                id: `w${w.id}`,
                at: w.at,
                tone: w.source === "auto" ? "warn" : "",
                jenis: w.source === "auto" ? "peringatan" : "pesan",
                part: w.part,
                nama: w.by ?? "",
                data: { level: w.level },
            });
    }
    return out.sort((a, b) => b.at - a.at);
}

/** Calls for an Asisten nobody answered: one per CaAs, from their first one, the longest wait first. */
export function panggilanTerbuka(log: readonly RoomLogLine[]): { candidateId: number; at: number }[] {
    const buka = new Map<number, number>();
    for (const l of [...log].sort((a, b) => a.at - b.at || a.id - b.id)) {
        const c = Number(isObj(l.params) && l.params.candidateId);
        if (!c) continue;
        if (l.act === "panggil" && !buka.has(c)) buka.set(c, l.at);
        else if (l.act === "datang") buka.delete(c);
    }
    return [...buka].map(([candidateId, at]) => ({ candidateId, at })).sort((a, b) => a.at - b.at);
}
