import { describe, expect, it } from "vitest";
import { bukaZip, buatZip } from "../zip";
import { codeZip } from "./zip-fixture";

describe("bukaZip", () => {
    it("reads a deflated zip, leaves the folders out and keeps UTF-8 names", async () => {
        const files = await bukaZip(codeZip());
        expect(files.map((f) => f.nama)).toEqual([
            "proj/main.py",
            "proj/data/ä.txt",
            "node_modules/x/index.js",
            "../evil.txt",
        ]);
        expect(new TextDecoder().decode(files[0].isi)).toBe("print('halo IRIS')\n".repeat(20));
        expect(new TextDecoder().decode(files[1].isi)).toBe("isi");
    });

    it("reads what buatZip stores", async () => {
        const isi = new TextEncoder().encode("abc");
        const z = new Uint8Array(await buatZip([{ nama: "a/b.txt", isi }]).arrayBuffer());
        expect((await bukaZip(z)).map((f) => [f.nama, new TextDecoder().decode(f.isi)])).toEqual([["a/b.txt", "abc"]]);
    });

    it("refuses what is not a zip", async () => {
        await expect(bukaZip(new Uint8Array(40))).rejects.toThrow();
    });
});
