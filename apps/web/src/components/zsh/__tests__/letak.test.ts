import { describe, expect, it } from "vitest";
import { AWAL, bacaLetak, gayaSitus, jepret, keDalam, tarik, tarikTepi } from "../letak";

describe("where the ZSH panel stands", () => {
    it("starts whole, and anything unreadable that was kept means whole", () => {
        for (const x of [null, "", "{", "[]", '{"mode":"miring"}', '{"mode":"kiri","bagian":"x"}'])
            expect(bacaLetak(x)).toEqual(AWAL);
        const l = { ...AWAL, mode: "kiri" as const, bagian: 0.4 };
        expect(bacaLetak(JSON.stringify(l))).toEqual(l);
    });

    it("snaps at the edges of the window only", () => {
        expect(jepret(5, 500, 1920, 1080)).toBe("kiri");
        expect(jepret(1915, 500, 1920, 1080)).toBe("kanan");
        expect(jepret(900, 3, 1920, 1080)).toBe("penuh");
        expect(jepret(900, 1075, 1920, 1080)).toBe("bawah");
        expect(jepret(900, 500, 1920, 1080)).toBeNull();
    });

    it("a free window keeps its bar in reach and is never larger than the browser's", () => {
        expect(keDalam({ x: 1900, y: -40, w: 900, h: 600 }, 1920, 1080)).toEqual({
            x: 1760,
            y: 0,
            w: 900,
            h: 600,
        });
        expect(keDalam({ x: -2000, y: 2000, w: 5000, h: 5000 }, 1280, 720)).toEqual({
            x: -1120,
            y: 660,
            w: 1280,
            h: 720,
        });
    });

    it("an edge moves its own side and leaves the other where it is, also at the smallest size", () => {
        const r = { x: 100, y: 100, w: 800, h: 500 };
        expect(tarik(r, "se", 50, 20)).toEqual({ x: 100, y: 100, w: 850, h: 520 });
        expect(tarik(r, "nw", 50, 20)).toEqual({ x: 150, y: 120, w: 750, h: 480 });
        expect(tarik(r, "w", 9999, 0)).toEqual({ x: 480, y: 100, w: 420, h: 500 });
        expect(tarik(r, "n", 0, 9999)).toEqual({ x: 100, y: 320, w: 800, h: 280 });
    });

    it("a panel at an edge takes a quarter to three quarters", () => {
        expect(tarikTepi("kiri", 960, 0, 1920, 1080)).toBe(0.5);
        expect(tarikTepi("kanan", 1440, 0, 1920, 1080)).toBe(0.25);
        expect(tarikTepi("bawah", 0, 0, 1920, 1080)).toBe(0.75);
    });

    it("the page makes room, and is made smaller only when its layout would not fit in what is left", () => {
        expect(gayaSitus("penuh", 0.5, 1920)).toBe("html{overflow:hidden;scrollbar-gutter:auto}");
        expect(gayaSitus("bebas", 0.5, 1920)).toBe("");
        expect(gayaSitus("bawah", 0.5, 1920)).toBe("html{padding-bottom:50vh}");
        // A quarter leaves 1440, which is a width the widest layout has: nothing shrinks.
        expect(gayaSitus("kiri", 0.25, 1920)).toBe("html{padding-left:25%}");
        // Half leaves 960 for a layout that needs 1440.
        expect(gayaSitus("kanan", 0.5, 1920)).toBe(
            "html{padding-right:50%;--zsh-kanan:1440px}body>:not(:has(.zsh)){zoom:0.6667}",
        );
    });
});
