/**
 * Parallel sessions (owner, 2026-12-15): reguler and susulan sessions may run at the same time, at most one
 * of them Module 4 and never next to a TOT, whose own start waits for the running ones; any other start ends every running session.
 * A parallel session's groups are stored after the groups already running (`sesi.kelompok_dari` is the
 * offset), so `kelompok.nomor` never collides, and people see the session's own number from 1.
 *
 * Pure rules only: no database, no server imports, so the client shares `nomorTampil`.
 */

export interface SesiRingkas {
    id: number;
    jenis: "reguler" | "susulan" | "tot";
    modul: number;
    kelompokDari: number;
    jumlahKelompok: number;
}

/** May `baru` start alongside every session in `berjalan` (instead of ending them)? */
export function bolehParalel(
    baru: { jenis: string; modul: number },
    berjalan: Pick<SesiRingkas, "jenis" | "modul">[],
): boolean {
    if (berjalan.length === 0 || baru.jenis === "tot") return false;
    if (berjalan.some((s) => s.jenis === "tot")) return false;
    const modul4 = berjalan.filter((s) => s.modul === 4).length + (baru.modul === 4 ? 1 : 0);
    return modul4 <= 1;
}

/**
 * Where a new parallel session of `jumlah` groups starts: the first free gap that fits, from 0 up, so a
 * range freed by a session that ended is used again (a susulan holding 6-8 leaves 1-5 to the next slot).
 */
export function kelompokDariBaru(
    berjalan: Pick<SesiRingkas, "kelompokDari" | "jumlahKelompok">[],
    jumlah: number,
): number {
    const calon = [0, ...berjalan.map((s) => s.kelompokDari + s.jumlahKelompok)].sort((a, b) => a - b);
    const bebas = (dari: number) =>
        berjalan.every((s) => {
            const r = rentangKelompok(s);
            return dari + jumlah < r.dari || dari + 1 > r.sampai;
        });
    return calon.find(bebas) ?? Math.max(...calon);
}

/** The stored group numbers a session owns, both ends included. */
export function rentangKelompok(s: { kelompokDari: number; jumlahKelompok: number }): {
    dari: number;
    sampai: number;
} {
    return { dari: s.kelompokDari + 1, sampai: s.kelompokDari + s.jumlahKelompok };
}

/** The group number people see: the session's own, from 1. */
export function nomorTampil(nomor: number, s: { kelompokDari: number }): number {
    return nomor - s.kelompokDari;
}

/** Must a session's group lists keep to its range? Never for a lone session from 0, which stays as before. */
export function perluSaring(s: { kelompokDari: number }, jumlahBerjalan: number): boolean {
    return s.kelompokDari > 0 || jumlahBerjalan > 1;
}

/** Would `s` with `jumlahBaru` groups overlap the range of any session in `lain`? */
export function bentrokRentang(
    s: Pick<SesiRingkas, "id" | "kelompokDari">,
    jumlahBaru: number,
    lain: Pick<SesiRingkas, "id" | "kelompokDari" | "jumlahKelompok">[],
): boolean {
    const r = rentangKelompok({ kelompokDari: s.kelompokDari, jumlahKelompok: jumlahBaru });
    return lain.some((o) => {
        if (o.id === s.id) return false;
        const x = rentangKelompok(o);
        return r.dari <= x.sampai && x.dari <= r.sampai;
    });
}

/** Who is asking, as far as picking a session goes (the signed-in cookie). */
export interface PenanyaSesi {
    role: "asisten" | "praktikan";
    nim: string;
    sesiId?: number | null;
}

/**
 * Which running session a request means. `berjalan` is newest first. With one or none running the answer
 * is the same as before parallel sessions; with several: the praktikan's own (their cookie), then the one
 * an Asisten picked in the Konsol (`diminta`), then one they are assigned to, then the newest.
 */
export function pilihSesi<T extends { id: number }>(
    berjalan: T[],
    siapa: PenanyaSesi | null,
    diminta: number | null,
    asistenDi: Map<number, Set<string>>,
): T | null {
    if (berjalan.length <= 1) return berjalan[0] ?? null;
    const cari = (id: number | null | undefined) => berjalan.find((s) => s.id === id);
    if (siapa?.role === "praktikan") return cari(siapa.sesiId) ?? berjalan[0];
    if (siapa?.role === "asisten") {
        const nim = siapa.nim;
        return cari(diminta) ?? berjalan.find((s) => asistenDi.get(s.id)?.has(nim)) ?? berjalan[0];
    }
    return berjalan[0];
}

/** Did a session running a minute ago (`lalu`, ids) stop running (`kini`)? Unknown before the first minute. */
export function adaYangBerakhir(lalu: number[] | undefined, kini: number[]): boolean {
    return !!lalu && lalu.some((id) => !kini.includes(id));
}

/**
 * Reopening an ended session (Lanjutkan) while others run: alongside them when the parallel rule allows and
 * its group numbers are still free; refused when a newer session took them (so nobody else is ended);
 * otherwise it ends the running ones, as it always did.
 */
export function caraLanjut(s: SesiRingkas, berjalan: SesiRingkas[]): "paralel" | "akhiri" | "bentrok" {
    if (!bolehParalel(s, berjalan)) return "akhiri";
    return bentrokRentang(s, s.jumlahKelompok, berjalan) ? "bentrok" : "paralel";
}

/** The range a session's group lists keep to, or null for a lone session from 0 (no filter, as before). */
export function saringNomor(
    s: { kelompokDari: number; jumlahKelompok: number },
    jumlahBerjalan: number,
): { dari: number; sampai: number } | null {
    return perluSaring(s, jumlahBerjalan) ? rentangKelompok(s) : null;
}

/** Is stored group `nomor` one of this session's groups? For a session from 0: 1 to its group count. */
export function dalamRentang(nomor: number, s: { kelompokDari: number; jumlahKelompok: number }): boolean {
    const r = rentangKelompok(s);
    return nomor >= r.dari && nomor <= r.sampai;
}

/** Is `nomor` kept by the filter `saringNomor` gave (null: no filter, everything is kept)? */
export function dalamSaring(nomor: number, r: { dari: number; sampai: number } | null): boolean {
    return !r || (nomor >= r.dari && nomor <= r.sampai);
}

/** Of the running sessions, the one that holds stored group `nomor`; a lone one answers for any number. */
export function pilihUntukNomor<T extends { kelompokDari: number; jumlahKelompok: number }>(
    berjalan: T[],
    nomor: number,
): T | null {
    if (berjalan.length <= 1) return berjalan[0] ?? null;
    return berjalan.find((s) => dalamRentang(nomor, s)) ?? null;
}

/**
 * Does a new session of `jumlah` groups still fit next to the running ones? One lab: a kit per group, and
 * group numbers (telemetry, star names, colours, the code's identity) go up to `maks` (KELOMPOK_MAKS).
 */
export function cukupNomor(
    berjalan: Pick<SesiRingkas, "kelompokDari" | "jumlahKelompok">[],
    jumlah: number,
    maks: number,
): boolean {
    return kelompokDariBaru(berjalan, jumlah) + jumlah <= maks;
}

/** Group numbers the running sessions use together (what a refused start is told is taken). */
export function kelompokTerpakai(berjalan: Pick<SesiRingkas, "jumlahKelompok">[]): number {
    return berjalan.reduce((n, s) => n + s.jumlahKelompok, 0);
}

/**
 * Does Lanjutkan bring the session's roster back from its own snapshot? Alongside others, and whenever its
 * groups were stored after others (they were switched off when it ended); a session from 0 that ends the
 * running ones comes back on the roster as it stands, as before.
 */
export function pulihkanRoster(cara: "paralel" | "akhiri" | "bentrok", kelompokDari: number): boolean {
    return cara === "paralel" || (cara === "akhiri" && kelompokDari > 0);
}
