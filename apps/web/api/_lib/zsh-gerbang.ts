/** Which lock of ZSH refuses a request. Every /api/zsh call passes here first, and nothing else decides. */
import { setAksesDari } from "./zsh-akses.js";
import { urusanBasis } from "./zsh-db.js";
import { bolehTulis, keadaanSesi, rahasiaDari, type SesiZsh } from "./zsh-sesi.js";

/** Everything ZSH needs from the environment, or null: with one setting missing or unusable there is no ZSH at all. */
export function setelanZsh(env: Record<string, string | undefined>) {
    const [akses, rahasia, basis] = [setAksesDari(env), rahasiaDari(env), urusanBasis(env)];
    return akses && rahasia && basis ? { akses, rahasia, basis } : null;
}

/** What an action needs: only Access (to sign in), any sign-in (a locked one too), an open one, or a fresh code. */
export type Perlu = "akses" | "sesi" | "baca" | "tulis";

export interface Kunci {
    nyala: boolean;
    metode: string | undefined;
    asal: string | undefined;
    host: string | undefined;
    akses: boolean;
    sesi: Pick<SesiZsh, "mulai" | "aktif" | "kodePada" | "terkunci" | "selesai"> | null;
}

const hostDari = (asal: string | undefined) => {
    try {
        return new URL(asal ?? "").host;
    } catch {
        return null;
    }
};

export function tolakan(k: Kunci, perlu: Perlu, kini: number): { status: number; kode: string } | null {
    if (!k.nyala) return { status: 404, kode: "tidak_ditemukan" };
    if (k.metode !== "POST") return { status: 405, kode: "metode_tidak_diizinkan" };
    if (!k.host || hostDari(k.asal) !== k.host) return { status: 403, kode: "asal_lain" };
    if (!k.akses) return { status: 403, kode: "akses" };
    if (perlu === "akses") return null;
    const keadaan = k.sesi ? keadaanSesi(k.sesi, kini) : "habis";
    if (keadaan === "habis") return { status: 401, kode: "masuk" };
    if (perlu === "sesi") return null;
    if (keadaan === "terkunci") return { status: 401, kode: "terkunci" };
    if (perlu === "tulis" && !bolehTulis(k.sesi!, kini)) return { status: 403, kode: "perlu_kode" };
    return null;
}
