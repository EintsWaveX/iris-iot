/**
 * Penerimaan: the final list, the assistant codes, the accounts and closing the edition.
 * Everyone on the committee may read it; only the seats with `accept` write.
 *
 * GET  pn-list      who passed Mengajar with every stage's result, their code, and where the stage stands
 * GET  pn-state     whether the edition is closed, for the banner on every page of the panel
 * POST pn-decide    { id, decision, reason, dari }           one CaAs is accepted, or not and why
 * POST pn-codes     { items: [{ id, code, dari }] }          codes, all or none
 * POST pn-wanted    { id, wanted: [code] }                   the codes a CaAs asked for, to choose from
 * POST pn-refuse    { id, reason }                           none of those codes, and why; they read it there
 * POST pn-confirm   { dilihat: { id: code } }                locks the final envelopes until the announcement; on a
 *                                                            confirmed list, those of who joined after it
 * POST pn-activate  { dilihat: [id], leave: [nim], stay: [nim] }  from the announcement on: makes the Asisten accounts,
 *                                                            and alumni of the Asisten in their last year
 * POST pn-close     { confirm: true }                        closes the edition by hand
 * POST code-choose  { kode }                                 a CaAs who was accepted takes a free code
 *
 * Confirming makes nobody an Asisten: an active one shows on the public lab profile, so an account made before the
 * announcement would tell who was accepted. `dari` and `dilihat` are what the page showed; when something else stands
 * there by now, the write is refused. All writes of an edition stand in one queue.
 * pn-undo and pn-reopen are in recruitment/rollback.ts, deleting the data afterwards in recruitment/close-edition.ts. A closed edition refuses every write but closing, opening
 * again and the accounts (guardTutup).
 */
import type { Handler } from "../shared/actions.js";
import { eq, isNull } from "drizzle-orm";
import { getDb, type Db } from "../../../src/lib/db.js";
import { type SessionPayload } from "../../../src/lib/auth.js";
import { writeAudit } from "../../../src/lib/auth.js";
import { boleh, type Kategori } from "../../../src/lib/rights.js";
import { graduates } from "../../../src/lib/team/graduates.js";
import { konteksLatihan } from "./practice-context.js";
import { jabatanPemegang, recEdition } from "../../../src/lib/schema.js";
import { revealAtFor } from "../../../src/lib/recruitment/admission/cutting.js";
import type { PnListResponse, PnRiwayat, PnRow } from "../../../src/lib/recruitment/admission/api.js";
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { jsonBody, tolak } from "../shared/http.js";
import { kodePerNim } from "./cutting.js";
import { wajibEdisi } from "./data.js";
import { muatNilaiCut } from "./interview-scores.js";
import { muatKonteks } from "./tubes.js";
import { muatNilaiTubes } from "./tubes-scores.js";
import { anggotaPanitia, muatPelaku, wajibHak } from "./rights.js";
import { muatNilaiCutting } from "./score-data.js";
import { bacaSetting } from "./settings.js";
import { muatTutup, susun, auditOf, muatKunciAkhir, tanpaAkun, AKSI, wantedOf } from "./admission-data.js";
import { handleDecide, handleCodes, handleWanted, handleRefuse } from "./admission-decide.js";
import { handleConfirm, handleActivate } from "./admission-accounts.js";
import { chooseUntil, handleChoose } from "./admission-candidate.js";

/** What was done with this edition's list, newest first. */
async function muatRiwayat(db: Db, edisiId: number): Promise<PnRiwayat[]> {
    const lines = await auditOf(db, edisiId, Object.keys(AKSI));
    return lines
        .reverse()
        .slice(0, 60)
        .map(({ aksi, at, by, detail }) => ({
            at: at.toISOString(),
            by,
            apa: AKSI[aksi as keyof typeof AKSI],
            n: Number(detail.n ?? 0),
        }));
}

async function handleList(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const c = await muatKonteks(res);
    if (!c) return;
    const { db, edisiId, events, now } = c;
    const p = await muatPelaku(db, edisiId, s.nim);
    if (!anggotaPanitia(p)) return void tolak(res, "tanpa_hak", 403);
    const { rows, mundur, lain, leaving, kept } = await susun(db, edisiId);
    const [tes, waw, meng, tubes, kunci, aturan, tutup, riwayat, until] = await Promise.all([
        muatNilaiCutting(db, edisiId),
        muatNilaiCut(db, edisiId, "wawancara"),
        muatNilaiCut(db, edisiId, "mengajar"),
        muatNilaiTubes(c),
        muatKunciAkhir(db, edisiId, now),
        bacaSetting(db, "penerimaan"),
        muatTutup(db, edisiId, now),
        muatRiwayat(db, edisiId),
        chooseUntil(db, edisiId, now),
    ]);
    const { terkunci, diumumkan } = kunci;
    const kode = await kodePerNim(db, [...riwayat.map((x) => x.by), terkunci?.by ?? "", tutup.closedBy ?? ""]);
    const siapa = (nim: string) => kode.get(nim) ?? nim;
    const mayAccept = p?.hak.accept === true;
    const roles = new Map(
        mayAccept && leaving.length
            ? (
                  await db
                      .select({ nim: jabatanPemegang.nim, kategori: jabatanPemegang.kategori })
                      .from(jabatanPemegang)
                      .where(isNull(jabatanPemegang.selesai))
              ).map((r) => [r.nim, r.kategori as Kategori])
            : [],
    );
    const isAdmin = (a: (typeof lain)[number]) => a.status === "aktif" && !!boleh(a, "tim");
    const leavingNims = new Set(leaving.map((a) => a.nim));
    const bulat = (v: number | null | undefined) => (v == null ? null : Math.round(v));
    res.status(200).json({
        ok: true,
        rows: rows.map((r): PnRow => {
            const [w, m] = [waw.find((x) => x.id === r.id), meng.find((x) => x.id === r.id)];
            return {
                id: r.id,
                nim: r.nim,
                nama: r.nama,
                kelas: r.kelas,
                alsoPraktikan: r.alsoPraktikan,
                scores: {
                    berkas: r.berkas,
                    tes: tes.byCandidate.get(r.id)?.total ?? null,
                    wawancara: bulat(w?.mean),
                    wawancaraVerdict: w?.verdict ?? null,
                    tubes: bulat(tubes.get(r.id)?.total),
                    mengajarVerdict: m?.verdict ?? null,
                },
                code: r.code,
                saved: !!r.a?.code,
                decision: r.terima ? "terima" : "tolak",
                reason: r.terima ? null : (r.a?.reason ?? "Kuota"),
                punya: r.a?.promotedNim ? null : r.punya,
                wanted: wantedOf(r.a),
                refused: r.a?.refused ?? null,
                chosen: !!r.a?.chosenAt,
                promotedNim: r.a?.promotedNim ?? null,
                hasil: r.hasil,
            };
        }),
        mundur,
        taken: lain.map(({ kode, nama, pergi, graduate }) => ({ kode, nama, pergi, graduate })),
        graduates: lain
            .filter((a) => mayAccept && leavingNims.has(a.nim))
            .map((a) => ({
                nim: a.nim,
                nama: a.nama,
                kode: a.kode,
                role: roles.get(a.nim) ?? null,
                admin: isAdmin(a),
                me: a.nim === s.nim,
                stay: kept.has(a.nim),
            })),
        admins: mayAccept ? lain.filter((a) => !leavingNims.has(a.nim) && isAdmin(a)).map((a) => a.kode) : [],
        aturan,
        boleh: mayAccept,
        umum: revealAtFor(events, "penerimaan")?.toISOString() ?? null,
        terkunci: terkunci && {
            at: (terkunci.at ?? now).toISOString(),
            by: siapa(terkunci.by ?? ""),
            revealAt: (terkunci.revealAt ?? now).toISOString(),
        },
        diumumkan,
        chooseUntil: until?.toISOString() ?? null,
        tanpaAkun: tanpaAkun(rows).length,
        close: {
            closed: tutup.closed,
            closedAt: tutup.closedAt,
            closedBy: tutup.closedBy && siapa(tutup.closedBy),
            closeAt: tutup.closeAt,
            keepUntil: tutup.keepUntil,
        },
        riwayat: riwayat.map((x) => ({ ...x, by: siapa(x.by) })),
        now: now.toISOString(),
        ...(konteksLatihan() && { latihan: true as const }),
    } satisfies PnListResponse);
}

async function handleClose(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    if (b.confirm !== true) return void tolak(res, "perlu_konfirmasi", 400);
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "accept")) return;
    const now = new Date();
    const [e] = await db
        .select({ closedAt: recEdition.closedAt })
        .from(recEdition)
        .where(eq(recEdition.id, edisi.id))
        .limit(1);
    if (e?.closedAt) return void tolak(res, "sudah_ditutup", 409);
    await db.update(recEdition).set({ closedAt: now, closedBy: s.nim }).where(eq(recEdition.id, edisi.id));
    await writeAudit(s.nim, "rec_edisi_tutup", { year: edisi.year });
    return void res.status(200).json({ ok: true, close: await muatTutup(db, edisi.id, now) });
}

/** GET pn-state: only whether the edition is closed and who may confirm, for the banner on every tab. */
async function handleState(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!anggotaPanitia(p)) return void tolak(res, "tanpa_hak", 403);
    return void res.status(200).json({
        ok: true,
        canConfirm: p?.hak.accept === true,
        close: await muatTutup(db, edisi.id, new Date()),
    });
}

export const S5_GET: Record<string, Handler> = {
    "pn-list": handleList,
    "pn-state": handleState,
};

export const S5_POST: Record<string, Handler> = {
    "pn-codes": handleCodes,
    "pn-decide": handleDecide,
    "pn-wanted": handleWanted,
    "pn-refuse": handleRefuse,
    "pn-confirm": handleConfirm,
    "pn-activate": handleActivate,
    "pn-close": handleClose,
};

/** With an oprec account, not an Asisten session. */
export const S5_OPREC_POST: Record<string, Handler> = {
    "code-choose": handleChoose,
};
