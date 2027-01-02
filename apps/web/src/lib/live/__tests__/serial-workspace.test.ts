import { describe, expect, it } from "vitest";
import { LiveRecords } from "../records";
import { parseSerialLine } from "../serial-lines";
import {
    angka,
    baris,
    barisPc,
    catatan,
    diam,
    gabung,
    peranDari,
    peranPapan,
    perMenit,
    sejak,
} from "../serial-workspace";

const l = (text: string, t = 37_030_000, id = 1) => ({ id, text, t });
const rekam = (modul: number, ...teks: string[]) => {
    const r = new LiveRecords(modul);
    for (const x of teks) r.board(parseSerialLine(modul, x));
    return r.list();
};

describe("baris", () => {
    it("takes the stamp out of the text and shows it as the time, in both languages", () => {
        expect(baris(l("[12:30:01:000] Posisi 67 %, publish #12"), "b0")).toMatchObject({
            jam: "12:30:01",
            teks: "Posisi 67 %, publish #12",
            src: "b0",
            galat: false,
        });
        expect(baris(l("[12:30:01:090] Packet #206 | RSSI -71 dBm (smoothed -69.4) | SNR 7.5 dB"), "b1")).toMatchObject(
            {
                jam: "12:30:01",
                teks: "Packet #206 | RSSI -71 dBm (smoothed -69.4) | SNR 7.5 dB",
            },
        );
    });
    it("uses the arrival time for a line without one", () => {
        expect(baris(l("Menghubungkan ke Wi-Fi..."), "b0")).toMatchObject({
            jam: "10:17:10",
            teks: "Menghubungkan ke Wi-Fi...",
        });
    });
    it("marks what went wrong", () => {
        for (const x of [
            "MQTTException: 1",
            "OSError: -2",
            "[12:30:01:000] Koneksi gagal",
            "Traceback (most recent call last):",
        ])
            expect(baris(l(x), "b0").galat, x).toBe(true);
    });
});

describe("gabung", () => {
    it("puts the sources in time order, the newest last, and each line keeps its own key", () => {
        const g = gabung([
            { id: "b0", lines: [l("a", 1, 1), l("c", 3, 2)] },
            { id: "b1", lines: [l("b", 2, 1)] },
        ]);
        expect(g.map((x) => x.teks)).toEqual(["a", "b", "c"]);
        expect(new Set(g.map((x) => x.key)).size).toBe(3);
    });
    it("keeps the order across midnight", () => {
        expect(
            gabung([{ id: "b0", lines: [l("before", 86_399_000, 1), l("after", 500, 2)] }]).map((x) => x.teks),
        ).toEqual(["before", "after"]);
    });
});

describe("perMenit and diam", () => {
    it("counts the last minute only", () => {
        expect(perMenit([], 60_000)).toBe(0);
        expect(perMenit([{ t: 0 }, { t: 30_000 }, { t: 100_000 }], 100_000)).toBe(1);
        expect(
            perMenit(
                Array.from({ length: 40 }, (_, i) => ({ t: i * 1000 })),
                40_000,
            ),
        ).toBe(40);
    });
    it("counts across midnight", () => {
        expect(perMenit([{ t: 86_390_000 }], 5_000)).toBe(1);
    });
    it("counts a line from a laptop whose clock is a little ahead", () => {
        expect(perMenit([{ t: 100_900 }], 100_000)).toBe(1);
        expect(sejak(100_900, 100_000)).toBe(0);
    });
    it("is quiet after 20 seconds, never before the first line", () => {
        expect(diam(1000, 21_000)).toBe(false);
        expect(diam(1000, 21_001)).toBe(true);
        expect(diam(null, 99_000)).toBe(false);
    });
});

describe("angka", () => {
    const pasangan = (modul: number, ...x: string[]) => angka(modul, rekam(modul, ...x)).map((f) => [f.k, f.v]);
    it("reads each module's own values from the lines its boards print", () => {
        expect(
            pasangan(
                1,
                "[12:30:01:196] Tombol berubah, mengirim status: 1",
                "[12:30:01:215] Status dari Central: 1 | LED menyala",
                "[12:30:01:234] Echo dari Peripheral: 1 | Delay (round-trip): 38 ms",
            ),
        ).toEqual([
            ["led", 1],
            ["rtt", 38],
            ["oneway", 19],
        ]);
        expect(
            pasangan(
                2,
                '[12:30:01:000] Kirim #12: {"seq":12,"temp":27.3,"hum":61.2}',
                '[12:30:01:041] Ack #12 dari server: {"seq":12,"at":"x"} | Delay (round-trip): 41 ms',
            ),
        ).toEqual([
            ["suhu", 27.3],
            ["lembap", 61.2],
            ["rtt", 41],
            ["oneway", null],
            ["hilang", 0],
        ]);
        expect(
            pasangan(
                3,
                "[12:30:01:000] Posisi 67 %, publish #12",
                "[12:30:01:052] Topik iris/grup4/pot menerima sampel #12 | Posisi: 67 %",
            ),
        ).toEqual([
            ["posisi", 67],
            ["oneway", 52],
            ["hilang", 0],
        ]);
        expect(
            pasangan(
                4,
                "[12:30:01:000] Memancar paket #206 (kelompok 4)",
                "[12:30:01:090] Paket #206 | RSSI -71 dBm (halus -69.4) | SNR 7.5 dB",
            ).map((x) => x[0]),
        ).toEqual(["rssi", "snr", "jarak", "oneway", "hilang"]);
    });
    it("says nothing it does not know", () => {
        expect(angka(3, []).map((f) => f.v)).toEqual([null, null, null]);
    });
});

describe("barisPc", () => {
    it("writes what the PC received, with the reading's own time", () => {
        const r = {
            modul: 3,
            group: 4,
            id: 9,
            seq: 12,
            tx: "12:30:01:000",
            rx: "12:30:01:052",
            delayMs: 52,
            rssi: null,
            snr: null,
            nilai: { posisi: 67 },
        };
        const [l] = barisPc(3, 4, [r, { ...r, rx: null }]);
        expect(baris(l!, "pc")).toMatchObject({ jam: "12:30:01", teks: "iris/grup4/pot #12: 67 %" });
        expect(barisPc(3, 4, [r, { ...r, rx: null }])).toHaveLength(1);
    });
});

describe("catatan: the PC's rows and the boards' lines as one set of records", () => {
    const pc = (seq: number) =>
        ({
            modul: 3,
            group: 1,
            seq,
            tx: "10:00:00:000",
            rx: "10:00:00:040",
            delayMs: 40,
            nilai: { posisi: 50 },
        }) as never;
    const line = (n: number, text: string, t: number) => ({ id: n, text, t, n });
    const jam = (ms: number) => new Date(ms % 86_400_000).toISOString().slice(11, 23).replace(".", ":");
    it("Module 1: a Peripheral whose clock is 50 ms behind still answers its own message", () => {
        const lines = [0, 1, 2, 3].flatMap((i) => {
            const a = 36_000_000 + i * 2000;
            return (
                [
                    [a, `Tombol berubah, mengirim status: ${i % 2}`],
                    [a - 31, `Status dari Central: ${i % 2} | LED ${i % 2 ? "menyala" : "padam"}`],
                    [a + 38, `Echo dari Peripheral: ${i % 2} | Delay (round-trip): 38 ms`],
                ] as const
            ).map(([t, x], j) => line(i * 3 + j, `[${jam(t)}] ${x}`, t));
        });
        // b0's lines, then b1's, as the page holds them
        const r = catatan(1, { history: [], live: false }, [
            ...lines.filter((x) => !x.text.includes("Status dari")),
            ...lines.filter((x) => x.text.includes("Status dari")),
        ]);
        expect(r.map((x) => [x.tx, x.rx, x.nilai.led])).toEqual(
            [0, 1, 2, 3].map((i) => [jam(36_000_000 + i * 2000), jam(36_000_000 + i * 2000 - 31), i % 2]),
        );
        expect(r.every((x) => x.oneway === null)).toBe(true); // a delay below zero is not a delay
    });
    it("the newest stays the newest across midnight", () => {
        const lines = Array.from({ length: 20 }, (_, i) =>
            line(
                i,
                `[${jam(86_390_000 + i * 1000)}] Posisi ${i} %, publish #${100 + i}`,
                (86_390_000 + i * 1000) % 86_400_000,
            ),
        );
        expect(catatan(3, { history: [], live: false }, lines).at(-1)!.seq).toBe(119);
    });
    it("pairs both by the message number, whatever order the lines came in", () => {
        const r = catatan(3, { history: [pc(1)], live: true }, [
            line(2, "[10:00:01:041] Topik iris/grup1/pot menerima sampel #2 | Posisi: 51 %", 36001041),
            line(1, "[10:00:01:000] Posisi 51 %, publish #2", 36001000),
        ]);
        expect(r.map((x) => x.seq)).toEqual([1, 2]);
        expect(r[1]!.oneway).toBe(41);
    });
    it("leaves example rows out once a board sends", () => {
        expect(
            catatan(3, { history: [pc(9)], live: false }, [
                line(1, "[10:00:01:000] Posisi 51 %, publish #2", 36001000),
            ]).map((x) => x.seq),
        ).toEqual([2]);
        expect(catatan(3, { history: [pc(9)], live: false }, []).map((x) => x.seq)).toEqual([9]);
    });
});

describe("which board is which", () => {
    const l3 = (text: string) => ({ text });
    it("a mirrored source is called what its newest telling line prints", () => {
        expect(
            peranDari(
                3,
                [
                    l3("[10:00:00:000] Posisi 51 %, publish #2"),
                    l3("[10:00:01:041] Topik iris/grup1/pot menerima sampel #2 | Posisi: 51 %"),
                    l3("OSError: -2"),
                ],
                "publisher",
            ),
        ).toBe("subscriber");
        expect(peranDari(3, [l3("boot")], "publisher")).toBe("publisher");
    });
    it("rows follow what the boards print, and upload the code they are called by", () => {
        const p = (a: string | null, b: string | null) =>
            peranPapan(["publisher", "subscriber"], [a, b] as never).map((x) => `${x.role}>${x.untuk}`);
        expect(p(null, null)).toEqual(["publisher>publisher", "subscriber>subscriber"]);
        expect(p("subscriber", null)).toEqual(["subscriber>subscriber", "publisher>publisher"]);
        expect(p(null, "publisher")).toEqual(["subscriber>subscriber", "publisher>publisher"]);
        expect(p("subscriber", "publisher")).toEqual(["subscriber>subscriber", "publisher>publisher"]);
    });
    it("two boards that print the same: both say so, and the uploads still make a pair", () => {
        expect(peranPapan(["publisher", "subscriber"], ["subscriber", "subscriber"])).toEqual([
            { role: "subscriber", untuk: "publisher" },
            { role: "subscriber", untuk: "subscriber" },
        ]);
    });
    it("a module with one board", () => {
        expect(peranPapan(["esp32"], ["esp32", null])).toEqual([{ role: "esp32", untuk: "esp32" }]);
    });
});
