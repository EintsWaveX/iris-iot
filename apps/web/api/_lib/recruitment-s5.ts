/**
 * Penerimaan (Open Recruitment R8): the final list, the assistant codes, the accounts and closing the edition.
 * Everyone on the committee may read it; only the seats with `accept` write.
 *
 * GET  pn-list      who passed Mengajar with every stage's result, their code, and where the stage stands
 * GET  pn-state     whether the edition is closed, for the banner on every page of the panel
 * POST pn-decide    { id, decision, reason, dari }           one CaAs is accepted, or not and why
 * POST pn-codes     { items: [{ id, code, dari }] }          codes, all or none
 * POST pn-wanted    { id, wanted: [code] }                   the codes a CaAs asked for, to choose from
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
 * pn-undo and pn-reopen are in recruitment-rollback.ts, deleting the data afterwards in recruitment-purge.ts. A closed edition refuses every write but closing, opening
 * again and the accounts (guardTutup).
 */
import { and, asc, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import { clearSessionCookieHeader, type SessionPayload } from "../../src/lib/auth.js";
import { writeAudit } from "../../src/lib/auth.js";
import { boleh, type Kategori, type StatusOrang } from "../../src/lib/hak.js";
import { isObj } from "../../src/lib/guards.js";
import { graduates } from "../../src/lib/graduates.js";
import { sudahPergi } from "../../src/lib/kode-asisten.js";
import { KodeDipakai, operKode } from "./kode-asisten.js";
import { AdminTerakhir, jagaAdmin, makeAlumni } from "./tim.js";
import { konteksLatihan } from "./recruitment-latihan-ctx.js";
import { pastikanHasil } from "./recruitment-latihan-contoh.js";
import { bebas } from "../../src/lib/recruitment/bebas.js";
import { getDb } from "../../src/lib/db.js";
import {
    ACCEPT_REASON,
    asisten,
    audit,
    jabatanPemegang,
    praktikan,
    recAccount,
    recAcceptance,
    recCandidate,
    recEdition,
    recStageResult,
} from "../../src/lib/schema.js";
import { revealAtFor } from "../../src/lib/recruitment/cutting.js";
import {
    batasUsul,
    cekKode,
    KODE_RE,
    normKode,
    simpanSampai,
    tutupOtomatis,
    usulKode,
    WANTED_MAX,
} from "../../src/lib/recruitment/penerimaan.js";
import type {
    PnActivateResponse,
    PnAkhir,
    PnAkun,
    PnConfirmResponse,
    PnListResponse,
    PnRiwayat,
    PnRow,
} from "../../src/lib/recruitment/terima-api.js";
import type { RecEvent } from "../../src/lib/recruitment/types.js";
import type { KeepUnit } from "../../src/lib/recruitment/settings.js";
import type { ApiRequest, ApiResponse } from "./http.js";
import { jsonBody, tolak } from "./http.js";
import { antreCutting, kodePerNim } from "./recruitment-cutting.js";
import { muatEvents, muatKandidat, muatStanding, wajibEdisi, type Db } from "./recruitment-data.js";
import { namaKandidat } from "./recruitment-akun.js";
import { muatNilaiCut } from "./recruitment-s4.js";
import { muatKonteks } from "./recruitment-s7.js";
import { jawabTolak, Tolak } from "./recruitment-s7-panel.js";
import { muatNilaiTubes } from "./recruitment-tubes-nilai.js";
import { anggotaPanitia, muatPelaku, wajibHak } from "./recruitment-rights.js";
import { muatNilaiCutting } from "./recruitment-score.js";
import { bacaSetting } from "./recruitment-settings.js";

type H = (req: ApiRequest, res: ApiResponse, s: SessionPayload) => unknown;

interface PoolRow {
    id: number;
    nim: string;
    nama: string;
    kelas: string | null;
    berkas: number | null;
    /** Also on the Praktikan list (their history stays with them) */
    alsoPraktikan: boolean;
    /** Withdrew after passing: on no list, only named */
    mundur: boolean;
}

/**
 * The CaAs who passed Mengajar: a locked Mengajar result that says Lolos. Free mode (Mode Latihan): when nobody has passed Mengajar, every approved CaAs is given a
 * sample Lolos for it first, so Penerimaan always has a list to work on.
 */
async function muatKolamAkhir(db: Db, edisiId: number): Promise<PoolRow[]> {
    const hasil = await bacaKolamAkhir(db, edisiId);
    if (!bebas() || hasil.length > 0) return hasil;
    const calon = await db
        .select({ id: recCandidate.id })
        .from(recCandidate)
        .where(and(eq(recCandidate.editionId, edisiId), eq(recCandidate.status, "approved")));
    for (const c of calon) await pastikanHasil(db, c.id, "mengajar", "latihan");
    return bacaKolamAkhir(db, edisiId);
}

async function bacaKolamAkhir(db: Db, edisiId: number): Promise<PoolRow[]> {
    const rows = await db
        .select({
            id: recCandidate.id,
            nim: recCandidate.nim,
            nama: namaKandidat,
            bio: recCandidate.biodata,
            berkas: recCandidate.berkasScore,
            prak: praktikan.nim,
            status: recCandidate.status,
        })
        .from(recStageResult)
        .innerJoin(recCandidate, eq(recCandidate.id, recStageResult.candidateId))
        .leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))
        .leftJoin(praktikan, eq(praktikan.nim, recCandidate.nim))
        .where(
            and(
                eq(recCandidate.editionId, edisiId),
                eq(recStageResult.stage, "mengajar"),
                eq(recStageResult.locked, true),
                eq(recStageResult.proposal, "lolos"),
            ),
        );
    return rows
        .map((r) => ({
            id: r.id,
            nim: r.nim,
            nama: r.nama ?? r.nim,
            kelas: r.bio?.kelas ?? null,
            berkas: r.berkas,
            alsoPraktikan: r.prak !== null,
            mundur: r.status === "withdrawn",
        }))
        .sort((a, b) => (a.nim < b.nim ? -1 : 1));
}

interface TutupInfo {
    closed: boolean;
    closedAt: string | null;
    closedBy: string | null;
    /** The day it closes by itself, once the final envelopes have a reveal time */
    closeAt: string | null;
    /** When the documents and answers are purged, once a closing day is known */
    keepUntil: string | null;
    closeDays: number;
    keep: number;
    keepUnit: KeepUnit;
    /** Whether it closes by itself at closeAt */
    autoClose: boolean;
}

export async function muatTutup(db: Db, edisiId: number, now: Date): Promise<TutupInfo> {
    const cfg = await bacaSetting(db, "penerimaan");
    const [e] = await db
        .select({ closedAt: recEdition.closedAt, closedBy: recEdition.closedBy })
        .from(recEdition)
        .where(eq(recEdition.id, edisiId))
        .limit(1);
    const [akhir] = await db
        .select({
            at: sql<string | null>`max(greatest(${recStageResult.revealAt}, ${recStageResult.lockedAt}))`,
        })
        .from(recStageResult)
        .innerJoin(recCandidate, eq(recCandidate.id, recStageResult.candidateId))
        .where(
            and(
                eq(recCandidate.editionId, edisiId),
                eq(recStageResult.stage, "penerimaan"),
                eq(recStageResult.locked, true),
            ),
        );
    // From the announcement, or from the confirm when that came later: a late list still gets its days.
    const auto = cfg.autoClose && akhir?.at ? tutupOtomatis(new Date(akhir.at), cfg.closeDays) : null;
    const tutup = e?.closedAt ?? (auto && auto <= now ? auto : null);
    const dasar = e?.closedAt ?? auto;
    return {
        closed: tutup !== null,
        closedAt: e?.closedAt?.toISOString() ?? null,
        closedBy: e?.closedBy ?? null,
        closeAt: auto?.toISOString() ?? null,
        keepUntil: dasar ? simpanSampai(dasar, cfg.keep, cfg.keepUnit).toISOString() : null,
        closeDays: cfg.closeDays,
        keep: cfg.keep,
        keepUnit: cfg.keepUnit,
        autoClose: cfg.autoClose,
    };
}

/**
 * True (and the refusal sent) when the live edition is closed: every Panitia
 * write waits behind this in the router, except closing itself.
 */
export async function guardTutup(res: ApiResponse): Promise<boolean> {
    // Practice never closes: the Ketua tries Tutup Edisi there without ending the live one.
    if (konteksLatihan()) return false;
    const db = getDb();
    const [e] = await db.select({ id: recEdition.id }).from(recEdition).where(eq(recEdition.status, "live")).limit(1);
    if (!e) return false;
    const t = await muatTutup(db, e.id, new Date());
    if (!t.closed) return false;
    tolak(res, "edisi_ditutup", 423);
    return true;
}

/* ------------------------------------------------------- the list as it stands */

type Acc = typeof recAcceptance.$inferSelect;
interface Baris extends PoolRow {
    a: Acc | null;
    /** Their own Asisten row; practice has none, its people are samples */
    punya: { kode: string; status: StatusOrang } | null;
    terima: boolean;
    code: string | null;
    /** What their final envelope says, once the list is confirmed */
    hasil: PnRow["hasil"];
}

/** The code somebody still has from before; none when it was given on. */
const kodeSendiri = (o: { kode: string } | null) => (o && KODE_RE.test(o.kode) ? o.kode : null);

/** Everyone on the final list with their decision and code, and the codes other Asisten hold. */
async function susun(db: Db, edisiId: number) {
    const semua = await muatKolamAkhir(db, edisiId);
    const pool = semua.filter((r) => !r.mundur);
    const ids = pool.map((r) => r.id);
    const [acc, hasil, semuaAsisten, { alumniYear }, kept] = await Promise.all([
        db.select().from(recAcceptance).where(eq(recAcceptance.editionId, edisiId)),
        ids.length
            ? db
                  .select({ id: recStageResult.candidateId, proposal: recStageResult.proposal })
                  .from(recStageResult)
                  .where(
                      and(
                          inArray(recStageResult.candidateId, ids),
                          eq(recStageResult.stage, "penerimaan"),
                          eq(recStageResult.locked, true),
                      ),
                  )
            : [],
        db.select().from(asisten).orderBy(asc(asisten.kode)),
        bacaSetting(db, "penerimaan"),
        muatKept(db, edisiId),
    ]);
    const milik = new Map(acc.map((a) => [a.candidateId, a]));
    const masuk = (r: PoolRow) => (milik.get(r.id)?.decision ?? "terima") === "terima";
    const punya = new Map(
        konteksLatihan() ? [] : semuaAsisten.map((a) => [a.nim, { kode: a.kode, status: a.status }] as const),
    );
    // Who is accepted here takes their own along. A code of somebody who left can be given on (operKode), as in Tim.
    const diterima = new Set(pool.filter(masuk).map((r) => r.nim));
    const others = semuaAsisten.filter((a) => !diterima.has(a.nim));
    // Who leaves when the accounts are made, unless the committee keeps them: their codes can be given on too.
    const leaving = graduates(others, new Date(), alumniYear);
    const goes = new Set(leaving.filter((a) => !kept.has(a.nim)).map((a) => a.nim));
    const lain = others.map((a) => ({
        ...a,
        graduate: goes.has(a.nim),
        pergi: sudahPergi(a.status) || goes.has(a.nim),
    }));
    // A proposal avoids every Asisten's code and everyone else's of this edition, in list order.
    const ambil = new Set([...semuaAsisten.map((a) => a.kode), ...acc.flatMap((a) => (a.code ? [a.code] : []))]);
    const rows = pool.map((r): Baris => {
        const a = milik.get(r.id) ?? null;
        const terima = masuk(r);
        const ada = punya.get(r.nim) ?? null;
        // Who comes back may get another code: theirs can have gone to somebody else in the meantime.
        const tetap = ada?.status === "aktif" ? ada.kode : (a?.code ?? kodeSendiri(ada));
        let code = terima ? (tetap ?? null) : null;
        if (terima && !code) {
            code = usulKode(r.nama, ambil);
            if (code) ambil.add(code);
        }
        const p = hasil.find((h) => h.id === r.id)?.proposal;
        return { ...r, a, punya: ada, terima, code, hasil: p === "lolos" || p === "gagal" ? p : null };
    });
    return { rows, mundur: semua.filter((r) => r.mundur).map((r) => r.nama), lain, ambil, leaving, kept };
}

/** The audit lines of these actions that belong to one edition, oldest first, with their detail read. */
export async function auditOf(db: Pick<Db, "select">, edisiId: number, actions: string[]) {
    const lines = await db
        .select({ aksi: audit.aksi, at: audit.pada, by: audit.aktorNim, detail: audit.detail })
        .from(audit)
        .where(inArray(audit.aksi, actions))
        .orderBy(asc(audit.id));
    return lines.flatMap((l) => {
        try {
            const detail = JSON.parse(l.detail ?? "{}") as Record<string, unknown>;
            return detail.edisi === edisiId ? [{ ...l, detail }] : [];
        } catch {
            return []; // A line without detail belongs to no edition.
        }
    });
}

/** Who the committee kept as an Asisten when the accounts were made last, though it is their last year. */
async function muatKept(db: Db, edisiId: number): Promise<Set<string>> {
    const last = (await auditOf(db, edisiId, ["rec_pn_aktif", "rec_rollback_pn"])).at(-1);
    return new Set(last?.aksi === "rec_pn_aktif" ? ((last.detail.stay as string[]) ?? []) : []);
}

/** Whether the list was confirmed, by whom, and whether everybody may know by now. */
async function muatKunciAkhir(db: Db, edisiId: number, now: Date) {
    const [x] = await db
        .select({
            at: recStageResult.lockedAt,
            by: recStageResult.lockedBy,
            revealAt: recStageResult.revealAt,
        })
        .from(recStageResult)
        .innerJoin(recCandidate, eq(recCandidate.id, recStageResult.candidateId))
        .where(
            and(
                eq(recCandidate.editionId, edisiId),
                eq(recStageResult.stage, "penerimaan"),
                eq(recStageResult.locked, true),
            ),
        )
        .limit(1);
    return {
        terkunci: x ?? null,
        diumumkan: !!x && (bebas() || (!!x.revealAt && x.revealAt <= now)),
    };
}

const tanpaAkun = (rows: readonly Baris[]) => rows.filter((r) => r.terima && r.hasil === "lolos" && !r.a?.promotedNim);

const AKSI = {
    rec_pn_konfirmasi: "kunci",
    rec_pn_aktif: "akun",
    rec_rollback_pn: "batal",
} as const;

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

/* -------------------------------------------------------------- writes */

interface Tulis {
    tx: Db;
    edisiId: number;
    events: RecEvent[];
    now: Date;
}

/** One write of a seat that may decide, after the ones before it: what it reads is what stands. */
async function tulis<T>(
    res: ApiResponse,
    s: SessionPayload,
    f: (x: Tulis) => Promise<T | Tolak>,
): Promise<{ hasil: T; edisiId: number } | null> {
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return null;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (!wajibHak(res, p, "accept")) return null;
    const events = await muatEvents(db, edisi.id);
    const hasil = await db
        .transaction(async (tx) => {
            await antreCutting(tx, edisi.id, "penerimaan");
            return f({ tx: tx as unknown as Db, edisiId: edisi.id, events, now: new Date() });
        })
        .catch((e: unknown) => {
            // Somebody got the code in Tim while this was saved.
            if (e instanceof KodeDipakai) return new Tolak("berubah");
            if (e instanceof AdminTerakhir) return new Tolak("admin_terakhir");
            throw e;
        });
    if (hasil instanceof Tolak) {
        jawabTolak(res, hasil);
        return null;
    }
    return { hasil, edisiId: edisi.id };
}

/** One acceptance row, made or changed. */
const simpan = (tx: Db, edisiId: number, id: number, nim: string, isi: Partial<Acc>) => {
    const v = { ...isi, updatedBy: nim, updatedAt: new Date() };
    return tx
        .insert(recAcceptance)
        .values({ candidateId: id, editionId: edisiId, ...v })
        .onConflictDoUpdate({ target: recAcceptance.candidateId, set: v });
};

/** Takes the codes off these CaAs and off whoever left the list, so any of them can go to somebody else (one index). */
const lepasKode = (tx: Db, edisiId: number, rows: readonly Baris[], ids: readonly number[]) => {
    const tetap = rows.filter((r) => r.terima && !ids.includes(r.id)).map((r) => r.id);
    return tx
        .update(recAcceptance)
        .set({ code: null })
        .where(
            and(
                eq(recAcceptance.editionId, edisiId),
                tetap.length ? notInArray(recAcceptance.candidateId, tetap) : undefined,
            ),
        );
};

/** The codes these CaAs may not get: of the other Asisten who stay here, and what the rest of the list has. */
const kodeOrang = (
    { rows, lain }: Awaited<ReturnType<typeof susun>>,
    ids: readonly number[],
    stays = (a: (typeof lain)[number]) => !a.pergi,
): Set<string> =>
    new Set([
        ...lain.flatMap((a) => (stays(a) ? [a.kode] : [])),
        ...rows.flatMap((r) => {
            const kode = r.punya || r.a?.code ? r.code : null;
            return kode && !ids.includes(r.id) ? [kode] : [];
        }),
    ]);

/** Which of these codes cannot be used, as a refusal; null when all can. */
function kodeSalah(items: { id: number; code: string | null }[], dipakai: ReadonlySet<string>) {
    const masalah = cekKode(items, dipakai).filter((c) => c.problem);
    return masalah.length ? new Tolak("kode_bermasalah", 409, { masalah }) : null;
}

const alasanDari = (v: unknown) => ACCEPT_REASON.find((r) => r === v) ?? null;

async function handleDecide(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const id = Number(b.id);
    const reason = alasanDari(b.reason);
    const vonis = (v: unknown): Acc["decision"] | null => (v === "terima" || v === "tolak" ? v : null);
    const [decision, dari] = [vonis(b.decision), vonis(b.dari)];
    if (!Number.isInteger(id) || !decision || !dari || (decision === "tolak" && !reason))
        return void tolak(res, "data_salah", 400);
    const r = await tulis(res, s, async ({ tx, edisiId, now }) => {
        const daftar = await susun(tx, edisiId);
        const x = daftar.rows.find((y) => y.id === id);
        if (!x) return new Tolak("tidak_ditemukan", 404);
        if (x.a?.promotedNim) return new Tolak("sudah_dijadikan");
        if (x.terima !== (dari === "terima")) return new Tolak("berubah");
        const { terkunci, diumumkan } = await muatKunciAkhir(tx, edisiId, now);
        // Their envelope says Lolos: after that only they can say no, and they may change their mind.
        // Who joined after the confirm has no envelope yet, so they still can be decided.
        if (terkunci && x.hasil && (!diumumkan || x.hasil !== "lolos" || (decision === "tolak" && reason !== "Mundur")))
            return new Tolak("terkunci");
        // Their code stays theirs while they are out, unless somebody else got it (lepasKode).
        let code = x.a?.code ?? null;
        if (decision === "terima" && !x.terima) {
            if (code && kodeOrang(daftar, [id]).has(code)) code = null;
            // After the announcement they read their code on their page, so they get one at once.
            if (!code && x.hasil) code = kodeSendiri(x.punya) ?? usulKode(x.nama, daftar.ambil);
        }
        await simpan(tx, edisiId, id, s.nim, {
            ...{ decision, code, reason: decision === "tolak" ? reason : null },
        });
        return true;
    });
    if (!r) return;
    await writeAudit(s.nim, "rec_pn_putusan", { edisi: r.edisiId, id, decision, reason });
    res.status(200).json({ ok: true });
}

async function handleCodes(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const mentah = jsonBody(req).items;
    const items = (Array.isArray(mentah) ? mentah : []).map((v) => {
        const x = (v ?? {}) as Record<string, unknown>;
        return {
            id: Number(x.id),
            code: normKode(x.code),
            dari: typeof x.dari === "string" ? x.dari : null,
        };
    });
    const ids = items.map((i) => i.id);
    if (!items.length || items.length > 300 || new Set(ids).size < ids.length)
        return void tolak(res, "data_salah", 400, { field: "items" });
    const r = await tulis(res, s, async ({ tx, edisiId }) => {
        const daftar = await susun(tx, edisiId);
        for (const i of items) {
            const x = daftar.rows.find((y) => y.id === i.id);
            if (!x) return new Tolak("tidak_ditemukan", 404);
            if (x.a?.promotedNim) return new Tolak("sudah_dijadikan");
            if (!x.terima || x.punya?.status === "aktif" || (x.a?.code ?? null) !== i.dari) return new Tolak("berubah");
        }
        const salah = kodeSalah(items, kodeOrang(daftar, ids));
        if (salah) return salah;
        await lepasKode(tx, edisiId, daftar.rows, ids);
        for (const i of items) {
            await simpan(tx, edisiId, i.id, s.nim, { code: i.code, chosenAt: null });
        }
        return true;
    });
    if (!r) return;
    await writeAudit(s.nim, "rec_pn_kode", { edisi: r.edisiId, n: items.length });
    res.status(200).json({ ok: true });
}

/** The codes a CaAs asked the committee for: they see them on their own page after the announcement, and take one. */
async function handleWanted(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const id = Number(b.id);
    const wanted = Array.isArray(b.wanted) ? [...new Set(b.wanted.map(normKode))] : null;
    if (!Number.isInteger(id) || !wanted || wanted.length > WANTED_MAX || !wanted.every((k) => KODE_RE.test(k)))
        return void tolak(res, "data_salah", 400, { field: "wanted" });
    const r = await tulis(res, s, async ({ tx, edisiId }) => {
        const x = (await susun(tx, edisiId)).rows.find((y) => y.id === id);
        if (!x) return new Tolak("tidak_ditemukan", 404);
        if (x.a?.promotedNim) return new Tolak("sudah_dijadikan");
        await simpan(tx, edisiId, id, s.nim, { wanted: wanted.join(",") || null });
        return true;
    });
    if (!r) return;
    await writeAudit(s.nim, "rec_pn_minta", { edisi: r.edisiId, id, wanted });
    res.status(200).json({ ok: true });
}

/** Locks the final envelopes for the announcement; later on, those of who joined since. Nobody becomes an Asisten here. */
async function handleConfirm(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const { dilihat } = jsonBody(req);
    if (!isObj(dilihat)) return void tolak(res, "data_salah", 400, { field: "dilihat" });
    const r = await tulis(res, s, async ({ tx, edisiId, events, now }) => {
        const daftar = await susun(tx, edisiId);
        if (!daftar.rows.length) return new Tolak("tanpa_kandidat");
        const { terkunci } = await muatKunciAkhir(tx, edisiId, now);
        const rows = terkunci ? daftar.rows.filter((x) => !x.hasil) : daftar.rows;
        if (!rows.length) return new Tolak("terkunci");
        const masuk = rows.filter((x) => x.terima);
        if (Object.keys(dilihat).length !== masuk.length || masuk.some((x) => dilihat[x.id] !== x.code))
            return new Tolak("berubah");
        const revealAt = terkunci?.revealAt ?? revealAtFor(events, "penerimaan") ?? (bebas() ? now : null);
        if (!revealAt) return new Tolak("tanpa_pengumuman");
        const ids = rows.map((x) => x.id);
        const salah = kodeSalah(masuk, kodeOrang(daftar, ids));
        if (salah) return salah;
        await lepasKode(tx, edisiId, daftar.rows, ids);
        for (const x of rows) {
            await simpan(tx, edisiId, x.id, s.nim, {
                decision: x.terima ? "terima" : "tolak",
                code: x.code,
            });
            const v = {
                proposal: x.terima ? ("lolos" as const) : ("gagal" as const),
                proposedBy: s.nim,
                locked: true,
                lockedBy: s.nim,
                lockedAt: now,
                revealAt,
            };
            await tx
                .insert(recStageResult)
                .values({ candidateId: x.id, stage: "penerimaan", ...v })
                .onConflictDoUpdate({ target: [recStageResult.candidateId, recStageResult.stage], set: v });
        }
        return {
            revealAt: revealAt.toISOString(),
            diterima: masuk.length,
            tidak: rows.length - masuk.length,
        };
    });
    if (!r) return;
    await writeAudit(s.nim, "rec_pn_konfirmasi", {
        edisi: r.edisiId,
        n: r.hasil.diterima,
        revealAt: r.hasil.revealAt,
    });
    res.status(200).json({ ok: true, ...r.hasil } satisfies PnConfirmResponse);
}

/** Exactly these, in any order. */
const same = (sent: readonly unknown[], now: readonly unknown[]) =>
    sent.length === now.length && now.every((x) => sent.includes(x));

/**
 * Makes the accounts, once everybody may know. An Asisten of before is active again, with the code shown on the list.
 * In the same step who is in their last year becomes alumni: `leave` and `stay` together are the list the page showed.
 */
async function handleActivate(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const { dilihat, leave = [], stay = [] } = jsonBody(req);
    if (!Array.isArray(dilihat)) return void tolak(res, "data_salah", 400, { field: "dilihat" });
    if (!Array.isArray(leave) || !Array.isArray(stay)) return void tolak(res, "data_salah", 400, { field: "leave" });
    const latihan = !!konteksLatihan();
    const r = await tulis(res, s, async ({ tx, edisiId, now }) => {
        if (!(await muatKunciAkhir(tx, edisiId, now)).diumumkan) return new Tolak("belum_diumumkan");
        const daftar = await susun(tx, edisiId);
        const perlu = tanpaAkun(daftar.rows);
        if (
            !same(
                dilihat,
                perlu.map((x) => x.id),
            )
        )
            return new Tolak("berubah");
        if (!perlu.length) return new Tolak("kosong");
        if (
            !same(
                [...leave, ...stay],
                daftar.leaving.map((a) => a.nim),
            )
        )
            return new Tolak("berubah");
        const salah = kodeSalah(
            perlu,
            kodeOrang(
                daftar,
                perlu.map((x) => x.id),
                (a) => !sudahPergi(a.status) && !leave.includes(a.nim),
            ),
        );
        if (salah) return salah;
        // Before the accounts: a code of theirs may go to somebody new.
        if (!latihan) for (const nim of leave) await makeAlumni(tx, nim, s.nim, edisiId);
        // Written with the accounts: pn-undo removes the ones made here, and gives an older one back what they were.
        const catat = (aksi: string, isi: object) =>
            tx.insert(audit).values({ aktorNim: s.nim, aksi, detail: JSON.stringify(isi) });
        const [created, again]: [PnAkun[], PnAkun[]] = [[], []];
        for (const x of perlu) {
            const kode = x.code!;
            (x.punya ? again : created).push({ nim: x.nim, nama: x.nama, kode });
            if (!latihan) await operKode(tx, kode, x.nim, s.nim);
            if (x.punya) {
                await catat("rec_pn_kembali", { nim: x.nim, ...x.punya });
                await tx.update(asisten).set({ status: "aktif", kode }).where(eq(asisten.nim, x.nim));
            } else if (!latihan) {
                await catat("rec_pn_asisten", { nim: x.nim, kode });
                // No division yet, and the Praktikan history stays theirs.
                await tx.insert(asisten).values({
                    nim: x.nim,
                    nama: x.nama,
                    kode,
                    divisi: null,
                    divisiId: "Inti",
                    divisiEn: "Core",
                    badges: [],
                    seelabsAkun: x.nim,
                });
            }
            await simpan(tx, edisiId, x.id, s.nim, {
                // An older Asisten's code can stand on somebody's row of this edition, and one index holds them all.
                ...(x.punya ? {} : { code: kode }),
                ...{ promotedNim: x.nim, promotedAt: now, promotedBy: s.nim },
            });
        }
        if (!latihan && leave.length) await jagaAdmin(tx);
        return { created, again, alumni: leave.length };
    });
    if (!r) return;
    await writeAudit(s.nim, "rec_pn_aktif", {
        edisi: r.edisiId,
        n: r.hasil.created.length + r.hasil.again.length,
        alumni: r.hasil.alumni,
        stay,
    });
    // Alumni by their own press: signed out with this answer, not at the guard's next look (server/zsh-jaga.ts).
    if (!latihan && leave.includes(s.nim)) res.setHeader("Set-Cookie", clearSessionCookieHeader());
    res.status(200).json({
        ok: true,
        ...r.hasil,
        ...(latihan && { latihan: true as const }),
    } satisfies PnActivateResponse);
}

/* ------------------------------------------------------- the CaAs's side */

const wantedOf = (a: Acc | null) => a?.wanted?.split(",") ?? [];

/** Until when an accepted CaAs may choose their code; null when they may not (any more). */
async function chooseUntil(db: Db, edisiId: number, now: Date): Promise<Date | null> {
    const [{ terkunci }, tutup, { proposeDays }] = await Promise.all([
        muatKunciAkhir(db, edisiId, now),
        muatTutup(db, edisiId, now),
        bacaSetting(db, "penerimaan"),
    ]);
    // Practice does not wait for a date, so there the days start now.
    const batas = batasUsul(bebas() ? now : (terkunci?.revealAt ?? null), proposeDays);
    const until = batas && tutup.closeAt && !bebas() ? new Date(Math.min(+batas, Date.parse(tutup.closeAt))) : batas;
    return until && until > now && !tutup.closed ? until : null;
}

/** What an accepted CaAs reads about their code; the caller made sure they opened the envelope that says so. */
export async function muatAkhir(db: Db, edisiId: number, id: number, now: Date): Promise<PnAkhir | null> {
    const daftar = await susun(db, edisiId);
    const x = daftar.rows.find((r) => r.id === id);
    // Somebody who said no afterwards is on the list as Tidak Jadi.
    if (!x?.terima || !x.code) return null;
    const until = x.a?.promotedNim || x.punya ? null : await chooseUntil(db, edisiId, now);
    const taken = kodeOrang(daftar, [id]);
    const graduates = new Set(daftar.lain.filter((a) => a.pergi).map((a) => a.kode));
    return {
        kode: x.code,
        chosen: !!x.a?.chosenAt,
        wanted: wantedOf(x.a).map((kode) => ({
            kode,
            state: taken.has(kode) ? "taken" : graduates.has(kode) ? "graduate" : "free",
        })),
        sampai: until?.toISOString() ?? null,
        aktif: !!x.a?.promotedNim,
    };
}

/** POST code-choose { kode }: an accepted CaAs takes a code that is free; who is first has it. */
async function handleChoose(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const kode = normKode(jsonBody(req).kode);
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const events = await muatEvents(db, edisi.id);
    const r = await db.transaction(async (trx) => {
        await antreCutting(trx, edisi.id, "penerimaan");
        const tx = trx as unknown as Db;
        const now = new Date();
        const k = await muatKandidat(tx, edisi.id, s.nim);
        const tahu = k && (await muatStanding(tx, events, k, now, true)).status === "accepted";
        const akhir = tahu ? await muatAkhir(tx, edisi.id, k.id, now) : null;
        if (!k || !akhir?.sampai) return new Tolak("usul_ditutup");
        const daftar = await susun(tx, edisi.id);
        const salah = cekKode([{ id: k.id, code: kode }], kodeOrang(daftar, [k.id]))[0].problem;
        if (salah) return new Tolak("kode_bermasalah", 409, { masalah: salah === "kosong" ? "format" : salah });
        await lepasKode(tx, edisi.id, daftar.rows, [k.id]);
        await simpan(tx, edisi.id, k.id, s.nim, { code: kode, chosenAt: now });
        return true;
    });
    if (r instanceof Tolak) return void jawabTolak(res, r);
    await writeAudit(s.nim, "rec_kode_pilih", { edisi: edisi.id, kode });
    res.status(200).json({ ok: true });
}

/* ---------------------------------------------------------------- close */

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

export const S5_GET: Record<string, H> = {
    "pn-list": handleList,
    "pn-state": handleState,
};
export const S5_POST: Record<string, H> = {
    "pn-codes": handleCodes,
    "pn-decide": handleDecide,
    "pn-wanted": handleWanted,
    "pn-confirm": handleConfirm,
    "pn-activate": handleActivate,
    "pn-close": handleClose,
};
/** With an oprec account, not an Asisten session. */
export const S5_OPREC_POST: Record<string, H> = {
    "code-choose": handleChoose,
};
