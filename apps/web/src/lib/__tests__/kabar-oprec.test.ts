import { describe, expect, it } from "vitest";
import { kabarOprec } from "../../components/recruitment/home-banner/kabar";
import type { BannerResponse, EventLite } from "../recruitment/types";

const acara = {
    title: "First Meet",
    startsOn: "2026-12-05",
    endsOn: "2026-12-05",
    dayStart: "08:00",
    dayEnd: "10:00",
} as EventLite;
const caas = (over: object) => ({
    ok: true,
    kind: "candidate",
    title: "Oprec",
    status: "verified",
    stage: "berkas",
    phase: "",
    next: null,
    envelope: false,
    ...over,
});
const k = (d: object) => kabarOprec(d as BannerResponse, "id");

describe("kabarOprec: the portal's one line about the viewer's own Oprec", () => {
    it("tells a candidate the one thing to do", () => {
        expect(k(caas({ envelope: true, status: "revision" }))).toEqual({
            teks: "Ada amplop untukmu",
            ke: "/recruitment",
        });
        expect(k(caas({ status: "revision" }))).toEqual({
            teks: "Admin meminta perbaikan berkasmu",
            ke: "/recruitment?berkas=1",
        });
        expect(k(caas({ status: "applied" }))?.teks).toBe("Berkasmu sedang diperiksa");
        expect(k(caas({ status: "accepted" }))?.teks).toBe("Selamat datang di IRIS");
        expect(k(caas({ next: acara }))?.teks).toMatch(/^First Meet, Sabtu, 5 Desember 2026/);
        expect(k(caas({}))?.teks).toMatch(/^Tahapmu sekarang: /);
    });
    it("says when registration closes", () => {
        expect(
            k({
                ok: true,
                kind: "praktikan",
                title: "x",
                daftarOpen: true,
                closesAt: "2026-12-06T17:00:00.000Z",
            })?.teks,
        ).toBe("Pendaftaran tutup Minggu, 6 Desember 2026 pukul 23:59 WIB.");
        expect(
            k({
                ok: true,
                kind: "visitor",
                title: "x",
                opens: "2026-12-01",
                closes: "2026-12-06",
                daftarOpen: true,
            })?.teks,
        ).toBe("Pendaftaran tutup Minggu, 6 Desember 2026.");
    });
    it("tells the Panitia and other asisten what is on today", () => {
        expect(k({ ok: true, kind: "panitia", title: "x", seat: "Acara", today: [acara] })).toEqual({
            teks: "Hari ini: First Meet.",
            ke: "/recruitment/panel?bagian=ringkasan",
        });
        expect(k({ ok: true, kind: "panitia", title: "x", seat: null, today: [] })?.teks).toBe(
            "Hari ini tidak ada acara rekrutmen.",
        );
        expect(k({ ok: true, kind: "asisten", title: "x", today: [acara] })?.ke).toBe(
            "/recruitment/panel?bagian=kalender",
        );
    });
    it("says nothing where there is no news", () => {
        expect(k({ ok: true, kind: "none", segera: false })).toBeNull();
        expect(k({ ok: true, kind: "asisten", title: "x", today: [] })).toBeNull();
        expect(k({ ok: true, kind: "praktikan", title: "x", daftarOpen: true, closesAt: null })).toBeNull();
    });
    it("thanks someone cut", () =>
        expect(k({ ok: true, kind: "cut", title: "x", stage: "wawancara" })?.teks).toMatch(
            /^Terima kasih sudah ikut sampai /,
        ));
});
