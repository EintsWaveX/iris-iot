/**
 * Ringkasan's next step and funnel: where the edition stands comes from the
 * calendar, a division gets its own steps, a step is left out when the person
 * cannot do it or it is done, and the funnel counts the candidate list.
 */
import { describe, expect, it } from "vitest";
import { EVENT_SEED } from "../recruitment/seed";
import { berkasCounts, funnelOf, perHari } from "../recruitment/funnel";
import { eventStep, nextSteps, roleOf, whereNow, type Fakta, type Step, type StepKey } from "../recruitment/next-step";
import type { PanelTab } from "../recruitment/panel-tab";
import { RIGHTS_KEYS, type CandidateRow, type RecEvent, type RecRights } from "../recruitment/types";

const events = EVENT_SEED.map((e, i) => ({
    ...e,
    id: i + 1,
    editionId: 1,
    updatedBy: null,
    updatedAt: "2026-10-01T00:00:00Z",
})) as unknown as RecEvent[];
const at = (iso: string) => new Date(`${iso}T12:00:00+07:00`);

describe("whereNow", () => {
    it("is daftar while only the registration runs", () => {
        expect(whereNow(events, at("2026-10-28"))).toMatchObject({ stage: "daftar", phase: "open" });
    });
    it("stays in daftar while registration is open, even if a later stage has begun", () => {
        const early = events.map((e) =>
            e.stage === "first_meet" ? { ...e, startsOn: "2026-10-24", endsOn: "2026-10-24" } : e,
        );
        expect(whereNow(early, at("2026-10-28")).stage).toBe("daftar");
    });
    it("moves with the calendar", () => {
        expect(whereNow(events, at("2026-11-09")).stage).toBe("berkas");
        expect(whereNow(events, at("2026-11-12")).stage).toBe("first_meet");
        expect(whereNow(events, at("2026-11-17")).stage).toBe("tes_tulis");
    });
});

const SEMUA: PanelTab[] = [
    "ringkasan",
    "kalender",
    "kandidat",
    "berkas",
    "firstmeet",
    "plotting",
    "tes",
    "wawancara",
    "tubes",
    "mengajar",
    "penerimaan",
    "bank",
    "panitia",
];
/** Somebody with every part and right, on an edition where nothing is locked yet */
const F: Fakta = {
    tabs: SEMUA,
    hak: Object.fromEntries(RIGHTS_KEYS.map((k) => [k, true])) as unknown as RecRights,
    cuttingBuka: true,
    terkunci: {},
    kursiLengkap: true,
    tunggu: 2,
    revisi: 1,
    belum: 3,
    rekap: null,
    nilaiFinal: null,
    akhir: "belum",
};
/** Every right but these */
const tanpa = (...k: (keyof RecRights)[]): Pick<Fakta, "hak"> => ({
    hak: { ...F.hak!, ...Object.fromEntries(k.map((x) => [x, false])) },
});
const kata = (iso: string, role: Parameters<typeof nextSteps>[1], f: Partial<Fakta> = {}) => {
    const { now, others } = nextSteps(whereNow(events, new Date(`${iso}:00+07:00`)), role, {
        ...F,
        ...f,
    });
    return [now, ...others].map((x) => x.key);
};

describe("nextSteps", () => {
    it("gives each seat its own step while registration runs", () => {
        expect(kata("2026-10-28T12:00", "ketua")[0]).toBe("watchApplicants");
        expect(kata("2026-10-28T12:00", "ketua", { kursiLengkap: false })[0]).toBe("seatPanitia");
        expect(kata("2026-10-28T12:00", "admin")[0]).toBe("checkWaiting");
        expect(kata("2026-10-28T12:00", "akademik")[0]).toBe("buildBank");
    });
    it("skips what is done: no document waits, none needs a fix", () => {
        expect(kata("2026-10-28T12:00", "admin", { tunggu: 0, revisi: 0 })).toEqual(["addFromForm"]);
    });
    it("leaves out what the person has no part for", () => {
        expect(kata("2026-10-28T12:00", "admin", { tabs: ["kalender"] })).toEqual(["watchCalendar"]);
        expect(kata("2026-10-28T12:00", "other")).toEqual(["watchCalendar"]);
    });
    it("asks for proposals first and the lock after them, each from whoever may", () => {
        expect(kata("2026-11-22T10:00", "ketua")).toEqual(["cutPropose", "cutLock"]);
        expect(kata("2026-11-22T10:00", "ketua", { belum: 0 })).toEqual(["cutLock"]);
        expect(kata("2026-11-22T10:00", "other", tanpa("cuttingLock"))).toEqual(["cutPropose"]);
        expect(kata("2026-11-22T10:00", "other", { ...tanpa("cuttingLock"), belum: 0 })).toEqual(["watchCalendar"]);
        expect(kata("2026-11-22T10:00", "ketua", tanpa("cuttingPropose", "cuttingLock"))[0]).toBe("watchCalendar");
    });
    it("names the stage and its Cutting", () => {
        const w = whereNow(events, new Date("2026-12-09T10:00:00+07:00"));
        expect(nextSteps(w, "ketua", { ...F, belum: 0 }).now).toEqual({
            key: "cutLock",
            stage: "wawancara",
            tab: "wawancara",
            sub: "cutting",
        });
    });
    it("wants the scores final and the recap sent before the Cutting", () => {
        expect(kata("2026-11-22T10:00", "akademik", { nilaiFinal: false })[0]).toBe("finalScore");
        expect(kata("2026-12-19T08:00", "akademik", { rekap: false })[0]).toBe("recap");
        expect(kata("2026-12-19T08:00", "akademik", { rekap: true })[0]).toBe("cutPropose");
        expect(kata("2026-12-28T08:00", "ketua", { rekap: false })[0]).toBe("recap");
    });
    it("names the makeup only until it is over", () => {
        expect(kata("2026-11-20T10:00", "acara")[0]).toBe("makeup");
        expect(kata("2026-11-22T10:00", "acara")).not.toContain("makeup");
    });
    it("runs the evening while the stage is on", () => {
        expect(kata("2026-11-12T19:00", "acara")[0]).toBe("runFirstMeet");
        expect(kata("2026-11-18T19:00", "acara")[0]).toBe("runNight");
        expect(kata("2026-12-02T19:00", "acara")[0]).toBe("runIv");
        expect(kata("2026-12-23T19:00", "ketua")[0]).toBe("followIv");
        expect(kata("2026-12-14T10:00", "ketua")[0]).toBe("tubesTeams");
    });
    it("prepares the next stage as soon as this one is locked, or its evening is over", () => {
        expect(kata("2026-11-14T10:00", "ketua")).toEqual(["followPick", "pleno"]);
        expect(kata("2026-11-17T10:00", "ketua", { terkunci: { berkas: true } })[0]).toBe("followNight");
        expect(kata("2026-11-26T10:00", "akademik", { terkunci: { tes_tulis: true } })).toEqual(["form", "plot"]);
        expect(kata("2026-11-28T10:00", "akademik")).toEqual(["form", "plot"]);
        expect(kata("2026-12-11T13:00", "akademik")[0]).toBe("tubesTopics");
    });
    it("walks through Penerimaan with whoever may accept", () => {
        const pn = (akhir: Fakta["akhir"], terima = true) =>
            kata("2027-01-05T18:00", "ketua", {
                terkunci: { mengajar: true },
                akhir,
                ...(terima ? {} : tanpa("accept")),
            });
        expect(pn("belum")).toEqual(["pnConfirm"]);
        expect(pn("dikonfirmasi")).toEqual(["pnWait"]);
        expect(pn("diumumkan")).toEqual(["pnAccounts"]);
        expect(pn("selesai")).toEqual(["pnClose"]);
        expect(pn("belum", false)).toEqual(["watchCalendar"]);
        expect(pn("ditutup", false)).toEqual(["closed"]);
    });
    it("reads the Wakil as the Ketua, with only what they may do", () => {
        expect(roleOf("wakil", false)).toBe("ketua");
        expect(roleOf(null, true)).toBe("ketua");
        expect(roleOf("pdd", false)).toBe("other");
        const wakil: Partial<Fakta> = {
            tabs: ["ringkasan", "kalender", "kandidat", "panitia", "penerimaan"],
            ...tanpa(...RIGHTS_KEYS.filter((k) => k !== "candidates")),
        };
        expect(kata("2026-12-09T10:00", "ketua", wakil)).toEqual(["watchCalendar"]);
        // Seating somebody, the groups and the Presentasi's order are not theirs either.
        expect(kata("2026-10-28T12:00", "ketua", { ...wakil, kursiLengkap: false })[0]).toBe("watchApplicants");
        expect(kata("2026-12-14T10:00", "ketua", { ...wakil, tabs: SEMUA })).toEqual(["tubesFollow"]);
    });
    it("offers a Cutting only from its own day, and not before the recap is sent", () => {
        const tutup = { cuttingBuka: false };
        expect(kata("2026-12-06T10:00", "ketua", tutup)).toEqual(["watchCalendar"]);
        expect(kata("2026-12-06T10:00", "other", tutup)).toEqual(["watchCalendar"]);
        expect(kata("2026-12-19T08:00", "ketua", { rekap: false, belum: null })).toEqual(["recap"]);
        expect(kata("2026-12-19T08:00", "other", { rekap: false, belum: null, ...tanpa("cuttingLock") })).toEqual([
            "watchCalendar",
        ]);
    });
    it("gives a step to nobody whose right for it is off", () => {
        expect(kata("2026-11-25T10:00", "admin", { nilaiFinal: false, ...tanpa("bank") })).not.toContain("finalScore");
        expect(kata("2026-10-28T12:00", "akademik", tanpa("bank", "plotting"))).toEqual(["watchCalendar"]);
        expect(kata("2026-10-28T12:00", "admin", tanpa("documents", "approve"))).toEqual(["addFromForm"]);
        expect(kata("2026-10-28T12:00", "ketua", { kursiLengkap: false, ...tanpa("board") })[0]).toBe("seatPanitia");
    });
    it("finds the date of a step, and none once it has passed", () => {
        const at2 = (iso: string, key: StepKey, stage: Step["stage"]) =>
            eventStep({ key, stage, tab: "kalender", sub: null }, events, iso)?.title ?? null;
        expect(at2("2026-12-05", "cutLock", "wawancara")).toBe("Cutting Wawancara");
        expect(at2("2026-12-11", "cutLock", "wawancara")).toBeNull();
        expect(at2("2026-10-28", "buildBank", "tes_tulis")).toBe("Pleno Tes Tulis");
        expect(at2("2026-10-28", "watchCalendar", "daftar")).toBeNull();
        // An extension is part of the same registration
        const x: Step = { key: "watchApplicants", stage: "daftar", tab: "kandidat", sub: null };
        expect(eventStep(x, events, "2026-10-28")?.endsOn).toBe("2026-11-02");
    });
});

const cand = (id: number, stage: CandidateRow["stage"], status: CandidateRow["status"]) =>
    ({
        id,
        nim: String(id),
        nama: "x",
        kelas: null,
        angkatan: 2025,
        status,
        stage,
        appliedAt: "",
        docs: 6,
    }) as CandidateRow;

describe("funnel", () => {
    const rows = [
        cand(1, "berkas", "applied"),
        cand(2, "berkas", "revision"),
        cand(3, "berkas", "approved"),
        cand(4, "first_meet", "approved"),
        cand(5, "tes_tulis", "out"),
        cand(6, "berkas", "withdrawn"),
    ];
    it("counts reached, here, through and cut, and ignores the withdrawn", () => {
        const f = funnelOf(rows);
        expect(f[0]).toMatchObject({ stage: "berkas", reached: 5, here: 3, through: 2 });
        expect(f[1]).toMatchObject({ reached: 2, here: 1, through: 1 });
        expect(f[2]).toMatchObject({ reached: 1, here: 0, out: 1 });
    });
    it("splits the Berkas state", () => {
        expect(berkasCounts(rows)).toEqual({ total: 5, waiting: 1, fix: 1, verified: 3, out: 0 });
    });
    it("does not call a CaAs verified who was cut at Berkas", () => {
        expect(berkasCounts([...rows, cand(7, "berkas", "out")])).toEqual({
            total: 6,
            waiting: 1,
            fix: 1,
            verified: 3,
            out: 1,
        });
    });
    it("counts sign-ups per WIB day", () => {
        const c = (id: number, appliedAt: string) => ({ ...cand(id, "berkas", "applied"), appliedAt });
        // 18:30 UTC is already the next day in Bandung
        expect(perHari([c(1, "2026-10-27T18:30:00Z"), c(2, "2026-10-28T02:00:00Z")], "2026-10-28", 3)).toEqual([
            0, 0, 2,
        ]);
    });
});
