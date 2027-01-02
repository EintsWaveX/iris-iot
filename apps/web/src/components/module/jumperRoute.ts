/** Where a jumper wire runs between two boards: pad positions, lanes that do not cross, and the drawn path. */
import { namaPad, type Arah, type Pad } from "../../lib/module/boards";

export interface Jumper {
    /** The pin table's row */
    row: number;
    part: string;
    signal: string;
    /** The pin it is on now, as the table writes it ("" = not plugged in) */
    label: string;
    /** The module's own pin for it, ringed while the wire is held */
    bawaan?: string;
    arah: Arah;
    kind: "pwr" | "gnd" | "sig";
}

export interface Titik {
    x: number;
    y: number;
}

export interface PadPos extends Titik {
    key: string;
    pad: Pad;
    atas: boolean;
}

/* ---------------------------------------------------------------- sizes */
export const P = 32;

export const TEPI = 22;

export const PAD_IN = 22;

export const BOARD_H = 200;

export const PART_H = 64;

export const SIG_W = 64;

/** The room between two wires' lanes */
export const L = 10;

/** How far a corner is cut, so a turn is two 45 degree bends */
const CH = 7;

/** How far above its part an unplugged wire's end waits */
export const PARK = 26;

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const ease = (t: number) => 1 - Math.pow(1 - t, 3);

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** A pad's name in lines short enough to sit level between two pads:
 *  "3V3_EN" -> ["3V3", "EN"], "ADC_VREF" -> ["ADC", "VREF"]. */
export function barisNama(pad: Pad): string[] {
    const s = namaPad(pad);
    if (s.length <= 4) return [s];
    return s.replace(/\)$/, "").split(/[_(]/).filter(Boolean).slice(0, 2);
}

/* -------------------------------------------------------------- routing */

export interface Kawat {
    row: number;
    dari: Titik;
    ke: Titik;
    atas: boolean;
}

export interface Geo {
    laneAtas: (k: number) => number;
    laneKiri: (k: number) => number;
    laneKanan: (k: number) => number;
    laneBawah: (k: number) => number;
}

/** Drops repeated points and the middle of straight runs */
function rapikan(pts: Titik[]): Titik[] {
    const out: Titik[] = [];
    for (const p of pts) {
        const a = out[out.length - 1];
        if (a && Math.abs(a.x - p.x) < 0.5 && Math.abs(a.y - p.y) < 0.5) continue;
        const b = out[out.length - 2];
        if (
            a &&
            b &&
            ((Math.abs(b.x - a.x) < 0.5 && Math.abs(a.x - p.x) < 0.5) ||
                (Math.abs(b.y - a.y) < 0.5 && Math.abs(a.y - p.y) < 0.5))
        )
            out.pop();
        out.push(p);
    }
    return out;
}

/** How badly a set of routes tangles: each crossing counts 1, two wires
 *  running along the same line count 3. */
function kusut(rutes: Titik[][]): number {
    const seg = rutes.map((r) => r.slice(1).map((p, i) => [r[i], p] as const));
    let n = 0;
    for (let i = 0; i < seg.length; i++)
        for (let j = i + 1; j < seg.length; j++)
            for (const [a1, a2] of seg[i])
                for (const [b1, b2] of seg[j]) {
                    const aV = Math.abs(a1.x - a2.x) < 0.5;
                    const bV = Math.abs(b1.x - b2.x) < 0.5;
                    if (aV !== bV) {
                        const [v1, v2, h1, h2] = aV ? [a1, a2, b1, b2] : [b1, b2, a1, a2];
                        const x = v1.x;
                        const y = h1.y;
                        if (
                            x > Math.min(h1.x, h2.x) + 0.5 &&
                            x < Math.max(h1.x, h2.x) - 0.5 &&
                            y > Math.min(v1.y, v2.y) + 0.5 &&
                            y < Math.max(v1.y, v2.y) - 0.5
                        )
                            n += 1;
                    } else if (aV && Math.abs(a1.x - b1.x) < 0.5) {
                        const lo = Math.max(Math.min(a1.y, a2.y), Math.min(b1.y, b2.y));
                        const hi = Math.min(Math.max(a1.y, a2.y), Math.max(b1.y, b2.y));
                        if (hi - lo > 0.5) n += 3;
                    } else if (!aV && Math.abs(a1.y - b1.y) < 0.5) {
                        const lo = Math.max(Math.min(a1.x, a2.x), Math.min(b1.x, b2.x));
                        const hi = Math.min(Math.max(a1.x, a2.x), Math.max(b1.x, b2.x));
                        if (hi - lo > 0.5) n += 3;
                    }
                }
    return n;
}

/** Every wire's route. A bottom header wire drops into its lane below the
 *  board and runs to its part; a top header wire climbs to a lane above,
 *  goes round the nearer side and joins the lanes below. The lanes above
 *  and beside are ordered so those wires never cross each other; the lanes
 *  below are ordered by a short search for the fewest crossings. */
export function rutekan(ws: Kawat[], g: Geo, kiriX: number, kananX: number): Map<number, Titik[]> {
    const atas = ws.filter((w) => w.atas);
    const sisi = new Map<number, "kiri" | "kanan">();
    for (const w of atas) {
        const kiri = w.dari.x - kiriX + Math.abs(w.ke.x - kiriX);
        const kanan = kananX - w.dari.x + Math.abs(kananX - w.ke.x);
        sisi.set(w.row, kiri <= kanan ? "kiri" : "kanan");
    }
    const ki = atas.filter((w) => sisi.get(w.row) === "kiri").sort((a, b) => a.dari.x - b.dari.x);
    const ka = atas.filter((w) => sisi.get(w.row) === "kanan").sort((a, b) => b.dari.x - a.dari.x);
    // The two sides share the lanes above unless their runs overlap.
    const tumpang =
        ki.length > 0 && ka.length > 0 && Math.max(...ki.map((w) => w.dari.x)) > Math.min(...ka.map((w) => w.dari.x));
    const lajurAtas = new Map<number, number>();
    ki.forEach((w, i) => lajurAtas.set(w.row, i));
    ka.forEach((w, i) => lajurAtas.set(w.row, i + (tumpang ? ki.length : 0)));
    const sisiLajur = new Map<number, number>();
    ki.forEach((w, i) => sisiLajur.set(w.row, i));
    ka.forEach((w, i) => sisiLajur.set(w.row, i));

    const rute = (w: Kawat, bawah: number): Titik[] => {
        const yb = g.laneBawah(bawah);
        if (!w.atas) return rapikan([w.dari, { x: w.dari.x, y: yb }, { x: w.ke.x, y: yb }, w.ke]);
        const ya = g.laneAtas(lajurAtas.get(w.row) ?? 0);
        const k = sisiLajur.get(w.row) ?? 0;
        const xs = sisi.get(w.row) === "kiri" ? g.laneKiri(k) : g.laneKanan(k);
        return rapikan([
            w.dari,
            { x: w.dari.x, y: ya },
            { x: xs, y: ya },
            { x: xs, y: yb },
            { x: w.ke.x, y: yb },
            w.ke,
        ]);
    };

    // Start from the side the wire comes down on, then swap lanes while it
    // untangles anything.
    const masuk = (w: Kawat) => (!w.atas ? w.dari.x : sisi.get(w.row) === "kiri" ? -1e4 + w.dari.x : 1e4 - w.dari.x);
    const urut = [...ws].sort((a, b) => masuk(a) - masuk(b) || a.ke.x - b.ke.x);
    const nilai = (o: Kawat[]) => kusut(o.map((w, i) => rute(w, i)));
    let terbaik = nilai(urut);
    for (let putaran = 0; putaran < 12 && terbaik > 0; putaran++) {
        let lebihBaik = false;
        for (let i = 0; i < urut.length; i++)
            for (let j = i + 1; j < urut.length; j++) {
                [urut[i], urut[j]] = [urut[j], urut[i]];
                const v = nilai(urut);
                if (v < terbaik) {
                    terbaik = v;
                    lebihBaik = true;
                } else [urut[i], urut[j]] = [urut[j], urut[i]];
            }
        if (!lebihBaik) break;
    }
    return new Map(urut.map((w, i) => [w.row, rute(w, i)]));
}

/** A route as a path with its corners cut at 45 degrees */
export function jalur(pts: Titik[]): string {
    let d = `M${pts[0].x},${pts[0].y}`;
    for (let i = 1; i < pts.length - 1; i++) {
        const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
        const l1 = Math.hypot(b.x - a.x, b.y - a.y);
        const l2 = Math.hypot(c.x - b.x, c.y - b.y);
        const k = Math.min(CH, l1 / 2, l2 / 2);
        d += ` L${b.x - ((b.x - a.x) / l1) * k},${b.y - ((b.y - a.y) / l1) * k}`;
        d += ` L${b.x + ((c.x - b.x) / l2) * k},${b.y + ((c.y - b.y) / l2) * k}`;
    }
    const z = pts[pts.length - 1];
    return `${d} L${z.x},${z.y}`;
}

/* ---------------------------------------------------------------- board */
