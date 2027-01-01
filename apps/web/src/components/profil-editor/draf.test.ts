import { expect, it } from "vitest";
import { gabung, rapi } from "./draf";
const f = (besar: string, id: number | null = null) => ({ id, besar });

const t = (id: string, en = "en") => ({ id, en });

it("keeps my language, takes the colleague's", () => {
    expect(
        gabung(
            { baris: t("a"), isi: t("b") },
            { baris: t("saya"), isi: t("b") },
            { baris: t("a", "rekan"), isi: t("baru") },
        ),
    ).toEqual({ baris: t("saya", "rekan"), isi: t("baru") });
});
it("mine wins where both changed; untouched follows", () => {
    expect(gabung("a", "saya", "rekan")).toBe("saya");
    expect(gabung<string | null>(null, null, "rekan")).toBe("rekan");
});
it("photos: my order and additions, their additions last, whatever either removed is gone", () => {
    const dasar = [f("a", 1), f("b", 2), f("c", 3)];
    expect(gabung(dasar, [f("c", 3), f("a", 1), f("saya")], [f("a", 1), f("b", 2), f("c", 3), f("rekan", 9)])).toEqual([
        f("c", 3),
        f("a", 1),
        f("saya"),
        f("rekan", 9),
    ]);
    expect(gabung(dasar, [f("b", 2), f("a", 1), f("c", 3)], [f("b", 2), f("c", 3)])).toEqual([f("b", 2), f("c", 3)]);
});
it("a photo of mine takes its id once saved", () => {
    expect(gabung([f("a", 1)], [f("saya"), f("a", 1)], [f("saya", 7), f("a", 1)])).toEqual([f("saya", 7), f("a", 1)]);
});
it("trims every text and leaves the rest", () => {
    expect(rapi({ judul: t(" a "), foto: [f("x", 1)], n: 2, kosong: null })).toEqual({
        judul: t("a"),
        foto: [f("x", 1)],
        n: 2,
        kosong: null,
    });
});
