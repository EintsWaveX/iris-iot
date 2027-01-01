/**
 * CaAs accounts (DECISIONS 30): a CaAs signs in with their NIM and the Kode CaAs
 * the Panitia gave them, apart from the practicum. The practicum's __Host-iris_session
 * never counts as a candidate, and this cookie never counts anywhere else:
 *
 *   __Host-iris_oprec   a signed cookie like __Host-iris_session, but signed in its own
 *                HMAC domain ("oprec\n" + body), so neither can be passed off
 *                as the other. It carries the account's `versi`, read back on
 *                every request: a new code bumps it and every device is out.
 *                It names its edition too: the practice edition's codes are
 *                anyone's to make, and an old edition's are over.
 *
 * The code is on rec_candidate (one per edition); rec_account keeps the name and
 * `versi`. sesiOprec() answers in the SessionPayload shape the candidate handlers
 * already read (role "praktikan", nim, nama), so they did not change.
 *
 * POST /api/recruitment/account-signin   { nim, kode }
 * POST /api/recruitment/account-signout
 * GET  /api/recruitment/account          { account: { nim, nama, kode } | null }
 * Panitia with the approve right:
 * POST /api/recruitment/account-reset    { nim }   a new code; every device signs out
 * POST /api/recruitment/account-unlock   { nim }   lifts the lock of too many wrong codes
 * POST /api/recruitment/account-codes    {}        a code for every CaAs without one
 */
import { createHmac, randomInt } from "node:crypto";
import { and, asc, desc, eq, gte, isNotNull, isNull, max, or, sql } from "drizzle-orm";
import type { ApiRequest, ApiResponse } from "./http.js";
import { alamatJaringan, clientIp, jsonBody, parseCookies, tolak } from "./http.js";
import { getDb } from "../../src/lib/db.js";
import { safeEqual, writeAudit, type SessionPayload, getSessionSecret } from "../../src/lib/auth.js";
import { percobaanMasuk, praktikan, recAccount, recCandidate } from "../../src/lib/schema.js";
import { cekNimOprec } from "../../src/lib/recruitment/akun.js";
import {
    GAGAL_SEHARI,
    JENDELA_ALAMAT_MENIT,
    NIM_PER_ALAMAT,
    kodeBaru,
    kunciCaas,
    rapikanKode,
    type KodeCaas,
} from "../../src/lib/recruitment/kode-caas.js";
import type { OprecAccount } from "../../src/lib/recruitment/types.js";
import { muatEdisiHidup, muatKandidat, wajibEdisi, type Db } from "./recruitment-data.js";
import { muatPelaku, wajibHak } from "./recruitment-rights.js";
import { bacaSetting } from "./recruitment-settings.js";
import { konteksLatihan } from "./recruitment-latihan-ctx.js";

export const OPREC_COOKIE = "__Host-iris_oprec";
/** A week: candidates come back over days, and a new code can still end it. */
const OPREC_TTL_SEC = 7 * 24 * 3600;

/**
 * A candidate's name: their oprec account's, else the practicum roster's (a
 * candidate who applied before accounts existed). The query joins both:
 * `.leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))` and the same
 * for `praktikan`.
 */
export const namaKandidat = sql<string | null>`coalesce(${recAccount.nama}, ${praktikan.nama})`;

interface TokenOprec {
    nim: string;
    nama: string;
    v: number;
    /** The edition whose code it was signed in with */
    ed: number;
    exp: number;
}

const tanda = (body: string) => createHmac("sha256", getSessionSecret()).update(`oprec\n${body}`).digest("base64url");

export function buatTokenOprec(p: Omit<TokenOprec, "exp">, ttl = OPREC_TTL_SEC): string {
    const full: TokenOprec = { ...p, exp: Math.floor(Date.now() / 1000) + ttl };
    const body = Buffer.from(JSON.stringify(full)).toString("base64url");
    return `${body}.${tanda(body)}`;
}

/** The token's claims if it is ours, intact and not expired; null otherwise. Never throws. */
export function bacaTokenOprec(value: string | undefined | null): TokenOprec | null {
    if (!value) return null;
    const [body, sig] = value.split(".");
    if (!body || !sig || !safeEqual(tanda(body), sig)) return null;
    try {
        const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TokenOprec;
        if (typeof p.exp !== "number" || p.exp < Date.now() / 1000) return null;
        if (typeof p.nim !== "string" || typeof p.v !== "number" || typeof p.ed !== "number") return null;
        return p;
    } catch {
        return null;
    }
}

function cookieOprec(value: string, maxAge = OPREC_TTL_SEC): string {
    return `${OPREC_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
const HAPUS_COOKIE = `${OPREC_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

/**
 * The candidate behind this request, from __Host-iris_oprec only, checked against
 * rec_account (still there, same versi) and the edition that runs. Shaped like a
 * Praktikan session so the candidate handlers read s.nim as before.
 */
export async function sesiOprec(req: ApiRequest, db: Db = getDb()): Promise<SessionPayload | null> {
    // Mode Latihan, As CaAs: the practicing Asisten is their own sample CaAs (no account, no cookie).
    const latihan = konteksLatihan();
    if (latihan?.mode === "caas")
        return {
            role: "praktikan",
            nim: latihan.nim,
            nama: latihan.nama,
            exp: Math.floor(Date.now() / 1000) + 3600,
        };
    const t = bacaTokenOprec(parseCookies(req)[OPREC_COOKIE]);
    if (!t) return null;
    if ((await muatEdisiHidup(db))?.id !== t.ed) return null;
    const [a] = await db
        .select({ nama: recAccount.nama, versi: recAccount.versi })
        .from(recAccount)
        .where(eq(recAccount.nim, t.nim))
        .limit(1);
    if (!a || a.versi !== t.v) return null;
    return { role: "praktikan", nim: t.nim, nama: a.nama, exp: t.exp };
}

/** sesiOprec, or a 401 `belum_masuk_oprec` written here. */
export async function wajibOprec(req: ApiRequest, res: ApiResponse): Promise<SessionPayload | null> {
    const s = await sesiOprec(req);
    if (!s) tolak(res, "belum_masuk_oprec", 401);
    return s;
}

/** Holds everyone else who wants the same thing until this transaction ends. */
export const antre = (tx: Pick<Db, "execute">, apa: string) =>
    tx.execute(sql`select pg_advisory_xact_lock(hashtext(${apa}))`);

type Kunci = { kode: "terlalu_sering"; detik: number; jaringan?: true } | { kode: "terkunci_panitia" } | null;

/** May this NIM be tried from this address now? The caller holds the queue for both. */
async function kunciMasuk(tx: Pick<Db, "select">, edisiId: number, nim: string, ip: string): Promise<Kunci> {
    const now = Date.now();
    const p = percobaanMasuk;
    const sejakSehari = new Date(now - 24 * 3600_000);
    const baris = await tx
        .select({ pada: p.pada, ip: p.ip, berhasil: p.berhasil, jenis: p.jenis })
        .from(p)
        .where(
            and(
                eq(p.nim, nim),
                gte(p.pada, sejakSehari),
                // "buka" with no session is the Panitia's Buka Kunci; the practicum's own always names one.
                or(eq(p.jenis, "oprec"), and(eq(p.jenis, "buka"), isNull(p.sesiId))),
            ),
        )
        .orderBy(desc(p.pada), desc(p.id));
    const dibuka = baris.findIndex((r) => r.jenis === "buka");
    const sejak = dibuka < 0 ? baris : baris.slice(0, dibuka);
    if (sejak.filter((r) => !r.berhasil).length >= GAGAL_SEHARI) return { kode: "terkunci_panitia" };
    const sini = sejak.filter((r) => r.ip === ip);
    const masuk = sini.findIndex((r) => r.berhasil);
    const { detik } = kunciCaas(
        (masuk < 0 ? sini : sini.slice(0, masuk)).map((r) => r.pada),
        now,
    );
    if (detik) return { kode: "terlalu_sering", detik };
    // One address going through many CaAs is trying a code on everybody. A campus shares one address, but
    // whoever mistypes there signs in right after, so only a CaAs still without a success counts; a NIM
    // nobody added cannot be guessed, so it counts for nothing. Buka Kunci lets its CaAs through here too.
    const jendela = now - JENDELA_ALAMAT_MENIT * 60_000;
    if (dibuka >= 0 && baris[dibuka].pada.getTime() >= jendela) return null;
    const gagal = await tx
        .select({ nim: p.nim, akhir: max(p.pada) })
        .from(p)
        .innerJoin(recCandidate, and(eq(recCandidate.nim, p.nim), eq(recCandidate.editionId, edisiId)))
        .where(and(eq(p.jenis, "oprec"), eq(p.ip, ip), gte(p.pada, new Date(jendela))))
        .groupBy(p.nim)
        .having(sql`not bool_or(${p.berhasil})`)
        .orderBy(desc(max(p.pada)));
    if (gagal.length < NIM_PER_ALAMAT || gagal.some((g) => g.nim === nim)) return null;
    // Free again once fewer than the limit are left in the window.
    const batas = gagal[NIM_PER_ALAMAT - 1].akhir!.getTime();
    return { kode: "terlalu_sering", detik: Math.ceil((batas - jendela) / 1000), jaringan: true };
}

async function akunDari(db: Db, s: SessionPayload | null): Promise<OprecAccount | null> {
    if (!s) return null;
    const edisi = await muatEdisiHidup(db);
    const k = edisi && (await muatKandidat(db, edisi.id, s.nim));
    return { nim: s.nim, nama: s.nama, kode: k ? k.kode : null };
}

export async function handleAkun(req: ApiRequest, res: ApiResponse) {
    const db = getDb();
    res.status(200).json({ ok: true, account: await akunDari(db, await sesiOprec(req, db)) });
}

export async function handleMasukAkun(req: ApiRequest, res: ApiResponse) {
    const b = jsonBody(req);
    const nim = typeof b.nim === "string" ? b.nim.trim() : b.nim;
    if (!cekNimOprec(nim)) return tolak(res, "data_salah", 400, { field: "nim" });
    const kode = rapikanKode(b.kode);
    if (!kode) return tolak(res, "data_salah", 400, { field: "kode" });
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return;
    const ip = alamatJaringan(clientIp(req));
    // One at a time per address and per NIM: a hundred guesses sent at once would each count zero wrong ones before it.
    const hasil = await db.transaction(async (tx): Promise<Kunci | (OprecAccount & { v: number })> => {
        await antre(tx, `caas-ip:${ip}`);
        await antre(tx, `caas-nim:${nim}`);
        const kunci = await kunciMasuk(tx, edisi.id, nim, ip);
        if (kunci) return kunci;
        const [k] = await tx
            .select({ kode: recCandidate.kode, nama: namaKandidat })
            .from(recCandidate)
            .leftJoin(recAccount, eq(recAccount.nim, recCandidate.nim))
            .leftJoin(praktikan, eq(praktikan.nim, recCandidate.nim))
            .where(and(eq(recCandidate.editionId, edisi.id), eq(recCandidate.nim, nim)))
            .limit(1)
            // Ganti Kode at the same moment waits for this one, or this one reads the new code.
            .for("share", { of: recCandidate });
        const cocok = !!k?.kode && safeEqual(k.kode, kode);
        // Our clock, not the database's now(): that is when this transaction began to wait.
        const pada = new Date();
        await tx.insert(percobaanMasuk).values({ nim, ip, jenis: "oprec", berhasil: cocok, pada });
        if (!cocok) return null;
        const [a] = await tx
            .insert(recAccount)
            .values({ nim, nama: k.nama ?? nim, lastSigninAt: new Date() })
            .onConflictDoUpdate({ target: recAccount.nim, set: { lastSigninAt: new Date() } })
            .returning({ nama: recAccount.nama, versi: recAccount.versi });
        return { nim, nama: a.nama, kode, v: a.versi };
    });
    // No code, a wrong one and a NIM nobody added all answer the same.
    if (!hasil) return tolak(res, "salah", 401);
    if (!("nim" in hasil)) {
        const { kode: sebab, ...lagi } = hasil;
        return tolak(res, sebab, 429, lagi);
    }
    const { v, ...account } = hasil;
    res.setHeader("Set-Cookie", cookieOprec(buatTokenOprec({ nim, nama: account.nama, v, ed: edisi.id })));
    res.status(200).json({ ok: true, account });
}

export function handleKeluarAkun(_req: ApiRequest, res: ApiResponse) {
    res.setHeader("Set-Cookie", HAPUS_COOKIE);
    res.status(200).json({ ok: true });
}

/* -------------------------------------------------------------- Panitia */

/**
 * Hands out codes inside `tx`: a function that gives a free one for a jurusan, or
 * null. Whoever else is giving codes in this edition waits, so two CaAs never get
 * the same one. Call it first: everyone locks in the order codes, candidate, account.
 */
export async function pembagiKode(
    tx: Pick<Db, "select" | "execute">,
    edisiId: number,
    set: KodeCaas,
): Promise<(prodi: string | undefined) => string | null> {
    await antre(tx, `caas-kode:${edisiId}`);
    const rows = await tx
        .select({ kode: recCandidate.kode })
        .from(recCandidate)
        .where(and(eq(recCandidate.editionId, edisiId), isNotNull(recCandidate.kode)));
    const terpakai = new Set(rows.map((r) => r.kode!));
    return (prodi) => {
        const k = kodeBaru(set, prodi, terpakai, (n) => randomInt(n));
        if (k) terpakai.add(k);
        return k;
    };
}

/** The edition and the approve right, or the refusal written here. */
async function wajibAkun(res: ApiResponse, db: Db, s: SessionPayload) {
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return null;
    return wajibHak(res, await muatPelaku(db, edisi.id, s.nim), "approve") ? edisi : null;
}

/** The candidate a request names by NIM, or the refusal written here. */
async function wajibKandidat(req: ApiRequest, res: ApiResponse, db: Db, s: SessionPayload) {
    const edisi = await wajibAkun(res, db, s);
    if (!edisi) return null;
    const nim = jsonBody(req).nim;
    if (!cekNimOprec(nim)) return void tolak(res, "data_salah", 400, { field: "nim" });
    const k = await muatKandidat(db, edisi.id, nim);
    return k ?? void tolak(res, "tidak_ditemukan", 404);
}

const bukaKunci = (db: Pick<Db, "insert">, nim: string) =>
    db.insert(percobaanMasuk).values({
        nim,
        ip: "",
        jenis: "buka",
        berhasil: true,
        pada: new Date(),
    });

/** Ganti Kode: a code that got out, or a CaAs who lost theirs. The old one stops working on every device. */
export async function handleGantiKode(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const k = await wajibKandidat(req, res, db, s);
    if (!k) return;
    const set = await bacaSetting(db, "kodeCaas");
    const kode = await db.transaction(async (tx) => {
        const baru = (await pembagiKode(tx, k.editionId, set))(k.biodata.prodi);
        if (!baru) return null;
        await tx.update(recCandidate).set({ kode: baru }).where(eq(recCandidate.id, k.id));
        await tx
            .update(recAccount)
            .set({ versi: sql`${recAccount.versi} + 1` })
            .where(eq(recAccount.nim, k.nim));
        await bukaKunci(tx, k.nim);
        return baru;
    });
    if (!kode)
        return tolak(res, "kode_habis", 409, {
            prodi: set.jurusan.some((j) => j.prodi === k.biodata.prodi),
        });
    // Never the code itself.
    await writeAudit(s.nim, "rec_kode_ganti", { nim: k.nim });
    res.status(200).json({ ok: true, kode });
}

export async function handleBukaKunciAkun(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const k = await wajibKandidat(req, res, db, s);
    if (!k) return;
    await bukaKunci(db, k.nim);
    await writeAudit(s.nim, "rec_kode_buka", { nim: k.nim });
    res.status(200).json({ ok: true });
}

/** Buat Kode: for every CaAs without one (added before codes existed, or before their jurusan had a letter). */
export async function handleBuatKode(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const edisi = await wajibAkun(res, db, s);
    if (!edisi) return;
    const set = await bacaSetting(db, "kodeCaas");
    const tanpa: { id: number; nim: string }[] = [];
    let dibuat = 0;
    await db.transaction(async (tx) => {
        const beri = await pembagiKode(tx, edisi.id, set);
        const rows = await tx
            .select({ id: recCandidate.id, nim: recCandidate.nim, biodata: recCandidate.biodata })
            .from(recCandidate)
            .where(and(eq(recCandidate.editionId, edisi.id), isNull(recCandidate.kode)))
            .orderBy(asc(recCandidate.nim));
        for (const r of rows) {
            const kode = beri(r.biodata.prodi);
            if (!kode) tanpa.push({ id: r.id, nim: r.nim });
            else {
                await tx.update(recCandidate).set({ kode }).where(eq(recCandidate.id, r.id));
                dibuat++;
            }
        }
    });
    if (dibuat) await writeAudit(s.nim, "rec_kode_buat", { dibuat, tanpa: tanpa.length });
    res.status(200).json({ ok: true, dibuat, tanpa });
}
