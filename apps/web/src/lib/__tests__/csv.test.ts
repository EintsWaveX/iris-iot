import { afterEach, describe, expect, it, vi } from "vitest";
import { unduhCsv } from "../csv";

afterEach(() => vi.unstubAllGlobals());

/** The text of the file the browser would save. */
async function isi(baris: (string | number)[][]): Promise<string[]> {
    let blob!: Blob;
    vi.stubGlobal("URL", {
        createObjectURL: (b: Blob) => ((blob = b), "blob:x"),
        revokeObjectURL() {},
    });
    vi.stubGlobal("document", { createElement: () => ({ click() {}, remove() {} }), body: { append() {} } });
    unduhCsv("x.csv", ["a"], baris);
    return (await blob.text()).split("\n").slice(1);
}

describe("a CSV opened in a spreadsheet", () => {
    it("text that somebody typed is never run as a formula", async () => {
        expect(
            await isi([['=HYPERLINK("http://x")'], ["+cmd|' /C'!A0"], ["-2+3"], ["@SUM(1)"], ["\t=1"], ["\r=1"]]),
        ).toEqual([`"'=HYPERLINK(""http://x"")"`, "'+cmd|' /C'!A0", "'-2+3", "'@SUM(1)", "'\t=1", `"'\r=1"`]);
    });
    it("numbers stay numbers, names stay names", async () => {
        expect(await isi([[-5], ["-5"], ["-3.5"], ["+6281234"], ["-"], ["Budi, S.T."], [""]])).toEqual([
            "-5",
            "-5",
            "-3.5",
            "+6281234",
            "-",
            '"Budi, S.T."',
            "",
        ]);
    });
});
