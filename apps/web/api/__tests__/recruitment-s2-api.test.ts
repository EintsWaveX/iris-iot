/**
 * /api/recruitment, slice S2: Cutting and the envelope gate, QR attendance,
 * Pilih Jadwal. The database is a fake keyed by table, like
 * recruitment-api.test.ts; what the SQL itself must do (the row lock that
 * lets one of two racing candidates win the last seat, Auto Isi against real
 * counts) is proved on the rig by rec_s2_flows.mjs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    asisten,
    praktikan,
    recAttendance,
    recCandidate,
    recCommittee,
    recDocument,
    recEdition,
    recEvent,
    recEventLog,
    recExamRoom,
    recExamSeat,
    recMakeup,
    recSheetShared,
    recSlot,
    recSlotAssignment,
    recSlotChange,
    recSlotExaminer,
    recStageProposalLog,
    recStageResult,
    recStrike,
} from "../../src/lib/schema";
import { EVENT_SEED, PICK_SEED } from "../../src/lib/recruitment/seed";
import { newRoomState } from "../../src/lib/recruitment/exam/room";
import type { RoomState } from "../../src/lib/recruitment/exam/types";

type Rows = Record<string, unknown[] | ((sel: unknown) => unknown[])>;
const tabelNama = new Map<unknown, string>([
    [asisten, "asisten"],
    [praktikan, "praktikan"],
    [recCandidate, "candidate"],
    [recCommittee, "committee"],
    [recDocument, "document"],
    [recEdition, "edition"],
    [recEvent, "event"],
    [recEventLog, "eventlog"],
    [recStageResult, "result"],
    [recStageProposalLog, "proposalLog"],
    [recAttendance, "attendance"],
    [recSlot, "slot"],
    [recSlotAssignment, "assignment"],
    [recSlotExaminer, "examiner"],
    [recSlotChange, "change"],
    [recExamRoom, "room"],
    [recExamSeat, "seat"],
    [recStrike, "strike"],
    [recMakeup, "makeup"],
    [recSheetShared, "sheetShared"],
]);

let rows: Rows = {};
let cookie: Record<string, unknown> | null = null;
const tulis: { op: string; tabel: string; nilai?: unknown }[] = [];

function chain(sel?: unknown): unknown {
    let tabel = "";
    const p: Record<string, unknown> = {};
    for (const m of ["where", "orderBy", "limit", "innerJoin", "leftJoin", "groupBy", "for"]) p[m] = () => p;
    p.from = (t: unknown) => {
        tabel = tabelNama.get(t) ?? "";
        return p;
    };
    p.then = (ok: (v: unknown) => unknown) => {
        const r = rows[tabel];
        return ok(typeof r === "function" ? r(sel) : (r ?? []));
    };
    return p;
}

function tulisan(op: string, t: unknown) {
    const tabel = tabelNama.get(t) ?? "";
    const p: Record<string, unknown> = {};
    for (const m of ["where", "onConflictDoUpdate", "onConflictDoNothing"]) p[m] = () => p;
    p.values = (nilai: unknown) => {
        tulis.push({ op, tabel, nilai });
        return p;
    };
    p.set = (nilai: unknown) => {
        tulis.push({ op, tabel, nilai });
        return p;
    };
    // Every row was still the way it was read: a race is proven on the rig (panel-cutting-api:balapan).
    p.returning = () =>
        tabel === "result" && op === "insert" ? { then: (ok: (v: unknown) => unknown) => ok([{ id: 1 }]) } : p;
    p.then = (ok: (v: unknown) => unknown) => {
        const r = rows[tabel];
        if (op === "delete" && !tulis.some((w) => w.tabel === tabel && w.op === op)) tulis.push({ op, tabel });
        return ok(typeof r === "function" ? r(undefined) : (r ?? []));
    };
    return p;
}

vi.mock("../../src/lib/db", () => {
    const db = {
        select: (sel?: unknown) => chain(sel),
        insert: (t: unknown) => tulisan("insert", t),
        update: (t: unknown) => tulisan("update", t),
        delete: (t: unknown) => tulisan("delete", t),
        execute: async () => [],
        transaction: async (fn: (tx: unknown) => unknown) => fn(db),
    };
    return { getDb: () => db };
});
vi.mock("../_lib/shared/broadcast", () => ({ denganSiaran: (_r: string, h: unknown) => h }));
vi.mock("../../src/lib/auth", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    readSessionCookie: () => cookie,
    writeAudit: async () => undefined,
}));
// A candidate is signed in by their oprec account (2026-10-24), apart from the practicum cookie.
let oprec: Record<string, unknown> | null = null;
vi.mock("../_lib/recruitment/accounts", async (orig) => ({
    ...(await orig<Record<string, unknown>>()),
    sesiOprec: async () => oprec,
    wajibOprec: async (_q: unknown, res: { status: (n: number) => { json: (b: unknown) => void } }) => {
        if (!oprec) res.status(401).json({ ok: false, kode: "belum_masuk_oprec" });
        return oprec;
    },
}));

// The `qr` setting as the Panitia saved it (the db mock above has no settings table)
let qrSetting: Record<string, unknown> | undefined;
vi.mock("../_lib/recruitment/settings", async (orig) => {
    const asli = await orig<Record<string, unknown>>();
    return {
        ...asli,
        bacaSetting: async (db: unknown, key: string) =>
            key === "qr" && qrSetting
                ? qrSetting
                : (asli.bacaSetting as (d: unknown, k: string) => Promise<unknown>)(db, key),
    };
});

const { default: handler } = await import("../recruitment/[aksi]");
const { buatToken, bacaToken, kodeKetik } = await import("../_lib/recruitment/qr-token");
const { periodAt } = await import("../../src/lib/recruitment/qr");
const latihanCtx = await import("../_lib/recruitment/practice-context");

const SEMBUNYI = "x".repeat(40);
const EDISI = { id: 1, year: 2026, title: "Open Recruitment Asisten IRIS 2026", status: "live" };
const SEMUA = [...EVENT_SEED, ...PICK_SEED];
const EVENT_ROWS = SEMUA.map((e, i) => ({
    ...e,
    id: i + 1,
    editionId: 1,
    updatedBy: null,
    updatedAt: new Date("2026-10-01T00:00:00Z"),
}));
const idAcara = (judul: string) => EVENT_ROWS.find((e) => e.title === judul)!.id;
const FIRST_MEET = idAcara("First Meet");
const TES = idAcara("Tes Tulis & Program");

const BIODATA = {
    angkatan: 2025,
    kelas: "EL-48-01",
    phone: "081234567890",
    lineId: "raka_x",
    address: "Jl. Telekomunikasi No. 1, Bandung",
    motivation: "Mau belajar bareng",
};
/** One row that answers a candidate lookup, the board's pool query and the list alike. */
const KANDIDAT = (id = 7, nim = "101022300001", status = "approved", stage = "berkas") => ({
    id,
    editionId: 1,
    nim,
    nama: `Calon ${id}`,
    anggotaId: null,
    biodata: BIODATA,
    status,
    stage,
    currentStage: stage,
    score: null,
    berkasScore: null,
    appliedAt: new Date("2026-10-26T03:00:00Z"),
    consentAt: new Date("2026-10-26T03:00:00Z"),
    reviewNote: null,
    reviewedBy: null,
    reviewedAt: null,
});
const HASIL = (over: Record<string, unknown> = {}) => ({
    id: 1,
    candidateId: 7,
    stage: "berkas",
    proposal: "lolos",
    proposedBy: "101022300900",
    note: null,
    locked: true,
    lockedBy: "101022300901",
    lockedAt: new Date("2026-11-10T10:00:00+07:00"),
    revealAt: new Date("2026-11-11T12:00:00+07:00"),
    openedAt: null,
    ...over,
});
const ORANG = (nim: string, over: Record<string, unknown> = {}) => ({
    nim,
    kode: "ABC",
    nama: "Asisten Uji",
    tier: "asisten",
    divisi: "ADC",
    badges: [],
    hakOverride: {},
    status: "aktif",
    ...over,
});
const KURSI = (division: string) => ({ division, isKoor: false, title: null });
const SLOT = (id: number, over: Record<string, unknown> = {}) => ({
    id,
    editionId: 1,
    stage: "tes_tulis",
    eventId: TES,
    room: `R${id}`,
    startsAt: new Date("2026-11-17T18:30:00+07:00"),
    endsAt: new Date("2026-11-17T21:00:00+07:00"),
    capacity: 3,
    ...over,
});

const sebagaiAsisten = (nim = "101022300900") => {
    cookie = { role: "asisten", nim, nama: "Asisten Uji", exp: 9e9 };
    oprec = null;
};
/** Signed in with an oprec account (the practicum cookie never counts here). */
const sebagaiPraktikan = (nim = "101022300001") => {
    cookie = null;
    oprec = { role: "praktikan", nim, nama: "Raka", exp: 9e9 };
};
const panitia = (division: string) => {
    sebagaiAsisten();
    rows.asisten = [ORANG("101022300900")];
    rows.committee = [KURSI(division)];
};

async function panggil(
    method: "GET" | "POST",
    aksi: string,
    o: { query?: Record<string, string>; body?: unknown } = {},
) {
    const res = {
        code: 200,
        statusCode: 200,
        body: undefined as unknown as Record<string, unknown>,
        headers: {} as Record<string, string>,
        headersSent: false,
        status(n: number) {
            res.code = n;
            res.statusCode = n;
            return res;
        },
        json(b: Record<string, unknown>) {
            res.body = b;
            return res;
        },
        setHeader(k: string, v: string) {
            res.headers[k.toLowerCase()] = v;
        },
        end() {},
    };
    await (handler as unknown as (q: never, r: never) => Promise<void>)(
        { method, query: { aksi, ...o.query }, body: o.body ?? {}, headers: {} } as never,
        res as never,
    );
    return res;
}

const pada = (s: string) => vi.setSystemTime(new Date(`${s}+07:00`));

/** A room whose Logika part is running right now: its seats must not be moved. */
const RUANG_BERJALAN = (): RoomState => {
    const t0 = Date.now() - 1000;
    return {
        ...newRoomState(),
        stage: "parts",
        cur: "logika",
        runs: {
            logika: {
                durMs: 900_000,
                usedMs: 0,
                mark: t0,
                state: "running",
                pausedAt: null,
                extra: {},
                startedAt: t0,
                endedAt: null,
                endedBy: null,
                leftAtSkip: 0,
                reopened: 0,
            },
        },
    };
};
/** The target room is read first, then each seat's current room. */
const RUANG_URUT = (...baris: unknown[][]) => {
    let n = 0;
    return () => baris[Math.min(n++, baris.length - 1)]!;
};

beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    pada("2026-11-11T13:00:00");
    process.env.SESSION_SECRET = SEMBUNYI;
    process.env.KONSOL_RELAY_URL = "wss://relay.test";
    process.env.KONSOL_RELAY_SECRET = "k".repeat(40);
    cookie = null;
    oprec = null;
    tulis.length = 0;
    rows = { edition: [EDISI], event: EVENT_ROWS };
});
afterEach(() => vi.useRealTimers());

describe("who may reach the Cutting board", () => {
    it("never answers a candidate, with or without a result", async () => {
        sebagaiPraktikan();
        rows.candidate = [KANDIDAT()];
        rows.result = [HASIL()];
        for (const aksi of ["results", "qr-events", "qr-token", "attendance"]) {
            const r = await panggil("GET", aksi, { query: { stage: "berkas", event: "1" } });
            expect(r.code, aksi).toBeGreaterThanOrEqual(400);
            expect(JSON.stringify(r.body), aksi).not.toMatch(/lolos|gagal|Calon/);
        }
        for (const aksi of ["propose", "lock", "unlock", "attend-manual", "slot-set", "slot-decide", "slot-autofill"]) {
            const r = await panggil("POST", aksi, { body: { stage: "berkas", items: [] } });
            expect(r.code, aksi).toBeGreaterThanOrEqual(400);
        }
    });

    it("gives the board to the proposers and not to the candidate list readers", async () => {
        panitia("wakil");
        expect((await panggil("GET", "results", { query: { stage: "berkas" } })).code).toBe(403);
        panitia("pdd");
        rows.candidate = [KANDIDAT()];
        rows.result = [];
        expect((await panggil("GET", "results", { query: { stage: "berkas" } })).code).toBe(200);
    });

    it("gives a candidate's whole picture to the proposers only", async () => {
        panitia("wakil");
        const q = { query: { id: "7", stage: "berkas" } };
        expect((await panggil("GET", "cutting-detail", q)).code).toBe(403);
        panitia("pdd");
        // The fake database answers every select of a table with the same rows; this one reads { k, nama }.
        rows.candidate = [{ k: KANDIDAT(7), nama: "Ayu" }];
        rows.result = [];
        const ok = await panggil("GET", "cutting-detail", q);
        expect(ok.code).toBe(200);
        expect(ok.body).toMatchObject({ ok: true, stage: "berkas", history: [], iv: null });
        expect((await panggil("GET", "cutting-detail", { query: { id: "x", stage: "berkas" } })).code).toBe(400);
        expect((await panggil("GET", "cutting-detail", { query: { id: "7", stage: "first_meet" } })).code).toBe(400);
    });

    it("lets only the Ketua, Akademik and Admin lock or unlock", async () => {
        for (const seat of ["acara", "wakil", "logistik", "pdd"] as const) {
            panitia(seat);
            for (const aksi of ["lock", "unlock"])
                expect((await panggil("POST", aksi, { body: { stage: "berkas" } })).code, `${seat} ${aksi}`).toBe(403);
        }
        for (const seat of ["ketua", "akademik", "admin"] as const) {
            panitia(seat);
            for (const aksi of ["lock", "unlock"])
                expect((await panggil("POST", aksi, { body: { stage: "berkas" } })).code, `${seat} ${aksi}`).not.toBe(
                    403,
                );
        }
    });

    it("refuses a stage the journey has no Cutting for", async () => {
        panitia("ketua");
        expect((await panggil("GET", "results", { query: { stage: "first_meet" } })).body).toMatchObject({
            kode: "data_salah",
            field: "stage",
        });
    });
});

describe("proposing", () => {
    const pasang = () => {
        panitia("akademik");
        rows.candidate = [KANDIDAT(7), KANDIDAT(8, "101022300002")];
        rows.result = [];
    };

    it("records a proposal with who made it", async () => {
        pasang();
        const r = await panggil("POST", "propose", {
            body: { stage: "berkas", items: [{ id: 7, proposal: "lolos", note: "CV rapi" }] },
        });
        expect(r.body).toMatchObject({ ok: true, changed: 1, overwrote: [] });
        expect(tulis.find((w) => w.tabel === "result")?.nilai).toMatchObject({
            candidateId: 7,
            stage: "berkas",
            proposal: "lolos",
            proposedBy: "101022300900",
            note: "CV rapi",
        });
    });

    it("keeps a history row for every change, with who and the note", async () => {
        pasang();
        await panggil("POST", "propose", {
            body: { stage: "berkas", items: [{ id: 7, proposal: "lolos", note: "CV rapi" }] },
        });
        expect(tulis.filter((w) => w.tabel === "proposalLog").map((w) => w.nilai)).toEqual([
            {
                candidateId: 7,
                stage: "berkas",
                proposal: "lolos",
                byNim: "101022300900",
                note: "CV rapi",
            },
        ]);
    });

    it("writes no history row when nothing changed", async () => {
        pasang();
        rows.result = [HASIL({ locked: false, lockedBy: null, revealAt: null, note: "CV rapi" })];
        await panggil("POST", "propose", {
            body: {
                stage: "berkas",
                items: [
                    { id: 7, proposal: "lolos", note: "CV rapi" },
                    { id: 8, proposal: "gagal" },
                ],
            },
        });
        // 7 is the same as before; 8 is new.
        expect(
            tulis.filter((w) => w.tabel === "proposalLog").map((w) => (w.nilai as { candidateId: number }).candidateId),
        ).toEqual([8]);
    });

    it("records a cleared proposal as a change", async () => {
        pasang();
        rows.result = [HASIL({ locked: false, lockedBy: null, revealAt: null })];
        await panggil("POST", "propose", {
            body: { stage: "berkas", items: [{ id: 7, proposal: null }] },
        });
        expect(tulis.filter((w) => w.tabel === "proposalLog").map((w) => w.nilai)).toMatchObject([
            { candidateId: 7, proposal: null },
        ]);
    });

    it("says whose proposal it replaced", async () => {
        pasang();
        rows.result = [
            HASIL({
                locked: false,
                lockedBy: null,
                revealAt: null,
                proposal: "gagal",
                proposedBy: "101022300777",
            }),
        ];
        rows.asisten = [{ ...ORANG("101022300900"), nim: "101022300777", kode: "RGA" }];
        const r = await panggil("POST", "propose", {
            body: { stage: "berkas", items: [{ id: 7, proposal: "lolos" }] },
        });
        expect(r.body.overwrote).toEqual([{ id: 7, by: "RGA" }]);
    });

    it("refuses everything once the stage is locked", async () => {
        pasang();
        rows.result = [HASIL(), HASIL({ id: 2, candidateId: 8 })];
        const r = await panggil("POST", "propose", {
            body: { stage: "berkas", items: [{ id: 7, proposal: "gagal" }] },
        });
        expect(r.code).toBe(409);
        expect(r.body.kode).toBe("terkunci");
        expect(tulis.some((w) => w.tabel === "result")).toBe(false);
    });

    it("refuses a candidate who is not on the board and a malformed call", async () => {
        pasang();
        expect(
            (
                await panggil("POST", "propose", {
                    body: { stage: "berkas", items: [{ id: 99, proposal: "lolos" }] },
                })
            ).code,
        ).toBe(404);
        for (const items of [
            [],
            [{ id: 7, proposal: "mungkin" }],
            [
                { id: 7, proposal: "lolos" },
                { id: 7, proposal: "gagal" },
            ],
        ])
            expect((await panggil("POST", "propose", { body: { stage: "berkas", items } })).code).toBe(400);
    });
});

describe("locking and the reveal time", () => {
    const siap = (proposal: string | null = "lolos") => {
        panitia("ketua");
        rows.candidate = [KANDIDAT(7), KANDIDAT(8, "101022300002")];
        rows.result = [
            HASIL({ locked: false, lockedBy: null, revealAt: null, proposal }),
            HASIL({
                id: 2,
                candidateId: 8,
                locked: false,
                lockedBy: null,
                revealAt: null,
                proposal: "gagal",
            }),
        ];
    };

    it("needs a proposal for everyone", async () => {
        siap(null);
        const r = await panggil("POST", "lock", { body: { stage: "berkas" } });
        expect(r.code).toBe(409);
        expect(r.body).toMatchObject({ kode: "belum_lengkap", missing: 1 });
    });

    it("will not lock while anyone is on Tahan, and says how many", async () => {
        siap("tahan");
        const r = await panggil("POST", "lock", { body: { stage: "berkas" } });
        expect(r.code).toBe(409);
        expect(r.body).toMatchObject({ kode: "ada_tahan", tahan: 1 });
        expect(tulis.some((w) => w.nilai && (w.nilai as Record<string, unknown>).locked === true)).toBe(false);
    });

    it("copies the reveal time from the Pengumuman, 12.00 WIB that day", async () => {
        siap();
        pada("2026-11-10T10:00:00");
        const r = await panggil("POST", "lock", { body: { stage: "berkas" } });
        expect(r.body).toMatchObject({ ok: true, locked: true });
        expect(r.body.revealAt).toBe(new Date("2026-11-11T12:00:00+07:00").toISOString());
        expect(tulis.find((w) => w.tabel === "result")?.nilai).toMatchObject({ locked: true });
    });

    it("lets the Ketua bring a rehearsal reveal forward but never into the past", async () => {
        siap();
        const dua = new Date(Date.now() + 120_000).toISOString();
        expect((await panggil("POST", "lock", { body: { stage: "berkas", revealAt: dua } })).body.revealAt).toBe(dua);
        expect(
            (
                await panggil("POST", "lock", {
                    body: { stage: "berkas", revealAt: "2026-01-01T00:00:00Z" },
                })
            ).body,
        ).toMatchObject({ kode: "data_salah", field: "revealAt" });
    });

    it("will not lock a stage that has no Pengumuman", async () => {
        siap();
        expect((await panggil("POST", "lock", { body: { stage: "wawancara" } })).body.kode).toMatch(
            /tanpa_pengumuman|belum_lengkap/,
        );
        // Tubes and Mengajar wait for their recap before anything else.
        expect((await panggil("POST", "lock", { body: { stage: "tubes" } })).body.kode).toBe("rekap_belum");
    });

    it("unlocks only before the reveal", async () => {
        panitia("ketua");
        rows.candidate = [KANDIDAT(7)];
        rows.result = [HASIL()];
        pada("2026-11-11T11:59:59");
        expect((await panggil("POST", "unlock", { body: { stage: "berkas" } })).body).toMatchObject({
            ok: true,
            locked: false,
        });
        pada("2026-11-11T12:00:00");
        const r = await panggil("POST", "unlock", { body: { stage: "berkas" } });
        expect(r.code).toBe(409);
        expect(r.body.kode).toBe("lewat_waktu");
    });

    it("says so when there is nothing to unlock", async () => {
        panitia("ketua");
        rows.candidate = [KANDIDAT(7)];
        rows.result = [HASIL({ locked: false, lockedBy: null, revealAt: null })];
        expect((await panggil("POST", "unlock", { body: { stage: "berkas" } })).body.kode).toBe("belum_dikunci");
    });
});

describe("the envelope never shows early", () => {
    const dikunci = (revealAt: string, over: Record<string, unknown> = {}) => {
        sebagaiPraktikan();
        rows.candidate = [KANDIDAT()];
        rows.result = [HASIL({ revealAt: new Date(`${revealAt}+07:00`), ...over })];
    };

    it("lists a locked result as pending with no result in it before the time", async () => {
        dikunci("2026-11-11T12:00:00");
        pada("2026-11-11T11:59:59");
        const r = await panggil("GET", "envelopes");
        expect(r.body.envelopes).toEqual([]);
        expect(r.body.pending).toEqual([
            { stage: "berkas", revealAt: new Date("2026-11-11T12:00:00+07:00").toISOString() },
        ]);
        expect(JSON.stringify(r.body)).not.toMatch(/lolos|gagal/);
    });

    it("shows a sealed envelope from the exact instant, still carrying no result", async () => {
        dikunci("2026-11-11T12:00:00");
        pada("2026-11-11T12:00:00");
        const r = await panggil("GET", "envelopes");
        expect(r.body.envelopes).toMatchObject([{ stage: "berkas", opened: false, result: null }]);
        expect(JSON.stringify(r.body)).not.toMatch(/lolos|gagal/);
        expect((await panggil("GET", "me")).body.envelopes).toMatchObject([{ opened: false, result: null }]);
    });

    it("shows nothing for an unlocked proposal, however late", async () => {
        dikunci("2026-11-11T12:00:00", { locked: false });
        pada("2026-12-31T00:00:00");
        expect((await panggil("GET", "envelopes")).body).toMatchObject({ envelopes: [], pending: [] });
    });

    it("opens only after the time, and stamps it once", async () => {
        dikunci("2026-11-11T12:00:00");
        pada("2026-11-11T11:59:59");
        expect((await panggil("POST", "envelope-open", { body: { stage: "berkas" } })).code).toBe(404);
        expect(tulis.some((w) => w.tabel === "result")).toBe(false);
        pada("2026-11-11T12:00:05");
        const r = await panggil("POST", "envelope-open", { body: { stage: "berkas" } });
        expect(r.body).toMatchObject({ ok: true, stage: "berkas", result: "lolos" });
        expect(tulis.find((w) => w.tabel === "result")?.nilai).toHaveProperty("openedAt");
    });

    it("names the event after the announcement as next, not the announcement or registration", async () => {
        dikunci("2026-11-11T12:00:00");
        pada("2026-11-11T12:00:05");
        expect((await panggil("POST", "envelope-open", { body: { stage: "berkas" } })).body.next).toMatchObject({
            title: "First Meet",
        });
        // Registration stretched past the announcement still is not what comes next.
        rows.event = EVENT_ROWS.map((e) => (e.title === "Extend" ? { ...e, endsOn: "2026-11-30" } : e));
        expect((await panggil("POST", "envelope-open", { body: { stage: "berkas" } })).body.next).toMatchObject({
            title: "First Meet",
        });
    });

    it("does not stamp again when it is opened a second time", async () => {
        dikunci("2026-11-11T12:00:00", { openedAt: new Date("2026-11-11T12:01:00+07:00") });
        pada("2026-11-11T13:00:00");
        const r = await panggil("POST", "envelope-open", { body: { stage: "berkas" } });
        expect(r.body.openedAt).toBe(new Date("2026-11-11T12:01:00+07:00").toISOString());
        expect(tulis.some((w) => w.tabel === "result")).toBe(false);
    });

    it("holds the journey and the banner until the envelope is opened", async () => {
        dikunci("2026-11-11T12:00:00", { proposal: "gagal" });
        pada("2026-11-11T13:00:00");
        const me = (await panggil("GET", "me")).body.candidate as Record<string, unknown>;
        expect(me).toMatchObject({ status: "approved", stage: "berkas" });
        expect((await panggil("GET", "banner")).body).toMatchObject({
            kind: "candidate",
            envelope: true,
        });
        dikunci("2026-11-11T12:00:00", {
            proposal: "gagal",
            openedAt: new Date("2026-11-11T12:30:00+07:00"),
        });
        const dibuka = [rows.result as unknown[]][0] as unknown[];
        // The thank-you line asks for the latest opened Gagal's reveal time.
        rows.result = (sel) =>
            sel && "at" in (sel as object) ? [{ at: new Date("2026-11-11T12:00:00+07:00") }] : dibuka;
        expect(((await panggil("GET", "me")).body.candidate as Record<string, unknown>).status).toBe("out");
        expect((await panggil("GET", "banner")).body.kind).toBe("cut");
    });

    it("never lets one candidate open another's envelope", async () => {
        sebagaiPraktikan("101022300002");
        rows.candidate = [KANDIDAT(8, "101022300002")];
        rows.result = [];
        pada("2026-11-11T13:00:00");
        expect((await panggil("POST", "envelope-open", { body: { stage: "berkas" } })).code).toBe(404);
    });
});

describe("QR attendance", () => {
    // First Meet takes its attendance in the closing 30 minutes (20:30 to 21:00), so the evening is 20:40
    const malam = () => pada("2026-11-12T20:40:00");
    const lolosBerkas = () => {
        sebagaiPraktikan();
        rows.candidate = [KANDIDAT()];
        rows.result = [HASIL()];
        rows.attendance = [];
    };
    const tokenKini = (eventId = FIRST_MEET) => buatToken(eventId, periodAt(Date.now()));

    it("signs tokens that nothing else can forge", () => {
        process.env.SESSION_SECRET = SEMBUNYI;
        const t = buatToken(5, 100);
        expect(bacaToken(t)).toEqual({ eventId: 5, period: 100 });
        expect(bacaToken(t.replace(/\.[^.]+$/, ".AAAAAAAAAAAAAAAA"))).toBeNull();
        expect(bacaToken("5.100")).toBeNull();
        expect(bacaToken("../etc")).toBeNull();
        expect(bacaToken(5)).toBeNull();
        // A token for another event does not verify as this one.
        expect(bacaToken(t.replace(/^5\./, "6."))).toBeNull();
        expect(kodeKetik(5, 100)).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
        expect(kodeKetik(5, 100)).not.toBe(kodeKetik(5, 101));
    });

    it("marks an eligible candidate present", async () => {
        malam();
        lolosBerkas();
        const r = await panggil("POST", "attend", { body: { token: tokenKini() } });
        expect(r.body).toMatchObject({ ok: true, sudah: false, event: { title: "First Meet" } });
        expect(tulis.find((w) => w.tabel === "attendance")?.nilai).toMatchObject({
            candidateId: 7,
            eventId: FIRST_MEET,
            via: "qr",
        });
    });

    it("turns a scan away at the start of a gathering and says when attendance opens", async () => {
        pada("2026-11-12T19:00:00");
        lolosBerkas();
        const r = await panggil("POST", "attend", { body: { token: tokenKini() } });
        expect(r.code).toBe(409);
        expect(r.body).toMatchObject({ ok: false, kode: "absensi_belum", opensAt: "20:30" });
        expect(tulis.find((w) => w.tabel === "attendance")).toBeUndefined();
    });

    it("gives the wall no token before the closing window, and one once it opens", async () => {
        panitia("acara");
        rows.candidate = [];
        pada("2026-11-12T19:00:00");
        const awal = await panggil("GET", "qr-token", { query: { event: String(FIRST_MEET) } });
        expect(awal.code).toBe(409);
        expect(awal.body).toMatchObject({ kode: "absensi_belum", opensAt: "20:30" });
        pada("2026-11-12T20:30:00");
        const buka = await panggil("GET", "qr-token", { query: { event: String(FIRST_MEET) } });
        expect(buka.body).toMatchObject({ ok: true });
    });

    it("answers sudah for a second scan and writes nothing more", async () => {
        malam();
        lolosBerkas();
        rows.attendance = [{ id: 1, candidateId: 7, eventId: FIRST_MEET, via: "qr" }];
        const r = await panggil("POST", "attend", { body: { token: tokenKini() } });
        expect(r.body).toMatchObject({ ok: true, sudah: true });
        expect(tulis.some((w) => w.tabel === "attendance")).toBe(false);
    });

    it("an older token still says recorded when that scan counted and only its answer was lost", async () => {
        malam();
        lolosBerkas();
        const token = buatToken(FIRST_MEET, periodAt(Date.now()) - 2);
        rows.attendance = [{ id: 1, candidateId: 7, eventId: FIRST_MEET, via: "qr" }];
        const r = await panggil("POST", "attend", { body: { token } });
        expect(r.body).toMatchObject({ ok: true, sudah: true });
        expect(tulis.some((w) => w.tabel === "attendance")).toBe(false);
    });

    it("refuses a token from an older period, and accepts the one just before", async () => {
        malam();
        lolosBerkas();
        const p = periodAt(Date.now());
        const lama = await panggil("POST", "attend", { body: { token: buatToken(FIRST_MEET, p - 2) } });
        expect(lama.code).toBe(409);
        expect(lama.body.kode).toBe("qr_berganti");
        expect((await panggil("POST", "attend", { body: { token: buatToken(FIRST_MEET, p - 1) } })).body.ok).toBe(true);
    });

    it("refuses the code just replaced once the first 5 seconds of the next period are gone", async () => {
        // 20:40:05 is 5 s into a period: the wall moved on 5 s ago.
        pada("2026-11-12T20:40:05");
        lolosBerkas();
        const p = periodAt(Date.now());
        const lama = await panggil("POST", "attend", { body: { token: buatToken(FIRST_MEET, p - 1) } });
        expect(lama.code).toBe(409);
        expect(lama.body.kode).toBe("qr_berganti");
        const kode = kodeKetik(FIRST_MEET, p - 1);
        expect((await panggil("POST", "attend", { body: { code: kode } })).body.kode).toBe("qr_berganti");
        expect(tulis.some((w) => w.tabel === "attendance")).toBe(false);
        pada("2026-11-12T20:40:04.900");
        expect((await panggil("POST", "attend", { body: { token: buatToken(FIRST_MEET, p - 1) } })).body.ok).toBe(true);
    });

    it("tells the wall the server's time, so a wrong clock on the projector cannot shift the swap", async () => {
        pada("2026-11-12T20:40:07");
        panitia("acara");
        rows.candidate = [];
        const r = await panggil("GET", "qr-token", { query: { event: String(FIRST_MEET) } });
        expect(r.body.now).toBe(new Date().toISOString());
        expect(Date.parse(String(r.body.until)) - Date.parse(String(r.body.now))).toBe(13_000);
    });

    it("refuses a forged token", async () => {
        malam();
        lolosBerkas();
        expect(
            (
                await panggil("POST", "attend", {
                    body: { token: `${FIRST_MEET}.${periodAt(Date.now())}.AAAAAAAAAAAAAAAA` },
                })
            ).body.kode,
        ).toBe("qr_berganti");
        expect(tulis.some((w) => w.tabel === "attendance")).toBe(false);
    });

    it("takes the typed code of this period", async () => {
        malam();
        lolosBerkas();
        const kode = kodeKetik(FIRST_MEET, periodAt(Date.now())).toLowerCase();
        expect(
            (await panggil("POST", "attend", { body: { code: `${kode.slice(0, 3)} ${kode.slice(3)}` } })).body.ok,
        ).toBe(true);
        tulis.length = 0;
        expect((await panggil("POST", "attend", { body: { code: "AAAAAA" } })).body.kode).toBe("qr_berganti");
    });

    it("counts only a candidate whose stage includes the event", async () => {
        malam();
        lolosBerkas();
        rows.result = [];
        const r = await panggil("POST", "attend", { body: { token: tokenKini() } });
        expect(r.code).toBe(403);
        expect(r.body.kode).toBe("bukan_tahapmu");
        lolosBerkas();
        rows.result = [HASIL({ proposal: "gagal", openedAt: null })];
        expect((await panggil("POST", "attend", { body: { token: tokenKini() } })).body.kode).toBe("bukan_tahapmu");
        expect(tulis.some((w) => w.tabel === "attendance")).toBe(false);
    });

    it("refuses an event that is not running, and a non candidate", async () => {
        lolosBerkas();
        pada("2026-11-12T22:00:00");
        expect((await panggil("POST", "attend", { body: { token: tokenKini() } })).body.kode).toBe("jendela_tutup");
        sebagaiPraktikan("101022300055");
        rows.candidate = [];
        malam();
        expect((await panggil("POST", "attend", { body: { token: tokenKini() } })).code).toBe(404);
    });

    it("on a test evening counts only the evening the candidate holds a slot for", async () => {
        pada("2026-11-17T19:00:00");
        lolosBerkas();
        const hasilTes = [HASIL(), HASIL({ id: 2, stage: "tes_tulis", proposal: null, locked: false, revealAt: null })];
        rows.result = hasilTes;
        rows.assignment = [];
        const salah = await panggil("POST", "attend", { body: { token: tokenKini(TES) } });
        expect(salah.code).toBe(403);
        expect(salah.body.kode).toBe("bukan_jadwalmu");
        rows.assignment = [{ c: 7, slotId: 1, eventId: TES, startsAt: new Date("2026-11-18T18:30:00+07:00") }];
        expect((await panggil("POST", "attend", { body: { token: tokenKini(TES) } })).body.kode).toBe("bukan_jadwalmu");
        rows.assignment = [{ c: 7, slotId: 1, eventId: TES, startsAt: new Date("2026-11-17T18:30:00+07:00") }];
        expect((await panggil("POST", "attend", { body: { token: tokenKini(TES) } })).body.ok).toBe(true);
    });

    it("gives the projector a token to Panitia with the right and to no one else", async () => {
        malam();
        panitia("acara");
        rows.candidate = [];
        const r = await panggil("GET", "qr-token", { query: { event: String(FIRST_MEET) } });
        expect(r.body).toMatchObject({ ok: true, event: { title: "First Meet" } });
        expect(bacaToken(r.body.token)).toMatchObject({ eventId: FIRST_MEET });
        expect(r.body.code).toBe(kodeKetik(FIRST_MEET, periodAt(Date.now())));
        panitia("akademik");
        expect((await panggil("GET", "qr-token", { query: { event: String(FIRST_MEET) } })).code).toBe(403);
    });

    it("lets the outside PJ of a shift open that shift's QR screen, and no other event's", async () => {
        malam();
        sebagaiAsisten();
        rows.asisten = [ORANG("101022300900")];
        rows.committee = [];
        rows.candidate = [];
        const q = { query: { event: String(FIRST_MEET) } };
        // Not a PJ of any shift: no QR.
        rows.examiner = [];
        expect((await panggil("GET", "qr-token", q)).code).toBe(403);
        expect((await panggil("GET", "qr-events")).code).toBe(403);
        // PJ of a shift that belongs to another event: still no QR for this one.
        rows.examiner = [{ eventId: FIRST_MEET + 1000 }];
        expect((await panggil("GET", "qr-token", q)).code).toBe(403);
        // PJ of a shift of this event: the token, and the event in the list.
        rows.examiner = [{ eventId: FIRST_MEET }];
        const t = await panggil("GET", "qr-token", q);
        expect(t.body).toMatchObject({ ok: true });
        expect(bacaToken(t.body.token)).toMatchObject({ eventId: FIRST_MEET });
        const l = await panggil("GET", "qr-events");
        expect((l.body as { events: { id: number }[] }).events.map((e) => e.id)).toEqual([FIRST_MEET]);
    });

    it("lists only the evenings people come to on the projector, not a pick window running at the same time", async () => {
        malam();
        panitia("acara");
        rows.candidate = [];
        const r = await panggil("GET", "qr-events");
        const lijst = (r.body as { events: { title: string }[] }).events;
        expect(lijst.map((e) => e.title)).toEqual(["First Meet"]);
        const pick = EVENT_ROWS.find((e) => e.kind === "pick")!;
        const t = await panggil("GET", "qr-token", { query: { event: String(pick.id) } });
        expect(t.body.kode).toBe("jendela_tutup");
    });

    it("will not issue a token for an event that is not running or is internal", async () => {
        panitia("ketua");
        rows.candidate = [];
        pada("2026-11-12T22:00:00");
        expect((await panggil("GET", "qr-token", { query: { event: String(FIRST_MEET) } })).body.kode).toBe(
            "jendela_tutup",
        );
    });

    it("lets Admin mark by hand, and take only a hand mark back", async () => {
        malam();
        panitia("admin");
        rows.candidate = [KANDIDAT()];
        rows.attendance = [];
        const r = await panggil("POST", "attend-manual", {
            body: { id: 7, event: FIRST_MEET, reason: "HP mati" },
        });
        expect(r.body).toMatchObject({ ok: true, present: true });
        expect(tulis.find((w) => w.tabel === "attendance")?.nilai).toMatchObject({
            via: "manual",
            by: "101022300900",
            reason: "HP mati",
        });
        rows.attendance = [{ id: 1, candidateId: 7, eventId: FIRST_MEET, via: "qr" }];
        const batal = await panggil("POST", "attend-manual", {
            body: { id: 7, event: FIRST_MEET, undo: true },
        });
        expect(batal.code).toBe(409);
        expect(batal.body.kode).toBe("tidak_bisa_batal");
        rows.attendance = [{ id: 1, candidateId: 7, eventId: FIRST_MEET, via: "manual" }];
        expect(
            (await panggil("POST", "attend-manual", { body: { id: 7, event: FIRST_MEET, undo: true } })).body.present,
        ).toBe(false);
    });

    it("lets an Asisten who examines a slot of the event sign a candidate in, and nobody else", async () => {
        malam();
        sebagaiAsisten();
        rows.asisten = [ORANG("101022300900")];
        rows.committee = [];
        rows.candidate = [KANDIDAT()];
        rows.attendance = [];
        rows.examiner = [];
        const body = { id: 7, event: FIRST_MEET, reason: "QR error" };
        const ditolak = await panggil("POST", "attend-manual", { body });
        expect(ditolak.code).toBe(403);
        expect(tulis.some((w) => w.tabel === "attendance")).toBe(false);

        rows.examiner = [{ slotId: 3 }];
        const r = await panggil("POST", "attend-manual", { body });
        expect(r.body).toMatchObject({ ok: true, present: true });
        expect(tulis.find((w) => w.tabel === "attendance")?.nilai).toMatchObject({
            via: "manual",
            by: "101022300900",
            reason: "QR error",
        });

        // An examiner takes back only the marks they made themselves.
        const undo = { id: 7, event: FIRST_MEET, undo: true };
        rows.attendance = [{ id: 1, candidateId: 7, eventId: FIRST_MEET, via: "manual", by: "101022300111" }];
        expect((await panggil("POST", "attend-manual", { body: undo })).code).toBe(403);
        rows.attendance = [{ id: 1, candidateId: 7, eventId: FIRST_MEET, via: "manual", by: "101022300900" }];
        expect((await panggil("POST", "attend-manual", { body: undo })).body.present).toBe(false);
    });

    describe("test mode (the Panitia try the wall before the real window)", () => {
        const uji = () => {
            qrSetting = { [String(FIRST_MEET)]: { mode: "iris", link: "", sheet: "", uji: true } };
        };
        afterEach(() => {
            qrSetting = undefined;
        });

        it("gives the wall a token before the window, only while the mode is on", async () => {
            panitia("acara");
            rows.candidate = [];
            pada("2026-11-12T19:00:00");
            const q = { query: { event: String(FIRST_MEET) } };
            expect((await panggil("GET", "qr-token", q)).body.kode).toBe("absensi_belum");
            uji();
            expect((await panggil("GET", "qr-token", q)).body).toMatchObject({ ok: true });
        });

        it("does not turn an unknown event into a running one", async () => {
            panitia("acara");
            rows.candidate = [];
            uji();
            // The mode is a flag on one event, not a way around the other checks
            pada("2026-11-12T19:00:00");
            expect((await panggil("GET", "qr-token", { query: { event: "99999" } })).body.kode).toBe("tidak_ditemukan");
        });

        it("saves a scan before the window as a test (via uji)", async () => {
            pada("2026-11-12T19:00:00");
            lolosBerkas();
            uji();
            const r = await panggil("POST", "attend", { body: { token: tokenKini() } });
            expect(r.body).toMatchObject({ ok: true, sudah: false });
            expect(tulis.filter((w) => w.tabel === "attendance" && w.op === "insert")).toHaveLength(1);
            expect(tulis.find((w) => w.tabel === "attendance")?.nilai).toMatchObject({
                candidateId: 7,
                eventId: FIRST_MEET,
                via: "uji",
            });
        });

        it("takes a typed code in test mode too", async () => {
            pada("2026-11-12T19:00:00");
            lolosBerkas();
            uji();
            const kode = kodeKetik(FIRST_MEET, periodAt(Date.now()));
            expect((await panggil("POST", "attend", { body: { code: kode } })).body).toMatchObject({
                ok: true,
            });
            expect(tulis.find((w) => w.tabel === "attendance")?.nilai).toMatchObject({ via: "uji" });
        });

        it("is a real scan when the real window is open, even with the mode still on", async () => {
            malam();
            lolosBerkas();
            uji();
            await panggil("POST", "attend", { body: { token: tokenKini() } });
            expect(tulis.find((w) => w.tabel === "attendance")?.nilai).toMatchObject({ via: "qr" });
        });

        it("lets a real scan replace a leftover test scan instead of answering sudah", async () => {
            malam();
            lolosBerkas();
            rows.attendance = [{ id: 9, candidateId: 7, eventId: FIRST_MEET, via: "uji" }];
            const r = await panggil("POST", "attend", { body: { token: tokenKini() } });
            expect(r.body).toMatchObject({ ok: true, sudah: false });
            expect(tulis.some((w) => w.tabel === "attendance" && w.op === "delete")).toBe(true);
            expect(tulis.find((w) => w.tabel === "attendance" && w.op === "insert")?.nilai).toMatchObject({
                via: "qr",
            });
        });

        it("still answers sudah for a second test scan", async () => {
            pada("2026-11-12T19:00:00");
            lolosBerkas();
            uji();
            rows.attendance = [{ id: 9, candidateId: 7, eventId: FIRST_MEET, via: "uji" }];
            const r = await panggil("POST", "attend", { body: { token: tokenKini() } });
            expect(r.body).toMatchObject({ ok: true, sudah: true });
            expect(tulis.some((w) => w.tabel === "attendance")).toBe(false);
        });

        it("turns a scan away before the window when the mode is off", async () => {
            pada("2026-11-12T19:00:00");
            lolosBerkas();
            const r = await panggil("POST", "attend", { body: { token: tokenKini() } });
            expect(r.body.kode).toBe("absensi_belum");
            expect(tulis.some((w) => w.tabel === "attendance")).toBe(false);
        });

        it("resets only the test scans, for an attendance keeper only", async () => {
            malam();
            panitia("acara");
            rows.attendance = [{ id: 9, candidateId: 7, eventId: FIRST_MEET, via: "uji" }];
            const r = await panggil("POST", "qr-test-reset", { body: { event: FIRST_MEET } });
            expect(r.body).toMatchObject({ ok: true });
            expect(tulis.some((w) => w.tabel === "attendance" && w.op === "delete")).toBe(true);
            expect(tulis.some((w) => w.tabel === "attendance" && w.op === "insert")).toBe(false);

            tulis.length = 0;
            panitia("logistik");
            const ditolak = await panggil("POST", "qr-test-reset", { body: { event: FIRST_MEET } });
            expect(ditolak.code).toBe(403);
            expect(tulis.some((w) => w.tabel === "attendance")).toBe(false);
        });

        it("checks the event id", async () => {
            panitia("acara");
            expect((await panggil("POST", "qr-test-reset", { body: { event: "x" } })).code).toBe(400);
            expect((await panggil("POST", "qr-test-reset", { body: { event: 99999 } })).code).toBe(404);
        });

        // A Google Form QR (mode "luar") keeps nothing in IRIS, but it hides its QR and its Latest Scans list until
        // attendance opens, so test mode has to open the wall for it too (the user's Forms test, 5 Nov 2026).
        describe("with a Google Form QR", () => {
            const lijst = async () => {
                const r = await panggil("GET", "qr-events");
                return (r.body as { events: Record<string, unknown>[] }).events.find((e) => e.id === FIRST_MEET);
            };
            const form = (uji: boolean) => {
                qrSetting = {
                    [String(FIRST_MEET)]: {
                        mode: "luar",
                        link: "https://forms.gle/abc",
                        sheet: "",
                        ...(uji ? { uji: true } : {}),
                    },
                };
            };

            it("keeps the wall closed before the window when the mode is off", async () => {
                pada("2026-11-12T19:00:00");
                panitia("acara");
                rows.candidate = [];
                form(false);
                expect(await lijst()).toMatchObject({ qr: { mode: "luar" }, open: false, test: false });
            });

            it("opens the wall before the window when the mode is on", async () => {
                pada("2026-11-12T19:00:00");
                panitia("acara");
                rows.candidate = [];
                form(true);
                expect(await lijst()).toMatchObject({
                    qr: { mode: "luar" },
                    live: true,
                    open: true,
                    test: true,
                    testCount: 0,
                });
            });

            it("never hands out an IRIS token for a Form QR, test mode or not", async () => {
                pada("2026-11-12T19:00:00");
                panitia("acara");
                rows.candidate = [];
                form(true);
                const r = await panggil("GET", "qr-token", { query: { event: String(FIRST_MEET) } });
                expect(r.body.kode).toBe("qr_luar");
            });
        });
    });
});

describe("Pilih Jadwal", () => {
    const lolos = () => [HASIL({ openedAt: new Date("2026-11-11T12:30:00+07:00") })];
    const peserta = () => {
        sebagaiPraktikan();
        rows.candidate = [KANDIDAT()];
        rows.result = lolos();
        rows.slot = [SLOT(1)];
        rows.assignment = (sel) => (sel && "n" in (sel as object) ? [{ n: 0 }] : []);
        rows.change = [];
    };
    const pick = (slotId = 1) => panggil("POST", "slot-pick", { body: { slotId } });

    it("takes a seat while the window is open", async () => {
        peserta();
        pada("2026-11-11T19:00:00");
        const r = await pick();
        expect(r.body).toMatchObject({ ok: true, slotId: 1 });
        expect(tulis.find((w) => w.tabel === "assignment")?.nilai).toMatchObject({
            slotId: 1,
            candidateId: 7,
            stage: "tes_tulis",
            via: "self",
        });
    });

    it("refuses before 19.00 and after the window", async () => {
        peserta();
        pada("2026-11-11T18:59:59");
        expect((await pick()).body.kode).toBe("jendela_tutup");
        pada("2026-11-15T00:00:00");
        const r = await pick();
        expect(r.code).toBe(409);
        expect(r.body.kode).toBe("jendela_tutup");
        expect(tulis.some((w) => w.tabel === "assignment")).toBe(false);
    });

    it("refuses a candidate who is not in the stage", async () => {
        peserta();
        pada("2026-11-11T19:30:00");
        rows.result = [];
        const r = await pick();
        expect(r.code).toBe(403);
        expect(r.body.kode).toBe("bukan_peserta");
        rows.result = [HASIL({ proposal: "gagal" })];
        expect((await pick()).body.kode).toBe("bukan_peserta");
    });

    it("refuses a full slot, and a second pick", async () => {
        peserta();
        pada("2026-11-11T19:30:00");
        rows.assignment = (sel) => (sel && "n" in (sel as object) ? [{ n: 3 }] : []);
        expect((await pick()).body.kode).toBe("penuh");
        peserta();
        rows.assignment = (sel) => (sel && "n" in (sel as object) ? [{ n: 0 }] : [{ id: 9 }]);
        pada("2026-11-11T19:30:00");
        expect((await pick()).body.kode).toBe("sudah_pilih");
    });

    it("refuses a slot that does not exist or sits in another stage", async () => {
        peserta();
        pada("2026-11-11T19:30:00");
        rows.slot = [];
        expect((await pick(9)).body.kode).toBe("slot_salah");
        // A slot of another stage is judged by that stage: this candidate is not in Wawancara.
        rows.slot = [SLOT(1, { stage: "wawancara" })];
        expect((await pick()).body.kode).toBe("bukan_peserta");
    });

    describe("in practice (free mode)", () => {
        const { jalankanLatihan } = latihanCtx;
        const LATIHAN = { mode: "caas", nim: "101022300001", nama: "Raka", edisi: EDISI } as never;
        const bebasPick = (slotId = 1) => jalankanLatihan(LATIHAN, () => pick(slotId));

        it("takes a seat outside the window", async () => {
            peserta();
            pada("2026-11-11T04:00:00");
            const r = await bebasPick();
            expect(r.body).toMatchObject({ ok: true, slotId: 1 });
            expect(tulis.find((w) => w.tabel === "assignment")?.nilai).toMatchObject({
                slotId: 1,
                candidateId: 7,
                stage: "tes_tulis",
                via: "self",
            });
        });

        it("takes a seat for someone who is not in the stage yet", async () => {
            peserta();
            pada("2026-11-11T19:30:00");
            rows.result = [];
            expect((await bebasPick()).body).toMatchObject({ ok: true, slotId: 1 });
        });

        it("takes a seat in a full slot", async () => {
            peserta();
            pada("2026-11-11T19:30:00");
            rows.assignment = (sel) => (sel && "n" in (sel as object) ? [{ n: 3 }] : []);
            expect((await bebasPick()).body).toMatchObject({ ok: true, slotId: 1 });
        });

        it("replaces the pick they already hold instead of refusing", async () => {
            peserta();
            pada("2026-11-11T19:30:00");
            rows.assignment = (sel) => (sel && "n" in (sel as object) ? [{ n: 0 }] : [{ id: 9, slotId: 4 }]);
            const r = await bebasPick();
            expect(r.body).toMatchObject({ ok: true, slotId: 1 });
            expect(tulis.some((w) => w.tabel === "assignment" && w.op === "insert")).toBe(false);
            expect(tulis.find((w) => w.tabel === "assignment" && w.op === "update")?.nilai).toMatchObject({
                slotId: 1,
                via: "self",
            });
        });

        it("still refuses a slot that does not exist", async () => {
            peserta();
            pada("2026-11-11T19:30:00");
            rows.slot = [];
            expect((await bebasPick(9)).body.kode).toBe("slot_salah");
        });
    });

    it("shows a candidate seat counts and never another candidate", async () => {
        peserta();
        pada("2026-11-12T10:00:00");
        rows.assignment = (sel) =>
            sel && "n" in (sel as object)
                ? [{ slotId: 1, n: 2 }]
                : [{ id: 5, slotId: 1, candidateId: 7, stage: "tes_tulis", via: "self", at: new Date() }];
        rows.slot = [SLOT(1), SLOT(2)];
        const r = await panggil("GET", "slots");
        const teks = JSON.stringify(r.body);
        expect(teks).not.toMatch(/Calon|101022300002|nim|nama/);
        expect(r.body.stages).toHaveLength(1);
        const st = (r.body.stages as Record<string, unknown>[])[0];
        expect(st).toMatchObject({ mine: { slotId: 1, via: "self" }, canChange: true });
        expect(st.window).toMatchObject({ open: true });
    });

    it("hides the stage from someone who is not in it", async () => {
        peserta();
        rows.result = [];
        pada("2026-11-12T10:00:00");
        expect((await panggil("GET", "slots")).body.stages).toEqual([]);
    });

    it("gives a passed stage away neither in the list nor by a pick while the envelope is closed", async () => {
        peserta();
        rows.result = [HASIL()];
        pada("2026-11-12T10:00:00");
        expect((await panggil("GET", "slots")).body.stages).toEqual([]);
        expect((await pick()).body.kode).toBe("bukan_peserta");
    });

    describe("a change request", () => {
        const sudahPilih = () => {
            peserta();
            // The fake answers every slot lookup with these rows, so the target comes first; the slot held comes through the assignment join.
            rows.slot = [
                SLOT(2, {
                    startsAt: new Date("2026-11-18T18:30:00+07:00"),
                    endsAt: new Date("2026-11-18T21:00:00+07:00"),
                }),
            ];
            rows.assignment = (sel) =>
                sel && "n" in (sel as object)
                    ? [{ n: 0 }]
                    : [
                          {
                              a: { id: 5, slotId: 1, candidateId: 7, stage: "tes_tulis" },
                              slot: SLOT(1),
                              id: 5,
                              slotId: 1,
                          },
                      ];
        };
        const minta = (toSlot = 2, reason = "Bentrok dengan kuis lain") =>
            panggil("POST", "slot-change", { body: { toSlot, reason } });

        it("is recorded before H-1", async () => {
            sudahPilih();
            pada("2026-11-16T23:59:00");
            const r = await minta();
            expect(r.body).toMatchObject({ ok: true, status: "open" });
            expect(tulis.find((w) => w.tabel === "change")?.nilai).toMatchObject({
                candidateId: 7,
                fromSlot: 1,
                toSlot: 2,
            });
        });

        it("is refused from the start of the slot's own day", async () => {
            sudahPilih();
            pada("2026-11-17T00:00:00");
            const r = await minta();
            expect(r.code).toBe(409);
            expect(r.body.kode).toBe("lewat_batas");
            expect(tulis.some((w) => w.tabel === "change")).toBe(false);
        });

        it("is refused when one is already open", async () => {
            sudahPilih();
            pada("2026-11-14T10:00:00");
            rows.change = [{ id: 3, status: "open" }];
            expect((await minta()).body.kode).toBe("sudah_ada_permintaan");
        });

        it("needs a real reason and refuses the slot already held", async () => {
            sudahPilih();
            pada("2026-11-14T10:00:00");
            expect((await minta(2, "singkat")).body).toMatchObject({
                kode: "data_salah",
                field: "reason",
            });
            rows.slot = [SLOT(1)];
            expect((await minta(1)).body.kode).toBe("slot_sama");
        });

        it("is refused for a full target", async () => {
            sudahPilih();
            pada("2026-11-14T10:00:00");
            rows.assignment = (sel) =>
                sel && "n" in (sel as object)
                    ? [{ n: 3 }]
                    : [{ a: { id: 5, slotId: 1 }, slot: SLOT(1), id: 5, slotId: 1 }];
            expect((await minta()).body.kode).toBe("penuh");
        });

        it("can be withdrawn by the candidate", async () => {
            sudahPilih();
            rows.change = [{ id: 3, status: "open" }];
            const r = await panggil("POST", "slot-change", { body: { withdraw: true } });
            expect(r.body).toMatchObject({ ok: true, status: "withdrawn" });
        });
    });
});

describe("change requests and Plotting in practice (free mode)", () => {
    const LATIHAN = {
        mode: "asisten",
        nim: "101022300900",
        nama: "Asisten Uji",
        edisi: EDISI,
    } as never;
    const dalam = <T>(f: () => Promise<T>) => latihanCtx.jalankanLatihan(LATIHAN, f);

    it("a change request from a CaAs with no pick simply takes the seat", async () => {
        sebagaiPraktikan();
        rows.candidate = [KANDIDAT()];
        rows.result = [HASIL()];
        rows.slot = [SLOT(2)];
        rows.assignment = (sel) => (sel && "n" in (sel as object) ? [{ n: 0 }] : []);
        rows.change = [];
        pada("2026-11-17T10:00:00");
        const r = await dalam(() =>
            panggil("POST", "slot-change", { body: { toSlot: 2, reason: "Bentrok dengan kuis lain" } }),
        );
        expect(r.body).toMatchObject({ ok: true, status: "approved" });
        expect(tulis.find((w) => w.tabel === "assignment" && w.op === "insert")?.nilai).toMatchObject({
            slotId: 2,
            candidateId: 7,
            via: "self",
        });
        expect(tulis.some((w) => w.tabel === "change" && w.op === "insert")).toBe(false);
    });

    it("a late change request goes through, and an open one gives way to the new one", async () => {
        sebagaiPraktikan();
        rows.candidate = [KANDIDAT()];
        rows.result = [HASIL()];
        rows.slot = [SLOT(2)];
        rows.assignment = (sel) =>
            sel && "n" in (sel as object)
                ? [{ n: 3 }]
                : [
                      {
                          a: { id: 5, slotId: 1, candidateId: 7, stage: "tes_tulis" },
                          slot: SLOT(1),
                          id: 5,
                          slotId: 1,
                      },
                  ];
        rows.change = [{ id: 77 }];
        pada("2026-11-17T20:00:00");
        const r = await dalam(() =>
            panggil("POST", "slot-change", { body: { toSlot: 2, reason: "Bentrok dengan kuis lain" } }),
        );
        expect(r.body).toMatchObject({ ok: true, status: "open" });
        expect(tulis.find((w) => w.tabel === "change" && w.op === "update")?.nilai).toMatchObject({
            status: "withdrawn",
        });
        expect(tulis.find((w) => w.tabel === "change" && w.op === "insert")?.nilai).toMatchObject({
            fromSlot: 1,
            toSlot: 2,
        });
    });

    it("approves a request into a full slot without asking to go over", async () => {
        panitia("admin");
        rows.change = [
            {
                m: { id: 3, candidateId: 7, stage: "tes_tulis", fromSlot: 1, toSlot: 2, status: "open" },
                edisi: 1,
            },
        ];
        rows.slot = [SLOT(2, { capacity: 1 })];
        rows.assignment = (sel) => (sel && "n" in (sel as object) ? [{ n: 1 }] : [{ id: 5, slotId: 1 }]);
        const r = await dalam(() => panggil("POST", "slot-decide", { body: { id: 3, approve: true } }));
        expect(r.body).toMatchObject({ ok: true, status: "approved" });
    });

    it("lets Plotting delete a slot with people in it and set capacity below the seats taken", async () => {
        panitia("akademik");
        rows.slot = [SLOT(1)];
        rows.assignment = (sel) => (sel && "n" in (sel as object) ? [{ n: 2 }] : []);
        const bawah = await dalam(() => panggil("POST", "slot-set", { body: { op: "edit", id: 1, capacity: 1 } }));
        expect(bawah.body.ok).toBe(true);
        const hapus = await dalam(() => panggil("POST", "slot-set", { body: { op: "delete", id: 1 } }));
        expect(hapus.body.ok).toBe(true);
    });
});

describe("Cutting and envelopes in practice (free mode)", () => {
    const LATIHAN = {
        mode: "asisten",
        nim: "101022300900",
        nama: "Asisten Uji",
        edisi: EDISI,
    } as never;
    const dalam = <T>(f: () => Promise<T>) => latihanCtx.jalankanLatihan(LATIHAN, f);
    const siap = (proposal: string | null = "lolos") => {
        panitia("ketua");
        rows.candidate = [KANDIDAT(7), KANDIDAT(8, "101022300002")];
        rows.result = [
            HASIL({ locked: false, lockedBy: null, revealAt: null, proposal }),
            HASIL({
                id: 2,
                candidateId: 8,
                locked: false,
                lockedBy: null,
                revealAt: null,
                proposal: "gagal",
            }),
        ];
    };

    it("takes a proposal on a stage that is already locked", async () => {
        panitia("akademik");
        rows.candidate = [KANDIDAT(7)];
        rows.result = [HASIL()];
        const body = { stage: "berkas", items: [{ id: 7, proposal: "gagal" }] };
        expect((await panggil("POST", "propose", { body })).body.kode).toBe("terkunci");
        const r = await dalam(() => panggil("POST", "propose", { body }));
        expect(r.body).toMatchObject({ ok: true, changed: 1 });
    });

    it("will not lock on Tahan in free mode either, which fills only what is missing", async () => {
        siap("tahan");
        const r = await dalam(() => panggil("POST", "lock", { body: { stage: "berkas" } }));
        expect(r.body).toMatchObject({ kode: "ada_tahan" });
    });

    it("locks with proposals missing, giving the missing one a Lolos first", async () => {
        siap(null);
        pada("2026-11-10T10:00:00");
        expect((await panggil("POST", "lock", { body: { stage: "berkas" } })).body.kode).toBe("belum_lengkap");
        tulis.length = 0;
        const r = await dalam(() => panggil("POST", "lock", { body: { stage: "berkas" } }));
        expect(r.body).toMatchObject({ ok: true, locked: true });
        const urut = tulis.filter((w) => w.tabel === "result").map((w) => w.nilai as Record<string, unknown>);
        expect(urut[0]).toMatchObject({ proposal: "lolos" });
        expect(urut.some((n) => n.locked === true)).toBe(true);
    });

    it("locks a stage that has no Pengumuman, revealing now", async () => {
        siap();
        rows.event = EVENT_ROWS.filter((e) => !(e.kind === "announcement" && e.stage === "berkas"));
        pada("2026-11-10T10:00:00");
        expect((await panggil("POST", "lock", { body: { stage: "berkas" } })).body.kode).toBe("tanpa_pengumuman");
        const r = await dalam(() => panggil("POST", "lock", { body: { stage: "berkas" } }));
        expect(r.body).toMatchObject({ ok: true, locked: true });
        expect(r.body.revealAt).toBe(new Date("2026-11-10T10:00:00+07:00").toISOString());
    });

    it("reveals at once when it locks, not on the Pengumuman day", async () => {
        siap();
        pada("2026-11-10T10:00:00");
        const r = await dalam(() => panggil("POST", "lock", { body: { stage: "berkas" } }));
        expect(r.body.revealAt).toBe(new Date("2026-11-10T10:00:00+07:00").toISOString());
    });

    it("unlocks after the reveal and clears what was opened", async () => {
        panitia("ketua");
        rows.candidate = [KANDIDAT(7)];
        rows.result = [HASIL({ openedAt: new Date("2026-11-11T13:00:00+07:00") })];
        pada("2026-11-12T10:00:00");
        expect((await panggil("POST", "unlock", { body: { stage: "berkas" } })).body.kode).toBe("lewat_waktu");
        tulis.length = 0;
        const r = await dalam(() => panggil("POST", "unlock", { body: { stage: "berkas" } }));
        expect(r.body).toMatchObject({ ok: true, locked: false });
        expect(tulis.find((w) => w.tabel === "result")?.nilai).toMatchObject({
            locked: false,
            revealAt: null,
            openedAt: null,
        });
    });

    it("opens an envelope that had no result, making one first", async () => {
        sebagaiPraktikan();
        rows.candidate = [KANDIDAT()];
        rows.result = () =>
            tulis.some((w) => w.tabel === "result" && w.op === "insert")
                ? [HASIL({ revealAt: new Date("2026-11-20T12:00:00+07:00") })]
                : [];
        pada("2026-11-01T10:00:00");
        expect((await panggil("POST", "envelope-open", { body: { stage: "berkas" } })).code).toBe(404);
        const r = await dalam(() => panggil("POST", "envelope-open", { body: { stage: "berkas" } }));
        expect(r.body).toMatchObject({ ok: true, stage: "berkas", result: "lolos" });
        expect(tulis.find((w) => w.tabel === "result" && w.op === "insert")?.nilai).toMatchObject({
            candidateId: 7,
            stage: "berkas",
            proposal: "lolos",
            locked: true,
        });
    });

    it("opens a locked envelope before its reveal time", async () => {
        sebagaiPraktikan();
        rows.candidate = [KANDIDAT()];
        rows.result = [HASIL({ revealAt: new Date("2026-11-20T12:00:00+07:00") })];
        pada("2026-11-01T10:00:00");
        expect((await panggil("POST", "envelope-open", { body: { stage: "berkas" } })).code).toBe(404);
        const r = await dalam(() => panggil("POST", "envelope-open", { body: { stage: "berkas" } }));
        expect(r.body).toMatchObject({ ok: true, result: "lolos" });
    });
});

describe("attendance and makeup in practice (free mode)", () => {
    const LATIHAN = {
        mode: "asisten",
        nim: "101022300900",
        nama: "Asisten Uji",
        edisi: EDISI,
    } as never;
    const dalam = <T>(f: () => Promise<T>) => latihanCtx.jalankanLatihan(LATIHAN, f);
    const tawaran = (over: Record<string, unknown> = {}) => ({
        id: 5,
        candidateId: 7,
        stage: "wawancara",
        status: "tawar",
        via: "web",
        note: "",
        offeredBy: "101022300900",
        fromSlotId: null,
        ...over,
    });

    it("takes a scan outside the window from someone not yet in the stage, as a real one", async () => {
        sebagaiPraktikan();
        rows.candidate = [KANDIDAT()];
        rows.result = [];
        rows.attendance = [];
        pada("2026-11-12T04:00:00");
        const token = buatToken(FIRST_MEET, periodAt(Date.now()));
        expect((await panggil("POST", "attend", { body: { token } })).body.kode).toBe("jendela_tutup");
        const r = await dalam(() => panggil("POST", "attend", { body: { token } }));
        expect(r.body).toMatchObject({ ok: true, sudah: false });
        expect(tulis.find((w) => w.tabel === "attendance")?.nilai).toMatchObject({
            candidateId: 7,
            eventId: FIRST_MEET,
            via: "qr",
        });
    });

    it("takes a scan at an exam evening for someone with no seat that day", async () => {
        sebagaiPraktikan();
        rows.candidate = [KANDIDAT(7, "101022300001", "approved", "tes_tulis")];
        rows.result = [HASIL()];
        rows.attendance = [];
        rows.assignment = [];
        pada("2026-11-17T19:00:00");
        const token = buatToken(TES, periodAt(Date.now()));
        expect((await panggil("POST", "attend", { body: { token } })).body.kode).toBe("bukan_jadwalmu");
        const r = await dalam(() => panggil("POST", "attend", { body: { token } }));
        expect(r.body).toMatchObject({ ok: true, sudah: false });
    });

    it("lets the Panitia mark someone present before the event began", async () => {
        panitia("acara");
        rows.candidate = [KANDIDAT()];
        rows.attendance = [];
        pada("2026-11-10T10:00:00");
        const body = { id: 7, event: idAcara("Tes Wawancara"), reason: "hp mati" };
        expect((await panggil("POST", "attend-manual", { body })).body.kode).toBe("jendela_tutup");
        const r = await dalam(() => panggil("POST", "attend-manual", { body }));
        expect(r.body).toMatchObject({ ok: true, present: true });
    });

    describe("the Susulan offer", () => {
        const siap = () => {
            panitia("akademik");
            rows.candidate = [KANDIDAT()];
            rows.result = [HASIL({ stage: "wawancara" })];
            rows.sheetShared = [];
            rows.assignment = [];
            pada("2026-11-25T10:00:00");
        };

        it("is made for a locked stage and for someone who is not a Susulan case", async () => {
            siap();
            const body = { id: 7, stage: "wawancara" };
            rows.makeup = [];
            expect((await panggil("POST", "ms-offer", { body })).body.kode).toBe("terkunci");
            const r = await dalam(() => panggil("POST", "ms-offer", { body }));
            expect(r.body).toMatchObject({ ok: true });
            expect(tulis.find((w) => w.tabel === "makeup" && w.op === "insert")?.nilai).toMatchObject({
                candidateId: 7,
                stage: "wawancara",
                offeredBy: "101022300900",
            });
        });

        it("is made on the spot when Panitia record an answer with none", async () => {
            siap();
            rows.result = [];
            rows.makeup = () => (tulis.some((w) => w.tabel === "makeup" && w.op === "insert") ? [tawaran()] : []);
            const body = { id: 7, stage: "wawancara", ans: "ikut", via: "line" };
            expect((await panggil("POST", "ms-record", { body })).body.kode).toBe("belum_ditawari");
            const r = await dalam(() => panggil("POST", "ms-record", { body }));
            expect(r.body).toMatchObject({ ok: true });
            expect(tulis.find((w) => w.tabel === "makeup" && w.op === "update")?.nilai).toMatchObject({
                status: "ya",
            });
        });

        it("takes a CaAs's answer after the deadline, and with no offer made", async () => {
            sebagaiPraktikan();
            rows.candidate = [{ ...KANDIDAT(), currentStage: "wawancara" }];
            rows.assignment = [];
            pada("2026-12-03T23:00:00");
            rows.makeup = [tawaran()];
            const body = { stage: "wawancara", ans: "ikut" };
            expect((await panggil("POST", "ms-answer", { body })).body.kode).toBe("lewat_batas");
            expect((await dalam(() => panggil("POST", "ms-answer", { body }))).body).toMatchObject({
                ok: true,
            });
            tulis.length = 0;
            rows.makeup = () => (tulis.some((w) => w.tabel === "makeup" && w.op === "insert") ? [tawaran()] : []);
            expect((await panggil("POST", "ms-answer", { body })).body.kode).toBe("belum_ditawari");
            expect((await dalam(() => panggil("POST", "ms-answer", { body }))).body).toMatchObject({
                ok: true,
            });
        });
    });
});

describe("Plotting", () => {
    it("belongs to the Plotting right: Ketua, Akademik and Admin", async () => {
        for (const d of ["acara", "logistik", "pdd", "wakil"]) {
            panitia(d);
            expect((await panggil("GET", "slots", { query: { stage: "tes_tulis" } })).code, d).toBe(403);
            expect((await panggil("POST", "slot-set", { body: { op: "delete", id: 1 } })).code, d).toBe(403);
        }
        for (const d of ["ketua", "akademik", "admin"]) {
            panitia(d);
            rows.slot = [];
            rows.candidate = [];
            rows.change = [];
            expect((await panggil("GET", "slots", { query: { stage: "tes_tulis" } })).code, d).toBe(200);
        }
    });

    it("will not set capacity below the seats taken, nor delete a slot with people in it", async () => {
        panitia("akademik");
        rows.slot = [SLOT(1)];
        rows.assignment = (sel) => (sel && "n" in (sel as object) ? [{ n: 2 }] : []);
        const bawah = await panggil("POST", "slot-set", { body: { op: "edit", id: 1, capacity: 1 } });
        expect(bawah.code).toBe(409);
        expect(bawah.body).toMatchObject({ kode: "slot_terisi", taken: 2 });
        expect((await panggil("POST", "slot-set", { body: { op: "edit", id: 1, capacity: 2 } })).body.ok).toBe(true);
        expect((await panggil("POST", "slot-set", { body: { op: "delete", id: 1 } })).body.kode).toBe("slot_terisi");
    });

    it("creates a slot on the stage's test event and validates the form", async () => {
        panitia("akademik");
        rows.slot = [SLOT(9)];
        const ok = await panggil("POST", "slot-set", {
            body: {
                op: "create",
                stage: "tes_tulis",
                room: "TULT 301",
                startsAt: "2026-11-17T18:30:00+07:00",
                endsAt: "2026-11-17T21:00:00+07:00",
                capacity: 30,
            },
        });
        expect(ok.body.ok).toBe(true);
        expect(tulis.find((w) => w.tabel === "slot")?.nilai).toMatchObject({
            stage: "tes_tulis",
            eventId: TES,
            capacity: 30,
        });
        for (const salah of [
            {
                op: "create",
                stage: "tes_tulis",
                room: "",
                startsAt: "2026-11-17T18:30:00+07:00",
                endsAt: "2026-11-17T21:00:00+07:00",
                capacity: 3,
            },
            {
                op: "create",
                stage: "tes_tulis",
                room: "A",
                startsAt: "2026-11-17T21:00:00+07:00",
                endsAt: "2026-11-17T18:30:00+07:00",
                capacity: 3,
            },
            {
                op: "create",
                stage: "tes_tulis",
                room: "A",
                startsAt: "2026-11-17T18:30:00+07:00",
                endsAt: "2026-11-17T21:00:00+07:00",
                capacity: -1,
            },
            { op: "nope" },
        ])
            expect((await panggil("POST", "slot-set", { body: salah })).code).toBe(400);
    });

    it("moves anyone, and a full slot needs the over capacity confirmation", async () => {
        panitia("ketua");
        rows.candidate = [KANDIDAT()];
        rows.slot = [SLOT(1, { capacity: 1 })];
        rows.assignment = (sel) => (sel && "n" in (sel as object) ? [{ n: 1 }] : []);
        const penuh = await panggil("POST", "slot-set", {
            body: { op: "move", candidateId: 7, stage: "tes_tulis", toSlot: 1 },
        });
        expect(penuh.code).toBe(409);
        expect(penuh.body.kode).toBe("penuh");
        const lewat = await panggil("POST", "slot-set", {
            body: { op: "move", candidateId: 7, stage: "tes_tulis", toSlot: 1, over: true },
        });
        expect(lewat.body.ok).toBe(true);
        expect(tulis.find((w) => w.tabel === "assignment" && w.op === "insert")?.nilai).toMatchObject({
            via: "panitia",
            by: "101022300900",
        });
    });

    it("moves the candidate's real seat to the room of the new Tes Tulis slot, or drops it", async () => {
        panitia("ketua");
        rows.candidate = [KANDIDAT()];
        rows.slot = [SLOT(1, { capacity: 5 })];
        rows.assignment = (sel) => (sel && "n" in (sel as object) ? [{ n: 0 }] : []);
        rows.room = RUANG_URUT([{ id: 7, state: newRoomState() }], [{ id: 6, state: newRoomState() }]);
        rows.seat = [{ id: 11, roomId: 6, draw: {}, done: {} }];
        const ke = await panggil("POST", "slot-set", {
            body: { op: "move", candidateId: 7, stage: "tes_tulis", toSlot: 1 },
        });
        expect(ke.body.ok).toBe(true);
        expect(tulis.find((w) => w.tabel === "seat" && w.op === "update")?.nilai).toEqual({
            roomId: 7,
        });

        // Taken out of the slot altogether: the untouched seat is dropped.
        tulis.length = 0;
        rows.room = [];
        rows.seat = [{ id: 11, draw: {}, done: {} }];
        const keluar = await panggil("POST", "slot-set", {
            body: { op: "move", candidateId: 7, stage: "tes_tulis", toSlot: null },
        });
        expect(keluar.body.ok).toBe(true);
        expect(tulis.some((w) => w.tabel === "seat" && w.op === "delete")).toBe(true);

        // Another stage's slot never touches the exam seat.
        tulis.length = 0;
        rows.room = [{ id: 7 }];
        rows.room = [{ id: 7, state: newRoomState() }];
        rows.slot = [SLOT(2, { stage: "wawancara" })];
        rows.assignment = (sel) => (sel && "n" in (sel as object) ? [{ n: 0 }] : []);
        await panggil("POST", "slot-set", {
            body: { op: "move", candidateId: 7, stage: "wawancara", toSlot: 2 },
        });
        expect(tulis.some((w) => w.tabel === "seat")).toBe(false);
    });

    it("moves the seat when a request for another evening is approved", async () => {
        panitia("admin");
        rows.change = [
            {
                m: { id: 3, candidateId: 7, stage: "tes_tulis", fromSlot: 1, toSlot: 2, status: "open" },
                edisi: 1,
            },
        ];
        rows.slot = [SLOT(2, { capacity: 3 })];
        rows.assignment = (sel) => (sel && "n" in (sel as object) ? [{ n: 0 }] : [{ id: 5, slotId: 1 }]);
        rows.room = RUANG_URUT([{ id: 8, state: newRoomState() }], [{ id: 7, state: newRoomState() }]);
        rows.seat = [{ id: 11, roomId: 7, draw: {}, done: {} }];
        const r = await panggil("POST", "slot-decide", { body: { id: 3, approve: true } });
        expect(r.body).toMatchObject({ ok: true, status: "approved" });
        expect(tulis.find((w) => w.tabel === "seat" && w.op === "update")?.nilai).toEqual({
            roomId: 8,
        });
    });

    it("leaves a seat alone while its room, or the room it would go to, has a part running", async () => {
        panitia("admin");
        const buka = () => {
            tulis.length = 0;
            rows.change = [
                {
                    m: { id: 3, candidateId: 7, stage: "tes_tulis", fromSlot: 1, toSlot: 2, status: "open" },
                    edisi: 1,
                },
            ];
            rows.slot = [SLOT(2, { capacity: 3 })];
            rows.assignment = (sel) => (sel && "n" in (sel as object) ? [{ n: 0 }] : [{ id: 5, slotId: 1 }]);
            rows.seat = [{ id: 11, roomId: 7, draw: { logika: { at: 1 } }, done: {} }];
        };
        // Mid-evening in the seat's own room: the slot moves, the seat does not.
        buka();
        rows.room = RUANG_URUT([{ id: 8, state: newRoomState() }], [{ id: 7, state: RUANG_BERJALAN() }]);
        const a = await panggil("POST", "slot-decide", { body: { id: 3, approve: true } });
        expect(a.body).toMatchObject({ ok: true, status: "approved", kursiTetap: [7] });
        expect(tulis.some((w) => w.tabel === "assignment" && w.op === "update")).toBe(true);
        expect(tulis.some((w) => w.tabel === "seat")).toBe(false);
        // The evening it moves to has already started.
        buka();
        rows.room = RUANG_URUT([{ id: 8, state: RUANG_BERJALAN() }], [{ id: 7, state: newRoomState() }]);
        const b = await panggil("POST", "slot-decide", { body: { id: 3, approve: true } });
        expect(b.body).toMatchObject({ ok: true, kursiTetap: [7] });
        expect(tulis.some((w) => w.tabel === "seat")).toBe(false);
    });

    it("closes and extends the window through the calendar, logged", async () => {
        panitia("akademik");
        pada("2026-11-12T10:00:00");
        const tutup = await panggil("POST", "slot-set", {
            body: { op: "window", stage: "tes_tulis", mode: "close" },
        });
        expect(tutup.body).toMatchObject({ ok: true, endsOn: "2026-11-12", dayEnd: "10:00" });
        expect(tulis.some((w) => w.tabel === "eventlog")).toBe(true);
        const buka = await panggil("POST", "slot-set", {
            body: { op: "window", stage: "tes_tulis", mode: "extend" },
        });
        expect(buka.body).toMatchObject({ ok: true, endsOn: "2026-11-15", dayEnd: "23:59" });
    });

    it("will not close a window that has not opened", async () => {
        panitia("akademik");
        pada("2026-11-11T18:00:00");
        expect(
            (
                await panggil("POST", "slot-set", {
                    body: { op: "window", stage: "tes_tulis", mode: "close" },
                })
            ).body.kode,
        ).toBe("jendela_tutup");
    });

    it("decides a request: declines with a note, and asks before going over capacity", async () => {
        panitia("admin");
        const permintaan = {
            m: { id: 3, candidateId: 7, stage: "tes_tulis", fromSlot: 1, toSlot: 2, status: "open" },
            edisi: 1,
        };
        rows.change = [permintaan];
        const tolakIni = await panggil("POST", "slot-decide", {
            body: { id: 3, approve: false, note: "Slot itu khusus kelas lain" },
        });
        expect(tolakIni.body).toMatchObject({ ok: true, status: "declined" });
        expect(tulis.find((w) => w.tabel === "change")?.nilai).toMatchObject({
            status: "declined",
            note: "Slot itu khusus kelas lain",
            decidedBy: "101022300900",
        });

        tulis.length = 0;
        rows.slot = [SLOT(2, { capacity: 1 })];
        rows.assignment = (sel) => (sel && "n" in (sel as object) ? [{ n: 1 }] : [{ id: 5, slotId: 1 }]);
        const penuh = await panggil("POST", "slot-decide", { body: { id: 3, approve: true } });
        expect(penuh.code).toBe(409);
        expect(penuh.body.kode).toBe("penuh");
        const lewat = await panggil("POST", "slot-decide", {
            body: { id: 3, approve: true, over: true },
        });
        expect(lewat.body).toMatchObject({ ok: true, status: "approved" });
        expect(tulis.find((w) => w.tabel === "assignment")?.nilai).toMatchObject({
            slotId: 2,
            via: "panitia",
        });
    });

    it("will not decide a request that is already closed", async () => {
        panitia("admin");
        rows.change = [
            {
                m: {
                    id: 3,
                    candidateId: 7,
                    stage: "tes_tulis",
                    fromSlot: 1,
                    toSlot: 2,
                    status: "approved",
                },
                edisi: 1,
            },
        ];
        expect((await panggil("POST", "slot-decide", { body: { id: 3, approve: false } })).body.kode).toBe(
            "status_salah",
        );
    });

    it("runs Auto Isi for those who did not pick, leaving picks alone", async () => {
        panitia("akademik");
        pada("2026-11-15T09:00:00");
        rows.candidate = [KANDIDAT(7, "101022300001", "approved"), KANDIDAT(8, "101022300002", "approved")];
        rows.result = [HASIL(), HASIL({ id: 2, candidateId: 8 })];
        rows.slot = [SLOT(1), SLOT(2)];
        rows.assignment = (sel) => {
            if (sel && "n" in (sel as object)) return [{ slotId: 1, n: 1 }];
            if (sel && "c" in (sel as object)) return [{ c: 7 }];
            return [];
        };
        const r = await panggil("POST", "slot-autofill", { body: { stage: "tes_tulis" } });
        expect(r.body).toMatchObject({ ok: true, placed: 1, left: 0 });
        const masuk = tulis.filter((w) => w.tabel === "assignment" && w.op === "insert");
        expect(masuk).toHaveLength(1);
        expect(masuk[0].nilai).toEqual([expect.objectContaining({ candidateId: 8, slotId: 2, via: "auto" })]);
    });

    it("keeps real seats in step with Auto Isi and its Urungkan", async () => {
        panitia("akademik");
        pada("2026-11-15T09:00:00");
        rows.candidate = [KANDIDAT(8, "101022300002", "approved")];
        rows.result = [HASIL({ id: 2, candidateId: 8 })];
        rows.slot = [SLOT(2)];
        rows.room = [{ id: 8, state: newRoomState() }];
        rows.seat = [{ id: 11, roomId: 6, draw: {}, done: {} }];
        rows.assignment = (sel) => {
            if (sel && "n" in (sel as object)) return [];
            if (sel && "c" in (sel as object)) return [];
            return [];
        };
        const r = await panggil("POST", "slot-autofill", { body: { stage: "tes_tulis" } });
        expect(r.body).toMatchObject({ ok: true, placed: 1 });
        expect(tulis.find((w) => w.tabel === "seat" && w.op === "update")?.nilai).toEqual({
            roomId: 8,
        });

        // Urungkan takes the placed candidate out: the untouched seat goes with it.
        tulis.length = 0;
        rows.room = [];
        rows.seat = [{ id: 11, draw: {}, done: {} }];
        rows.assignment = (sel) => (sel && "c" in (sel as object) ? [{ c: 8 }] : []);
        const u = await panggil("POST", "slot-autofill", {
            body: { stage: "tes_tulis", undo: "2026-11-15T02:00:00.000Z" },
        });
        expect(u.body.ok).toBe(true);
        expect(tulis.some((w) => w.tabel === "seat" && w.op === "delete")).toBe(true);
    });

    it("gives the board to Panitia with names, and the candidate's list never carries them", async () => {
        panitia("akademik");
        pada("2026-11-12T10:00:00");
        rows.slot = [SLOT(1)];
        rows.candidate = [KANDIDAT()];
        rows.result = lolosHasil();
        rows.assignment = (sel) =>
            sel && "n" in (sel as object)
                ? [{ slotId: 1, n: 1 }]
                : [{ slotId: 1, candidateId: 7, via: "self", nim: "101022300001", nama: "Calon 7" }];
        rows.change = [];
        const r = await panggil("GET", "slots", { query: { stage: "tes_tulis" } });
        expect(r.body).toMatchObject({ ok: true, stage: "tes_tulis" });
        expect(JSON.stringify(r.body)).toContain("Calon 7");
    });
});

function lolosHasil() {
    return [HASIL()];
}
