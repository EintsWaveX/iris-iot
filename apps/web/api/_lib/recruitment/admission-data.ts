/** Penerimaan's rows: who is in the pool, whether the edition is closed, what was decided, and how a change is written. */
import { and, asc, eq, inArray, notInArray, sql } from "drizzle-orm";
import { getDb, type Db, type Tx } from "../../../src/lib/db.js";
import { type SessionPayload } from "../../../src/lib/auth.js";
import { type StatusOrang } from "../../../src/lib/rights.js";
import { sudahPergi } from "../../../src/lib/team/assistant-code.js";
import { KodeDipakai } from "../team/assistant-code.js";
import { AdminTerakhir } from "../team/team-roles.js";
import { konteksLatihan } from "./practice-context.js";
import { pastikanHasil } from "./practice-samples.js";
import { bebas } from "../../../src/lib/recruitment/free-mode.js";
import {
    asisten,
    audit,
    praktikan,
    recAccount,
    recAcceptance,
    recCandidate,
    recEdition,
    recStageResult,
} from "../../../src/lib/schema.js";
import { KODE_RE, simpanSampai, tutupOtomatis, usulKode } from "../../../src/lib/recruitment/admission/admission.js";
import type { PnRow } from "../../../src/lib/recruitment/admission/api.js";
import type { RecEvent } from "../../../src/lib/recruitment/types.js";
import type { KeepUnit } from "../../../src/lib/recruitment/settings.js";
import type { ApiResponse } from "../shared/http.js";
import { tolak } from "../shared/http.js";
import { antreCutting } from "./cutting-decide.js";
import { muatEvents, wajibEdisi } from "./data.js";
import { namaKandidat } from "./accounts.js";
import { jawabTolak, Tolak } from "./tubes-common.js";
import { muatPelaku, wajibHak } from "./rights.js";
import { bacaSetting } from "./settings.js";
import { hariIniWib } from "../../../src/lib/schedule/timetable.js";

/** Which Asisten are in their last year on campus, told from the NIM: its digits 6 and 7 are the year of entry. */

/** Telkom University exists since 2013: an earlier year is a made-up NIM, such as a practice account's. */
const FIRST_YEAR = 2013;
/** A new academic year starts in August. */
const FIRST_MONTH = 8;

export function entryYear(nim: string): number | null {
    const year = 2000 + Number(/^\d{5}(\d\d)/.exec(nim)?.[1]);
    return year >= FIRST_YEAR ? year : null;
}

/** The year on campus somebody is in at `at`, 1 for a new student. */
export function studyYear(nim: string, at: Date): number | null {
    const entry = entryYear(nim);
    if (entry === null) return null;
    const [year, month] = hariIniWib(+at).split("-").map(Number);
    return year - entry + (month >= FIRST_MONTH ? 1 : 0);
}

/** Who is still here in year `lastYear` or later; nobody when that is 0. */
export const graduates = <T extends { nim: string; status: string }>(
    people: readonly T[],
    at: Date,
    lastYear: number,
) => (lastYear ? people.filter((p) => !sudahPergi(p.status) && (studyYear(p.nim, at) ?? 0) >= lastYear) : []);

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

export type Acc = typeof recAcceptance.$inferSelect;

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
export const kodeSendiri = (o: { kode: string } | null) => (o && KODE_RE.test(o.kode) ? o.kode : null);

/** Everyone on the final list with their decision and code, and the codes other Asisten hold. */
export async function susun(db: Db, edisiId: number) {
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
export async function muatKunciAkhir(db: Db, edisiId: number, now: Date) {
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

export const tanpaAkun = (rows: readonly Baris[]) =>
    rows.filter((r) => r.terima && r.hasil === "lolos" && !r.a?.promotedNim);

export const AKSI = {
    rec_pn_konfirmasi: "kunci",
    rec_pn_aktif: "akun",
    rec_rollback_pn: "batal",
} as const;

interface Tulis {
    tx: Tx;
    edisiId: number;
    events: RecEvent[];
    now: Date;
}

/** One write of a seat that may decide, after the ones before it: what it reads is what stands. */
export async function tulis<T>(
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
            return f({ tx, edisiId: edisi.id, events, now: new Date() });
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
export const simpan = (tx: Tx, edisiId: number, id: number, nim: string, isi: Partial<Acc>) => {
    const v = { ...isi, updatedBy: nim, updatedAt: new Date() };
    return tx
        .insert(recAcceptance)
        .values({ candidateId: id, editionId: edisiId, ...v })
        .onConflictDoUpdate({ target: recAcceptance.candidateId, set: v });
};

/** Takes the codes off these CaAs and off whoever left the list, so any of them can go to somebody else (one index). */
export const lepasKode = (tx: Tx, edisiId: number, rows: readonly Baris[], ids: readonly number[]) => {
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
export const kodeOrang = (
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

/** Exactly these, in any order. */
export const same = (sent: readonly unknown[], now: readonly unknown[]) =>
    sent.length === now.length && now.every((x) => sent.includes(x));

export const wantedOf = (a: Acc | null) => a?.wanted?.split(",") ?? [];
