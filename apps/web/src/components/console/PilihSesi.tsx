/**
 * Parallel sessions (2026-12-15): which running session this Konsol shows, and a way to start another one
 * while sessions run. One chip per running session when two or more run; the pick rides along on every
 * request as X-Sesi (lib/app.ts aturSesiPilihan), so the whole Konsol follows it. The v2 strip (mockup 04 .sesis):
 * a .seg of chips, then Sesi Lain.
 */
import { PlusIcon } from "@phosphor-icons/react";
import { dict } from "../../lib/app";
import { modulLabel } from "../../lib/labels";
import type { Lang } from "../../lib/kelas";

export interface SesiBerjalan {
    id: number;
    modul: number;
    mulai: string;
    jenis: "reguler" | "susulan" | "tot";
    jumlahKelompok: number;
    kelompokDari: number;
}

export const PS = dict({
    id: {
        judul: "Sesi berjalan",
        chip: (m: string, jam: string, k: number) => `${m} · ${jam} · ${k} kelompok`,
        lain: "Sesi Lain",
        kembali: "Kembali ke sesi berjalan",
    },
    en: {
        judul: "Running sessions",
        chip: (m: string, jam: string, k: number) => `${m} · ${jam} · ${k} groups`,
        lain: "Another Session",
        kembali: "Back to the running session",
    },
});

export default function PilihSesi({
    lang,
    berjalan,
    aktif,
    onPilih,
    onLain,
}: {
    lang: Lang;
    berjalan: SesiBerjalan[];
    aktif: number;
    onPilih: (id: number) => void;
    onLain: () => void;
}) {
    const p = PS[lang];
    return (
        <div className="v2">
            <nav className="wrap sesis" aria-label={p.judul}>
                {berjalan.some((s) => s.id !== aktif) && (
                    <div className="seg" role="group" aria-label={p.judul}>
                        {berjalan.map((s) => (
                            <button
                                key={s.id}
                                type="button"
                                aria-pressed={s.id === aktif}
                                onClick={() => s.id !== aktif && onPilih(s.id)}
                            >
                                {p.chip(modulLabel(s.modul, lang), s.mulai, s.jumlahKelompok)}
                            </button>
                        ))}
                    </div>
                )}
                <button type="button" className="btn btn--small" onClick={onLain}>
                    <PlusIcon aria-hidden="true" />
                    {p.lain}
                </button>
            </nav>
        </div>
    );
}
