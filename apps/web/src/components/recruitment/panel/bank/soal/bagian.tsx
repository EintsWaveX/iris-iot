/** The pieces the key editors share: one answer with its mark, and the line that says a key is closed. */
import type { ReactNode } from "react";
import { LockSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import type { Draft } from "../../../../../lib/recruitment/exam/bank-draft";
import type { Item } from "../../../../../lib/recruitment/exam/types";

export type Dari<F extends Draft["format"]> = Extract<Draft, { format: F }>;
export interface Kunci<F extends Draft["format"]> {
    d: Dari<F>;
    set(d: Draft): void;
    lang: Lang;
    /** Already shown: nothing can be added or taken away */
    tetap: boolean;
    /** Already shown and Perbaiki Kunci not pressed: the right answer cannot move */
    tutup: boolean;
}

export const idnya = (xs: readonly { id: string }[]) => xs.map((x) => x.id);

/** One possible answer: whether it is right, its text, and a way to take it out. */
export function Opsi({
    banyak,
    nama,
    benar,
    kunci,
    teks,
    tutup,
    onBenar,
    onTeks,
    hapus,
    mono,
}: {
    /** Several may be right */ banyak?: boolean;
    /** The group's name, for the radio */ nama: string;
    benar: boolean;
    /** What a screen reader hears for the mark and for the text */ kunci: [string, string];
    teks: string;
    tutup: boolean;
    onBenar(): void;
    onTeks(v: string): void;
    /** The label of its remove button, whether it may, and what it does */ hapus?: [string, boolean, () => void];
    mono?: boolean;
}) {
    return (
        <div className="pan-jawab__b">
            <input
                type={banyak ? "checkbox" : "radio"}
                name={nama}
                aria-label={kunci[0]}
                checked={benar}
                disabled={tutup}
                onChange={onBenar}
            />
            <span className="fld">
                <input
                    className={mono ? "mono" : undefined}
                    aria-label={kunci[1]}
                    value={teks}
                    spellCheck={!mono}
                    autoComplete="off"
                    onChange={(e) => onTeks(e.target.value)}
                />
            </span>
            {hapus && <Hapus label={hapus[0]} boleh={hapus[1]} onHapus={hapus[2]} />}
        </div>
    );
}

export function Hapus({ label, boleh = true, onHapus }: { label: string; boleh?: boolean; onHapus(): void }) {
    return (
        <button
            type="button"
            className="icon-btn icon-btn--sm"
            aria-label={label}
            title={label}
            disabled={!boleh}
            onClick={onHapus}
        >
            <TrashIcon aria-hidden="true" />
        </button>
    );
}

export const Tertutup = ({ children }: { children: ReactNode }) => (
    <p className="small pan-jawab__tutup">
        <LockSimpleIcon aria-hidden="true" />
        {children}
    </p>
);

export const ganti = (xs: readonly Item[], id: string, text: string): Item[] =>
    xs.map((x) => (x.id === id ? { ...x, text } : x));
