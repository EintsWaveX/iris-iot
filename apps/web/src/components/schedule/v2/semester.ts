/** The semesters a schedule can be opened for, and how they are named. */
import type { Jx } from "../strings";

const urut = (s: string) => {
    const [y, j] = s.split("-");
    return Number(y) * 2 + (j === "ganjil" ? 1 : 0);
};
const dariUrut = (n: number) => `${Math.floor(n / 2)}-${n % 2 ? "ganjil" : "genap"}`;
/** The first semester the app knows. */
const PERTAMA = urut("2026-ganjil");

/** The one before `kini`, `kini`, and the next two. */
export const semesterPilihan = (kini: string): string[] =>
    [-1, 0, 1, 2]
        .map((d) => urut(kini) + d)
        .filter((n) => n >= PERTAMA)
        .map(dariUrut);

export function labelSemester(s: string, t: Jx): string {
    const n = Number(s.slice(0, 4));
    return s.endsWith("ganjil") ? t.semesterLabel(true, n, n + 1) : t.semesterLabel(false, n - 1, n);
}
