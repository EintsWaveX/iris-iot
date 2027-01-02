/**
 * The four answer tiles. Each has a shape as well as a tone, so a colour blind player (or a dim projector) can still tell them
 * apart. The tones are the theme's own (styles/v2/kuis.css), checked for contrast in __tests__/kuis-warna.test.ts.
 */
export type Nada = "danger" | "accent" | "warn" | "ok";
export interface WarnaPilihan {
    nada: Nada;
    bentuk: "segitiga" | "belah-ketupat" | "lingkaran" | "kotak";
}

export const WARNA_PILIHAN: readonly WarnaPilihan[] = [
    { nada: "danger", bentuk: "segitiga" },
    { nada: "accent", bentuk: "belah-ketupat" },
    { nada: "warn", bentuk: "lingkaran" },
    { nada: "ok", bentuk: "kotak" },
];

/** A Benar/Salah question uses blue and red, the way the answer reads. */
const WARNA_BENAR_SALAH: readonly WarnaPilihan[] = [WARNA_PILIHAN[1], WARNA_PILIHAN[0]];

export function warnaUntuk(jumlahPilihan: number, i: number): WarnaPilihan {
    return (jumlahPilihan === 2 ? WARNA_BENAR_SALAH : WARNA_PILIHAN)[i] ?? WARNA_PILIHAN[0];
}
