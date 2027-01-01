import type { PDFFont } from "pdf-lib";
import { expect, it } from "vitest";
import { winAnsi, wrapText } from "../pdf";

const font = { widthOfTextAtSize: (s: string) => s.length } as unknown as PDFFont;

it("wraps on words, keeps empty lines and cuts a word wider than the line", () => {
    expect(wrapText("satu dua tiga", font, 10, 8)).toEqual(["satu dua", "tiga"]);
    expect(wrapText("a\n\nb", font, 10, 8)).toEqual(["a", "", "b"]);
    expect(wrapText("ya abcdefghijkl", font, 10, 5)).toEqual(["ya", "abcde", "fghij", "kl"]);
    expect(wrapText("", font, 10, 5)).toEqual([""]);
});

it("keeps the characters Helvetica has", () => {
    expect(winAnsi("1–2 “é”\tx 中")).toBe("1–2 “é”  x ?");
});
