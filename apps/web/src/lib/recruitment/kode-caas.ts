/**
 * Kode CaAs (DECISIONS 30): the code a CaAs signs in with, beside their NIM. A
 * letter for the jurusan and random digits (E07). It is short and stands in the
 * Panitia's lists, so what guards it is the lock on wrong tries (kunciCaas).
 * Pure; api/_lib/recruitment-akun.ts reads the rows and does the counting.
 */
import { isObj } from "../guards.js";

export interface JurusanKode {
    /** What biodata.prodi holds; it never changes once candidates have it */
    prodi: string;
    huruf: string;
    nama: string;
}
/** The setting `kodeCaas`. Changing it never rewrites a code already given. */
export interface KodeCaas {
    digit: number;
    jurusan: JurusanKode[];
}

export const DIGIT_MIN = 2;
export const DIGIT_MAX = 4;
const JURUSAN_MAX = 12;

export const KODE_CAAS_DEF: KodeCaas = {
    digit: 2,
    jurusan: [
        { prodi: "te", huruf: "E", nama: "Teknik Elektro" },
        { prodi: "tt", huruf: "T", nama: "Teknik Telekomunikasi" },
        { prodi: "tb", huruf: "B", nama: "Teknik Biomedis" },
    ],
};

export function cekKodeCaas(v: unknown): KodeCaas | null {
    if (!isObj(v) || !Array.isArray(v.jurusan)) return null;
    const digit = v.digit;
    if (typeof digit !== "number" || !Number.isInteger(digit)) return null;
    if (digit < DIGIT_MIN || digit > DIGIT_MAX) return null;
    if (!v.jurusan.length || v.jurusan.length > JURUSAN_MAX) return null;
    const jurusan: JurusanKode[] = [];
    for (const j of v.jurusan as unknown[]) {
        if (!isObj(j)) return null;
        const huruf = typeof j.huruf === "string" ? j.huruf.trim().toUpperCase() : "";
        const nama = typeof j.nama === "string" ? j.nama.trim().replace(/\s+/g, " ") : "";
        if (typeof j.prodi !== "string" || !/^[a-z0-9]{2,12}$/.test(j.prodi)) return null;
        if (!/^[A-Z]$/.test(huruf) || !nama || nama.length > 60) return null;
        if (jurusan.some((x) => x.huruf === huruf || x.prodi === j.prodi)) return null;
        jurusan.push({ prodi: j.prodi, huruf, nama });
    }
    return { digit, jurusan };
}

/** A typed code as it is stored, or null when it cannot be one. */
export function rapikanKode(v: unknown): string | null {
    const k = typeof v === "string" ? v.replace(/\s/g, "").toUpperCase() : "";
    return new RegExp(`^[A-Z]\\d{${DIGIT_MIN},${DIGIT_MAX}}$`).test(k) ? k : null;
}

/** A free code for this jurusan, drawn by `acak(n)` (0 to n - 1); null without a letter or when the letter is full. */
export function kodeBaru(
    set: KodeCaas,
    prodi: string | undefined,
    terpakai: ReadonlySet<string>,
    acak: (n: number) => number,
): string | null {
    const huruf = set.jurusan.find((j) => j.prodi === prodi)?.huruf;
    if (!huruf) return null;
    const bebas = Array.from({ length: 10 ** set.digit }, (_, i) => huruf + String(i).padStart(set.digit, "0")).filter(
        (k) => !terpakai.has(k),
    );
    return bebas.length ? bebas[acak(bebas.length)] : null;
}

/** Wrong codes for one NIM in a day, from anywhere, before only the Panitia can open it again. */
export const GAGAL_SEHARI = 10;
/** NIMs one address may fail on in JENDELA_ALAMAT_MENIT without signing in to them. */
export const NIM_PER_ALAMAT = 10;
export const JENDELA_ALAMAT_MENIT = 15;
const PERCOBAAN = 2;

/**
 * Where one NIM stands from one address, by its wrong codes since the last
 * right one: two tries, then a wait of 30 s that doubles with every further
 * two, up to 30 minutes.
 */
export function kunciCaas(gagal: readonly Date[], now: number): { sisa: number; detik: number } {
    const n = gagal.length;
    if (!n || n % PERCOBAAN) return { sisa: PERCOBAAN - (n % PERCOBAAN), detik: 0 };
    const tunggu = Math.min(30 * 2 ** (n / PERCOBAAN - 1), 30 * 60);
    const terakhir = Math.max(...gagal.map((d) => d.getTime()));
    const detik = Math.max(0, Math.ceil((terakhir + tunggu * 1000 - now) / 1000));
    return { sisa: detik ? 0 : PERCOBAAN, detik };
}
