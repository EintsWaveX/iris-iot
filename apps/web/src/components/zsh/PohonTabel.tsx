/** Every table as a tree: groups by the first word of the name, then a table's columns and what it is tied to. */
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRightIcon, CaretDownIcon, KeyIcon } from "@phosphor-icons/react";
import { bilangan } from "./zsh";

export interface Tabel {
    nama: string;
    baris: number | null;
    hanyaBaca: boolean;
    /** `ke`: the table this column points to. */
    kolom: { nama: string; tipe: string; kunci: boolean; ke: string | null }[];
}
const awalan = (nama: string) => nama.split("_")[0];

export default function PohonTabel({
    tabel,
    cari,
    pilih,
    terkunci,
    onPilih,
}: {
    tabel: Tabel[];
    cari: string;
    pilih: string;
    /** Unsaved cells: only the chosen table can be used. */
    terkunci: boolean;
    onPilih(nama: string): void;
}) {
    const [buka, setBuka] = useState<ReadonlySet<string>>(new Set());
    const [kelompok, setKelompok] = useState<ReadonlySet<string>>(new Set());
    const terpilih = useRef<HTMLButtonElement>(null);
    const dirujuk = useMemo(() => {
        const m = new Map<string, Set<string>>();
        for (const t of tabel) for (const k of t.kolom) if (k.ke) m.set(k.ke, (m.get(k.ke) ?? new Set()).add(t.nama));
        return m;
    }, [tabel]);
    const grup = useMemo(() => {
        const m = new Map<string, Tabel[]>();
        for (const t of tabel) m.set(awalan(t.nama), [...(m.get(awalan(t.nama)) ?? []), t]);
        return [...m];
    }, [tabel]);
    const ganti = (s: ReadonlySet<string>, x: string, ada: boolean) => {
        const b = new Set(s);
        if (ada) b.add(x);
        else b.delete(x);
        return b;
    };
    useEffect(() => setKelompok((k) => ganti(k, awalan(pilih), true)), [pilih]);
    // `void`: this Chrome answers a promise, which React would call as the clean-up.
    useEffect(() => void terpilih.current?.scrollIntoView({ block: "nearest" }), [pilih, kelompok, cari]);

    const tuju = (nama: string) => (
        <button type="button" className="zsh__link" disabled={terkunci} onClick={() => onPilih(nama)}>
            <ArrowRightIcon aria-hidden="true" />
            {nama}
        </button>
    );
    const satu = (t: Tabel) => {
        const terbuka = buka.has(t.nama);
        return (
            <li key={t.nama}>
                <div className="zsh__tabel">
                    <button
                        type="button"
                        ref={t.nama === pilih ? terpilih : undefined}
                        aria-pressed={t.nama === pilih}
                        disabled={terkunci && t.nama !== pilih}
                        onClick={() => onPilih(t.nama)}
                    >
                        <span className="mono">{t.nama}</span>
                        {t.baris !== null && <span className="small mono">{bilangan(t.baris)}</span>}
                    </button>
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-expanded={terbuka}
                        aria-label={`Isi ${t.nama}`}
                        onClick={() => setBuka((b) => ganti(b, t.nama, !terbuka))}
                    >
                        <CaretDownIcon aria-hidden="true" />
                    </button>
                </div>
                {terbuka && (
                    <ul className="zsh__cabang">
                        {t.kolom.map((k) => (
                            <li key={k.nama}>
                                <span className="mono">{k.nama}</span> <span className="small mono">{k.tipe}</span>
                                {k.kunci && (
                                    <span className="small text-warn">
                                        <KeyIcon aria-hidden="true" /> kunci utama
                                    </span>
                                )}
                                {k.ke && tuju(k.ke)}
                            </li>
                        ))}
                        {dirujuk.has(t.nama) && (
                            <li>
                                <span className="small">Dirujuk oleh</span>
                                {[...dirujuk.get(t.nama)!].map((n) => (
                                    <span key={n}>{tuju(n)}</span>
                                ))}
                            </li>
                        )}
                    </ul>
                )}
            </li>
        );
    };

    if (cari) return <ul>{tabel.filter((t) => t.nama.includes(cari)).map(satu)}</ul>;
    return (
        <ul>
            {grup.map(([g, isi]) =>
                isi.length === 1 ? (
                    satu(isi[0])
                ) : (
                    <li key={g}>
                        <details
                            open={kelompok.has(g)}
                            onToggle={(e) => {
                                const ada = e.currentTarget.open;
                                setKelompok((k) => (k.has(g) === ada ? k : ganti(k, g, ada)));
                            }}
                        >
                            <summary>
                                <CaretDownIcon aria-hidden="true" />
                                <span className="mono">{g}</span>
                                <span className="small">{isi.length} tabel</span>
                            </summary>
                            <ul>{isi.map(satu)}</ul>
                        </details>
                    </li>
                ),
            )}
        </ul>
    );
}
