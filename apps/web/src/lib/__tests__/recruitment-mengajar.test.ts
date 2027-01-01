/** Mengajar: its form, the variant letters of a session, what a sheet still owes, and the shared clock. */
import { describe, expect, it } from "vitest";
import { formDari, formOf, IV_DEFAULT } from "../recruitment/interview";
import {
    bagiVarian,
    cekMengajar,
    cekVarian,
    hurufGanda,
    jamAjar,
    jedaKe,
    keduaKurang,
    skorDari,
} from "../recruitment/mengajar";

const T = IV_DEFAULT.mengajar;
const ajar = T.ajar!;
const cond = { fm: false, a24: false, te: false };

describe("the form", () => {
    it("starts from the committee's document and passes its own check", () => {
        expect(cekMengajar(T)).toEqual(T);
        expect(T.mode).toBe("booth");
        expect(T.params.map((p) => p.g)).toEqual([
            ...Array(5).fill("metode"),
            ...Array(3).fill("materi"),
            ...Array(3).fill("solusi"),
        ]);
        expect(T.groups.map((g) => g.key)).toEqual("hardware software jaringan tubes soft kelas a24".split(" "));
        expect(ajar.modul.map((m) => m.isi.filter((x) => "tanya" in x).length)).toEqual([5, 7, 8]);
    });
    it("refuses a v1 template: the default takes its place", () => {
        expect(cekMengajar({ ...T, ajar: undefined })).toBeNull();
        expect(cekMengajar({ ...T, mode: "panel" })).toBeNull();
    });
    it("lets its two sentences be left out, but not half of one", () => {
        const x = (pesan: object) => cekMengajar({ ...T, ajar: { ...ajar, pesan } });
        expect(x({ id: "", en: "" })?.ajar!.pesan).toEqual({ id: "", en: "" });
        expect(x({ id: "Ada", en: "" })).toBeNull();
    });
    it("refuses letters, roles and rows that cannot work", () => {
        const x = (beda: object) => cekMengajar({ ...T, ajar: { ...ajar, ...beda } });
        expect(x({ varian: "AAB" })).toBeNull();
        expect(x({ varian: "abc" })).toBeNull();
        expect(x({ varian: "" })).toBeNull();
        expect(x({ peran: [...ajar.peran, ajar.peran[0]] })).toBeNull();
        expect(x({ peran: [{ key: "penguji", label: ajar.hasil[0], n: 1 }] })).toBeNull();
        expect(x({ rubrik: [] })).toBeNull(); // the rows point at them
        expect(x({ rencana: [{ label: ajar.hasil[0], menit: 0 }] })).toBeNull();
    });
    it("takes the PJ counts from the roles, so they stand in one place", () => {
        const t = cekMengajar({ ...T, ajar: { ...ajar, peran: [{ ...ajar.peran[0], n: 3 }] } })!;
        expect([t.pjOut, t.pjIn]).toEqual([3, 0]);
    });
    it("is kept whole with a sheet", () => {
        const lama = formDari(T);
        const baru = { ...T, late: 9, ajar: { ...ajar, wajibNilai: true } };
        expect(formOf(baru, lama).ajar).toEqual(ajar);
        expect(formOf(baru, lama).late).toBe(9);
        expect("ajar" in formDari(IV_DEFAULT.wawancara)).toBe(false);
    });
});

describe("variant letters", () => {
    const r = (id: number, varian: string | null) => ({ id, varian });
    it("names everybody whose letter is taken twice", () => {
        expect([...hurufGanda([r(1, "A"), r(2, "B"), r(3, "A"), r(4, null), r(5, null)])]).toEqual([1, 3]);
    });
    it("gives six CaAs six letters and leaves the good ones alone", () => {
        const h = bagiVarian([r(1, "C"), r(2, null), r(3, "C"), r(4, null), r(5, "Z"), r(6, null)], "ABCDEF", true);
        expect(h.has(1)).toBe(false);
        expect([...h.keys()]).toEqual([2, 3, 4, 5, 6]);
        expect(new Set(["C", ...h.values()]).size).toBe(6);
    });
    it("goes in order when random is off", () => {
        expect([...bagiVarian([r(1, null), r(2, "A"), r(3, null)], "ABC", false)]).toEqual([
            [1, "B"],
            [3, "C"],
        ]);
    });
    it("starts over when there are more CaAs than letters, as evenly as it can", () => {
        const h = [
            ...bagiVarian(
                [1, 2, 3, 4, 5].map((i) => r(i, null)),
                "AB",
                false,
            ).values(),
        ];
        expect(h.sort().join("")).toBe("AAABB");
        // and a second press changes nothing: a double that cannot be helped stays
        expect(bagiVarian([r(1, "A"), r(2, "B"), r(3, "A")], "AB", true).size).toBe(0);
    });
    it("keeps the configuration by letter, without empty ones", () => {
        expect(cekVarian({ isi: { A: " x ", B: "  ", c: "y" } })).toBeNull();
        expect(cekVarian({ isi: { A: " x ", B: "  " } })).toEqual({ isi: { A: "x" } });
        expect(cekVarian({ isi: { A: "x".repeat(601) } })).toBeNull();
    });
});

describe("what a sheet still owes", () => {
    const semua = Object.fromEntries(T.questions.map((q) => [`_t:${q.id}`, "1"]));
    it("counts each kind of group by its own rule", () => {
        const k = keduaKurang(T, { "_t:hw1": "1" }, cond);
        expect(k.find((x) => x.key === "hardware")).toEqual({
            key: "hardware",
            ditanya: 1,
            perlu: 2,
            nomor: [],
        });
        // Number 6 is only for whoever was absent, so it is never owed.
        expect(k.find((x) => x.key === "tubes")?.nomor).toEqual([1, 2, 3, 4, 5]);
        expect(k.find((x) => x.key === "kelas")?.nomor).toEqual([1, 2]);
        expect(k.some((x) => x.key === "a24")).toBe(false);
        expect(keduaKurang(T, semua, cond)).toEqual([]);
    });
    it("asks the extra group of who it is for, and of who did not say", () => {
        expect(keduaKurang(T, {}, { ...cond, a24: true }).some((x) => x.key === "a24")).toBe(true);
        expect(keduaKurang(T, {}, { ...cond, a24: null }).some((x) => x.key === "a24")).toBe(true);
    });
    it("wants no more than there are", () => {
        const t = { ...T, questions: T.questions.filter((q) => q.g !== "hardware" || q.id === "hw1") };
        expect(keduaKurang(t, { ...semua, "_t:hw2": "" }, cond)).toEqual([]);
    });
    it("reads only scores that are in range", () => {
        expect(skorDari({ "_s:n1": "4", "_s:n2": "9", "_s:n3": "", "_s:x": "3" }, T.params)).toEqual({
            n1: 4,
        });
    });
});

describe("the shared clock", () => {
    const mulai = "2026-12-22T11:30:00.000Z";
    const t0 = Date.parse(mulai);
    it("stands still while paused and goes on after", () => {
        expect(jamAjar(mulai, undefined, t0 + 60_000)).toEqual({ lewat: 60_000, jalan: true });
        const jeda = jedaKe(undefined, t0 + 60_000);
        expect(jamAjar(mulai, jeda, t0 + 300_000)).toEqual({ lewat: 60_000, jalan: false });
        const lanjut = jedaKe(jeda, t0 + 300_000);
        expect(jamAjar(mulai, lanjut, t0 + 330_000)).toEqual({ lewat: 90_000, jalan: true });
        expect(jamAjar(mulai, jedaKe(lanjut, t0 + 400_000), t0 + 999_000)).toEqual({
            lewat: 160_000,
            jalan: false,
        });
    });
    it("is not started before Mulai, and survives a broken mark", () => {
        expect(jamAjar(null, undefined, t0)).toEqual({ lewat: 0, jalan: false });
        expect(jamAjar(mulai, "rusak", t0 + 1000)).toEqual({ lewat: 1000, jalan: true });
    });
});
