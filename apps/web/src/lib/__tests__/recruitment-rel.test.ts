/** The panel's rail: old addresses still land, and each stage says where it stands. */
import { describe, expect, it } from "vitest";
import { EVENT_SEED } from "../recruitment/seed";
import { alamatCutting, bacaAlamat } from "../recruitment/panel-tab";
import { rel, type RelInput } from "../recruitment/rel";
import type { CandidateRow, RecEvent, StageKey } from "../recruitment/types";

const events = EVENT_SEED.map((e, i) => ({ ...e, id: i + 1 })) as RecEvent[];
const rows = (stages: StageKey[]) => stages.map((stage, i) => ({ id: i, stage, status: "approved" }) as CandidateRow);
const lihat = (hari: string, x: Partial<RelInput> = {}) =>
    Object.fromEntries(
        rel({ events, hariIni: hari, rows: null, kunci: {}, minta: 0, hadir: null, ...x }).map((r) => [r.id, r]),
    );

describe("bacaAlamat", () => {
    it("reads a part and its tab", () => {
        expect(bacaAlamat("?bagian=kalender")).toEqual({ tab: "kalender", sub: null });
        expect(bacaAlamat("?bagian=tes&tab=cutting")).toEqual({ tab: "tes", sub: "cutting" });
        expect(bacaAlamat("?bagian=tes&tab=nilai")).toEqual({ tab: "tes", sub: "nilai" });
        expect(bacaAlamat("?bagian=wawancara&tab=nilai")).toEqual({ tab: "wawancara", sub: null });
        expect(bacaAlamat("?bagian=tes&tab=lain")).toEqual({ tab: "tes", sub: null });
        expect(bacaAlamat("?bagian=apa")).toEqual({ tab: null, sub: null });
    });
    it("sends v1's Cutting part to the stage it meant", () => {
        expect(bacaAlamat("?bagian=cutting&cut=tes_tulis")).toEqual({ tab: "tes", sub: "cutting" });
        expect(bacaAlamat("?bagian=cutting&cut=wawancara")).toEqual({
            tab: "wawancara",
            sub: "cutting",
        });
        expect(bacaAlamat("?bagian=cutting&cut=berkas")).toEqual({ tab: "berkas", sub: null });
        expect(bacaAlamat("?bagian=cutting")).toEqual({ tab: "berkas", sub: null });
    });
    it("names the place of each stage's Cutting", () => {
        expect(alamatCutting("berkas")).toEqual({ tab: "berkas", sub: null });
        expect(alamatCutting("tubes")).toEqual({ tab: "tubes", sub: "cutting" });
    });
});

describe("rel", () => {
    it("does not call an announcement the start: an examiner outside the committee sees nothing else", () => {
        const umum = events.filter((e) => e.kind === "announcement");
        const r = lihat("2026-12-01", { events: umum });
        expect([r.wawancara.tanda, r.wawancara.catatan]).toEqual(["nanti", null]);
    });
    it("before registration every stage is ahead, with its first day", () => {
        const r = lihat("2026-10-01");
        expect(Object.values(r).every((x) => x.tanda === "nanti")).toBe(true);
        expect(r.tes.catatan).toEqual({ jenis: "mulai", tanggal: first("tes_tulis", "test") });
    });
    it("on a stage's own day it names what happens today", () => {
        const e = events.find((x) => x.stage === "tes_tulis" && x.kind === "cutting")!;
        const r = lihat(e.startsOn);
        expect(r.tes).toMatchObject({ tanda: "kini", catatan: { jenis: "hariIni", kind: "cutting" } });
    });
    it("between two days of a stage it names the next one", () => {
        const e = events.find((x) => x.stage === "tes_tulis" && x.kind === "makeup")!;
        const cut = events.find((x) => x.stage === "tes_tulis" && x.kind === "cutting")!;
        const sela = nextFree("tes_tulis", e.endsOn);
        if (sela && sela < cut.startsOn)
            expect(lihat(sela).tes.catatan).toEqual({
                jenis: "lanjut",
                kind: "cutting",
                tanggal: cut.startsOn,
            });
    });
    it("an announced stage is done, with how many passed for those who may see candidates", () => {
        const kunci = { berkas: "umum" } as const;
        expect(lihat("2026-11-20", { kunci }).berkas).toMatchObject({
            tanda: "sudah",
            catatan: null,
        });
        const r = lihat("2026-11-20", { kunci, rows: rows(["berkas", "tes_tulis", "wawancara"]) });
        expect(r.berkas.catatan).toEqual({ jenis: "lolos", n: 2 });
    });
    it("First Meet stands between Berkas and Plotting, and once it is over says how many came", () => {
        const urut = rel({ events, hariIni: "2026-11-20", rows: null, kunci: {}, minta: 0, hadir: 20 });
        expect(urut.map((r) => r.id).slice(0, 3)).toEqual(["berkas", "firstmeet", "plotting"]);
        expect(urut[1]).toMatchObject({ tanda: "sudah", catatan: { jenis: "hadir", n: 20 } });
        // Somebody who may not see the attendance is told only that it is over.
        expect(lihat("2026-11-20").firstmeet).toMatchObject({ tanda: "sudah", catatan: null });
        expect(lihat("2026-11-01").firstmeet.catatan).toEqual({
            jenis: "mulai",
            tanggal: "2026-11-12",
        });
        expect(lihat("2026-11-12").firstmeet.catatan).toEqual({ jenis: "hariIni", kind: "meeting" });
    });
    it("Penerimaan counts who became an Asisten, not who went on to a next stage", () => {
        const orang = rows(["penerimaan", "penerimaan", "berkas"]);
        orang[0].status = "accepted";
        const r = lihat("2027-03-01", { rows: orang, kunci: { penerimaan: "umum" } });
        expect(r.penerimaan).toMatchObject({ tanda: "sudah", catatan: { jenis: "lolos", n: 1 } });
    });
    it("a locked stage waits for its announcement", () => {
        expect(lihat("2026-11-26", { kunci: { tes_tulis: "kunci" } }).tes).toMatchObject({
            tanda: "kini",
            catatan: { jenis: "terkunci" },
        });
    });
    it("a stage whose days are over is not done while its results are only locked, or not locked at all", () => {
        const lewat = "2027-02-01",
            ada = rows(["tes_tulis"]);
        expect(lihat(lewat, { rows: ada, kunci: { tes_tulis: "kunci" } }).tes).toMatchObject({
            tanda: "kini",
            catatan: { jenis: "terkunci" },
        });
        expect(lihat(lewat, { rows: ada }).tes).toMatchObject({
            tanda: "kini",
            catatan: { jenis: "belumDikunci" },
        });
        // Berkas has no "cutting" event on the calendar, its page is its Cutting.
        expect(lihat(lewat, { rows: ada }).berkas.catatan).toEqual({ jenis: "belumDikunci" });
        expect(lihat(lewat, { rows: ada, kunci: { tes_tulis: "umum" } }).tes.tanda).toBe("sudah");
    });
    it("without candidates, or without being told, a stage that is over is simply done", () => {
        expect(lihat("2027-02-01", { rows: [] }).tes).toEqual({
            id: "tes",
            tanda: "sudah",
            catatan: null,
        });
        expect(lihat("2027-02-01", { kunci: null }).tes.tanda).toBe("sudah");
    });
    it("open requests stand on Plotting before anything else", () => {
        expect(lihat("2026-10-01", { minta: 3 }).plotting).toMatchObject({
            tanda: "kini",
            catatan: { jenis: "minta", n: 3 },
        });
    });
    it("a stage without any event has no note", () => {
        expect(rel({ events: [], hariIni: "2026-10-01", rows: null, kunci: {}, minta: 0, hadir: null })[0]).toEqual({
            id: "berkas",
            tanda: "nanti",
            catatan: null,
        });
    });
});

function first(stage: StageKey, kind: RecEvent["kind"]) {
    const own = events.filter((e) => e.stage === stage && e.kind !== "pleno" && e.kind !== "pick");
    expect(own.some((e) => e.kind === kind)).toBe(true);
    return own.map((e) => e.startsOn).sort()[0];
}
function nextFree(stage: StageKey, after: string) {
    const d = new Date(Date.parse(`${after}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    return events.some((e) => e.stage === stage && e.startsOn <= d && d <= e.endsOn) ? null : d;
}
