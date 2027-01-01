import { describe, expect, it } from "vitest";
import { sekarang, tahapan, type KeadaanCaas } from "../recruitment/sekarang";
import type { EnvelopeView, RecEvent, StageKey } from "../recruitment/types";

const amplop = (stage: EnvelopeView["stage"], opened: boolean): EnvelopeView => ({
    stage,
    opened,
    result: opened ? "lolos" : null,
    revealAt: "2026-12-01T05:00:00Z",
    openedAt: opened ? "2026-12-01T06:00:00Z" : null,
    through: [],
});
const k = (x: Partial<KeadaanCaas> = {}): KeadaanCaas => ({
    status: "approved",
    stage: "tes_tulis",
    ruang: false,
    amplop: [],
    tawar: [],
    pilih: [],
    tubes: false,
    ...x,
});
const semua = {
    ruang: true,
    amplop: [amplop("tes_tulis", false)],
    tawar: ["wawancara" as const],
    pilih: ["mengajar" as const],
    tubes: true,
};

describe("sekarang: the one card on a CaAs's page", () => {
    it("asks for the most urgent thing, then the next one down", () => {
        expect(sekarang(k({ ...semua, status: "revision" }))).toEqual({ jenis: "ruang" });
        expect(sekarang(k({ ...semua, ruang: false, status: "revision" }))).toEqual({
            jenis: "revisi",
        });
        expect(sekarang(k({ ...semua, ruang: false }))).toEqual({
            jenis: "amplop",
            stage: "tes_tulis",
        });
        expect(sekarang(k({ ...semua, ruang: false, amplop: [amplop("tes_tulis", true)] }))).toEqual({
            jenis: "susulan",
            stage: "wawancara",
        });
        expect(sekarang(k({ pilih: ["mengajar"], tubes: true }))).toEqual({
            jenis: "pilih",
            stage: "mengajar",
        });
        expect(sekarang(k({ tubes: true }))).toEqual({ jenis: "tubes" });
        expect(sekarang(k())).toEqual({ jenis: "tunggu" });
    });

    it("opens the oldest sealed envelope first", () => {
        expect(sekarang(k({ amplop: [amplop("berkas", false), amplop("tes_tulis", false)] })).stage).toBe("berkas");
    });

    it("asks nothing of someone whose journey ended, whatever is still open", () => {
        const sisa = { tawar: semua.tawar, pilih: semua.pilih, tubes: true, ruang: true };
        expect(sekarang(k({ ...sisa, status: "withdrawn" }))).toEqual({ jenis: "mundur" });
        expect(sekarang(k({ ...sisa, status: "out", stage: "wawancara" }))).toEqual({
            jenis: "berhenti",
            stage: "wawancara",
        });
        expect(sekarang(k({ ...sisa, status: "accepted" }))).toEqual({ jenis: "diterima" });
    });

    it("never says the end before a sealed envelope is opened", () => {
        expect(sekarang(k({ status: "out", amplop: [amplop("wawancara", false)] })).jenis).toBe("amplop");
    });
});

let id = 0;
const acara = (stage: StageKey | null, kind: RecEvent["kind"], x: Partial<RecEvent> = {}) =>
    ({
        id: ++id,
        kind,
        title: "x",
        startsOn: "2026-11-12",
        endsOn: "2026-11-12",
        dayStart: null,
        dayEnd: null,
        place: null,
        internal: false,
        audience: "all",
        gates: [],
        stage,
        color: null,
        sort: id,
        ...x,
    }) as RecEvent;

describe("tahapan: the eight stages and their dates", () => {
    const events = [
        acara("berkas", "registration", {
            startsOn: "2026-10-25",
            endsOn: "2026-10-29",
            gates: ["daftar"],
        }),
        acara("berkas", "registration", {
            startsOn: "2026-10-30",
            endsOn: "2026-11-01",
            gates: ["daftar"],
        }),
        acara("berkas", "cutting", { startsOn: "2026-11-10", endsOn: "2026-11-10", internal: true }),
        acara("berkas", "announcement", { startsOn: "2026-11-11", endsOn: "2026-11-11" }),
        acara("first_meet", "meeting", { dayStart: "18:30", dayEnd: "21:00" }),
        acara("tes_tulis", "pick", { startsOn: "2026-11-11", endsOn: "2026-11-13" }),
        acara("tes_tulis", "test", { startsOn: "2026-11-17", endsOn: "2026-11-19" }),
        acara("tes_tulis", "makeup", { startsOn: "2026-12-01", endsOn: "2026-12-01" }),
    ];

    it("names what matters of each stage: the registration run, the Berkas result, the event itself", () => {
        const t = tahapan(events, "first_meet");
        expect(t.map((x) => [x.key, x.keadaan])).toEqual([
            ["daftar", "lewat"],
            ["berkas", "lewat"],
            ["first_meet", "kini"],
            ["tes_tulis", "nanti"],
            ["wawancara", "nanti"],
            ["tubes", "nanti"],
            ["mengajar", "nanti"],
            ["penerimaan", "nanti"],
        ]);
        expect(t[0].acara).toMatchObject({ startsOn: "2026-10-25", endsOn: "2026-11-01" });
        expect([t[1].hasil, t[1].acara?.startsOn]).toEqual([true, "2026-11-11"]);
        expect(t[2].acara).toMatchObject({ startsOn: "2026-11-12", dayStart: "18:30" });
        expect([t[3].hasil, t[3].acara?.startsOn, t[3].acara?.endsOn]).toEqual([false, "2026-11-17", "2026-11-19"]);
        expect(t[4].acara).toBeNull();
    });

    it("ends where the journey ended, and passes every stage for who was accepted", () => {
        expect(tahapan([], "wawancara", "berhenti").map((x) => x.keadaan)).toEqual([
            "lewat",
            "lewat",
            "lewat",
            "lewat",
            "berhenti",
            "tertutup",
            "tertutup",
            "tertutup",
        ]);
        expect(new Set(tahapan([], "penerimaan", "selesai").map((x) => x.keadaan))).toEqual(new Set(["lewat"]));
        expect(tahapan([], null).every((x) => x.keadaan === "nanti")).toBe(true);
    });
});
