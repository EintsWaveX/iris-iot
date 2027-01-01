/** The Serial workspace's rules (page 05, docs/design/v2/SERIAL.md): what a line shows, what counts as quiet, and each module's figures. */
import { GALAT } from "./konsol-room";
import { jamMs, LiveRecords, recordStats, type LiveRecord } from "./live-records";
import { parseSerialLine, type BoardRole } from "./serial-lines";
import type { Reading } from "./telemetry-sim";

const HARI = 86_400_000;
/** How long ago a time of day was, across midnight; a little ahead (another laptop's clock) is now. */
export const sejak = (t: number, now: number) => {
    const d = (((now - t) % HARI) + HARI) % HARI;
    return d > HARI / 2 ? 0 : d;
};

interface Mentah {
    id: number;
    text: string;
    /** Milliseconds since midnight. */
    t: number;
    /** The order it reached this page in (urutTiba): two boards' clocks differ, so their stamps do not tell which came first. */
    n?: number;
    /** Fetched afterwards, so it is as old as its own time says; without this it arrived just now. */
    lama?: boolean;
}
let tibaKe = 0;
export const urutTiba = () => ++tibaKe;

export interface Baris {
    key: string;
    jam: string;
    teks: string;
    src: string;
    galat: boolean;
    t: number;
}

const CAP = /^\[(\d{2}:\d{2}:\d{2}):\d{3}\]\s*/;
const jamDari = (t: number) => new Date(t).toISOString().slice(11, 19);

export function baris(l: Mentah, src: string): Baris {
    const cap = CAP.exec(l.text);
    const teks = cap ? l.text.slice(cap[0].length) : l.text;
    return {
        key: `${src}.${l.id}`,
        jam: cap ? cap[1]! : jamDari(l.t),
        teks,
        src,
        galat: GALAT.test(teks),
        t: l.t,
    };
}

/** Several sources as one log. Lines more than half a day apart are on two sides of midnight. */
export function gabung(sumber: { id: string; lines: Mentah[] }[]): Baris[] {
    const semua = sumber.flatMap((s) => s.lines.map((l) => baris(l, s.id)));
    const max = Math.max(0, ...semua.map((b) => b.t));
    const min = Math.min(HARI, ...semua.map((b) => b.t));
    const urut = (b: Baris) => (max - min > HARI / 2 && b.t < HARI / 2 ? b.t + HARI : b.t);
    return semua.sort((a, b) => urut(a) - urut(b));
}

/** Lines in the last minute; `now` is ms since midnight. */
export const perMenit = (lines: { t: number }[], now: number) => lines.filter((l) => sejak(l.t, now) < 60_000).length;

/** Nothing new for over 20 seconds, after something did arrive. Both in the same unit of ms. */
export const diam = (terakhir: number | null, now: number) => terakhir !== null && now - terakhir > 20_000;

export type Kunci = "led" | "suhu" | "lembap" | "posisi" | "rssi" | "snr" | "jarak" | "rtt" | "oneway" | "hilang";
interface Angka {
    k: Kunci;
    v: number | null;
}

const ISI: Record<number, Kunci[]> = {
    1: ["led", "rtt", "oneway"], // its messages carry no number, so none can be missed
    2: ["suhu", "lembap", "rtt", "oneway", "hilang"],
    3: ["posisi", "oneway", "hilang"],
    4: ["rssi", "snr", "jarak", "oneway", "hilang"],
};

/** Module `modul`'s figures now: the newest complete message, and what was lost among the last 40. */
export function angka(modul: number, records: LiveRecord[]): Angka[] {
    const rows = records.slice(-40);
    const ok = rows.filter((r) => !r.lost);
    const kini = ok.findLast((r) => r.rx !== null || r.rtt !== null) ?? ok.at(-1);
    const nilai = (k: Kunci): number | null => {
        if (!kini) return null;
        if (k === "hilang") return recordStats(rows).lost;
        if (k === "oneway" || k === "rtt" || k === "rssi" || k === "snr") return kini[k];
        return (k === "led" ? (kini.nilai.led ?? kini.nilai.tombol) : kini.nilai[k]) ?? null;
    };
    return (ISI[modul] ?? []).map((k) => ({ k, v: nilai(k) }));
}

/** What the PC Server's own receiver saw (Modules 2 and 3), as lines. */
export const barisPc = (modul: number, nomor: number, rows: Reading[]) =>
    rows
        .filter((r) => r.rx)
        .map((r, i) => {
            const n = r.nilai ?? {};
            const isi =
                modul === 2
                    ? `grup${nomor} #${r.seq}: ${n.suhu ?? "?"} C, ${n.lembap ?? "?"} %`
                    : `iris/grup${nomor}/pot #${r.seq}: ${n.posisi ?? "?"} %`;
            return {
                id: r.id ?? -(r.n ?? i + 1),
                n: r.n,
                lama: r.lama,
                text: `[${r.rx}] ${isi}`,
                t: jamMs(r.rx) ?? i,
            };
        });

/** The PC's rows and the boards' lines as one set of records, paired by message number. Module 1's rows on the PC are the laptop's own lines
 *  again, and example rows leave once a board sends. */
export function catatan(modul: number, tel: { history: Reading[]; live: boolean }, lines: Mentah[]): LiveRecord[] {
    const ev = [...lines].sort((a, b) => (a.n ?? 0) - (b.n ?? 0)).map((l) => parseSerialLine(modul, l.text));
    const ada = ev.some((e) => e && (e.k === "send" || e.k === "recv" || e.k === "echo"));
    const s = new LiveRecords(modul);
    if (!ada || (modul !== 1 && tel.live)) for (const r of tel.history) s.pc(r);
    for (const e of ev) s.board(e);
    return s.list();
}

/** Which board a source is, by what it prints; `standar` until a line tells. */
export function peranDari<T extends BoardRole | null>(
    modul: number,
    lines: { text: string }[],
    standar: T,
): BoardRole | T {
    for (let i = lines.length - 1; i >= 0; i--) {
        const e = parseSerialLine(modul, lines[i]!.text);
        if (e && "role" in e) return e.role;
    }
    return standar;
}

/** Each row's name (what its board prints; else what is left over) and the code it uploads. Two boards that print the same need different code. */
export function peranPapan(standar: BoardRole[], cetak: (BoardRole | null)[]): { role: BoardRole; untuk: BoardRole }[] {
    const [a, b] = standar;
    const role = standar.map((r, i) => cetak[i] ?? (b && cetak[1 - i] === r ? (i ? a! : b) : r));
    const sama = role.length > 1 && role[0] === role[1];
    return role.map((r, i) => ({ role: r, untuk: sama ? standar[i]! : r }));
}
