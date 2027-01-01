/** Whose session a report shows. A running session is the live roster; an ended one is its own snapshot (sesi_anggota), because the next
 *  slot's students replace the live roster and a parallel session's groups are switched off when it ends. */
import { dalamRentang } from "../../src/lib/sesi-paralel.js";
import { durasiSesi } from "../../src/lib/jadwal.js";

interface Anggota {
    kelompokId: number;
    nim: string;
    nama: string;
}

export function rosterLaporan<G extends { id: number; nomor: number; aktif: boolean }>(
    semua: G[],
    live: Anggota[],
    snap: { nomor: number; nim: string; nama: string }[],
    s: { status: string; kelompokDari: number; jumlahKelompok: number },
): { groups: G[]; members: Anggota[] } {
    const milik = semua.filter((g) => dalamRentang(g.nomor, s));
    if (s.status === "berjalan" || !snap.length) return { groups: milik.filter((g) => g.aktif), members: live };
    const idOf = new Map(milik.map((g) => [g.nomor, g.id]));
    return {
        groups: milik.filter((g) => snap.some((x) => x.nomor === g.nomor)),
        members: snap.flatMap((x) =>
            idOf.has(x.nomor) ? [{ kelompokId: idOf.get(x.nomor)!, nim: x.nim, nama: x.nama }] : [],
        ),
    };
}

/** How an ended session ended, from its events, oldest first. Only Akhiri leaves a name; null when another start replaced it. */
export function akhirSesi(
    events: { jenis: string; aktorNim: string }[],
    s: { status: string; durasiDetik: number | null; durasiMenit: number },
): { cara: "asisten"; nim: string } | { cara: "waktu" } | null {
    if (s.status !== "selesai") return null;
    const last = events.filter((e) => e.jenis === "akhiri" || e.jenis === "lanjutkan").at(-1);
    if (last?.jenis === "akhiri") return { cara: "asisten", nim: last.aktorNim };
    return (s.durasiDetik ?? 0) >= durasiSesi(s) * 60 ? { cara: "waktu" } : null;
}
