/** A list whose lines are written in Indonesian and English: typed in place, moved, added and deleted. A line is the text itself, or something with a `label`. */
import { useRef, type ReactNode } from "react";
import { PlusIcon, TrashIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import { LIST_MAX, type Bi } from "../../../../../lib/recruitment/interview/interview";
import { bi } from "../ivStrings";
import { FK } from "./formKata";
import OrderButtons from "../../../../ui/OrderButtons";

const teks = (x: Bi | { label: Bi }): Bi => ("label" in x ? x.label : x);
export const tukar = <T,>(a: readonly T[], i: number, j: number): T[] =>
    a.map((x, k) => (k === i ? a[j] : k === j ? a[i] : x));

export default function DwiBahasa<T extends Bi | { label: Bi }>({
    lang,
    nama,
    nilai,
    ubah,
    baru,
    tambah,
    panjang = 160,
    maks = LIST_MAX,
    tahan,
    tetap,
    lain,
}: {
    lang: Lang;
    nama: string;
    nilai: readonly T[];
    ubah(n: T[]): void;
    baru?(): T;
    tambah?: string;
    panjang?: number;
    maks?: number;
    /** Why this line cannot be deleted */ tahan?(x: T): string | undefined;
    /** Only the words change: no line is moved, added or deleted */ tetap?: boolean;
    /** What else a line has */ lain?(x: T, ganti: (b: Partial<T>) => void): ReactNode;
}) {
    const t = FK[lang],
        ul = useRef<HTMLUListElement>(null),
        Kotak = panjang > 200 ? "textarea" : "input";
    const ganti = (i: number, b: Partial<Bi>) =>
        ubah(
            nilai.map((x, k) => (k !== i ? x : "label" in x ? { ...x, label: { ...x.label, ...b } } : { ...x, ...b })),
        );
    return (
        <div className="pan-dwi" role="group" aria-label={nama}>
            <ul ref={ul} data-lain={lain ? "" : undefined}>
                {nilai.map((x, i) => {
                    const b = teks(x),
                        sebut = bi(b, lang) || String(i + 1),
                        kenapa = tahan?.(x);
                    return (
                        <li key={i}>
                            {(["id", "en"] as const).map((k) => (
                                <Kotak
                                    key={k}
                                    value={b[k]}
                                    maxLength={panjang}
                                    placeholder={k === "id" ? t.indo : t.ing}
                                    aria-label={`${nama} ${i + 1}, ${k === "id" ? t.indo : t.ing}`}
                                    onChange={(e) => ganti(i, { [k]: e.target.value })}
                                />
                            ))}
                            {lain?.(x, (b) => ubah(nilai.map((y, k) => (k === i ? { ...y, ...b } : y))))}
                            {!tetap && (
                                <span className="acts">
                                    <OrderButtons
                                        lang={lang}
                                        name={sebut}
                                        index={i}
                                        count={nilai.length}
                                        onMove={(step) => ubah(tukar(nilai, i, i + step))}
                                    />
                                    <button
                                        type="button"
                                        className="icon-btn icon-btn--sm"
                                        aria-label={`${t.hapus}: ${sebut}`}
                                        title={kenapa}
                                        disabled={!!kenapa}
                                        onClick={() => ubah(nilai.filter((_, k) => k !== i))}
                                    >
                                        <TrashIcon aria-hidden="true" />
                                    </button>
                                </span>
                            )}
                        </li>
                    );
                })}
            </ul>
            {baru && nilai.length < maks && (
                <button
                    type="button"
                    className="btn btn--small"
                    onClick={() => {
                        ubah([...nilai, baru()]);
                        // The new line is there after this render: typing goes on in it.
                        requestAnimationFrame(() =>
                            ul.current?.querySelector<HTMLElement>("li:last-child :is(input, textarea)")?.focus(),
                        );
                    }}
                >
                    <PlusIcon aria-hidden="true" />
                    {tambah}
                </button>
            )}
        </div>
    );
}
