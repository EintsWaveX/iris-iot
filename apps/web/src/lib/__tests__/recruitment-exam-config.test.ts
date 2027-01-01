/**
 * The exam config's maths (B7.1): what each part is worth, how an older stored
 * config is read, and when a config is refused.
 */
import { describe, expect, it } from "vitest";
import { DEFAULT_EXAM_CONFIG, type ExamConfig } from "../recruitment/exam-types";
import {
    capsOf,
    dealtCount,
    dealtPoints,
    maxWithBonus,
    minutesOf,
    penaltyOf,
    upgradeConfig,
    validateConfig,
    withTotal,
} from "../recruitment/exam-config";

const fresh = (): ExamConfig => structuredClone(DEFAULT_EXAM_CONFIG);
const fields = (c: ExamConfig) => validateConfig(c).map((e) => `${e.field}:${e.kode}`);

describe("capsOf", () => {
    it("the default is 1600 written (640, 640, 320) and 2400 Live Coding, out of 4000", () => {
        expect(capsOf(DEFAULT_EXAM_CONFIG)).toEqual({
            parts: { logika: 640, fitb: 640, kodingan: 320 },
            written: 1600,
            livecode: 2400,
            total: 4000,
        });
    });

    it("always adds up to 4000 in whole points, whatever the split", () => {
        for (const lc of [0, 1, 33, 50, 60, 77, 100]) {
            for (const shares of [
                [40, 40, 20],
                [34, 33, 33],
                [1, 1, 98],
                [0, 50, 50],
            ]) {
                const c = fresh();
                c.weights = { written: 100 - lc, livecode: lc };
                c.shares = { logika: shares[0], fitb: shares[1], kodingan: shares[2] };
                const k = capsOf(c);
                expect(k.written + k.livecode).toBe(4000);
                expect(k.parts.logika + k.parts.fitb + k.parts.kodingan).toBe(k.written);
                for (const v of Object.values(k.parts)) expect(Number.isInteger(v) && v >= 0).toBe(true);
            }
        }
    });

    it("a 50 / 50 split gives 2000 each, with the written share cut 40 / 40 / 20", () => {
        const c = fresh();
        c.weights = { written: 50, livecode: 50 };
        expect(capsOf(c)).toMatchObject({
            parts: { logika: 800, fitb: 800, kodingan: 400 },
            written: 2000,
            livecode: 2000,
        });
    });
});

describe("the Live Coding hand", () => {
    it("3 easy at 400 and 2 medium at 600 are 5 problems worth exactly the Live Coding share", () => {
        expect(dealtCount(DEFAULT_EXAM_CONFIG)).toBe(5);
        expect(dealtPoints(DEFAULT_EXAM_CONFIG)).toBe(2400);
        expect(dealtPoints(DEFAULT_EXAM_CONFIG)).toBe(capsOf(DEFAULT_EXAM_CONFIG).livecode);
    });
    it("minutesOf reads a written part or Live Coding", () => {
        expect(minutesOf(DEFAULT_EXAM_CONFIG, "logika")).toBe(15);
        expect(minutesOf(DEFAULT_EXAM_CONFIG, "livecode")).toBe(60);
    });
    it("the default evening is 105 minutes of parts in a 120 minute budget", () => {
        const c = DEFAULT_EXAM_CONFIG;
        const total = c.order.reduce((sum, p) => sum + minutesOf(c, p), 0);
        expect(total).toBe(105);
        expect(c.budgetMin - total).toBe(15);
    });
});

describe("upgradeConfig", () => {
    it("reads the current shape back as it is", () => {
        const c = fresh();
        c.parts.fitb.minutes = 20;
        c.parts.fitb.shown = 12;
        c.weights = { written: 30, livecode: 70 };
        c.livecode.runLimit = 25;
        expect(upgradeConfig(JSON.parse(JSON.stringify(c)))).toEqual(c);
    });

    it("reads an old v1 config (Mikro, per-language counts, protocols) as the current one", () => {
        const old = {
            v: 1,
            budgetMin: 130,
            order: ["logika", "fitb", "kodingan", "mikro", "livecode"],
            parts: {
                logika: {
                    minutes: 12,
                    counts: { cpp: { shown: 10, pool: 20 }, py: { shown: 5, pool: 10 } },
                },
                fitb: { minutes: 15, counts: { cpp: { shown: 8, pool: 16 } } },
                kodingan: { minutes: 10, counts: { py: { shown: 5, pool: 10 } } },
                mikro: { minutes: 20, counts: { any: { shown: 5, pool: 10 } } },
            },
            livecode: { minutes: 45, protocols: ["ble", "httpws", "mqtt"], graders: 2 },
        };
        const c = upgradeConfig(old);
        expect(c.v).toBe(2);
        expect(c.budgetMin).toBe(130);
        expect(c.order).toEqual(DEFAULT_EXAM_CONFIG.order);
        expect(c.parts.logika).toEqual({ minutes: 12, shown: 10, pool: 20, bonusMin: 5 });
        expect(c.parts.fitb).toEqual({ minutes: 15, shown: 8, pool: 16, bonusMin: 5 });
        expect(c.parts.kodingan).toEqual({ minutes: 10, shown: 5, pool: 10, bonusMin: 5 });
        expect("mikro" in c.parts).toBe(false);
        // the old rubric Live Coding has no counterpart: every Live Coding and score setting is the default
        expect(c.livecode).toEqual(DEFAULT_EXAM_CONFIG.livecode);
        expect(c.weights).toEqual(DEFAULT_EXAM_CONFIG.weights);
        expect(validateConfig(c)).toEqual([]);
    });

    it("never throws: junk falls back to the default for that field", () => {
        expect(upgradeConfig(null)).toEqual(DEFAULT_EXAM_CONFIG);
        expect(upgradeConfig("x")).toEqual(DEFAULT_EXAM_CONFIG);
        expect(upgradeConfig({ v: 2, budgetMin: "lots", parts: { logika: { minutes: -5 } } })).toEqual(
            DEFAULT_EXAM_CONFIG,
        );
        expect(upgradeConfig({ v: 2, weights: { written: 70, livecode: 70 } }).weights).toEqual(
            DEFAULT_EXAM_CONFIG.weights,
        );
    });

    it("does not hand back the shared default object", () => {
        const c = upgradeConfig(null);
        c.parts.logika.minutes = 1;
        expect(DEFAULT_EXAM_CONFIG.parts.logika.minutes).toBe(15);
    });
});

describe("validateConfig (scores and Live Coding)", () => {
    it("accepts the default and a changed split that still adds up", () => {
        expect(validateConfig(DEFAULT_EXAM_CONFIG)).toEqual([]);
        const c = fresh();
        c.weights = { written: 50, livecode: 50 };
        c.livecode.points = { easy: 250, medium: 400, hard: 700 };
        expect(capsOf(c).livecode).toBe(2000);
        expect(dealtPoints(c)).toBe(2000);
        expect(validateConfig(c)).toEqual([]);
    });

    it("the weights and the shares must each add up to 100", () => {
        const c = fresh();
        c.weights = { written: 40, livecode: 70 };
        c.shares = { logika: 40, fitb: 40, kodingan: 30 };
        expect(fields(c)).toEqual(["weights:bobot_salah", "shares:bobot_salah"]);
    });

    it("the dealt problems must be worth exactly the Live Coding share", () => {
        const c = fresh();
        c.weights = { written: 50, livecode: 50 };
        expect(fields(c)).toEqual(["livecode.points:poin_tidak_cocok"]);
    });

    it("checks the run limit, the workers, the draw and the points", () => {
        const c = fresh();
        c.livecode.runLimit = -1;
        c.livecode.workers = 0;
        c.livecode.draw.easy = -2;
        c.livecode.points.medium = 0;
        expect(fields(c)).toEqual([
            "livecode.runLimit:batas_salah",
            "livecode.workers:jumlah_salah",
            "livecode.draw.easy:jumlah_salah",
            "livecode.points.medium:poin_salah",
        ]);
    });
});

describe("validateConfig agrees with what upgradeConfig reads back", () => {
    it("rejects values above the readable range instead of letting them fall back to defaults", () => {
        const c = fresh();
        c.budgetMin = 700;
        c.livecode.runLimit = 150;
        c.livecode.draw.easy = 12;
        c.parts.logika.shown = 250;
        c.parts.logika.pool = 450;
        expect(fields(c)).toEqual(
            expect.arrayContaining([
                "budgetMin:menit_salah",
                "livecode.runLimit:batas_salah",
                "livecode.draw.easy:jumlah_salah",
                "parts.logika.counts:jumlah_salah",
            ]),
        );
    });
});

describe("the failed Submit penalty and the Total row (8 Nov 2026)", () => {
    it("the default forgives 1, takes 5% per failure after, never more than 30%", () => {
        expect(penaltyOf(DEFAULT_EXAM_CONFIG)).toEqual({ free: 1, step: 5, max: 30 });
        expect(validateConfig(fresh())).toEqual([]);
    });

    it("a config saved before the penalty gets the defaults for it, and keeps the rest", () => {
        const old = fresh() as unknown as { livecode: Record<string, unknown> };
        delete old.livecode.penaltyFree;
        delete old.livecode.penaltyStep;
        delete old.livecode.penaltyMax;
        old.livecode.minutes = 45;
        const up = upgradeConfig(old);
        expect(penaltyOf(up)).toEqual({ free: 1, step: 5, max: 30 });
        expect(up.livecode.minutes).toBe(45);
    });

    it("the test's total can be another number, and the Live Coding points follow", () => {
        const seribu = withTotal(fresh(), 1000);
        expect(capsOf(seribu)).toEqual({
            parts: { logika: 160, fitb: 160, kodingan: 80 },
            written: 400,
            livecode: 600,
            total: 1000,
        });
        expect(seribu.livecode.points).toEqual({ easy: 75, medium: 125, hard: 200 });
        // 60% of 4500 is 2700: 2 x 338 + 2 x 563 = 1802, and the one hard problem takes what is left.
        const lebih = withTotal(fresh(), 4500);
        expect(lebih.livecode.points).toEqual({ easy: 338, medium: 563, hard: 898 });
        for (const n of [500, 1000, 1500, 2500, 7500, 10000]) expect(validateConfig(withTotal(fresh(), n))).toEqual([]);
        expect(fields({ ...fresh(), total: 100 })).toContain("total:total_salah");
        expect(upgradeConfig(JSON.parse(JSON.stringify(seribu)))).toEqual(seribu);
        const { total: _, ...lama } = fresh();
        expect(upgradeConfig(lama).total).toBe(4000);
    });

    it("unsent code is handed in by itself unless it was switched off", () => {
        const old = fresh() as unknown as { livecode: Record<string, unknown> };
        delete old.livecode.autoSubmit;
        expect(upgradeConfig(old).livecode.autoSubmit).toBe(true);
        old.livecode.autoSubmit = false;
        expect(upgradeConfig(old).livecode.autoSubmit).toBe(false);
        old.livecode.autoSubmit = "ya";
        expect(upgradeConfig(old).livecode.autoSubmit).toBe(true);
    });

    it("reads a stored penalty back and ignores nonsense", () => {
        const c = fresh();
        c.livecode.penaltyStep = 10;
        c.livecode.penaltyMax = 50;
        c.livecode.penaltyFree = 2;
        expect(penaltyOf(upgradeConfig(c))).toEqual({ free: 2, step: 10, max: 50 });
        const bad = fresh() as unknown as { livecode: Record<string, unknown> };
        bad.livecode.penaltyStep = 99;
        bad.livecode.penaltyFree = -1;
        expect(penaltyOf(upgradeConfig(bad))).toEqual({ free: 1, step: 5, max: 30 });
    });

    it("refuses a biggest cut smaller than the cut per failure, and out-of-range numbers", () => {
        const c = fresh();
        c.livecode.penaltyStep = 20;
        c.livecode.penaltyMax = 10;
        expect(fields(c)).toContain("livecode.penaltyMax:denda_salah");
        const d = fresh();
        d.livecode.penaltyFree = 21;
        d.livecode.penaltyStep = 51;
        expect(fields(d)).toEqual(
            expect.arrayContaining(["livecode.penaltyFree:denda_salah", "livecode.penaltyStep:denda_salah"]),
        );
        const off = fresh();
        off.livecode.penaltyStep = 0;
        off.livecode.penaltyMax = 0;
        expect(validateConfig(off)).toEqual([]);
    });

    it("the Total row is the written parts and Live Coding at their most, bonus included", () => {
        const m = maxWithBonus(DEFAULT_EXAM_CONFIG);
        expect(m.total).toBe(m.written + m.livecode);
        expect(m.total).toBeGreaterThan(capsOf(DEFAULT_EXAM_CONFIG).total);
    });
});

describe("the violation rules in the config (9 Nov 2026)", () => {
    it("the default is valid and counts the page's own kinds", () => {
        expect(validateConfig(fresh())).toEqual([]);
        expect(DEFAULT_EXAM_CONFIG.violations.warnAt).toEqual([1, 3, 5]);
        expect(DEFAULT_EXAM_CONFIG.violations.capPerPart).toBe(50);
    });

    it("a config saved without them gets the defaults and keeps the rest", () => {
        const old = fresh() as unknown as Record<string, unknown>;
        delete old.violations;
        (old.livecode as Record<string, unknown>).minutes = 45;
        const up = upgradeConfig(old);
        expect(up.violations).toEqual(DEFAULT_EXAM_CONFIG.violations);
        expect(up.livecode.minutes).toBe(45);
    });

    it("reads stored rules back, and ignores ones that make no sense", () => {
        const c = fresh();
        c.violations.free = 0;
        c.violations.step = 10;
        c.violations.max = 40;
        c.violations.warnAt = [2, 4, 8];
        c.violations.kinds.fokus = { counts: false, weight: 2 };
        expect(upgradeConfig(c).violations).toEqual(c.violations);
        const bad = fresh() as unknown as { violations: Record<string, unknown> };
        bad.violations.warnAt = [5, 3, 1];
        bad.violations.step = 99;
        const up = upgradeConfig(bad);
        expect(up.violations.warnAt).toEqual([1, 3, 5]);
        expect(up.violations.step).toBe(5);
    });

    it("refuses a biggest cut under the cut per point, thresholds out of order, and a bad weight", () => {
        const a = fresh();
        a.violations.step = 20;
        a.violations.max = 10;
        expect(fields(a)).toContain("violations:pelanggaran_salah");
        const b = fresh();
        b.violations.warnAt = [3, 3, 5];
        expect(fields(b)).toContain("violations:pelanggaran_salah");
        const c = fresh();
        c.violations.kinds.tab.weight = 6;
        expect(fields(c)).toContain("violations:pelanggaran_salah");
        const d = fresh();
        d.violations.capPerPart = 5;
        expect(fields(d)).toContain("violations:pelanggaran_salah");
    });
});

describe("the bonus round and the clock's colours", () => {
    it("an older config reads as what was fixed in the code", () => {
        const { bonus: _b, jam: _j, ...lama } = fresh();
        const c = upgradeConfig(lama);
        expect([c.bonus, c.jam]).toEqual([
            { nilaiPersen: 50, tanya: 2 },
            { emasDetik: 120, merahDetik: 30 },
        ]);
        expect(validateConfig(c)).toEqual([]);
    });
    it("keeps what is stored, and refuses what makes no sense", () => {
        const c = fresh();
        c.bonus = { nilaiPersen: 25, tanya: 3 };
        c.jam = { emasDetik: 300, merahDetik: 60 };
        expect(upgradeConfig(c)).toEqual(c);
        c.jam.merahDetik = 300;
        c.bonus.nilaiPersen = 5;
        expect(fields(c)).toEqual(["bonus:bonus_salah", "jam:jam_salah"]);
        expect(upgradeConfig(c).jam).toEqual({ emasDetik: 120, merahDetik: 30 });
    });
    it("a form from before they existed is refused, not stored without them", () => {
        const { bonus: _b, jam: _j, ...lama } = fresh();
        expect(fields(lama as ExamConfig)).toEqual(["bonus:bonus_salah", "jam:jam_salah"]);
    });
    it("the bonus worth moves the highest score, not the base", () => {
        const c = fresh();
        const setengah = maxWithBonus(c);
        c.bonus.nilaiPersen = 100;
        const penuh = maxWithBonus(c);
        expect(penuh.parts.logika - 640).toBe(2 * (setengah.parts.logika - 640) + 1);
        expect(capsOf(c)).toEqual(capsOf(fresh()));
    });
});
