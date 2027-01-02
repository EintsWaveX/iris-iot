import { afterEach, describe, expect, it } from "vitest";
import { aturKelompokDari } from "../../../lib/session/group-number";
import { bantuAudit, kalimatAudit } from "../audit";
import { kalimatKejadian } from "../data";

afterEach(() => aturKelompokDari(0));

// The header follows the session running now, which has its own offset. A report line belongs to an older one.
describe("group numbers in report lines", () => {
    const kej = (nomor: number) => ({
        id: 1,
        sesiId: 7,
        jenis: "tangan",
        detail: { nomor },
        aktorNim: "1",
        pada: "2026-12-01T00:00:00Z",
    });
    it("an incident counts from its own session, whatever runs now", () => {
        aturKelompokDari(3);
        expect(kalimatKejadian(kej(6), "id", () => "?", 5).teks).toBe("Kelompok 1 angkat tangan.");
        expect(kalimatKejadian(kej(4), "id", () => "?", 0).teks).toBe("Kelompok 4 angkat tangan.");
    });
    it("an audit line too, by its session, and without one the stored number stays", () => {
        aturKelompokDari(3);
        const b = bantuAudit(
            "id",
            {
                sesi: [{ id: 7, tanggal: "2026-12-01", slot: 1, modul: 2, kelompokDari: 5 }],
                kelompok: [{ id: 90, nomor: 8 }],
                jadwal: [],
                server: [],
            },
            (n) => n,
            () => "",
        );
        expect(b.grup({ sesiId: 7, kelompokId: 90 })).toBe("Kelompok 3");
        expect(b.grup({ sesiId: 7, nomor: 6 })).toBe("Kelompok 1");
        expect(b.grup({ nomor: 4 })).toBe("Kelompok 4");
        expect(
            kalimatAudit(
                {
                    id: 1,
                    pada: "",
                    aktorNim: "1",
                    aksi: "sesi_kelompok_catatan",
                    detail: JSON.stringify({ sesiId: 7, nomor: 6 }),
                },
                b,
            ).teks,
        ).toContain("Kelompok 1");
    });
});
