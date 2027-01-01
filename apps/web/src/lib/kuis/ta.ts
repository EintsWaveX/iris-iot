/**
 * A player's final TA score, 0 to 100. It is mostly about being right: by the default rules each right answer is worth 80 and answering
 * fast adds up to 20 more (the same speed as the live points, without the streak bonus). A wrong or empty answer is worth 0. The sum is
 * divided by the number of questions and rounded up.
 *
 * Everything here is whole numbers ("units": 5000 for a full right answer, so 50 units = 1 point of TA per question) so a clean 80 never
 * turns into 81 through floating point error.
 */
const UNIT_PER_NILAI = 50;

/** The TA units of one right answer: `cepat` 1 is at once, 0 the last moment; `porsi` is how many of the 100 depend on speed. */
export function unitTA(cepat: number, porsi: number): number {
    const c = Math.min(1, Math.max(0, cepat));
    return (100 - porsi) * UNIT_PER_NILAI + Math.round(c * porsi * UNIT_PER_NILAI);
}

/** TA score, 0 to 100, from a player's summed units and the number of questions played. */
export function nilaiTA(unit: number, jumlahSoal: number): number {
    if (!(jumlahSoal > 0) || !(unit > 0)) return 0;
    const nilai = Math.ceil(Math.round(unit) / (jumlahSoal * UNIT_PER_NILAI));
    return Math.min(100, Math.max(0, nilai));
}
