import { describe, expect, it } from "vitest";
import { judulAcara } from "../../components/recruitment/judul";
import { ACCEPT_SEED, EVENT_SEED, PICK_SEED } from "../recruitment/seed";

describe("event titles in English", () => {
    it("translates every stock title, the Pilih Jadwal events included", () => {
        const same = ["Open Recruitment", "First Meet"]; // English already
        for (const e of [...EVENT_SEED, ...PICK_SEED, ...ACCEPT_SEED])
            if (!same.includes(e.title)) expect(judulAcara(e, "en"), e.title).not.toBe(e.title);
        expect(judulAcara({ title: "Pilih Jadwal Tes Tulis" }, "en")).toBe("Written Test Slot Picking");
    });

    it("leaves a title a Panitia member typed as typed", () => {
        expect(judulAcara({ title: "Pilih Jadwal Ulang" }, "en")).toBe("Pilih Jadwal Ulang");
    });
});
