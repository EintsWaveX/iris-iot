import { describe, expect, it } from "vitest";
import {
    TUBES_DEFAULT,
    TUBES_MAX_MB,
    checkFile,
    checkLink,
    checkTubes,
    dealTeams,
    drawTopic,
    groupLeftovers,
    submissionCloseAt,
    submissionOpenAt,
    submissionStatus,
    submitAllowed,
    submitState,
    teamSizeProblem,
    zipName,
    zipPath,
    teamsLocked,
    techmeetRundown,
} from "../recruitment/tubes";
import type { RecEvent } from "../recruitment/types";

const ev = (o: Partial<RecEvent>): RecEvent =>
    ({
        id: 1,
        kind: "meeting",
        title: "x",
        startsOn: "2026-12-12",
        endsOn: "2026-12-12",
        dayStart: null,
        dayEnd: null,
        place: null,
        internal: false,
        audience: "all",
        gates: [],
        stage: "tubes",
        color: null,
        sort: 0,
        ...o,
    }) as RecEvent;

const WIB = (d: string, t: string) => new Date(`${d}T${t}:00+07:00`);

describe("team size", () => {
    const s = { teamMin: 3, teamMax: 4 };
    it("flags too few and too many against the Akademik's range", () => {
        expect(teamSizeProblem(2, s)).toBe("kurang");
        expect(teamSizeProblem(3, s)).toBeNull();
        expect(teamSizeProblem(4, s)).toBeNull();
        expect(teamSizeProblem(5, s)).toBe("lebih");
    });
    it("holds a group to the size Panitia set for it, whatever the range says", () => {
        expect(teamSizeProblem(5, s, 5)).toBeNull();
        expect(teamSizeProblem(4, s, 5)).toBe("kurang");
        expect(teamSizeProblem(4, s, 3)).toBe("lebih");
        expect(teamSizeProblem(2, s, null)).toBe("kurang");
    });
});

describe("the group lock", () => {
    it("is only ever Panitia's hand, never the clock", () => {
        expect(teamsLocked(null)).toBe(false);
        expect(teamsLocked(undefined)).toBe(false);
        expect(teamsLocked("open")).toBe(false);
        expect(teamsLocked("closed")).toBe(true);
    });
});

describe("the submission", () => {
    const work = ev({ kind: "work", startsOn: "2026-12-13", endsOn: "2026-12-17" });
    const pres = ev({ kind: "presentation", startsOn: "2026-12-18", endsOn: "2026-12-18" });
    const open = WIB("2026-12-13", "00:00");
    const close = WIB("2026-12-18", "00:00");
    it("opens with the first day of the Pengerjaan and closes when its fifth day ends", () => {
        expect(submissionOpenAt([work, pres])?.toISOString()).toBe(open.toISOString());
        expect(submissionCloseAt([work, pres])?.toISOString()).toBe(close.toISOString());
    });
    it("closes at the Pengerjaan's end hour on its last day when the event has hours", () => {
        const timed = ev({
            kind: "work",
            startsOn: "2026-12-13",
            endsOn: "2026-12-17",
            dayEnd: "18:00",
        });
        expect(submissionCloseAt([timed, pres])?.toISOString()).toBe(WIB("2026-12-17", "18:00").toISOString());
    });
    it("closes at the Presentasi start when the calendar has no Pengerjaan", () => {
        expect(submissionCloseAt([pres])?.toISOString()).toBe(WIB("2026-12-18", "18:30").toISOString());
        expect(submissionCloseAt([])).toBeNull();
    });
    it("is not open before the first day, open for the five days, shut after the fifth", () => {
        expect(submitState(close, open, WIB("2026-12-12", "23:59"), null)).toBe("belum");
        expect(submitState(close, open, WIB("2026-12-13", "00:00"), null)).toBe("buka");
        expect(submitState(close, open, WIB("2026-12-17", "23:59"), null)).toBe("buka");
        expect(submitState(close, open, WIB("2026-12-18", "00:00"), null)).toBe("tutup");
    });
    it("the Ketua's override lets a team through until its own time", () => {
        const ov = { until: WIB("2026-12-18", "21:00") };
        expect(submitState(close, open, WIB("2026-12-18", "19:00"), ov)).toBe("izin");
        expect(submitState(close, open, WIB("2026-12-18", "21:00"), ov)).toBe("tutup");
        expect(submitState(close, open, WIB("2026-12-19", "09:00"), { until: null })).toBe("izin");
        expect(submitAllowed("izin")).toBe(true);
        expect(submitAllowed("tutup")).toBe(false);
    });
    it("checks a file's extension and size against its part", () => {
        const code = TUBES_DEFAULT.parts[0];
        expect(checkFile(code, "kode.zip", 1000)).toBeNull();
        expect(checkFile(code, "KODE.ZIP", 1000)).toBeNull();
        expect(checkFile(code, "kode.rar", 1000)).toBe("ekstensi");
        expect(checkFile(code, "kode", 1000)).toBe("ekstensi");
        expect(checkFile(code, "kode.zip", 4)).toBe("kosong");
        expect(checkFile(code, "kode.zip", (code.mb + 1) * 1024 * 1024)).toBe("terlalu_besar");
        expect(checkFile(undefined, "a.zip", 100)).toBe("bagian_salah");
        const ppt = TUBES_DEFAULT.parts.find((p) => p.key === "ppt");
        expect(checkFile(ppt, "slide.pptx", 1000)).toBeNull();
        expect(checkFile(ppt, "slide.ppt", 1000)).toBeNull();
        expect(checkFile(ppt, "slide.pdf", 1000)).toBe("ekstensi");
    });
    it("takes https links only", () => {
        expect(checkLink("https://youtu.be/abc123")).toBe("https://youtu.be/abc123");
        expect(checkLink("http://youtu.be/abc123")).toBeNull();
        expect(checkLink("javascript:alert(1)")).toBeNull();
        expect(checkLink("https://nodot/abc")).toBeNull();
        expect(checkLink("https://a.b/with space")).toBeNull();
    });
    it("tells how complete it is against the required parts", () => {
        const s = TUBES_DEFAULT;
        expect(submissionStatus(new Set(), s, "buka", false)).toBe("none");
        expect(submissionStatus(new Set(["code"]), s, "buka", false)).toBe("partial");
        expect(submissionStatus(new Set(["code", "ppt", "demo"]), s, "buka", false)).toBe("complete");
        expect(submissionStatus(new Set(["code"]), s, "tutup", false)).toBe("late");
        expect(submissionStatus(new Set(["code"]), s, "izin", true)).toBe("over");
        // A complete submission stays complete after the close.
        expect(submissionStatus(new Set(["code", "ppt", "demo"]), s, "tutup", false)).toBe("complete");
    });
});

describe("the setting", () => {
    it("asks for source code, a demo video and slides, in groups of three to four", () => {
        expect(TUBES_DEFAULT.parts.map((p) => p.key)).toEqual(["code", "ppt", "demo"]);
        expect(TUBES_DEFAULT.teamMin).toBe(3);
        expect(TUBES_DEFAULT.teamMax).toBe(4);
    });
    it("accepts the default and keeps limits under the store's cap", () => {
        expect(checkTubes(TUBES_DEFAULT)).toEqual(TUBES_DEFAULT);
        const big = { ...TUBES_DEFAULT, parts: [{ ...TUBES_DEFAULT.parts[0], mb: TUBES_MAX_MB + 1 }] };
        expect(checkTubes(big)).toBeNull();
    });
    it("refuses a team minimum above the maximum, and duplicate parts", () => {
        expect(checkTubes({ ...TUBES_DEFAULT, teamMin: 4, teamMax: 3 })).toBeNull();
        expect(checkTubes({ ...TUBES_DEFAULT, parts: [TUBES_DEFAULT.parts[0], TUBES_DEFAULT.parts[0]] })).toBeNull();
    });
});

describe("topics and the order", () => {
    const topics = [
        { id: 1, cap: 1 },
        { id: 2, cap: 2 },
    ];
    it("a draw lands on a topic that still has room", () => {
        expect(drawTopic(topics, new Map([[1, 1]]), 0)).toBe(2);
        expect(drawTopic(topics, new Map([[1, 1]]), 0.99)).toBe(2);
    });
    it("when every topic is full a draw still lands somewhere", () => {
        expect([1, 2]).toContain(
            drawTopic(
                topics,
                new Map([
                    [1, 1],
                    [2, 2],
                ]),
                0.5,
            ),
        );
        expect(drawTopic([], new Map(), 0.5)).toBeNull();
    });
    it("deals teams over the tables, level", () => {
        let i = 0;
        const out = dealTeams([1, 2, 3, 4, 5], 2, () => (i++ % 7) / 7);
        expect(out.flat().sort()).toEqual([1, 2, 3, 4, 5]);
        expect(Math.abs(out[0].length - out[1].length)).toBeLessThanOrEqual(1);
    });
    it("groups the ones left without a team into sizes within the limits", () => {
        expect(groupLeftovers([1, 2, 3, 4, 5], 2, 3).map((g) => g.length)).toEqual([3, 2]);
        expect(groupLeftovers([1, 2, 3, 4, 5, 6, 7], 3, 4).map((g) => g.length)).toEqual([4, 3]);
        expect(groupLeftovers([1, 2, 3, 4, 5, 6, 7], 2, 3).map((g) => g.length)).toEqual([3, 2, 2]);
        expect(groupLeftovers([1, 2, 3, 4, 5, 6], 2, 3).map((g) => g.length)).toEqual([3, 3]);
        expect(groupLeftovers([1], 2, 3).map((g) => g.length)).toEqual([1]);
        expect(groupLeftovers([], 2, 3)).toEqual([]);
    });
});

describe("techmeetRundown", () => {
    it("runs 18:15 to 21:25 normally and to 21:55 with overtime, step after step", () => {
        const r = techmeetRundown(new Date("2026-12-05T18:15:00+07:00"));
        expect(r).toHaveLength(7);
        expect(r[3].from.toISOString()).toBe(new Date("2026-12-05T19:15:00+07:00").toISOString());
        expect(r[6].to.toISOString()).toBe(new Date("2026-12-05T21:25:00+07:00").toISOString());
        expect(r[6].otTo.toISOString()).toBe(new Date("2026-12-05T21:55:00+07:00").toISOString());
        r.slice(1).forEach((x, i) => expect(x.from).toEqual(r[i].to));
    });
});

describe("zipName", () => {
    it("keeps a plain name and swaps what a zip path or a file system dislikes", () => {
        expect(zipName("Tim Eko")).toBe("Tim Eko");
        expect(zipName('Tim A/B: "C"?')).toBe("Tim A_B_ _C__");
        expect(zipName("..")).toBe("_");
        expect(zipName("   ")).toBe("_");
    });
});

describe("zipPath", () => {
    it("keeps a safe path, makes an unsafe one safe and leaves out node_modules and .git", () => {
        expect(zipPath("src/app/main.py")).toBe("src/app/main.py");
        expect(zipPath("../../etc/passwd")).toBe("etc/passwd");
        expect(zipPath("/abs/./x.txt")).toBe("abs/x.txt");
        expect(zipPath("node_modules/a/b.js")).toBeNull();
        expect(zipPath("proj/.git/config")).toBeNull();
        expect(zipPath("..")).toBeNull();
    });
});
