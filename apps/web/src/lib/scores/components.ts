/**
 * The grading components, in the column order of the SeeLabs "Input Nilai Praktikum" form (TP = Tugas Pendahuluan, TA
 * = Tugas Awal, D1 to D4 = activities during the module, L1 and L2 = Laporan). Kept apart from the schema so client
 * code never pulls drizzle into the browser bundle.
 */
export const NILAI_KOMPONEN = ["TP", "TA", "D1", "D2", "D3", "D4", "L1", "L2"] as const;
export type NilaiKomponen = (typeof NILAI_KOMPONEN)[number];
