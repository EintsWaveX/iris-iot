/**
 * The Live room's Lapisan view: the messages the Langsung view shows (real
 * ones, or the simulator's until the group's first real reading), each one
 * opened layer by layer with its own send and receive times, delay and
 * signal. The newest message is followed until one is picked.
 */
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { RAILS, describeLayers, type Reading } from "../../lib/live/telemetry-sim";
import { dict } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { tampil } from "../../lib/session/group-number";

interface LayerCaption {
    nama: string;
    nilai: string;
}

const LIST_MAX = 30;

const T = dict({
    id: {
        messages: "Pesan",
        pickHint: "Pilih pesan untuk melihat lapisannya. Tanpa pilihan, pesan terbaru diikuti.",
        follow: "Ikuti Terbaru",
        following: "Mengikuti pesan terbaru",
        waiting: "Menunggu pesan pertama…",
        lost: "hilang",
        sent: "kirim",
        received: "terima",
        lostLine: (n: number) => `#${n} hilang di tengah jalan`,
        okLine: (r: Reading) => `#${r.seq} · kirim ${r.tx ?? "?"} · terima ${r.rx} · delta ${r.delayMs ?? "?"} ms`,
    },
    en: {
        messages: "Messages",
        pickHint: "Pick a message to see its layers. With none picked, the newest is followed.",
        follow: "Follow Newest",
        following: "Following the newest message",
        waiting: "Waiting for the first message…",
        lost: "lost",
        sent: "sent",
        received: "received",
        lostLine: (n: number) => `#${n} was lost on the way`,
        okLine: (r: Reading) => `#${r.seq} · sent ${r.tx ?? "?"} · received ${r.rx} · delta ${r.delayMs ?? "?"} ms`,
    },
});

/** One message's identity across refetches */
function keyOf(r: Reading): string {
    return `${r.id ?? ""}|${r.seq}|${r.tx ?? ""}|${r.rx ?? ""}`;
}

export default function LayerView({
    lang,
    modul,
    group,
    history,
    layers,
}: {
    lang: Lang;
    modul: number;
    group: number;
    history: Reading[];
    layers: LayerCaption[];
}) {
    const t = T[lang];
    const [picked, setPicked] = useState<string | null>(null);
    const rails = RAILS[modul] ?? RAILS[1];

    // Newest first; a pick on another group means nothing here.
    const list = useMemo(() => history.slice(-LIST_MAX).reverse(), [history]);
    useEffect(() => setPicked(null), [group]);

    const shown = (picked && list.find((r) => keyOf(r) === picked)) || list[0] || null;
    const values = shown ? describeLayers(shown, lang) : null;

    // Each newly shown message walks down the layers one after another.
    const shownKey = shown ? keyOf(shown) : "";

    return (
        <section
            className="min-w-0 p-5 rounded-card border border-hairline bg-surface-1"
            style={{ "--tile-hue": `var(--group-${tampil(group)})` } as CSSProperties}
        >
            <div className="grid gap-5 min-[1024px]:items-start min-[1024px]:grid-cols-[minmax(260px,4fr)_minmax(0,8fr)]">
                <div className="flex flex-col gap-2 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="font-body font-bold text-[1.2rem] tracking-[-0.01em]">{t.messages}</h2>
                        {picked && (
                            <button type="button" className="btn btn--ghost" onClick={() => setPicked(null)}>
                                {t.follow}
                            </button>
                        )}
                    </div>
                    <span className="text-muted text-[0.8rem]">{picked ? t.pickHint : t.following}</span>
                    {list.length === 0 ? (
                        <p className="text-muted text-[0.8rem]">{t.waiting}</p>
                    ) : (
                        <ol className="flex flex-col gap-1.5 max-h-56 min-[1024px]:max-h-112 overflow-auto">
                            {list.map((r) => {
                                const k = keyOf(r);
                                const on = k === (shown ? keyOf(shown) : "");
                                return (
                                    <li key={k}>
                                        <button
                                            type="button"
                                            className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 w-full min-h-11 py-2 px-3 rounded-ctl border border-hairline bg-surface-1 text-left cursor-pointer
                                                transition-colors hover:border-hairline-strong aria-pressed:border-(--tile-hue) aria-pressed:bg-[color-mix(in_srgb,var(--tile-hue)_9%,var(--surface-1))]"
                                            aria-pressed={on}
                                            onClick={() => setPicked(k)}
                                        >
                                            <b className="tabular-nums">#{r.seq}</b>
                                            <span className="mono truncate text-muted text-[0.8rem]">
                                                {t.sent} {r.tx ?? "?"}
                                                {" · "}
                                                {r.rx === null ? t.lost : `${t.received} ${r.rx}`}
                                            </span>
                                            <span className={`tabular-nums ${r.rx === null ? "text-danger" : ""}`}>
                                                {r.rx === null ? "×" : r.delayMs !== null ? `${r.delayMs} ms` : ""}
                                            </span>
                                        </button>
                                    </li>
                                );
                            })}
                        </ol>
                    )}
                </div>

                <div className="flex flex-col gap-3 min-w-0">
                    {shown && values ? (
                        <>
                            <div
                                className="relative h-32 overflow-hidden rounded-card border border-hairline bg-elevated"
                                key={shownKey}
                            >
                                {rails.map((label, i) => (
                                    <div
                                        key={label}
                                        className="absolute inset-x-4 border-t border-dashed border-hairline-strong"
                                        style={{
                                            top: `calc(1.2em + ${i / Math.max(rails.length - 1, 1)} * (100% - 2.4em))`,
                                        }}
                                    >
                                        <span className="relative -top-[0.7em] px-2 bg-elevated font-mono text-faint text-[0.8rem]">
                                            {label}
                                        </span>
                                    </div>
                                ))}
                                <span
                                    className={`absolute left-1/2 top-0 w-[3px] origin-top animate-[draw-down_0.5s_var(--ease-out)_both] ${
                                        shown.rx === null
                                            ? "bottom-[35%] bg-danger opacity-70"
                                            : "bottom-0 bg-(--tile-hue)"
                                    }`}
                                />
                            </div>
                            <p className="mono text-muted text-[0.8rem]">
                                {shown.rx === null ? t.lostLine(shown.seq) : t.okLine(shown)}
                            </p>
                            <ol key={shownKey} className="flex flex-col gap-3">
                                {layers.map((layer, i) => (
                                    <li
                                        key={layer.nama}
                                        className="py-4 px-5 rounded-ctl border-l-[3px] border-(--tile-hue) bg-elevated motion-safe:animate-[rise_0.5s_var(--ease-out)_both]"
                                        style={{ animationDelay: `${Math.min(i, 5) * 40}ms` }}
                                    >
                                        <div className="flex items-center gap-3 text-faint text-[0.8rem] uppercase">
                                            <span className="inline-flex items-center justify-center size-[1.6em] rounded-full border border-hairline-strong">
                                                {layers.length - i}
                                            </span>
                                            <span>{layer.nama}</span>
                                        </div>
                                        <p className="mono mt-2">{values[i]}</p>
                                        <p className="mt-1 text-faint text-[0.8rem]">{layer.nilai}</p>
                                    </li>
                                ))}
                            </ol>
                        </>
                    ) : (
                        <p className="text-muted text-[0.8rem]">{t.waiting}</p>
                    )}
                </div>
            </div>
        </section>
    );
}
