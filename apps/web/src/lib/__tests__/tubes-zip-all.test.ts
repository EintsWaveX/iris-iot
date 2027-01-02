/**
 * The Pengumpulan download (zipSemuaTubes) with a stubbed fetch: a folder per team, a code zip unpacked, a link as a
 * text file, a .pptx left alone, and the failures counted.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { zipSemuaTubes } from "../recruitment/tubes/client";
import type { TubesBoardTeam, TubesFileView } from "../recruitment/tubes/api";
import { bukaZip } from "../zip";
import { codeZip } from "./zip-fixture";

const file = (part: string, name: string): TubesFileView => ({
    part,
    kind: "file",
    name,
    size: 1,
    url: null,
    at: "2026-12-10T00:00:00Z",
    by: "x",
});
const link = (part: string, url: string): TubesFileView => ({
    ...file(part, "x"),
    kind: "link",
    url,
});
const team = (id: number, name: string, files: TubesFileView[]) => ({ id, name, files }) as unknown as TubesBoardTeam;

/** Serves /api/recruitment/tubes-file (a read link per team and part) and the bytes behind each link. */
function serve(bytes: Record<string, Uint8Array | null>) {
    vi.stubGlobal("fetch", async (u: string) => {
        const m = /tubes-file\?team=(\d+)&part=(\w+)/.exec(u);
        if (m) return Response.json({ ok: true, url: `https://relay.test/${m[1]}/${m[2]}`, kind: "file" });
        const b = bytes[u.replace("https://relay.test/", "")];
        return b ? new Response(b as BodyInit) : new Response("gone", { status: 404 });
    });
}
const names = async (blob: Blob | null) =>
    (await bukaZip(new Uint8Array(await blob!.arrayBuffer()))).map((f) => f.nama);

afterEach(() => vi.unstubAllGlobals());

describe("zipSemuaTubes", () => {
    it("makes one zip: a folder per team, the code unpacked, a link as text, the rest as uploaded", async () => {
        const pptx = Uint8Array.of(0x50, 0x4b, 3, 4, 1, 2, 3);
        serve({
            "1/code": codeZip(),
            "1/ppt": pptx,
            "2/code": Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8), // not a zip: stays as it is
        });
        const r = await zipSemuaTubes(
            [
                team(1, "Tim Eko", [
                    file("code", "kode.zip"),
                    file("ppt", "slides.pptx"),
                    link("demo", "https://youtu.be/abc"),
                ]),
                team(2, "Tim A/B", [file("code", "kode.zip")]),
                team(3, "Tim Kosong", []),
            ],
            () => {},
        );
        expect(r).toMatchObject({ failed: 0, kept: 1, tooMany: false });
        expect((await names(r.blob)).sort()).toEqual([
            "Tim A_B/kode.zip",
            "Tim Eko/demo-link.txt",
            "Tim Eko/kode/evil.txt",
            "Tim Eko/kode/proj/data/ä.txt",
            "Tim Eko/kode/proj/main.py",
            "Tim Eko/slides.pptx",
        ]);
        const all = await bukaZip(new Uint8Array(await r.blob!.arrayBuffer()));
        expect(new TextDecoder().decode(all.find((f) => f.nama.endsWith("demo-link.txt"))!.isi)).toBe(
            "https://youtu.be/abc\n",
        );
    });

    it("counts a file it cannot get and says so when nothing is left", async () => {
        serve({});
        const r = await zipSemuaTubes([team(1, "Tim Eko", [file("ppt", "slides.pptx")])], () => {});
        expect(r).toMatchObject({ blob: null, failed: 1 });
    });
});
