import { describe, expect, it } from "vitest";
import { closedPart, readSiteState, runningMaintenance, whenWords } from "../site-state";

const NOW = 1_000_000;
const state = (x: Record<string, unknown>, now = NOW) => readSiteState(x, now);

describe("maintenance", () => {
    const on = (m: object) => state({ perawatan: { nyala: true, pesan: "x", ...m } });
    it("by hand: from now until it is ended", () => {
        const s = on({});
        expect(runningMaintenance(s, NOW)).toEqual({ message: "x", from: null, until: null });
    });
    it("planned: known before, running from its start, gone at its end", () => {
        const s = on({ mulai: NOW + 10, sampai: NOW + 20 });
        expect(s.maintenance).toMatchObject({ from: NOW + 10, until: NOW + 20 });
        expect([NOW, NOW + 10, NOW + 19, NOW + 20].map((t) => !!runningMaintenance(s, t))).toEqual([
            false,
            true,
            true,
            false,
        ]);
    });
    it("over, or off: nothing", () => {
        expect(on({ sampai: NOW }).maintenance).toBeNull();
        expect(state({ perawatan: { nyala: false, sampai: NOW + 9 } }).maintenance).toBeNull();
        expect(state({}).maintenance).toBeNull();
    });
});

describe("the announcement", () => {
    const a = { isi: { id: "Halo" }, nada: "warn", untuk: "asisten", sampai: NOW + 5, dibuat: 7 };
    it("until its time", () => {
        expect(state({ pengumuman: a }).announcement).toEqual({
            id: 7,
            text: { id: "Halo", en: "" },
            tone: "warn",
            audience: "asisten",
            until: NOW + 5,
        });
        expect(state({ pengumuman: a }, NOW + 5).announcement).toBeNull();
    });
    it("without a text or an end there is none", () => {
        expect(state({ pengumuman: { ...a, isi: {} } }).announcement).toBeNull();
        expect(state({ pengumuman: { ...a, sampai: null } }).announcement).toBeNull();
    });
});

describe("closed parts", () => {
    const all = Object.fromEntries(["rekrutmen", "tp", "modul", "kuis", "laporan"].map((k) => [k, { sampai: null }]));
    const s = state({ bagian_tutup: all });
    it.each([
        ["/recruitment", "rekrutmen"],
        ["/en/recruitment/panel", "rekrutmen"],
        ["/api/recruitment/me", "rekrutmen"],
        ["/ujian/12", "rekrutmen"],
        ["/tp", "tp"],
        ["/en/tp/", "tp"],
        ["/api/tp/unggah", "tp"],
        ["/modules", "modul"],
        ["/modules/2/live", "modul"],
        ["/api/modul/cek", "modul"],
        ["/kuis/ws", "kuis"],
        ["/reports", "laporan"],
        ["/api/session/dokumen", "laporan"],
    ])("%s belongs to %s", (path, part) => expect(closedPart(s, path, NOW)?.part).toBe(part));
    // What the console, grading and ZSH need is in no part.
    it.each([
        "/",
        "/session",
        "/grading",
        "/api/tp/kelompok",
        "/api/modul/matriks",
        "/api/session/now",
        "/zsh",
        "/api/zsh/kunci",
        "/tpx",
    ])("%s belongs to none", (path) => expect(closedPart(s, path, NOW)).toBeNull());
    it("opens by hand or at its time; an unknown one is ignored", () => {
        const t = state({ bagian_tutup: { tp: { sampai: NOW + 5 }, modul: null, constructor: { sampai: null } } });
        expect(t.closed).toEqual({ tp: NOW + 5 });
        expect(closedPart(t, "/tp", NOW + 4)).toEqual({ part: "tp", until: NOW + 5 });
        expect(closedPart(t, "/tp", NOW + 5)).toBeNull();
    });
});

it("says the time as a clock does, and the day only when it is another one", () => {
    const now = Date.parse("2027-01-02T10:00:00+07:00");
    expect(whenWords(now + 90 * 60_000, now, "id")).toBe("11:30 WIB");
    expect(whenWords(now + 90 * 60_000, now, "en")).toBe("11:30 WIB");
    expect(whenWords(now + 24 * 3_600_000, now, "id")).toBe("3 Januari 10:00 WIB");
});
