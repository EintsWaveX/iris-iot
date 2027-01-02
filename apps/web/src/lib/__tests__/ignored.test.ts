import { describe, expect, it } from "vitest";
import {
    KUNCI_ABAIKAN,
    MAKS_ABAIKAN,
    bacaPermintaan,
    kunciBaca,
    kunciBantu,
    kunciBap,
    kunciGrup,
    kunciRobot,
    kunciTunggu,
    sisaGrup,
} from "../ignored";
import type { Tunggu } from "../console/home";

const dasar = { sesiId: 7, modul: 2, tanggal: "2026-12-01", slot: 1 };

describe("Abaikan", () => {
    it("names the thing and its state, so a change brings it back", () => {
        const satu = { ...dasar, k: "nilai", nomor: [1, 3], kosong: 4 } as Tunggu;
        expect(kunciTunggu(satu)).toBe("nilai:7:1-3");
        expect(kunciTunggu({ ...satu, nomor: [1] } as Tunggu)).not.toBe(kunciTunggu(satu));
        const lupa = { ...dasar, k: "lupa", nomor: [2], kurang: ["kirim", "seelabs"] } as Tunggu;
        expect(kunciTunggu({ ...lupa, kurang: ["seelabs"] } as Tunggu)).not.toBe(kunciTunggu(lupa));
        expect(kunciBaca(7, 1, "beda")).not.toBe(kunciBaca(7, 1, "hilang"));
        expect(kunciBantu(3, "2026-12-01", null)).not.toBe(kunciBantu(3, "2026-12-01", "ditolak"));
    });

    it("every key it makes is one the server takes", () => {
        for (const k of [
            kunciTunggu({ ...dasar, k: "kirim", nomor: [], grup: [] } as Tunggu),
            kunciRobot(12),
            kunciBaca(7, 1, "hanya_seelabs"),
            kunciBap(4),
            kunciGrup({ sesiId: 7, nomor: 1, robot: "gagal" }),
            kunciBantu(3, "2026-12-01", null),
        ])
            expect(k).toMatch(KUNCI_ABAIKAN);
    });

    it("a group put aside in Menunggumu or in the bar leaves the bar, until its robot fails", () => {
        const g = (nomor: number, robot?: "gagal" | null) => ({ sesiId: 7, nomor, robot });
        const punya = ["simpan:7:1-3", "pj:8:2", kunciGrup(g(4)), "baca:7:2:beda", "robot:7"];
        expect(sisaGrup([g(1), g(2), g(3), g(4)], punya)).toEqual([g(2)]);
        expect(
            sisaGrup(
                [
                    { sesiId: 8, nomor: 1 },
                    { sesiId: 8, nomor: 2 },
                ],
                punya,
            ),
        ).toEqual([{ sesiId: 8, nomor: 1 }]);
        expect(sisaGrup([g(1, "gagal")], punya)).toEqual([g(1, "gagal")]);
        expect(sisaGrup([g(1, "gagal")], [...punya, kunciGrup(g(1, "gagal"))])).toEqual([]);
    });

    it("takes a list of keys and refuses anything else", () => {
        expect(bacaPermintaan({ kunci: ["bap:1", "bap:1"], abai: true })).toEqual({
            kunci: ["bap:1"],
            abai: true,
        });
        for (const buruk of [
            null,
            {},
            { kunci: [], abai: true },
            { kunci: ["bap:1"] },
            { kunci: ["<script>"], abai: true },
            { kunci: [1], abai: true },
            { kunci: Array.from({ length: MAKS_ABAIKAN + 1 }, (_, i) => `bap:${i}`), abai: true },
        ])
            expect(bacaPermintaan(buruk)).toBeNull();
    });
});
