/** Picking Asisten: a search field over a list where a press picks or drops somebody. */
import { useState } from "react";
import { CheckIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import { TS } from "../tesStrings";
import type { Orang } from "./bantu";

export default function PilihOrang({
    lang,
    label,
    hint,
    people,
    value,
    onChange,
    ket,
}: {
    lang: Lang;
    label: string;
    hint: string;
    people: Orang[];
    value: string[];
    onChange(nims: string[]): void;
    /** What somebody already does, under the name */ ket?(nim: string): string | null;
}) {
    const t = TS[lang].atur;
    const [cari, setCari] = useState("");
    // Whoever was in when this opened stands on top; nobody jumps while they are being picked.
    const [awal] = useState(value);
    const q = cari.trim().toLowerCase();
    const tampil = people.filter((p) => p.kode.toLowerCase().startsWith(q) || p.nama.toLowerCase().includes(q));
    const urut = [...tampil.filter((p) => awal.includes(p.nim)), ...tampil.filter((p) => !awal.includes(p.nim))];
    return (
        <div className="pan-grup" role="group" aria-label={label}>
            <span className="flex items-baseline justify-between gap-3">
                <span className="lbl">{label}</span>
                <span className="small pan-pilih__n" aria-live="polite">
                    {t.dipilih(value.length)}
                </span>
            </span>
            {hint && <span className="small">{hint}</span>}
            <label className="field">
                <MagnifyingGlassIcon aria-hidden="true" />
                <input
                    type="search"
                    value={cari}
                    placeholder={t.cari}
                    aria-label={`${label}: ${t.cari}`}
                    onChange={(e) => setCari(e.target.value)}
                />
            </label>
            <div className="pan-pilih">
                {urut.map((p) => {
                    const on = value.includes(p.nim);
                    return (
                        <button
                            key={p.nim}
                            type="button"
                            aria-pressed={on}
                            onClick={() => onChange(on ? value.filter((x) => x !== p.nim) : [...value, p.nim])}
                        >
                            <b>{p.kode}</b>
                            <span>
                                {p.nama}
                                {ket?.(p.nim) && <small>{ket(p.nim)}</small>}
                            </span>
                            {on && <CheckIcon aria-hidden="true" />}
                        </button>
                    );
                })}
                {!urut.length && <p className="small">{t.takAda}</p>}
            </div>
        </div>
    );
}
