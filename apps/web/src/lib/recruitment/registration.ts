/**
 * Registration as the committee sets it (Panitia, Pendaftaran): where the form and the CaAs LINE group are, which
 * batches may join, and how many applicants the lab hopes for. Pure.
 */
import { isObj } from "../guards.js";
import { FORMULIR } from "./google-form.js";

export interface Angkatan {
    dari: number;
    sampai: number;
}

export interface PendaftaranSetting extends Angkatan {
    /** Empty: no button that opens a form */
    formulir: string;
    /** Empty: no button that joins the group */
    grupLine: string;
    /** Applicants the lab hopes for (Ringkasan) */
    target: number;
}

export const PENDAFTARAN_DEF: PendaftaranSetting = {
    formulir: FORMULIR?.url ?? "",
    grupLine: FORMULIR?.grupLine ?? "",
    dari: 2024,
    sampai: 2026,
    target: 100,
};
export const TARGET_MAKS = 2000;
/** The most batches one edition can take, so the list to pick from stays short */
const ANGKATAN_MAKS = 10;

/** A link people will press: https only, or empty. Null when it is neither. */
export function cekTautan(v: unknown): string | null {
    if (typeof v !== "string") return null;
    const t = v.trim();
    if (!t) return "";
    if (t.length > 300 || /\s/.test(t) || !URL.canParse(t)) return null;
    const u = new URL(t);
    return u.protocol === "https:" && u.hostname.includes(".") && !u.username ? t : null;
}

const bulat = (v: unknown, min: number, max: number): v is number =>
    Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

export function cekPendaftaran(v: unknown): PendaftaranSetting | null {
    if (!isObj(v)) return null;
    const formulir = cekTautan(v.formulir);
    const grupLine = cekTautan(v.grupLine);
    const { dari, sampai, target } = v;
    if (formulir === null || grupLine === null) return null;
    if (!bulat(dari, 2000, 2100) || !bulat(sampai, dari, dari + ANGKATAN_MAKS - 1)) return null;
    if (!bulat(target, 1, TARGET_MAKS)) return null;
    return { formulir, grupLine, dari, sampai, target };
}

/** The batches of a setting, oldest first. */
export const daftarAngkatan = ({ dari, sampai }: Angkatan): number[] =>
    Array.from({ length: sampai - dari + 1 }, (_, i) => dari + i);
