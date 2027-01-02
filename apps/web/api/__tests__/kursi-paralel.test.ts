/**
 * The slot pairing's seats map to a session's own groups (parallel sessions, 2026-12-15): seat 1 is the
 * session's Kelompok 1 whatever its stored number, and another session's groups get nothing.
 */
import { describe, expect, it } from "vitest";
import { petaKursi } from "../_lib/session/assignment";

const grup = [1, 2, 3, 4, 5].map((n) => ({ id: 100 + n, nomor: n }));
const kursi = [{ kode: "AAA" }, { kode: "BBB" }, { kode: null }];
const nim = new Map([
    ["AAA", "nimA"],
    ["BBB", "nimB"],
]);

describe("petaKursi", () => {
    it("a session from 0 seats groups 1, 2 as before", () => {
        const p = petaKursi(grup, kursi, nim, { kelompokDari: 0, jumlahKelompok: 3 });
        expect([...p]).toEqual([
            [101, "nimA"],
            [102, "nimB"],
        ]);
    });
    it("a parallel session seats its own groups from its seat 1, and no one else's", () => {
        const p = petaKursi(grup, kursi, nim, { kelompokDari: 3, jumlahKelompok: 2 });
        expect([...p]).toEqual([
            [104, "nimA"],
            [105, "nimB"],
        ]);
    });
});
