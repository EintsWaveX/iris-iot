import { describe, expect, it } from "vitest";
import { keadaanTugas } from "../system";

const KINI = 10_000_000;
describe("where the machine job stands", () => {
    const status = (isi: object) => JSON.stringify({ id: "a", aksi: "cadang", mulai: KINI - 1000, ...isi });
    it("nothing asked yet", () => expect(keadaanTugas(null, null, KINI)).toBeNull());
    it("asked and not picked up: waiting, whatever the last one said", () =>
        expect(keadaanTugas('{"id":"b","aksi":"cadang","pada":5}', status({ keadaan: "ok" }), KINI)).toEqual({
            id: "b",
            aksi: "cadang",
            keadaan: "menunggu",
            sejak: 5,
        }));
    it("running, done", () => {
        expect(keadaanTugas(null, status({ keadaan: "jalan" }), KINI)).toMatchObject({ keadaan: "jalan" });
        expect(keadaanTugas(null, status({ keadaan: "ok", selesai: 7 }), KINI)).toMatchObject({
            keadaan: "ok",
            sejak: 7,
        });
    });
    it("running for longer than it can: it fell silent", () =>
        expect(keadaanTugas(null, status({ keadaan: "jalan", mulai: KINI - 32 * 60_000 }), KINI)?.keadaan).toBe(
            "macet",
        ));
    it("half a file is no answer", () => expect(keadaanTugas("{", "{", KINI)).toBeNull());
});
