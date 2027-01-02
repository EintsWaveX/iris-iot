/** The instruments for what the boards of a module send: arcs, servo, radar, plain numbers. */
import { type CSSProperties, type ReactNode } from "react";
import type { Lang } from "../../lib/language";
import type { Reading } from "../../lib/live/telemetry-sim";
import { IN } from "./instrumentStrings";
import { useMoving } from "./Instruments";
import { ModConstellation } from "./ModuleSky";

/** A 240 degree arc gauge. */
function Arc({
    v,
    min,
    max,
    unit,
    label,
    color,
    digits = 0,
}: {
    v: number | null;
    min: number;
    max: number;
    unit: string;
    label: string;
    color: string;
    digits?: number;
}) {
    const ok = v != null && Number.isFinite(v);
    const p = ok ? Math.max(0, Math.min(1, (v - min) / (max - min))) : 0;
    const R = 40;
    const C = 2 * Math.PI * R;
    const span = C * (240 / 360);
    const text = ok ? v.toFixed(digits) : "-";
    return (
        <div className="arcg" style={{ "--c": `var(${color})` } as CSSProperties}>
            <svg viewBox="0 0 100 86" role="img" aria-label={`${label} ${text} ${ok ? unit : ""}`}>
                <circle
                    className="arcg__track"
                    cx="50"
                    cy="50"
                    r={R}
                    style={{ strokeDasharray: `${span} ${C}` }}
                    transform="rotate(150 50 50)"
                />
                <circle
                    className="arcg__val"
                    cx="50"
                    cy="50"
                    r={R}
                    style={{ strokeDasharray: `${span * p} ${C}` }}
                    transform="rotate(150 50 50)"
                />
            </svg>
            <span className="arcg__in">
                <b className="mono">
                    {text}
                    {ok && <small>{unit}</small>}
                </b>
                <span>{label}</span>
            </span>
        </div>
    );
}

/* ======================================================================
   One instrument per module
   ====================================================================== */

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

const nums = (xs: (number | null | undefined)[]) => xs.filter((x): x is number => x != null && Number.isFinite(x));

/** "13:41:07:250" to milliseconds since midnight. */
function msOf(s: string | null): number | null {
    if (!s) return null;
    const p = s.split(":").map(Number);
    if (p.length < 3 || p.some((x) => Number.isNaN(x))) return null;
    return ((p[0] * 60 + p[1]) * 60 + p[2]) * 1000 + (p[3] ?? 0);
}

function Servo({ pos, lang }: { pos: number | null; lang: Lang }) {
    const ang = -90 + ((pos ?? 0) / 100) * 180;
    return (
        <svg className="servo" viewBox="0 0 120 70" role="img" aria-label={IN[lang].servoAria(Math.round(pos ?? 0))}>
            <path className="servo__track" d="M10 62 A50 50 0 0 1 110 62" />
            {[0, 30, 60, 90, 120, 150, 180].map((a) => (
                <line
                    key={a}
                    className="servo__tick"
                    x1="60"
                    y1="16"
                    x2="60"
                    y2="21"
                    transform={`rotate(${a - 90} 60 62)`}
                />
            ))}
            <g className="servo__arm" style={{ transform: `rotate(${ang}deg)` }}>
                <line x1="60" y1="62" x2="60" y2="20" />
                <circle cx="60" cy="20" r="3.2" />
            </g>
            <circle className="servo__hub" cx="60" cy="62" r="5" />
            <text x="12" y="70" className="servo__lab">
                0°
            </text>
            <text x="108" y="70" textAnchor="end" className="servo__lab">
                180°
            </text>
        </svg>
    );
}

function Radar({ rssi, lang }: { rssi: number | null; lang: Lang }) {
    const moving = useMoving();
    const v = rssi ?? -120;
    const rr = 6 + ((-52 - Math.max(-112, Math.min(-52, v))) / 60) * 36;
    return (
        <svg className="radar" viewBox="0 0 100 100" role="img" aria-label={IN[lang].radarAria(Math.round(v))}>
            {[12, 24, 36, 46].map((r, i) => (
                <g key={r}>
                    <circle className="radar__ring" cx="50" cy="50" r={r} />
                    <text className="radar__lab" x={50 + r * 0.72} y={50 - r * 0.72}>
                        {[-60, -80, -100, -120][i]}
                    </text>
                </g>
            ))}
            <line className="radar__axis" x1="4" y1="50" x2="96" y2="50" />
            <line className="radar__axis" x1="50" y1="4" x2="50" y2="96" />
            <g className="radar__sweep" data-moving={moving ? "yes" : "no"}>
                <path d="M50 50 L50 4 A46 46 0 0 1 82.5 17.5 Z" />
            </g>
            {rssi != null && <circle className="radar__blip" cx={50 + rr * 0.6} cy={50 - rr * 0.8} r="3" />}
            <circle className="radar__me" cx="50" cy="50" r="2.4" />
        </svg>
    );
}

interface Angka {
    v: number | null | undefined;
    unit: string;
    label: string;
    digits?: number;
}

/** What each module's instrument shows from the group's telemetry. */
export function readings(
    m: number,
    rows: Reading[],
    lang: Lang,
): {
    vis: ReactNode;
    angka: Angka[];
    trace: { values: number[]; min: number; max: number; unit: string };
} {
    const t = IN[lang];
    const got = rows.filter((r) => r.rx !== null);
    const last = got[got.length - 1];
    const v = (last?.nilai ?? {}) as Record<string, number | undefined>;
    const delays = nums(rows.map((r) => r.delayMs));
    const lost = rows.length ? (rows.filter((r) => r.rx === null).length / rows.length) * 100 : null;
    if (m === 2) {
        const times = nums(got.map((r) => msOf(r.rx)));
        const gaps = times
            .slice(1)
            .map((x, i) => x - times[i])
            .filter((g) => g > 0 && g < 60_000);
        const temps = nums(got.map((r) => (r.nilai as Record<string, number> | undefined)?.suhu));
        return {
            vis: (
                <div className="arcpair">
                    <Arc v={v.suhu ?? null} min={15} max={40} unit="°C" label={t.suhu} color="--mod-2" digits={1} />
                    <Arc v={v.lembap ?? null} min={0} max={100} unit="%" label={t.lembap} color="--accent" />
                </div>
            ),
            angka: [
                { v: got.length, unit: "", label: t.pesanServer },
                { v: gaps.length ? avg(gaps)! / 1000 : null, unit: " s", digits: 1, label: t.jeda },
            ],
            trace: { values: temps, min: 20, max: 35, unit: "°C" },
        };
    }
    if (m === 3) {
        const pos = nums(got.map((r) => (r.nilai as Record<string, number> | undefined)?.posisi));
        return {
            vis: <Servo pos={v.posisi ?? null} lang={lang} />,
            angka: [
                { v: v.posisi ?? null, unit: " %", label: t.posisi },
                { v: avg(delays), unit: " ms", label: t.delaySatu },
            ],
            trace: { values: pos, min: 0, max: 100, unit: "%" },
        };
    }
    if (m === 4) {
        const rssi = v.rssiHalus ?? last?.rssi ?? null;
        const series = nums(got.map((r) => (r.nilai as Record<string, number> | undefined)?.rssiHalus ?? r.rssi));
        return {
            vis: <Radar rssi={rssi} lang={lang} />,
            angka: [
                { v: rssi, unit: " dBm", label: t.rssi },
                { v: v.jarak ?? null, unit: " m", digits: 1, label: t.jarak },
            ],
            trace: { values: series, min: -120, max: -50, unit: "" },
        };
    }
    return {
        vis: <ModConstellation m={1} h={160} lang={lang} />,
        angka: [
            { v: avg(delays), unit: " ms", label: t.delayRata },
            { v: lost, unit: " %", label: t.hilang },
        ],
        trace: { values: delays, min: 0, max: 100, unit: " ms" },
    };
}
