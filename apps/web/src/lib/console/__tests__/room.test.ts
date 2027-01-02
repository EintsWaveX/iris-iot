import { describe, expect, it } from "vitest";
import { deskSays, lensCounts, roomOf, sebabSerial, type Cell, type DeskFacts } from "../room";

/** Mockup 04's class (docs/design/v2/src/konsol.py): Modul 3, five groups, 10:17, 47 minutes in; I hold groups 1 and 2. */
const at = (jam: string) => new Date(`2026-12-02T${jam}+07:00`).toISOString();
const NOW = Date.parse(at("10:17:14"));
const LABELS = ["P1", "P2", "P3", "P4", "P5", "P6", "S1", "S2", "S3", "S4", "S5", "S6"];
const cells = (s: (number | "ok" | null)[]): Cell[] =>
    LABELS.map((label, i) => ({
        label,
        state: s[i] === "ok" ? "b" : s[i] ? "w" : "e",
        tries: Number(s[i]) || 0,
    }));
const ok = (n: number) => Array<"ok">(n).fill("ok");
const desk = (s: (number | "ok" | null)[], over: Partial<DeskFacts>): DeskFacts => ({
    aktif: true,
    cells: cells(s),
    benar: s.filter((x) => x === "ok").length,
    total: 12,
    members: ["Aldi Contoh", "Bella Contoh", "Cahya Contoh"].map((nama) => ({ nama, hadir: true })),
    data: { count: 0, delayMs: null, terakhir: null },
    owner: "RFP",
    mine: false,
    ownerAbsent: false,
    scores: { terisi: 0, total: 24, terkirim: null },
    butuhAkun: false,
    ...over,
});
const sends = (jam: string, delayMs: number | null) => ({ count: 40, delayMs, terakhir: at(jam) });
const filled = (terisi: number, terkirim: string | null = null) => ({
    terisi,
    total: 24,
    terkirim,
});
const CLASS: DeskFacts[] = [
    desk([...ok(9), 3], {
        mine: true,
        data: sends("10:17:12", 180),
        scores: filled(12),
        members: [
            { nama: "Aldi Contoh", hadir: true },
            { nama: "Bella Contoh", hadir: true },
            { nama: "Cahya Contoh", hadir: false },
        ],
    }),
    desk([...ok(5), 1, ...ok(3), 4], {
        mine: true,
        data: sends("10:09:41", 210),
        scores: filled(6),
        butuhAkun: true,
    }),
    desk(ok(12), { owner: "SCO", data: sends("10:17:09", 210), scores: filled(24) }),
    desk([...ok(4), 2], {
        owner: "SCO",
        scores: filled(4),
        members: [
            { nama: "Joko Contoh", hadir: true },
            { nama: "Kiki Contoh", hadir: true },
            { nama: "Lina Contoh", hadir: false },
        ],
    }),
    desk(ok(2), { owner: "BCO", ownerAbsent: true, scores: filled(3) }),
];
const say = (list: DeskFacts[], lens: "semua" | "blank" | "data" | "nilai" | "anggota", now = NOW) =>
    list.map((d) => {
        const s = deskSays(d, roomOf(list), now, "id")[lens];
        return [s.text, s.tone];
    });
const one = (d: DeskFacts, now = NOW) => deskSays(d, roomOf([d, ...CLASS]), now, "id");

it("an ended class: a board that sent until the end is not sending now", () => {
    expect(one(desk(ok(5), { data: sends("10:17:12", 180), berakhir: true })).data).toEqual({
        text: "Mengirim sampai sesi selesai",
        tone: "ok",
    });
});

describe("the mockup's class", () => {
    it("says each group's most urgent thing on Semua, and opens the part it is about", () => {
        expect(say(CLASS, "semua")).toEqual([
            ["Salah di Blank S4, 3 kali", "warn"],
            ["Papan berhenti sejak 10:09", "warn"],
            ["Semua blank benar", "ok"],
            ["Papan belum pernah mengirim", ""],
            ["Tertinggal, asisten belum hadir", "warn"],
        ]);
        expect(CLASS.map((d) => deskSays(d, roomOf(CLASS), NOW, "id").part)).toEqual([
            "blank",
            "data",
            "nilai",
            "data",
            "blank",
        ]);
    });
    it("turns every sentence to the lens", () => {
        expect(say(CLASS, "blank")).toEqual([
            ["9/12 benar, S4 salah 3 kali", "warn"],
            ["8/12 benar, S4 salah 4 kali", "warn"],
            ["12/12 benar", "ok"],
            ["4/12 benar, P5 salah 2 kali", ""],
            ["2/12 benar", "warn"],
        ]);
        expect(say(CLASS, "data")).toEqual([
            ["Mengirim, delay 180 ms", "ok"],
            ["Berhenti sejak 10:09", "warn"],
            ["Mengirim, delay 210 ms", "ok"],
            ["Belum pernah mengirim", ""],
            ["Belum pernah mengirim", ""],
        ]);
        expect(say(CLASS, "nilai")).toEqual([
            ["12/24 terisi, belum dikirim", ""],
            ["6/24 terisi, pilih akun SeeLabs", "warn"],
            ["24/24 terisi, diisi SCO", "ok"],
            ["4/24 terisi, diisi SCO", ""],
            ["3/24 terisi, diisi BCO", ""],
        ]);
        expect(say(CLASS, "anggota").slice(0, 2)).toEqual([
            ["2/3 masuk, Cahya belum", "warn"],
            ["3/3 masuk", ""],
        ]);
    });
    it("counts the room per lens; Nilai counts the groups I hold", () => {
        expect(lensCounts(CLASS, NOW)).toEqual({
            blank: { n: "35/60", warn: true },
            data: { n: "2/5", warn: true },
            nilai: { n: "0/2", warn: false },
            anggota: { n: "13/15", warn: true },
        });
    });
});

describe("edges", () => {
    it("is calm in the first minutes: nobody in, nothing right, nobody sent", () => {
        const fresh = desk([], { members: [{ nama: "Aldi Contoh", hadir: false }] });
        expect(say([fresh, fresh], "semua")).toEqual([
            ["0/12 blank benar", ""],
            ["0/12 blank benar", ""],
        ]);
    });
    it("is calm on every lens while the room is still filling, and names who is missing once half of it is in", () => {
        const seats = (n: number) => [0, 1, 2, 3].map((i) => ({ nama: `Orang${i} Contoh`, hadir: i < n }));
        const room = (...n: number[]) => n.map((x) => desk([], { members: seats(x) }));
        for (const list of [room(0, 0, 0), room(1, 0, 2)]) {
            for (const lens of ["semua", "blank", "data", "nilai", "anggota"] as const)
                expect(say(list, lens).map(([, tone]) => tone)).toEqual(["", "", ""]);
            expect(lensCounts(list, NOW).anggota?.warn).toBe(false);
        }
        expect(say(room(4, 0, 2), "anggota")).toEqual([
            ["4/4 masuk", ""],
            ["0/4 masuk", "warn"],
            ["2/4 masuk, Orang2, Orang3 belum", "warn"],
        ]);
    });
    it("is calm about a group behind while the room has barely started", () => {
        expect(say([desk(ok(1), {}), desk([], {}), desk(ok(1), {})], "semua")[1]).toEqual(["0/12 blank benar", ""]);
    });
    it("counts 3 minutes of silence, not less, as stopped", () => {
        const d = desk(ok(6), { data: sends("10:09:41", 210) });
        const t = Date.parse(at("10:09:41"));
        expect(deskSays(d, roomOf([d]), t + 179_000, "id").data.text).toBe("Mengirim, delay 210 ms");
        expect(deskSays(d, roomOf([d]), t + 180_000, "id").data.text).toBe("Berhenti sejak 10:09");
    });
    it("waits as long as the lab set it to", () => {
        const d = desk(ok(6), { data: { ...sends("10:09:41", 210), silence: 5 } });
        const t = Date.parse(at("10:09:41"));
        expect(deskSays(d, roomOf([d]), t + 299_000, "id").data.text).toBe("Mengirim, delay 210 ms");
        expect(deskSays(d, roomOf([d]), t + 300_000, "id").data.text).toBe("Berhenti sejak 10:09");
    });
    it("lets a finished group's board stop without a warning on Semua", () => {
        expect(one(desk(ok(12), { data: sends("10:01:00", 210) })).semua).toEqual({
            text: "Semua blank benar",
            tone: "ok",
        });
    });
    it("names a missing assistant, and says who is behind when the assistant is there", () => {
        expect(one(desk(ok(9), { owner: null })).semua).toEqual({
            text: "Belum ada asisten",
            tone: "warn",
        });
        expect(one(desk(ok(9), { owner: null })).nilai).toEqual({
            text: "0/24 terisi, belum dipegang",
            tone: "",
        });
        expect(one(desk(ok(9), { ownerAbsent: true })).semua).toEqual({
            text: "Asisten belum hadir",
            tone: "warn",
        });
        expect(one(desk(ok(2), {})).semua).toEqual({
            text: "Tertinggal, 2/12 blank benar",
            tone: "warn",
        });
    });
    it("says when the scores went out", () => {
        const d = desk(ok(12), { mine: true, scores: filled(24, at("11:32:00")) });
        expect(one(d).nilai).toEqual({ text: "Terkirim 11:32", tone: "ok" });
        expect(lensCounts([d, CLASS[2]], NOW).nilai).toEqual({ n: "1/1", warn: false });
    });
    it("counts every group's scores for an assistant who holds none", () => {
        expect(lensCounts([CLASS[2], CLASS[3]], NOW).nilai?.n).toBe("0/2");
    });
    it("leaves a group that is not in this session out of every count", () => {
        const off = desk([], { aktif: false });
        const s = one(off);
        expect([s.semua, s.blank, s.data, s.nilai, s.anggota]).toEqual(
            Array(5).fill({ text: "Tidak ikut sesi ini", tone: "" }),
        );
        expect(lensCounts([...CLASS, off], NOW)).toEqual(lensCounts(CLASS, NOW));
    });
    it("never invents what has not loaded", () => {
        const d = desk(ok(9), { cells: null, data: null, scores: null });
        expect(one(d).blank).toEqual({ text: "9/12 benar", tone: "" });
        expect(one(d).nilai).toEqual({ text: "Memuat nilai…", tone: "" });
        expect(one(d).data).toEqual({ text: "Memuat data…", tone: "" });
        expect([lensCounts([d], NOW).nilai, lensCounts([d], NOW).data]).toEqual([null, null]);
    });
    it("says only that it sends when the delay is unknown", () => {
        expect(one(desk(ok(9), { data: sends("10:17:12", null) })).data).toEqual({
            text: "Mengirim",
            tone: "ok",
        });
    });
    it("keeps a stuck blank below a stopped board, and names the most tried blank", () => {
        expect(one(desk([5, 3], {})).semua.text).toBe("Salah di Blank P1, 5 kali");
        expect(one(desk([3, 3], {})).semua.text).toBe("Salah di Blank P2, 3 kali");
    });
    it("speaks English", () => {
        const d = CLASS[0];
        expect(deskSays(d, roomOf(CLASS), NOW, "en").semua.text).toBe("Blank S4 wrong 3 times");
    });
});

describe("sebabSerial", () => {
    const jam = (h: number, m: number) => (h * 60 + m) * 60_000;
    it("finds the newest line that is an error, past the plain lines after it", () => {
        const baris = [
            { t: jam(10, 2), teks: "MQTTException: 5" },
            { t: jam(10, 10), teks: "OSError: -2" },
            { t: jam(10, 11), teks: "menyambung ke WiFi..." },
        ];
        expect(sebabSerial(baris)).toEqual({ jam: "10:10", teks: "OSError: -2" });
    });
    it("has nothing to say about plain lines", () => {
        expect(sebabSerial([{ t: jam(9, 5), teks: "seq=1 pos=45%" }])).toBeNull();
        expect(sebabSerial([])).toBeNull();
    });
});
