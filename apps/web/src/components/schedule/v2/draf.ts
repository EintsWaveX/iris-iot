import { useEffect, useRef, useState } from "react";
import type { JadwalRow } from "../types";

const beda = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);

/**
 * Unsaved edits over many slots (Per Modul, Atur dengan Seret, Tim): only the slots I touched, one step per change.
 * When a colleague saves a slot I am editing, every step takes their change over (`gabung`), so neither a save nor an undo brings the old one back.
 */
export function useDraf<T, R extends { id: number } = JadwalRow>(
    rows: R[],
    simpanan: (j: R) => T,
    gabung: (lama: R, draf: T, baru: R) => T,
) {
    type Draf = Record<number, T>;
    const [langkah, setLangkah] = useState<Draf[]>([]);
    const draf = langkah.at(-1) ?? {};
    const versi = JSON.stringify(rows);
    const lama = useRef(rows);
    useEffect(() => {
        const dulu = new Map(lama.current.map((j) => [j.id, j]));
        lama.current = rows;
        setLangkah((x) => {
            const baru = x.map(
                (d) =>
                    Object.fromEntries(
                        rows
                            .filter((j) => d[j.id] && dulu.has(j.id))
                            .map((j) => [j.id, gabung(dulu.get(j.id)!, d[j.id]!, j)]),
                    ) as Draf,
            );
            return baru.length && rows.some((j) => baru.at(-1)![j.id] && beda(baru.at(-1)![j.id], simpanan(j)))
                ? baru
                : [];
        });
    }, [versi]);
    return {
        draf,
        isi: (j: R): T => draf[j.id] ?? simpanan(j),
        /** The slots that differ from what is saved. */
        berubah: rows.filter((j) => draf[j.id] && beda(draf[j.id], simpanan(j))),
        ubah: (f: (d: Draf) => Draf) => setLangkah((x) => [...x, f(x.at(-1) ?? {})]),
        urungkan: () => setLangkah((x) => x.slice(0, -1)),
        buang: () => setLangkah([]),
    };
}
