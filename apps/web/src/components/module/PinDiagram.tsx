/** The wiring drawn by IRIS: the board in the middle, each part with its pins beside it. */
import { useEffect, useId, useState, type CSSProperties } from "react";

export interface PinData {
    judul: string;
    kolom: string[];
    baris: string[][];
    catatan: string[];
}

type Kind = "pwr" | "gnd" | "sig";

interface Wire {
    row: number;
    pin: string;
    part: string;
    signal: string;
    signalFull: string;
    kind: Kind;
}

interface Board {
    label: string;
    wires: Wire[];
}

export function kindOf(pin: string): Kind {
    const p = pin.toUpperCase();
    if (p.includes("GND")) return "gnd";
    if (/3V3|5V|VCC|VIN|VBUS|VSYS/.test(p)) return "pwr";
    return "sig";
}

/** "DHT (DATA)" -> ["DHT", "DATA"]; "Tombol (kaki 1)" -> ["Tombol", "kaki 1"]. */
export function splitPart(s: string): [string, string] {
    const m = /^(.*?)\s*\((.*)\)\s*$/.exec(s);
    return m ? [m[1].trim(), m[2].trim()] : [s.trim(), ""];
}

export function boardsFrom(pin: PinData, mcu: string): Board[] {
    const pairs = Math.floor(pin.kolom.length / 2);
    const out: Board[] = [];
    for (let p = 0; p < pairs; p++) {
        const head = pin.kolom[p * 2];
        const label = /\((.*)\)/.exec(head)?.[1] ?? mcu;
        const wires: Wire[] = [];
        pin.baris.forEach((row, r) => {
            const comp = row[p * 2];
            const pn = row[p * 2 + 1];
            if (!comp || !pn) return;
            const [part, signalFull] = splitPart(comp);
            wires.push({
                row: r,
                pin: pn,
                part,
                signal: signalFull.split(/[,，]/)[0].trim(),
                signalFull,
                kind: kindOf(pn),
            });
        });
        out.push({ label: pairs > 1 ? `${mcu} ${label}` : label, wires });
    }
    return out;
}

const ROW = 40;

const PAD = 26;

/** The band at the top of each box that holds its name (The
 *  name sat on the first pin, and a long one ran out of its box). */
const HEAD = 30;

let kanvas: CanvasRenderingContext2D | null | undefined;

/** A label's drawn width: measured with the page's own font once mounted,
 *  estimated before (the same on the server and the first client render). */
function lebar(s: string, bold: boolean, px: number, ukur: boolean): number {
    if (ukur && typeof document !== "undefined") {
        if (kanvas === undefined) kanvas = document.createElement("canvas").getContext("2d");
        if (kanvas) {
            const css = getComputedStyle(document.documentElement);
            const fam = css.getPropertyValue(bold ? "--font-body" : "--font-mono").trim() || "sans-serif";
            kanvas.font = `${bold ? 700 : 400} ${px}px ${fam}`;
            return kanvas.measureText(s).width;
        }
    }
    return s.length * px * 0.64;
}

/** True once mounted and the fonts are in, so labels are measured for real. */
function useUkur(): boolean {
    const [siap, setSiap] = useState(false);
    useEffect(() => {
        let alive = true;
        const go = () => alive && setSiap(true);
        if (document.fonts?.ready) void document.fonts.ready.then(go);
        else go();
        return () => {
            alive = false;
        };
    }, []);
    return siap;
}

export default function Diagram({
    board,
    active,
    setActive,
    modul,
}: {
    board: Board;
    active: number | null;
    setActive: (r: number | null) => void;
    modul: number;
}) {
    const ukur = useUkur();
    // Each drawing owns its glow (a shared id could point at another copy's).
    const glow = `glow-${useId().replace(/[^\w-]/g, "")}`;
    const pins = [...new Set(board.wires.map((w) => w.pin))];
    const parts = [...new Set(board.wires.map((w) => w.part))];
    const partSignals = parts.map((p) => board.wires.filter((w) => w.part === p));

    // Widths: each box fits its name and its pin labels; the wires give up
    // room first, and the drawing only widens when they can't (text keeps its
    // size, since the drawing scales to its container).
    const mcuX = 8;
    const mcuW = Math.max(
        118,
        lebar(board.label, true, 14, ukur) + 30,
        Math.max(0, ...pins.map((p) => lebar(p, false, 12, ukur))) + 40,
    );
    const partW = Math.max(
        118,
        Math.max(0, ...parts.map((p) => lebar(p, true, 14, ukur))) + 26,
        Math.max(0, ...board.wires.map((w) => lebar(w.signal, false, 12, ukur))) + 36,
    );
    const W = Math.max(380, mcuX * 2 + mcuW + partW + 96);
    const partX = W - mcuX - partW;

    // Heights: a name band on top of every box, then one row per pin.
    const leftH = HEAD + pins.length * ROW;
    const rightH = partSignals.reduce((a, sg) => a + HEAD + sg.length * ROW, 0) + (parts.length - 1) * 0.6 * ROW;
    const h = Math.max(leftH, rightH) + PAD * 2;
    const mcuTop = (h - leftH) / 2;
    const pinY = (i: number) => mcuTop + HEAD + ROW / 2 + i * ROW;

    let cursor = (h - rightH) / 2;
    const partBoxes = partSignals.map((sigs, i) => {
        const top = cursor;
        cursor += HEAD + sigs.length * ROW + 0.6 * ROW;
        return { name: parts[i], top, height: HEAD + sigs.length * ROW, sigs };
    });
    const sigY = (w: Wire) => {
        const box = partBoxes.find((b) => b.name === w.part)!;
        const idx = box.sigs.indexOf(w);
        return box.top + HEAD + ROW / 2 + idx * ROW;
    };

    return (
        <svg
            className="wiring"
            viewBox={`0 0 ${W} ${h}`}
            role="img"
            aria-label={board.wires.map((w) => `${w.part} ${w.signal} ${w.pin}`).join(", ")}
            style={{ "--mod-hue": `var(--mod-${modul})` } as CSSProperties}
        >
            <defs>
                {/* Sized in the drawing's own units: a straight, level wire has a
            box zero high, and a region in percent of it draws nothing. */}
                <filter id={glow} filterUnits="userSpaceOnUse" x={0} y={0} width={W} height={h}>
                    <feGaussianBlur stdDeviation="3" result="b" />
                    <feMerge>
                        <feMergeNode in="b" />
                        <feMergeNode in="SourceGraphic" />
                    </feMerge>
                </filter>
            </defs>

            {/* board */}
            <rect className="wiring__mcu" x={mcuX} y={mcuTop - 4} width={mcuW} height={leftH + 8} rx="12" />
            <text className="wiring__mcu-label" x={mcuX + 14} y={mcuTop + 20}>
                {board.label}
            </text>
            {pins.map((p, i) => (
                <g key={p}>
                    <rect className="wiring__pad" x={mcuX + mcuW - 10} y={pinY(i) - 7} width="14" height="14" rx="3" />
                    <text className="wiring__pin" x={mcuX + mcuW - 16} y={pinY(i) + 4} textAnchor="end">
                        {p}
                    </text>
                </g>
            ))}

            {/* parts */}
            {partBoxes.map((b) => (
                <g key={b.name}>
                    <rect
                        className="wiring__part"
                        x={partX}
                        y={b.top - 4}
                        width={partW}
                        height={b.height + 8}
                        rx="10"
                    />
                    <text className="wiring__part-label" x={partX + partW - 12} y={b.top + 20} textAnchor="end">
                        {b.name}
                    </text>
                    {b.sigs.map((w) => (
                        <g key={w.row}>
                            <rect className="wiring__pad" x={partX - 4} y={sigY(w) - 7} width="14" height="14" rx="3" />
                            <text className="wiring__sig" x={partX + 16} y={sigY(w) + 4}>
                                {w.signal}
                            </text>
                        </g>
                    ))}
                </g>
            ))}

            {/* wires */}
            {board.wires.map((w) => {
                const y1 = pinY(pins.indexOf(w.pin));
                const y2 = sigY(w);
                const x1 = mcuX + mcuW + 4;
                const x2 = partX - 4;
                const bend = Math.min(50, (x2 - x1) * 0.42);
                const d = `M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`;
                const on = active === w.row;
                return (
                    <g
                        key={w.row}
                        className="wiring__wire"
                        data-kind={w.kind}
                        data-on={on ? "yes" : undefined}
                        data-dim={active !== null && !on ? "yes" : undefined}
                        onMouseEnter={() => setActive(w.row)}
                        onMouseLeave={() => setActive(null)}
                    >
                        <path d={d} className="wiring__hit" />
                        <path d={d} className="wiring__line" filter={on ? `url(#${glow})` : undefined} />
                        {w.kind === "sig" && <path d={d} className="wiring__pulse" />}
                    </g>
                );
            })}
        </svg>
    );
}

/* --------------------------------------------------------------- the panel */
