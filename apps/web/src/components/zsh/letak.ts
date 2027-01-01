/** Where the ZSH panel stands: the whole window, one side of it, or a window of its own. What the page has to do for it is here too. */
export type Mode = "penuh" | "kiri" | "kanan" | "bawah" | "bebas";
export type Tepi = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
export interface Kotak {
    x: number;
    y: number;
    w: number;
    h: number;
}
export interface Letak extends Kotak {
    mode: Mode;
    /** How much of the window a panel at a side takes. */
    bagian: number;
}
const MODE: readonly Mode[] = ["penuh", "kiri", "kanan", "bawah", "bebas"];
const MIN = { w: 420, h: 280 };
/** What stays inside the window of a free panel: enough of its bar to take hold of it. */
const PEGANG = { w: 160, h: 60 };
export const KUNCI_LETAK = "iris-zsh-letak";
export const AWAL: Letak = { mode: "penuh", bagian: 0.5, x: 240, y: 90, w: 1100, h: 700 };

const jepit = (n: number, min: number, maks: number) => Math.min(Math.max(n, min), maks);

export function bacaLetak(teks: string | null): Letak {
    try {
        const l = JSON.parse(teks ?? "") as Letak;
        const angka = [l.bagian, l.x, l.y, l.w, l.h].every(Number.isFinite);
        return angka && MODE.includes(l.mode) ? l : AWAL;
    } catch {
        return AWAL;
    }
}

export function keDalam(k: Kotak, lebar: number, tinggi: number): Kotak {
    const w = Math.min(k.w, lebar);
    const h = Math.min(k.h, tinggi);
    return {
        x: jepit(k.x, PEGANG.w - w, lebar - PEGANG.w),
        y: jepit(k.y, 0, tinggi - PEGANG.h),
        w,
        h,
    };
}

/** Which place a panel let go of at this point goes to; null: it stays free. */
export function jepret(x: number, y: number, lebar: number, tinggi: number): Mode | null {
    if (y <= 8) return "penuh";
    if (x <= 12) return "kiri";
    if (x >= lebar - 12) return "kanan";
    return y >= tinggi - 12 ? "bawah" : null;
}

export function tarik(k: Kotak, tepi: Tepi, dx: number, dy: number): Kotak {
    const r = { ...k };
    if (tepi.includes("e")) r.w = Math.max(MIN.w, k.w + dx);
    if (tepi.includes("s")) r.h = Math.max(MIN.h, k.h + dy);
    if (tepi.includes("w")) {
        r.w = Math.max(MIN.w, k.w - dx);
        r.x = k.x + k.w - r.w;
    }
    if (tepi.includes("n")) {
        r.h = Math.max(MIN.h, k.h - dy);
        r.y = k.y + k.h - r.h;
    }
    return r;
}

export function tarikTepi(mode: Mode, x: number, y: number, lebar: number, tinggi: number): number {
    const b = mode === "kiri" ? x / lebar : mode === "kanan" ? 1 - x / lebar : 1 - y / tinggi;
    return jepit(b, 0.25, 0.75);
}

/** The page beside the panel. Its layouts look at the browser's width (index.css), so beside a panel it keeps the narrowest
 *  width of the layout it is in and is made smaller to fit, instead of being cut off. */
export function gayaSitus(mode: Mode, bagian: number, lebar: number): string {
    if (mode === "penuh") return "html{overflow:hidden;scrollbar-gutter:auto}";
    if (mode === "bebas") return "";
    if (mode === "bawah") return `html{padding-bottom:${bagian * 100}vh}`;
    const perlu = lebar >= 1440 ? 1440 : lebar >= 1100 ? 1100 : 700;
    const zoom = Math.min(1, (lebar * (1 - bagian)) / perlu);
    const sisi = mode === "kiri" ? "left" : "right";
    // The drawers of the page open at the right edge (drawer.css).
    const laci = mode === "kanan" ? `;--zsh-kanan:${Math.round((lebar * bagian) / zoom)}px` : "";
    return (
        `html{padding-${sisi}:${bagian * 100}%${laci}}` +
        (zoom < 1 ? `body>:not(:has(.zsh)){zoom:${+zoom.toFixed(4)}}` : "")
    );
}
