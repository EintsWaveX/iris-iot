/**
 * One roulette of the Tubes draw, as a card: a numbered dial with a fixed pointer, a big readout of the name
 * passing under it, and the list of every name (numbers match the dial). Names live in the readout and the list,
 * never on the dial, so they stay big and upright on a projector whatever the angle.
 * The server has already decided the result; this only plays it. `runKey` starts a spin (each bump is one) and
 * `onDone` fires when the dial has stopped.
 */
import { useEffect, useRef, useState } from "react";

const R = 94;
const MS = 4600;

const at = (deg: number, r: number) => {
  const a = (deg * Math.PI) / 180;
  return [100 + r * Math.sin(a), 100 - r * Math.cos(a)] as const;
};
const ease = (t: number) => 1 - Math.pow(1 - t, 4);

export default function Wheel({
  title,
  items,
  target,
  runKey,
  active,
  onDone,
}: {
  title: string;
  items: string[];
  /** The slice the spin lands on, null while there is nothing to play */
  target: number | null;
  runKey: number;
  /** False dims the card (this roulette is not up yet) */
  active: boolean;
  onDone: () => void;
}) {
  const rot = useRef<SVGGElement | null>(null);
  const list = useRef<HTMLOListElement | null>(null);
  const angle = useRef(0);
  const [cur, setCur] = useState<number | null>(null);
  const [phase, setPhase] = useState<"idle" | "spin" | "landed">("idle");
  const n = Math.max(1, items.length);
  const seg = 360 / n;
  const rest = target === null;

  // Nothing to play (a new round, or this roulette is not up yet): back to rest.
  useEffect(() => {
    if (rest) {
      setPhase("idle");
      setCur(null);
    }
  }, [rest]);

  useEffect(() => {
    const el = rot.current;
    if (!el || target === null || runKey === 0) return;
    const from = angle.current;
    // Land somewhere inside the slice, not always on its middle; always turn forward, several times round.
    const inside = (Math.random() - 0.5) * seg * 0.6;
    const to = (Math.floor(from / 360) + 6) * 360 + (360 - (target * seg + seg / 2 + inside));
    angle.current = to;
    const turn = (a: number) => {
      el.style.transform = `rotate(${a}deg)`;
    };
    // The slice under the pointer at angle `a`.
    const under = (a: number) => Math.floor(((((360 - a) % 360) + 360) % 360) / seg) % n;
    const land = () => {
      turn(to);
      setCur(target);
      setPhase("landed");
      onDone();
    };
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return land();
    setPhase("spin");
    const t0 = performance.now();
    let id = 0;
    let last = -1;
    const frame = (now: number) => {
      const t = Math.min(1, (now - t0) / MS);
      const a = from + (to - from) * ease(t);
      turn(a);
      const i = under(a);
      if (i !== last) {
        last = i;
        setCur(i);
      }
      if (t < 1) id = requestAnimationFrame(frame);
      else land();
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [runKey]);

  // Keep the name under the pointer in view in the list.
  useEffect(() => {
    const ul = list.current;
    const li = cur === null ? null : (ul?.children[cur] as HTMLElement | undefined);
    if (ul && li) ul.scrollTop = li.offsetTop - ul.clientHeight / 2 + li.clientHeight / 2;
  }, [cur]);

  const hit = (i: number) => phase === "landed" && cur === i;
  return (
    <section className="tp-wheel" data-phase={phase} data-active={active ? "yes" : "no"}>
      <header className="tp-wheel__head">
        <span className="eyebrow">{title}</span>
        <span className="hint num">{items.length}</span>
      </header>
      <div className="tp-wheel__dial">
        <svg viewBox="0 0 200 200" role="img" aria-label={title}>
          <circle cx="100" cy="100" r={R + 4} className="tp-wheel__rim" />
          <g ref={rot} className="tp-wheel__rot">
            {items.length <= 1 ? (
              <circle
                cx="100"
                cy="100"
                r={R}
                className="tp-wheel__seg"
                data-hit={hit(0) ? "" : undefined}
              />
            ) : (
              items.map((_, i) => {
                const [x0, y0] = at(i * seg, R);
                const [x1, y1] = at((i + 1) * seg, R);
                return (
                  <path
                    key={i}
                    d={`M100 100 L${x0} ${y0} A${R} ${R} 0 ${seg > 180 ? 1 : 0} 1 ${x1} ${y1} Z`}
                    className="tp-wheel__seg"
                    data-alt={i % 2 ? "" : undefined}
                    data-hit={hit(i) ? "" : undefined}
                  />
                );
              })
            )}
            {items.map((_, i) => {
              const [x, y] = at(i * seg + seg / 2, R - 17);
              return (
                <text
                  key={i}
                  className="tp-wheel__n"
                  fontSize={n > 18 ? 8 : n > 11 ? 10 : 12}
                  x={x}
                  y={y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  transform={`rotate(${i * seg + seg / 2} ${x} ${y})`}
                  data-hit={hit(i) ? "" : undefined}
                >
                  {i + 1}
                </text>
              );
            })}
          </g>
          <circle cx="100" cy="100" r="10" className="tp-wheel__hub" />
          <path d="M91 0 L109 0 L100 19 Z" className="tp-wheel__ptr" />
        </svg>
      </div>
      <div className="tp-wheel__out" aria-live="polite">
        <b className="tp-wheel__name">{(cur !== null && items[cur]) || "-"}</b>
      </div>
      <ol className="tp-wheel__list" ref={list}>
        {items.map((t, i) => (
          <li key={i} data-on={cur === i ? (phase === "landed" ? "hit" : "pass") : undefined}>
            <span className="num">{i + 1}</span>
            <span>{t}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
