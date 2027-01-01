/**
 * A seat that isn't the default pairing that date (user, 2026-10-21): a
 * cover's badge (violet like the Schedule's cover chips, dashed for a
 * Volunteer) saying whose seat it is, or a Regular's own seat handed over
 * (grey) or excused with nobody covering (amber).
 */
import type { Lang } from "../../lib/kelas";
import type { GantiKursi, KursiSaya } from "../../lib/penugasan-minggu";

const S = {
    id: {
        pengganti: (k: string | null) => (k ? `Pengganti ${k}` : "Pengganti"),
        sukarela: (k: string | null) => (k ? `Sukarela ${k}` : "Sukarela"),
        gantiTip: (jenis: string, k: string | null) =>
            k
                ? `Bukan pasangan bawaan. Menggantikan ${k} sebagai ${jenis}.`
                : `Bukan pasangan bawaan. Mengisi kursi kosong sebagai ${jenis}.`,
        kind: { pengganti: "Pengganti", sukarela: "Sukarela" },
        lepas: (k: string) => `Diganti ${k}`,
        lepasTip: (k: string) => `Kelompok bawaanmu, dipegang ${k} hari itu.`,
        izin: "Izin",
        izinTip: "Kelompok bawaanmu. Kamu izin dan belum ada pengganti.",
    },
    en: {
        pengganti: (k: string | null) => (k ? `Sub for ${k}` : "Substitute"),
        sukarela: (k: string | null) => (k ? `Volunteer for ${k}` : "Volunteer"),
        gantiTip: (jenis: string, k: string | null) =>
            k
                ? `Not the default pairing. Covering ${k} as a ${jenis}.`
                : `Not the default pairing. Filling an open seat as a ${jenis}.`,
        kind: { pengganti: "Substitute", sukarela: "Volunteer" },
        lepas: (k: string) => `Covered by ${k}`,
        lepasTip: (k: string) => `Your own group, held by ${k} that day.`,
        izin: "Excused",
        izinTip: "Your own group. You're excused and nobody covers it yet.",
    },
} as const;

/** `nomor`: name the group too, for a slot with several of mine. */
/** A cover's words alone ("Sukarela LAD"), for a v2 badge. */
export const gantiLabel = (ganti: GantiKursi, lang: Lang) => S[lang][ganti.jenis](ganti.untuk);

/** A "my slots" entry's badge: a cover, or my own seat handed over.
 *  `sebut`: name the group, when the slot has several of mine. */
/** A seat of mine that is not the usual one, in words: a cover I give, or mine held by somebody else. */
export function kursiLabel(k: KursiSaya, lang: Lang): string | null {
    const t = S[lang];
    if (k.ganti) return gantiLabel(k.ganti, lang);
    return k.lepas ? (k.lepas.kode ? t.lepas(k.lepas.kode) : t.izin) : null;
}
