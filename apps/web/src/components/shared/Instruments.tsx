/**
 * Shared pieces: each module drawn as a
 * constellation, the phosphor trace, the session clock, the session log,
 * the module journey (star path), gauges and one live instrument per
 * module. Reduced motion draws
 * the same things still.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { calmMotion } from "../../lib/calm-motion";
import type { Lang } from "../../lib/language";
import { HOST_HUNT } from "../../lib/hosts";
import { IN } from "./instrumentStrings";

/** Where the scoreboard is when the hunt's own link (with its join code and the
 *  network the lab picked) isn't known yet: the internet one. */
export const IOT_BOARD_URL = `https://${HOST_HUNT}/`;

/** True when animations may run (no reduced motion). False on the first
 *  render, so a server-rendered drawing hydrates as the same still one. */
export function useMoving(): boolean {
    const [mounted, setMounted] = useState(false);
    useEffect(() => setMounted(true), []);
    return mounted && !calmMotion();
}

const cssVar = (el: Element, name: string) => getComputedStyle(el).getPropertyValue(name).trim() || "#7dd3fc";

/* ======================================================================
   The phosphor trace
   ====================================================================== */

/** The serial plotter's look: a graticule, the trace, and while moving a
 *  phosphor afterglow (each frame fades the last instead of clearing). */
export function Trace({
    values,
    min,
    max,
    color = "--accent",
    label,
    unit = "",
    h = 72,
}: {
    values: number[];
    min: number;
    max: number;
    color?: string;
    label: string;
    unit?: string;
    h?: number;
}) {
    const cv = useRef<HTMLCanvasElement>(null);
    const data = useRef(values);
    data.current = values;
    const moving = useMoving();
    useEffect(() => {
        const c = cv.current;
        if (!c) return;
        let raf = 0;
        let alive = true;
        const draw = (glow: boolean) => {
            const r = c.getBoundingClientRect();
            const dpr = window.devicePixelRatio || 1;
            const W = Math.max(1, Math.round(r.width * dpr));
            const H = Math.max(1, Math.round(r.height * dpr));
            if (c.width !== W || c.height !== H) {
                c.width = W;
                c.height = H;
            }
            const x = c.getContext("2d");
            if (!x) return;
            const col = cssVar(c, color);
            const grid = cssVar(c, "--hairline");
            if (glow) {
                x.globalCompositeOperation = "destination-out";
                x.fillStyle = "rgba(0,0,0,0.22)";
                x.fillRect(0, 0, W, H);
                x.globalCompositeOperation = "source-over";
            } else x.clearRect(0, 0, W, H);
            x.strokeStyle = grid;
            x.lineWidth = 1;
            x.globalAlpha = 0.55;
            for (let i = 1; i < 4; i++) {
                x.beginPath();
                x.moveTo(0, (H * i) / 4);
                x.lineTo(W, (H * i) / 4);
                x.stroke();
            }
            for (let i = 1; i < 10; i++) {
                x.beginPath();
                x.moveTo((W * i) / 10, 0);
                x.lineTo((W * i) / 10, H);
                x.stroke();
            }
            x.globalAlpha = 1;
            const d = data.current;
            if (d.length < 2) return;
            const y = (v: number) =>
                H - ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * (H - 8 * dpr) - 4 * dpr;
            x.beginPath();
            d.forEach((v, i) => {
                const px = (i / (d.length - 1)) * W;
                if (i) x.lineTo(px, y(v));
                else x.moveTo(px, y(v));
            });
            x.strokeStyle = col;
            x.lineWidth = 2 * dpr;
            x.lineJoin = "round";
            if (glow) {
                x.shadowColor = col;
                x.shadowBlur = 10 * dpr;
            }
            x.stroke();
            x.shadowBlur = 0;
            x.fillStyle = col;
            x.beginPath();
            x.arc(W - 3 * dpr, y(d[d.length - 1]), 3.5 * dpr, 0, 7);
            x.fill();
        };
        if (moving) {
            let t0 = 0;
            const loop = (t: number) => {
                if (!alive) return;
                if (t - t0 > 60) {
                    draw(true);
                    t0 = t;
                }
                raf = requestAnimationFrame(loop);
            };
            raf = requestAnimationFrame(loop);
        } else draw(false);
        return () => {
            alive = false;
            cancelAnimationFrame(raf);
        };
    }, [moving, color, min, max, moving ? 0 : values]);
    return (
        <figure className="trace" style={{ "--h": `${h}px` } as CSSProperties}>
            <canvas ref={cv} role="img" aria-label={label} />
            <figcaption>
                <span>{label}</span>
                <span className="mono">
                    {min}
                    {unit} · {max}
                    {unit}
                </span>
            </figcaption>
        </figure>
    );
}

/* ======================================================================
   Constellations
   ====================================================================== */

export type StopState = "done" | "now" | "next" | "locked";

export interface Stop {
    m: number;
    state: StopState;
    /** A done module's average, null while it waits for grading. */
    score?: number | null;
}

export function stopWord(x: Stop, lang: Lang): string {
    const t = IN[lang].stop;
    if (x.state === "done") return x.score != null ? t.done(x.score) : t.awaiting;
    return x.state === "now" ? t.now : x.state === "next" ? t.next : t.locked;
}

/** The four modules as a star path from the practicums attended (newest first, as /mine answers;
 *  a module attended twice shows the newest): done
 *  ones with their average, the running one now, the one after the
 *  furthest done or running module next, the rest not open yet. */
export function journeyFrom(
    list: { modul: number; status: string; rataRata: number | null }[],
    now: number | null,
): Stop[] {
    const done = new Map(
        [...list]
            .reverse()
            .filter((x) => x.status === "selesai")
            .map((x) => [x.modul, x.rataRata]),
    );
    const furthest = Math.max(0, now ?? 0, ...done.keys());
    return [1, 2, 3, 4].map((m): Stop => {
        if (m === now) return { m, state: "now" };
        if (done.has(m)) return { m, state: "done", score: done.get(m) ?? null };
        return { m, state: m === furthest + 1 ? "next" : "locked" };
    });
}

/* ======================================================================
   The session log
   ====================================================================== */

export interface LogItem {
    pada: string;
    jenis: string;
    n?: number;
    dari?: number;
    teks?: string;
}

const TAG: Record<string, [keyof (typeof IN)["id"]["tag"], string]> = {
    mulai: ["sesi", "accent"],
    masuk: ["sesi", "accent"],
    selesai: ["sesi", "accent"],
    blank: ["blank", "ok"],
    salah: ["blank", "warn"],
    tangkap: ["tangkap", "violet"],
    jarak: ["tangkap", "violet"],
    info: ["info", "accent"],
    bantu: ["bantu", "warn"],
    data: ["data", "ok"],
};

/** "13:41" in lab time, the same in every language. */
export const jamLab = (iso: string) =>
    new Date(iso).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
    });

function logText(x: LogItem, lang: Lang): string {
    const t = IN[lang].log;
    if (x.jenis === "blank") return t.blank(x.n ?? 0, x.dari ?? 0);
    if (x.jenis === "info") return t.info(x.teks ?? "");
    const v = t[x.jenis as Exclude<keyof typeof t, "blank" | "info">];
    return typeof v === "string" ? v : x.jenis;
}

/** Newest first: a time, a tag and one line. Lines that arrive after the
 *  log first drew slide in (while moving). */
export function SessionLog({ items, lang, max = 7 }: { items: LogItem[]; lang: Lang; max?: number }) {
    const seen = useRef<Set<string> | null>(null);
    const list = [...items].sort((a, b) => b.pada.localeCompare(a.pada)).slice(0, max);
    const key = (x: LogItem) => `${x.pada}|${x.jenis}|${x.n ?? ""}`;
    const first = seen.current === null;
    const fresh = new Set(first ? [] : list.map(key).filter((k) => !seen.current!.has(k)));
    useEffect(() => {
        seen.current = new Set([...(seen.current ?? []), ...list.map(key)]);
    });
    if (!list.length) return <p className="hint">{IN[lang].logKosong}</p>;
    return (
        <ol className="elog">
            {list.map((x) => {
                const [tag, tone] = TAG[x.jenis] ?? ["info", "accent"];
                return (
                    <li className="elog__row" data-fresh={fresh.has(key(x)) ? "yes" : "no"} key={key(x)}>
                        <time className="mono" dateTime={x.pada}>
                            {jamLab(x.pada)}
                        </time>
                        <span className="elog__tag mono" data-tone={tone}>
                            {IN[lang].tag[tag]}
                        </span>
                        <span className="elog__text">{logText(x, lang)}</span>
                    </li>
                );
            })}
        </ol>
    );
}

/* ======================================================================
   Gauges and readouts
   ====================================================================== */
