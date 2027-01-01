/**
 * The Persiapan checklist, tickable (P8.6). Saved per student and module in
 * localStorage (a personal to-do, not something an assistant needs to see),
 * counted toward the dashboard's "next step", and when every item is ticked
 * it offers the jump to the Kode step.
 */
import { useEffect, useState } from "react";
import type { Lang } from "../../lib/kelas";
import { dict } from "../../lib/app";

const T = dict({
    id: { done: "Persiapan lengkap. Saatnya menulis kode.", go: "Lanjut ke Kode" },
    en: { done: "Setup complete. Time to write the code.", go: "Go to Code" },
});

const setupKey = (modul: number) => `iris-setup-m${modul}`;

/** Fired on every tick, so the module's steps follow the checklist. */
export const SETUP_BERUBAH = "iris:setup";

export function readSetup(modul: number): number[] {
    try {
        const v = JSON.parse(localStorage.getItem(setupKey(modul)) || "[]");
        return Array.isArray(v) ? v.filter((x) => typeof x === "number") : [];
    } catch {
        return [];
    }
}

export default function SetupChecklist({
    lang,
    modul,
    items,
    title,
}: {
    lang: Lang;
    modul: number;
    items: string[];
    title: string;
}) {
    const t = T[lang];
    const [done, setDone] = useState<number[]>([]);
    useEffect(() => setDone(readSetup(modul)), [modul]);

    function flip(i: number) {
        const next = done.includes(i) ? done.filter((x) => x !== i) : [...new Set([...done, i])];
        setDone(next);
        try {
            localStorage.setItem(setupKey(modul), JSON.stringify(next));
        } catch {
            /* ignore */
        }
        window.dispatchEvent(new CustomEvent(SETUP_BERUBAH, { detail: { modul, n: next.length } }));
    }

    const n = items.filter((_, i) => done.includes(i)).length;
    const all = n === items.length && items.length > 0;
    return (
        <section className="card modcek">
            <div className="card__head">
                <h2>{title}</h2>
                <b className="mono">
                    {n}/{items.length}
                </b>
            </div>
            <ul className="cek">
                {items.map((it, i) => (
                    <li key={it}>
                        <label>
                            <input type="checkbox" checked={done.includes(i)} onChange={() => flip(i)} />
                            <span>{it}</span>
                        </label>
                    </li>
                ))}
            </ul>
            {all && (
                <div className="endrow modcek__beres" role="status">
                    <b>{t.done}</b>{" "}
                    <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => window.dispatchEvent(new CustomEvent("iris:go-step", { detail: "code" }))}
                    >
                        {t.go}
                    </button>
                </div>
            )}
        </section>
    );
}
