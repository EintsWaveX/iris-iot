/** The shifts of Wawancara read as a whole: who is at two places at once, whose pair is short, and how much each Asisten has. */
import type { IvCrewSlot } from "./iv-client";

export type JadwalSlot = Omit<IvCrewSlot, "booths"> & {
    booths: (IvCrewSlot["booths"][number] & { pair: string[] })[];
};
type Booth = JadwalSlot["booths"][number];
type Tempat = { slot: JadwalSlot; booth: Booth };

const bersamaan = (a: { startsAt: string; endsAt: string }, b: { startsAt: string; endsAt: string }) =>
    a.startsAt < b.endsAt && b.startsAt < a.endsAt;
export const kurang = (pair: readonly string[], per: number) => Math.max(0, per - pair.length);

/** Everybody with two CaAs at the same hour; being PJ next to it is fine. */
export function bentrok(slots: readonly JadwalSlot[]): { nim: string; di: Tempat[] }[] {
    const tempat = new Map<string, Tempat[]>();
    for (const slot of slots)
        for (const booth of slot.booths)
            for (const nim of booth.pair) tempat.set(nim, [...(tempat.get(nim) ?? []), { slot, booth }]);
    return [...tempat].flatMap(([nim, semua]) => {
        const di = semua.filter((x) => semua.some((y) => y.booth !== x.booth && bersamaan(x.slot, y.slot)));
        return di.length ? [{ nim, di }] : [];
    });
}

export function muatan(slots: readonly JadwalSlot[]): Map<string, number> {
    const n = new Map<string, number>();
    for (const nim of slots.flatMap((s) => s.booths.flatMap((b) => b.pair))) n.set(nim, (n.get(nim) ?? 0) + 1);
    return n;
}

/** What `nim` already does during `saat`, apart from the CaAs whose pair is being filled. */
export function tugas(
    slots: readonly JadwalSlot[],
    saat: JadwalSlot,
    nim: string,
    kecuali?: number,
): { apa: "uji"; room: string; nama: string } | { apa: "pj" | "siaga"; room: string } | null {
    const jamIni = slots.filter((s) => bersamaan(s, saat));
    for (const s of jamIni)
        for (const b of s.booths)
            if (b.id !== kecuali && b.pair.includes(nim)) return { apa: "uji", room: s.room, nama: b.nama };
    const pj = jamIni.find((s) => [s.pjOut, s.pjIn, ...Object.values(s.lain ?? {})].some((x) => x.includes(nim))),
        siaga = jamIni.find((s) => s.penguji.includes(nim));
    return pj ? { apa: "pj", room: pj.room } : siaga ? { apa: "siaga", room: siaga.room } : null;
}
