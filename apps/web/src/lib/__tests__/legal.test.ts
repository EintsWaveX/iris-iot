import { describe, expect, it } from "vitest";
import { privacy, terms } from "../legal";
import type { Lang } from "../language";

const BAHASA: Lang[] = ["id", "en"];
const isi = (d: ReturnType<typeof privacy>) => JSON.stringify(d);

describe("the legal pages state what the site really does", () => {
    it.each(BAHASA)("%s: no service the lab no longer uses", (l) => {
        expect(isi(privacy(l)) + isi(terms(l))).not.toMatch(/vercel|neon|firebase/i);
        expect(isi(privacy(l))).toMatch(/Cloudflare/);
        expect(isi(privacy(l))).toMatch(/PC Server/);
    });
    it.each([
        ["id", /empat cookie/],
        ["en", /four cookies/],
    ] as const)("%s: every cookie is named", (l, jumlah) => expect(isi(privacy(l))).toMatch(jumlah));
    it.each([
        ["id", /robot SeeLabs/],
        ["en", /SeeLabs robot/],
    ] as const)("%s: a connected asisten's SeeLabs password is kept, sealed", (l, robot) => {
        expect(isi(privacy(l))).toMatch(robot);
        expect(isi(privacy(l))).not.toMatch(/tidak pernah disimpan|never the SeeLabs password/);
    });
    it.each([
        ["id", /nomor versi/],
        ["en", /version number/],
    ] as const)("%s: the terms say where the licences are", (l, tempat) => expect(isi(terms(l))).toMatch(tempat));
    it.each([
        ["id", /rekrutmen/i],
        ["en", /recruitment/i],
    ] as const)("%s: applicants' data is listed, and kept past the semester", (l, kata) => {
        const [simpan, lama] = [1, 6].map((i) => privacy(l).sections[i]!);
        expect(simpan.list!.some((x) => kata.test(x))).toBe(true);
        expect(isi({ sections: [lama] } as never)).toMatch(kata);
    });
    it.each([
        ["id", /6 bulan sesudah rekrutmennya ditutup, lalu Panitia menghapusnya/],
        ["en", /6 months after that recruitment closes, then the committee deletes it/],
    ] as const)("%s: how long applicants' data is kept, as the settings start out", (l, masa) =>
        expect(privacy(l).sections[6]!.body[2]).toMatch(masa),
    );
    it.each([
        ["id", /Semua asisten/],
        ["en", /Every assistant/],
    ] as const)("%s: any asisten can open a session's report", (l, semua) =>
        expect(privacy(l).sections[3]!.body[0]).toMatch(semua),
    );
    it.each([
        ["id", /29 Desember 2026/, /10 Oktober 2026/],
        ["en", /29 December 2026/, /10 October 2026/],
    ] as const)("%s: each page has its own date", (l, privasi, ketentuan) => {
        expect(privacy(l).since).toMatch(privasi);
        expect(terms(l).since).toMatch(ketentuan);
    });
    it("has the same sections in every language", () => {
        for (const d of [privacy, terms])
            expect(
                new Set(
                    BAHASA.map((l) =>
                        d(l)
                            .sections.map((s) => `${s.body.length}/${s.list?.length ?? 0}`)
                            .join(),
                    ),
                ).size,
            ).toBe(1);
    });
});
