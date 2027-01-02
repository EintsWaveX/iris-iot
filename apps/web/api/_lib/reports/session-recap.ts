/**
 * One session's page in Reports.
 *
 * GET  /api/session/rekap?sesiId=  the session, each group's holder, SeeLabs account and status, attendance, blanks and
 *      delays, the written note, the score change log (the audit right only), and the feedback (Lab for everyone, "your
 *      rating" only for a holder). Other people's Rp cuts go only to ADS and Admins.
 * POST /api/session/rekap { sesiId, teks, dasar }  saves the written note (one per session, shared, the last writer shown).
 *      dasar is the `pada` the writer last saw, null for "no note yet"; when a newer text is there the answer is
 *      "sudah_diubah" with that text.
 */
// ===== Imports =====

import { and, asc, desc, eq, gte, like, sql } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { boleh, lihatRpSemua } from "../../../src/lib/rights.js";
import {
    audit,
    jawaban,
    kelompok,
    laporan,
    nilaiAbsen,
    percobaanMasuk,
    sesi,
    sesiAsisten,
    telemetriLog,
    umpanBalik,
} from "../../../src/lib/schema.js";
import { ringkas } from "../../../src/lib/session/feedback.js";
import { saringRp } from "../../../src/lib/team/teaching-attendance.js";
import { jumlahCelahModul, kodeModul } from "../module/active-code.js";
import { muatSeelabs } from "../seelabs/export.js";
import { jsonBody, posInt, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { muatHadirSesi, muatInputNilai } from "./attendance-report.js";
import { anggotaPerSesi } from "./session-history.js";

// ===== Constants =====

const CATATAN_SESI_MAKS = 20_000;

/** The lock a first save of a session's note takes, so two at once make one row, not two. */
const KUNCI_CATATAN = 7_311_011;

// ===== Helpers =====

/** The session's written note: a sent `laporan` row marked in konteks (the oldest, where v1 made two). */
async function catatanSesi(db: Pick<Db, "select">, sesiId: number) {
    const [row] = await db
        .select()
        .from(laporan)
        .where(sql`${laporan.konteks}->>'catatanSesi' = ${String(sesiId)}`)
        .orderBy(asc(laporan.id))
        .limit(1);
    return row ?? null;
}

/** The note as the page shows it: its text, the last writer and when. */
function bacaCatatan(row: typeof laporan.$inferSelect) {
    const v = (row.blok as { v?: unknown }[] | null)?.[0]?.v;
    return {
        teks: typeof v === "string" ? v : "",
        oleh: row.penulisNim,
        pada: row.diubahPada.toISOString(),
    };
}

// ===== Handlers =====

export async function handleRekapGet(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const sesiId = posInt(req.query.sesiId);
    if (!sesiId) {
        res.status(400).json({ ok: false, kode: "format_salah" });
        return;
    }
    const db = getDb();
    const [s] = await db.select().from(sesi).where(eq(sesi.id, sesiId)).limit(1);
    if (!s) {
        res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
        return;
    }
    const [seelabs, member, tugas, masuk, blanks, delays, catatan, nilaiLog, lab, saya, orang, absen] =
        await Promise.all([
            muatSeelabs(db, sesiId),
            anggotaPerSesi(db, [sesiId]).then((m) => m.get(sesiId) ?? []),
            db
                .select({ nomor: kelompok.nomor, nama: kelompok.nama, nim: sesiAsisten.asistenNim })
                .from(sesiAsisten)
                .innerJoin(kelompok, eq(kelompok.id, sesiAsisten.kelompokId))
                .where(eq(sesiAsisten.sesiId, sesiId)),
            db
                .selectDistinct({ nim: percobaanMasuk.nim })
                .from(percobaanMasuk)
                .where(
                    and(
                        eq(percobaanMasuk.sesiId, sesiId),
                        eq(percobaanMasuk.jenis, "praktikan"),
                        eq(percobaanMasuk.berhasil, true),
                    ),
                ),
            db
                .select({
                    nomor: kelompok.nomor,
                    benar: sql<number>`count(*) filter (where ${jawaban.benar})::int`,
                })
                .from(jawaban)
                .innerJoin(kelompok, eq(kelompok.id, jawaban.kelompokId))
                .where(eq(jawaban.sesiId, sesiId))
                .groupBy(kelompok.nomor),
            db
                .select({ nomor: telemetriLog.kelompokNomor, delayMs: telemetriLog.delayMs })
                .from(telemetriLog)
                .where(and(eq(telemetriLog.sesiId, sesiId), sql`${telemetriLog.delayMs} is not null`)),
            catatanSesi(db, sesiId),
            db
                .select({ pada: audit.pada, aktorNim: audit.aktorNim, detail: audit.detail })
                .from(audit)
                .where(and(eq(audit.aksi, "nilai_set"), like(audit.detail, `{"sesiId":${sesiId},%`)))
                .orderBy(desc(audit.pada))
                .limit(200),
            db
                .select({
                    rating: umpanBalik.ratingLab,
                    komentar: umpanBalik.komentarLab,
                    chips: umpanBalik.chipsLab,
                    pada: umpanBalik.dibuatPada,
                })
                .from(umpanBalik)
                .where(eq(umpanBalik.sesiId, sesiId)),
            db
                .select({
                    rating: umpanBalik.ratingAsisten,
                    komentar: umpanBalik.komentarAsisten,
                    chips: umpanBalik.chipsAsisten,
                    pada: umpanBalik.dibuatPada,
                })
                .from(umpanBalik)
                .where(and(eq(umpanBalik.sesiId, sesiId), eq(umpanBalik.asistenNim, session.nim))),
            muatOrang(session.nim),
            db.select({ nim: nilaiAbsen.nim }).from(nilaiAbsen).where(eq(nilaiAbsen.sesiId, sesiId)),
        ]);

    const hadir = new Set(masuk.map((m) => m.nim));
    const perBlank = jumlahCelahModul(await kodeModul(s.modul));
    const nomor = [...new Set([...member.map((m) => m.nomor), ...tugas.map((t) => t.nomor)])].sort((a, b) => a - b);
    const median = (xs: number[]) => {
        if (!xs.length) return null;
        const a = [...xs].sort((x, y) => x - y);
        const m = Math.floor(a.length / 2);
        return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2);
    };
    const kelompokOut = nomor.map((n) => {
        const mem = member.filter((m) => m.nomor === n);
        const sl = seelabs?.kelompok.find((k) => k.nomor === n);
        const ds = delays.filter((d) => d.nomor === n).map((d) => d.delayMs as number);
        return {
            nomor: n,
            nama: tugas.find((t) => t.nomor === n)?.nama ?? null,
            pemegang: tugas.find((t) => t.nomor === n)?.nim ?? null,
            akunSeelabs: sl?.akun ?? null,
            statusSeelabs: sl?.status ?? null,
            hadir: [mem.filter((m) => hadir.has(m.nim)).length, mem.length],
            blank: [blanks.find((b) => b.nomor === n)?.benar ?? 0, perBlank],
            delay: { median: median(ds), n: ds.length },
            // Students and their scores, from the session's own roster.
            anggota: (sl?.baris ?? []).map((b) => ({ nim: b.nim, nama: b.nama, skor: b.skor })),
        };
    });
    const held = tugas.some((t) => t.nim === session.nim);
    // Teaching attendance and each group's score input. A failure
    // here leaves the rest of the report readable.
    const sekarang = new Date();
    let hadirAsisten: Awaited<ReturnType<typeof muatHadirSesi>> = null;
    let inputNilai: Awaited<ReturnType<typeof muatInputNilai>> = null;
    try {
        hadirAsisten = await muatHadirSesi(db, s, sekarang);
        inputNilai = await muatInputNilai(db, s, nomor, new Map(tugas.map((t) => [t.nomor, t.nim])), sekarang);
    } catch (err) {
        console.error("[api/session] attendance block failed:", err);
    }
    const log = nilaiLog.map((r) => {
        let d: { nim?: string; komponen?: string } = {};
        try {
            d = JSON.parse(r.detail ?? "{}");
        } catch {
            // a malformed audit line still counts as one change
        }
        return {
            pada: r.pada.toISOString(),
            oleh: r.aktorNim,
            nim: d.nim ?? null,
            komponen: d.komponen ?? null,
        };
    });
    res.status(200).json({
        ok: true,
        sesi: {
            id: s.id,
            tanggal: s.tanggal,
            mulai: s.mulai,
            slot: s.slot,
            modul: s.modul,
            kelas: s.kelas,
            status: s.status,
            jenis: s.jenis,
            durasiDetik: s.durasiDetik,
            // Its groups are shown from 1 (src/lib/session/group-number.ts).
            kelompokDari: s.kelompokDari,
            mulaiPada: s.mulaiPada?.toISOString() ?? null,
        },
        hadir: [member.filter((m) => hadir.has(m.nim)).length, member.length],
        kelompok: kelompokOut,
        // Tidak Hadir students: a score they lack is not missing (partKosong).
        absen: absen.map((x) => x.nim),
        hadirAsisten: hadirAsisten && {
            ...hadirAsisten,
            baris: saringRp(hadirAsisten.baris, session.nim, lihatRpSemua(orang)),
        },
        inputNilai,
        catatan: catatan && bacaCatatan(catatan),
        ...(orang && boleh(orang, "audit") ? { nilaiLog: log } : {}),
        lab: ringkas(lab),
        saya: held ? ringkas(saya) : null,
        pegang: tugas.filter((t) => t.nim === session.nim).map((t) => t.nomor),
    });
}

export async function handleRekapPost(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const sesiId = posInt(body.sesiId);
    const teks = typeof body.teks === "string" ? body.teks : "";
    if (!sesiId || teks.length > CATATAN_SESI_MAKS) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const db = getDb();
    const [s] = await db
        .select({ id: sesi.id, tanggal: sesi.tanggal, modul: sesi.modul })
        .from(sesi)
        .where(eq(sesi.id, sesiId))
        .limit(1);
    if (!s) {
        res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
        return;
    }
    const blok = [{ id: "catatan", k: "p", v: teks }];
    const now = new Date();
    const lebihBaru = await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(${KUNCI_CATATAN}, ${sesiId})`);
        const ada = await catatanSesi(tx, sesiId);
        const pada = ada?.diubahPada.toISOString() ?? null;
        // No `dasar` at all: a tab opened before this rule, saved as it always was.
        if (body.dasar !== undefined && ada && pada !== body.dasar) return ada;
        if (ada) {
            await tx
                .update(laporan)
                .set({ blok, penulisNim: session.nim, diubahPada: now })
                .where(eq(laporan.id, ada.id));
        } else {
            await tx.insert(laporan).values({
                judul: `sesi-${sesiId}`,
                jenis: "sesi",
                status: "terkirim",
                blok,
                konteks: { catatanSesi: sesiId, sesiId },
                penulisNim: session.nim,
                dikirimPada: now,
                diubahPada: now,
            });
        }
        return null;
    });
    if (lebihBaru) {
        res.status(200).json({ ok: false, kode: "sudah_diubah", catatan: bacaCatatan(lebihBaru) });
        return;
    }
    // One audit line per writer per session per hour, not per keystroke save.
    const [baru] = await db
        .select({ id: audit.id })
        .from(audit)
        .where(
            and(
                eq(audit.aksi, "catatan_sesi"),
                eq(audit.aktorNim, session.nim),
                gte(audit.pada, new Date(now.getTime() - 3600_000)),
                eq(audit.detail, JSON.stringify({ sesiId })),
            ),
        )
        .limit(1);
    if (!baru) await writeAudit(session.nim, "catatan_sesi", { sesiId });
    res.status(200).json({ ok: true, pada: now.toISOString(), oleh: session.nim });
}
