/**
 * Module access on the client: which modules and journals this viewer may open. The API is the real gate; this only tells
 * a visitor or a student before they try. An assistant sees every module, open or not.
 */

export interface AksesState {
    terbuka: number[];
    asisten: boolean;
    /** Modules whose full journal this viewer may open: their running
     *  session's, and the history of ones they did once it is open (module/access.ts
     *  statusRiwayat; all four for an assistant, none signed out). */
    jurnal: number[];
    /** Modules they did a practicum of, modules whose history is
     *  open to Praktikan, and whether the practicum is finalized. */
    diikuti: number[];
    riwayat: number[];
    final: boolean;
}

let cached: Promise<AksesState> | null = null;

/** The public list is cached at Vercel's edge for up to 45 s, so an Asisten
 *  reads the uncached `?meta=1` one: right after a switch flips, the cached
 *  copy still holds the old list and would flip it back on screen. */
async function terbukaUntuk(asisten: boolean, segar: boolean): Promise<number[] | null> {
    const url = asisten ? "/api/session/akses?meta=1" : `/api/session/akses${segar ? "?segar=1" : ""}`;
    const d = await fetch(url)
        .then((r) => r.json())
        .catch(() => null);
    return Array.isArray(d?.terbuka) ? d.terbuka : null;
}

/** Fetched once per page (astro:page-load resets the module-level cache
 *  via the `reset` param some callers pass), never per card -- the index
 *  page alone can have four module cards asking the same question. */
/** `segar`: after a live update, read past the edge cache. */
export function getAksesState(reset = false, segar = false): Promise<AksesState> {
    if (reset) cached = null;
    if (!cached) {
        cached = Promise.all([
            fetch("/api/auth/me")
                .then((r) => r.json())
                .catch(() => null),
            fetch("/api/session/jurnal")
                .then((r) => r.json())
                .catch(() => null),
        ]).then(async ([me, jurnal]) => {
            const asisten = Boolean(me?.ok && me?.role === "asisten");
            const bisa: number[] = Array.isArray(jurnal?.jurnal) ? jurnal.jurnal : [];
            const umum = (await terbukaUntuk(asisten, segar)) ?? [1];
            // A Praktikan's own journals count as open to them: for a real one
            // they always are already; for a Mode TOT dummy they are the TOT
            // session's module, which may be closed to everyone else.
            const terbuka = asisten ? umum : [...new Set([...umum, ...bisa])].sort((a, b) => a - b);
            const daftar = (v: unknown) => (Array.isArray(v) ? (v as number[]) : []);
            return {
                terbuka,
                asisten,
                jurnal: bisa,
                diikuti: daftar(jurnal?.diikuti),
                riwayat: daftar(jurnal?.riwayat),
                final: jurnal?.final === true,
            };
        });
    }
    return cached;
}
