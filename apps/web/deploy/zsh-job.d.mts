export interface Hasil {
    code: number;
    out: string;
}
export interface Tugas {
    id: string;
    aksi: "cadang" | "uji-setel" | "mulai-ulang" | "pulihkan";
    arg?: string;
}
export interface JobDeps {
    kini(): number;
    ambil(): Promise<string | null>;
    status(s: Record<string, unknown>): Promise<void>;
    sudo(args: string[]): Promise<Hasil>;
    terbaru(): Promise<string | null>;
    /** Keeps this backup under a name of its own, which it returns. */
    pegang(nama: string): Promise<string>;
    lepas(nama: string): Promise<void>;
    /** The setting of Mode Perawatan, as JSON. */
    rawat(): Promise<string>;
    skema(nama: string | null): Promise<string>;
    /** The backup, the setting of Mode Perawatan and the sign-out of every CaAs, in one transaction. */
    pulihkan(nama: string, rawat: string): Promise<Hasil>;
    /** The rights of ZSH's two logins. */
    peran(): Promise<Hasil>;
}
export const LAYANAN: string[];
export const NAMA_CADANGAN: RegExp;
export function cekTugas(v: unknown): Tugas | null;
export function saringDaftar(toc: string): string;
export function sidikSkema(sql: string): string;
export function jalankan(d: JobDeps): Promise<void>;
export function nyata(env?: Record<string, string | undefined>): JobDeps;
