/**
 * The group number people read (parallel sessions, src/lib/session/parallel.ts). A session started next to
 * others stores its groups after theirs, so the number stays unique in code, boards and telemetry; people
 * see the session's own number from 1. A page shows one session at a time: the place that loads it calls
 * `aturKelompokDari` with its `kelompokDari`, and every group label renders `tampil(nomor)`. The server never
 * sets it, so there it stays the stored number.
 */
let dari = 0;
let paku: number | null = null;

/** The session in view; 0 (or nothing) for a session from 0 and for any view of no session. */
export function aturKelompokDari(n: number | null | undefined): void {
    dari = n && n > 0 ? n : 0;
}

/** A page about one past session keeps its own numbers whatever the running session sets; `null` lets go. */
export function pakuKelompokDari(n: number | null): void {
    paku = n;
}

/**
 * The number people see for stored group `nomor`. A number at or below the offset is shown as stored. A view
 * of a session other than the running one (Laporan) passes that session's own `kelompokDari`.
 */
export function tampil(nomor: number, kelompokDari: number = paku ?? dari): number {
    return nomor > kelompokDari ? nomor - kelompokDari : nomor;
}
