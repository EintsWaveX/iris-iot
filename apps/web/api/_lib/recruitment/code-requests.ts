/**
 * An Asisten asks for another code before a new practicum year, and whoever may decide Penerimaan answers. When they may
 * ask is the setting `codeWindow`; what happens to a code that changes is in team/assistant-code.ts.
 *
 * GET  code-list    the Panitia: when they may ask, and for who may decide every Asisten with what they asked for
 * GET  code-mine    my code, whether I may ask now, and what I asked for
 * POST code-ask     { wanted: [code] }                  my wishes, the most wanted first; none takes them back
 * POST code-decide  { nim, dari, wanted, code } or { nim, dari, wanted, reason }
 *                   gives that code or refuses the wishes. `dari` (the code they have) and `wanted` (empty for who did
 *                   not ask) are what the page showed: the first decision counts. A Pencipta only gets what they asked
 *                   for, and nobody decides on their own code.
 *
 * These stay open when the edition is closed: the new practicum year starts long after it.
 */
import { and, eq, gte, isNotNull, isNull, lte, ne } from "drizzle-orm";
import { isPencipta } from "../../../src/lib/rights.js";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { asisten, audit, codeRequest, jadwal, recAcceptance, recEdition, sesi } from "../../../src/lib/schema.js";
import { cekKode, normKode, readWanted, REASON_MAX } from "../../../src/lib/recruitment/admission/admission.js";
import type { CodeList, CodeWish, MyCode } from "../../../src/lib/recruitment/admission/api.js";
import { bolehDuduk } from "../../../src/lib/recruitment/rights.js";
import { semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { hariIniWib } from "../../../src/lib/schedule/timetable.js";
import { sudahPergi, windowState } from "../../../src/lib/team/assistant-code.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { changeCode, kunciKode } from "../team/assistant-code.js";
import { tulis } from "./admission-data.js";
import { wajibEdisi } from "./data.js";
import { konteksLatihan } from "./practice-context.js";
import { anggotaPanitia, muatPelaku } from "./rights.js";
import { bacaSetting } from "./settings.js";
import { jawabTolak, Tolak } from "./tubes-common.js";

/** Whether the practicum that comes next is that of an odd semester, seen from now or from a later opening. */
async function beforeOddSemester(db: Db, at: number): Promise<boolean> {
    const day = hariIniWib(at);
    const semester = semesterDariTanggal(day);
    const [year, half] = semester.split("-");
    const odd = half === "ganjil";
    const [held] = await db
        .select({ id: sesi.id })
        .from(sesi)
        .where(
            and(
                gte(sesi.tanggal, `${year}-${odd ? "08" : "02"}-01`),
                lte(sesi.tanggal, day),
                ne(sesi.jenis, "tot"),
                isNotNull(sesi.mulaiPada),
            ),
        )
        .limit(1);
    if (odd) return !held;
    // An even semester with a timetable starts first, unless the window opens later in it.
    const [planned] = await db.select({ id: jadwal.id }).from(jadwal).where(eq(jadwal.semester, semester)).limit(1);
    return !!held || !planned || at > Date.now();
}

async function loadWindow(db: Db) {
    const w = await bacaSetting(db, "codeWindow");
    const now = Date.now();
    const at = Math.max(now, w.opens ? Date.parse(w.opens) : 0);
    return { ...w, state: windowState(w, now, !w.oddOnly || (await beforeOddSemester(db, at))) };
}

/** The codes an Asisten cannot get: of everybody still here, and of who was accepted and waits for their account. */
async function codesInUse(db: Db) {
    const [people, accepted] = await Promise.all([
        db.select({ kode: asisten.kode, status: asisten.status }).from(asisten),
        db
            .select({ kode: recAcceptance.code })
            .from(recAcceptance)
            .innerJoin(recEdition, eq(recEdition.id, recAcceptance.editionId))
            .where(
                and(
                    eq(recEdition.status, "live"),
                    eq(recAcceptance.decision, "terima"),
                    isNotNull(recAcceptance.code),
                    isNull(recAcceptance.promotedNim),
                ),
            ),
    ]);
    return {
        taken: new Set([...people.filter((p) => !sudahPergi(p.status)), ...accepted].map((x) => x.kode!)),
        left: new Set(people.filter((p) => sudahPergi(p.status)).map((p) => p.kode)),
    };
}

const wishes = (wanted: string, { taken, left }: Awaited<ReturnType<typeof codesInUse>>): CodeWish[] =>
    wanted
        .split(",")
        .filter(Boolean)
        .map((kode) => ({ kode, state: taken.has(kode) ? "taken" : left.has(kode) ? "graduate" : "free" }));

async function handleList(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edition = await wajibEdisi(res, db);
    if (!edition) return;
    const p = await muatPelaku(db, edition.id, s.nim);
    if (!anggotaPanitia(p)) return void tolak(res, "tanpa_hak", 403);
    const [window, used, rows] = await Promise.all([
        loadWindow(db),
        codesInUse(db),
        // Practice has none: its people are samples.
        p?.hak.accept && !konteksLatihan()
            ? db
                  .select({
                      ...{ nim: asisten.nim, nama: asisten.nama, kode: asisten.kode, status: asisten.status },
                      ...{ badges: asisten.badges, wanted: codeRequest.wanted, askedAt: codeRequest.askedAt },
                  })
                  .from(asisten)
                  .leftJoin(codeRequest, and(eq(codeRequest.nim, asisten.nim), isNull(codeRequest.decidedAt)))
                  .orderBy(codeRequest.askedAt, asisten.kode)
            : [],
    ]);
    res.status(200).json({
        ok: true,
        window,
        people: rows
            .filter((x) => !sudahPergi(x.status))
            .map((x) => ({
                ...{ nim: x.nim, nama: x.nama, kode: x.kode, wanted: wishes(x.wanted ?? "", used) },
                fixed: isPencipta(x) || x.nim === s.nim,
                mine: x.nim === s.nim,
            })),
    } satisfies CodeList);
}

async function handleMine(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const me = await muatOrang(s.nim);
    if (!me || !bolehDuduk(me.status)) return void tolak(res, "tanpa_hak", 403);
    const [window, [r], used] = await Promise.all([
        loadWindow(db),
        db.select().from(codeRequest).where(eq(codeRequest.nim, s.nim)),
        codesInUse(db),
    ]);
    const current = r && (!r.decidedAt || Date.now() - +r.decidedAt < window.toldDays * 86_400_000);
    res.status(200).json({
        ok: true,
        kode: me.kode,
        window: konteksLatihan() ? { ...window, state: "closed" } : window,
        request: current
            ? {
                  wanted: wishes(r.wanted, used),
                  status: !r.decidedAt ? "waiting" : r.reason ? "refused" : "given",
                  reason: r.reason,
              }
            : null,
    } satisfies MyCode);
}

async function handleAsk(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const wanted = readWanted(jsonBody(req).wanted);
    if (!wanted) return void tolak(res, "data_salah", 400, { field: "wanted" });
    if (konteksLatihan()) return void tolak(res, "latihan_tidak_bisa", 403);
    const me = await muatOrang(s.nim);
    if (!me || !bolehDuduk(me.status)) return void tolak(res, "tanpa_hak", 403);
    const r = await getDb().transaction(async (trx) => {
        const tx = trx as unknown as Db;
        // In one queue with the decisions: none of them is made on wishes that change meanwhile.
        await kunciKode(tx);
        if (!wanted.length) {
            const gone = await tx
                .delete(codeRequest)
                .where(and(eq(codeRequest.nim, s.nim), isNull(codeRequest.decidedAt)))
                .returning({ nim: codeRequest.nim });
            if (!gone.length) return new Tolak("berubah");
            await tx.insert(audit).values({ aktorNim: s.nim, aksi: "rec_kode_tarik", detail: "{}" });
            return true;
        }
        if ((await loadWindow(tx)).state !== "open") return new Tolak("usul_ditutup");
        const wrong = cekKode(
            wanted.map((code, id) => ({ id, code })),
            (await codesInUse(tx)).taken,
        ).find((c) => c.problem);
        if (wrong) return new Tolak("kode_bermasalah", 409, { masalah: wrong.problem, code: wrong.code });
        const row = { wanted: wanted.join(","), askedAt: new Date(), reason: null, decidedAt: null, decidedBy: null };
        await tx
            .insert(codeRequest)
            .values({ nim: s.nim, ...row })
            .onConflictDoUpdate({ target: codeRequest.nim, set: row });
        await tx.insert(audit).values({ aktorNim: s.nim, aksi: "rec_kode_minta", detail: JSON.stringify({ wanted }) });
        return true;
    });
    if (r instanceof Tolak) return void jawabTolak(res, r);
    res.status(200).json({ ok: true });
}

async function handleDecide(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const nim = typeof b.nim === "string" ? b.nim : "";
    const shown = readWanted(b.wanted);
    const [code, reason] = [normKode(b.code), typeof b.reason === "string" ? b.reason.trim() : ""];
    if (!nim || !shown || !code === !reason || reason.length > REASON_MAX) return void tolak(res, "data_salah", 400);
    if (konteksLatihan()) return void tolak(res, "latihan_tidak_bisa", 403);
    if (nim === s.nim) return void tolak(res, "kode_sendiri", 403);
    const r = await tulis(res, s, async ({ tx, now }) => {
        await kunciKode(tx);
        const [p] = await tx.select().from(asisten).where(eq(asisten.nim, nim)).for("update");
        if (!p || sudahPergi(p.status)) return new Tolak("tidak_ditemukan", 404);
        const [asked] = await tx
            .select({ wanted: codeRequest.wanted })
            .from(codeRequest)
            .where(and(eq(codeRequest.nim, nim), isNull(codeRequest.decidedAt)));
        if (p.kode !== b.dari || (asked?.wanted ?? "") !== shown.join(",") || (reason && !asked))
            return new Tolak("berubah");
        const askedFor = shown.includes(code);
        if (code && !askedFor && isPencipta(p)) return new Tolak("tanpa_hak", 403);
        if (code) {
            const wrong = cekKode([{ id: 0, code }], (await codesInUse(tx)).taken)[0].problem;
            if (wrong) return new Tolak("kode_bermasalah", 409, { masalah: wrong });
            await changeCode(tx, nim, code, s.nim);
        }
        const row = { wanted: shown.join(","), reason: reason || null, decidedAt: now, decidedBy: s.nim };
        await tx
            .insert(codeRequest)
            .values({ nim, ...row })
            .onConflictDoUpdate({ target: codeRequest.nim, set: row });
        await tx.insert(audit).values({
            aktorNim: s.nim,
            aksi: reason ? "rec_kode_tolak" : askedFor ? "rec_kode_setuju" : "rec_kode_tetap",
            detail: JSON.stringify(reason ? { nim, wanted: shown, reason } : { nim, lama: p.kode, kode: code }),
        });
        return true;
    });
    if (r) res.status(200).json({ ok: true });
}

export const CODE_GET = {
    "code-list": handleList,
    "code-mine": handleMine,
};
export const CODE_POST = {
    "code-ask": handleAsk,
    "code-decide": handleDecide,
};
