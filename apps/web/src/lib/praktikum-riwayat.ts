/**
 * Praktikummu rows (Phase 21, f13): each row opens its summary, and only the
 * newest practicum offers Beri Umpan Balik, while it still waits for it.
 */
import { daftarModul } from "./penugasan-modul";

interface Baris {
    sesiId: number;
    tanggal: string;
    status: string;
    sudahUmpanBalik: boolean;
}

/** The session id of the row that offers feedback, if any. */
export function umpanDi(list: Baris[]): number | null {
    const terbaru = list.reduce<Baris | null>((a, b) => (a === null || b.tanggal > a.tanggal ? b : a), null);
    return terbaru && terbaru.status === "selesai" && !terbaru.sudahUmpanBalik ? terbaru.sesiId : null;
}

/** The semester's modules, and any other they did: the count can be lowered after a module ran. */
const modulDari = (list: { modul: number }[], jumlah?: number) =>
    [...new Set([...daftarModul(jumlah), ...list.map((x) => x.modul)])].sort((a, b) => a - b);

/** One card per module: its latest practicum (a make-up replaces the first), or none yet. */
export function kartuModul<T extends { modul: number; tanggal: string; status: string; sesiId: number }>(
    list: T[],
    jumlah?: number,
): { modul: number; sesi: T | null }[] {
    const ikut = list
        .filter((x) => x.status !== "batal")
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.sesiId - a.sesiId);
    return modulDari(ikut, jumlah).map((modul) => ({
        modul,
        sesi: ikut.find((x) => x.modul === modul) ?? null,
    }));
}

/** Nilaiku's rows: per module of the semester one per attended session (oldest first), or one empty row. */
export function barisNilai<T extends { modul: number; tanggal: string }>(
    list: T[],
    jumlah?: number,
): { modul: number; sesi: T | null }[] {
    return modulDari(list, jumlah).flatMap<{ modul: number; sesi: T | null }>((modul) => {
        const punya = list.filter((x) => x.modul === modul).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
        return punya.length ? punya.map((sesi) => ({ modul, sesi })) : [{ modul, sesi: null }];
    });
}
