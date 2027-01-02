/** The parts of the interview template that came with v2: the lists the examiners see, and taking a parameter out. */
import { describe, expect, it } from "vitest";
import { checkTemplate, hapusParameter, idBaru, IV_DEFAULT, type IvTemplate } from "../recruitment/interview/interview";

const bawaan = IV_DEFAULT.wawancara;
const salin = (x: Partial<Record<keyof IvTemplate, unknown>> = {}) =>
    ({ ...structuredClone(bawaan), ...x }) as Record<string, unknown>;

describe("the lists of the interview template", () => {
    it("gives a template saved before they existed the built-in ones", () => {
        const lama = salin({ late: 7 });
        for (const k of ["siap", "tugasLuar", "tugasDalam", "baChips", "video"]) delete lama[k];
        const t = checkTemplate(lama);
        expect(t).toMatchObject({
            late: 7,
            siap: bawaan.siap,
            tugasLuar: bawaan.tugasLuar,
            tugasDalam: bawaan.tugasDalam,
            baChips: bawaan.baChips,
            video: 60,
        });
    });
    it("keeps what was emptied or switched off", () => {
        expect(checkTemplate(salin({ siap: [], video: null }))).toMatchObject({
            siap: [],
            video: null,
        });
    });
    it("refuses a text or a list that is too long, and a wrong deadline", () => {
        const satu = (id: string) => ({ id, en: id });
        expect(checkTemplate(salin({ siap: [satu("a".repeat(161))] }))).toBeNull();
        expect(checkTemplate(salin({ baChips: Array.from({ length: 21 }, (_, i) => satu(`t${i}`)) }))).toBeNull();
        expect(checkTemplate(salin({ tugasLuar: [satu("")] }))).toBeNull();
        expect(checkTemplate(salin({ video: -5 }))).toBeNull();
    });
});

describe("hapusParameter", () => {
    it("moves its questions to the first parameter that stays", () => {
        const t = hapusParameter(bawaan, "attitude")!;
        expect(t.params.map((p) => p.key)).not.toContain("attitude");
        expect(t.questions).toHaveLength(bawaan.questions.length);
        expect(t.questions.every((q) => t.params.some((p) => p.key === q.p))).toBe(true);
        expect(checkTemplate(t)).not.toBeNull();
    });
    it("takes it out of the red flag, and the red flag away with its last one", () => {
        const satu = hapusParameter(bawaan, "attitude")!;
        expect(satu.flag).toEqual({ keys: ["komitmen"], max: 2 });
        expect(hapusParameter(satu, "komitmen")!.flag).toBeNull();
    });
    it("keeps the last parameter", () => {
        expect(hapusParameter({ ...bawaan, params: bawaan.params.slice(0, 1) }, bawaan.params[0].key)).toBeNull();
    });
});

describe("idBaru", () => {
    it("never gives one that is or was there", () => {
        const a = idBaru("q", ["q1"]);
        expect(a).toMatch(/^q[a-z0-9]{4,20}$/);
        expect(idBaru("q", [a])).not.toBe(a);
    });
});
