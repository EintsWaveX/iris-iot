/** A module drawn as a constellation: one star per step or group. */
import { useId, type CSSProperties } from "react";
import { modulLabel } from "../../lib/labels";
import type { Lang } from "../../lib/language";
import { IN } from "./instrumentStrings";
import { useMoving } from "./Instruments";

interface Star {
    x: number;
    y: number;
    label: string;
    r?: number;
    kind?: "dev" | "hub" | "via";
}

interface LinkOpt {
    via?: string;
    flow?: boolean;
    arc?: number;
    dash?: boolean;
    dur?: number;
    back?: boolean;
}

type Link = [number, number, LinkOpt?];

/** Each module's devices and links, in a 100 x 60 box. */
const TOPO: Record<number, { nodes: Star[]; links: Link[]; rings?: number[]; ring?: [number, number] }> = {
    1: {
        nodes: [
            { x: 18, y: 30, label: "ESP32 Central" },
            { x: 82, y: 30, label: "ESP32 Peripheral" },
        ],
        links: [
            [0, 1, { via: "GATT", flow: true, arc: 10 }],
            [1, 0, { flow: true, arc: -10, dur: 3 }],
        ],
    },
    2: {
        nodes: [
            { x: 16, y: 34, label: "ESP32 + DHT22" },
            { x: 50, y: 20, r: 1.6, kind: "via", label: "Wi-Fi" },
            { x: 84, y: 34, r: 3.4, kind: "hub", label: "PC Server" },
        ],
        links: [
            [0, 1, { flow: true, dur: 1.6 }],
            [1, 2, { via: "WebSocket", flow: true, dur: 1.6 }],
        ],
    },
    3: {
        nodes: [
            { x: 14, y: 42, label: "Pico W" },
            { x: 50, y: 24, r: 3.4, kind: "hub", label: "Mosquitto" },
            { x: 86, y: 42, label: "Pico W" },
        ],
        links: [
            [0, 1, { via: "publish", flow: true }],
            [1, 2, { via: "subscribe", flow: true }],
        ],
    },
    4: {
        nodes: [
            { x: 24, y: 32, label: "Beacon" },
            { x: 78, y: 32, label: "Hunter" },
        ],
        links: [[0, 1, { via: "LoRa P2P", flow: true, dash: true, dur: 3.2 }]],
        rings: [7, 14, 21],
        ring: [24, 32],
    },
};

/** A module's devices as stars with faint links; a link with `flow`
 *  carries packets while moving. Module 4 adds the beacon's range rings. */
export function ModConstellation({ m, h = 150, lang }: { m: number; h?: number; lang: Lang }) {
    const t = TOPO[m] ?? TOPO[1];
    const moving = useMoving();
    const uid = useId().replace(/:/g, "");
    return (
        <svg
            className="cst"
            viewBox="0 0 100 60"
            preserveAspectRatio="xMidYMid meet"
            style={{ "--m": `var(--mod-${m})`, height: h } as CSSProperties}
            role="img"
            aria-label={IN[lang].rasi(modulLabel(m, lang))}
        >
            {t.rings?.map((r, i) => (
                <circle
                    key={r}
                    className="cst__ring"
                    cx={t.ring![0]}
                    cy={t.ring![1]}
                    r={r}
                    style={{ animationDelay: `${i * 0.8}s` }}
                    data-moving={moving ? "yes" : "no"}
                />
            ))}
            {t.links.map(([a, b, o = {}], i) => {
                const A = t.nodes[a];
                const B = t.nodes[b];
                const d = o.arc
                    ? `M${A.x} ${A.y} Q ${(A.x + B.x) / 2} ${Math.min(A.y, B.y) - o.arc} ${B.x} ${B.y}`
                    : `M${A.x} ${A.y} L ${B.x} ${B.y}`;
                const id = `cl-${uid}-${i}`;
                const dur = o.dur ?? 2.4;
                return (
                    <g key={i}>
                        <path className={"cst__link" + (o.dash ? " cst__link--dash" : "")} d={d} id={id} />
                        {o.via && (
                            <text
                                className="cst__via"
                                x={(A.x + B.x) / 2}
                                y={(o.arc ? Math.min(A.y, B.y) - o.arc / 2 : (A.y + B.y) / 2) - 3}
                                textAnchor="middle"
                            >
                                {o.via}
                            </text>
                        )}
                        {moving &&
                            o.flow &&
                            [0, 1].map((k) => (
                                <circle key={k} className="cst__pkt" r="1.3">
                                    <animateMotion
                                        dur={`${dur}s`}
                                        begin={`${(k * dur) / 2}s`}
                                        repeatCount="indefinite"
                                        keyPoints={o.back ? "1;0" : "0;1"}
                                        keyTimes="0;1"
                                        calcMode="linear"
                                    >
                                        <mpath href={`#${id}`} />
                                    </animateMotion>
                                </circle>
                            ))}
                    </g>
                );
            })}
            {t.nodes.map((n, i) => {
                const r = n.r ?? 2.6;
                const above = n.kind === "hub" || n.kind === "via";
                return (
                    <g key={i} className="cst__star" data-kind={n.kind ?? "dev"}>
                        <circle className="cst__halo" cx={n.x} cy={n.y} r={r * 2.6} />
                        <circle className="cst__core" cx={n.x} cy={n.y} r={r} />
                        <text className="cst__name" x={n.x} y={above ? n.y - r - 3 : n.y + r + 6} textAnchor="middle">
                            {n.label}
                        </text>
                    </g>
                );
            })}
        </svg>
    );
}

/* ======================================================================
   The module journey (star path)
   ====================================================================== */
