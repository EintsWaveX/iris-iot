/**
 * The SeeLabs gate's own rules (DECISIONS 54): its settings and when a turn ends by itself. One Asisten at a
 * time uses SeeLabs through the lab PC; the gate is server/gerbang, the turns api/_lib/seelabs-giliran.ts.
 */
import { SESSION_TTL_SEC } from "./sesi-umur.js";

export interface SetGerbang {
    nyala: boolean;
    /** Minutes without a key or a click until the turn ends. */
    diamMenit: number;
    /** The warning comes this many minutes before that. */
    ingatMenit: number;
    /** Seconds after the last SeeLabs tab closed. */
    tutupDetik: number;
    /** Minutes without any sign of life: a closed laptop, a phone that froze the tab. */
    hilangMenit: number;
}

export type CaraSelesai = "selesai" | "diam" | "tutup" | "hilang" | "lama" | "dilepas" | "keluar" | "mati";

/** [least, most, default] */
export const BATAS_GERBANG = {
    diamMenit: [5, 120, 15],
    ingatMenit: [1, 10, 2],
    tutupDetik: [15, 600, 60],
    hilangMenit: [2, 30, 5],
} as const;
export type AngkaGerbang = keyof typeof BATAS_GERBANG;
const ANGKA_GERBANG = Object.keys(BATAS_GERBANG) as AngkaGerbang[];

const dalamBatas = (k: AngkaGerbang, v: unknown): v is number =>
    Number.isInteger(v) && (v as number) >= BATAS_GERBANG[k][0] && (v as number) <= BATAS_GERBANG[k][1];

/** The stored settings; whatever is missing or broken takes its default, and "on" is only a real true. */
export function uraiSetGerbang(v: unknown): SetGerbang {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    const angka = (k: AngkaGerbang) => (dalamBatas(k, o[k]) ? o[k] : BATAS_GERBANG[k][2]);
    return {
        nyala: o.nyala === true,
        diamMenit: angka("diamMenit"),
        ingatMenit: angka("ingatMenit"),
        tutupDetik: angka("tutupDetik"),
        hilangMenit: angka("hilangMenit"),
    };
}

export const BAWAAN_GERBANG: SetGerbang = uraiSetGerbang(null);

/** Settings typed by a person: all of them right, or null. */
export function setGerbangSah(v: unknown): SetGerbang | null {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    if (typeof o.nyala !== "boolean" || !ANGKA_GERBANG.every((k) => dalamBatas(k, o[k]))) return null;
    const s = uraiSetGerbang(o);
    return s.ingatMenit < s.diamMenit ? s : null;
}

/** The latest a turn can last: as long as the IRIS sign-in it was taken with. */
export const paksaBerakhir = (mulai: Date) => mulai.getTime() + SESSION_TTL_SEC * 1000;

/** When a turn left alone ends, and why. */
export function berakhir(
    g: { mulai: Date; aktif: Date; denyut: Date; tutup: Date | null },
    s: SetGerbang,
): { pada: Date; cara: CaraSelesai } {
    const calon: [number, CaraSelesai][] = [
        [g.aktif.getTime() + s.diamMenit * 60_000, "diam"],
        [g.denyut.getTime() + s.hilangMenit * 60_000, "hilang"],
        [paksaBerakhir(g.mulai), "lama"],
    ];
    if (g.tutup) calon.push([g.tutup.getTime() + s.tutupDetik * 1000, "tutup"]);
    const [pada, cara] = calon.reduce((a, b) => (b[0] < a[0] ? b : a));
    return { pada: new Date(pada), cara };
}
