/**
 * Abaikan (owner, 2026-12-29): a person may put aside anything that waits for them, and it then counts as done for them
 * alone. What was put aside is a key that names the thing AND its state, so the same thing in a new state (another group
 * unsent, a new failed job) is a new key and shows again. Kept per person in `pengaturan` (api/_lib/abaikan.ts).
 */

/** The parts a key is made of, after its kind: ids, states, group lists. */
export const KUNCI_ABAIKAN = /^[a-z]{2,12}(:[A-Za-z0-9_.-]{1,80}){1,4}$/;
/** One request may put aside a whole list. */
export const MAKS_ABAIKAN = 500;
/** Longer than a semester: by then the thing itself is gone. */
export const HARI_ABAIKAN = 200;

export const kunciTunggu = (x: { k: string; sesiId: number; nomor: number[]; kurang?: string[] }) =>
    `${x.k}:${x.sesiId}:${x.nomor.join("-") || "0"}${x.kurang?.length ? `:${x.kurang.join("-")}` : ""}`;
export const kunciRobot = (tugasId: number) => `robot:${tugasId}`;
/** The same difference is the same key in Menunggumu and in Cocokkan Nilai. */
export const kunciBaca = (sesiId: number, nomor: number, status: string) => `baca:${sesiId}:${nomor}:${status}`;
export const kunciBap = (id: number) => `bap:${id}`;
export const kunciBantu = (jadwalId: number, tanggal: string, saya: string | null) =>
    `bantu:${jadwalId}:${tanggal}:${saya ?? "butuh"}`;

type Grup = { sesiId: number; nomor: number; robot?: string | null };
/** One group in the score bar on every page; a failed robot job is its own state. */
export const kunciGrup = (g: Grup) => `${g.robot === "gagal" ? "gagal" : "grup"}:${g.sesiId}:${g.nomor}`;
/** The groups the score bar still names: not those put aside there, nor in Menunggumu (kunciTunggu lists its groups). */
export function sisaGrup<G extends Grup>(grup: G[], punya: string[]): G[] {
    const diam = new Set(
        punya.flatMap((k) => {
            const [jenis, sesi, nomor] = k.split(":");
            return /^(kirim|nilai|simpan|pj|lupa|grup)$/.test(jenis!)
                ? nomor!.split("-").map((n) => `grup:${sesi}:${n}`)
                : [k];
        }),
    );
    return grup.filter((g) => !diam.has(kunciGrup(g)));
}

/** The keys of a request body, or null when it is not one. */
export function bacaPermintaan(b: unknown): { kunci: string[]; abai: boolean } | null {
    const x = b as { kunci?: unknown; abai?: unknown } | null;
    if (!x || typeof x.abai !== "boolean" || !Array.isArray(x.kunci)) return null;
    const kunci = [...new Set(x.kunci)];
    if (!kunci.length || kunci.length > MAKS_ABAIKAN) return null;
    return kunci.every((k): k is string => typeof k === "string" && KUNCI_ABAIKAN.test(k))
        ? { kunci, abai: x.abai }
        : null;
}
