/**
 * Scores of a session.
 *
 * GET  nilai?sesiId=&sejak=  roster, scores and each group's owner; `sejak` (ISO) gives only the rows changed since
 * POST nilai { sesiId, nim, komponen, skor }   one field; refused unless the caller holds that group
 *            { sesiId, nims, komponen, skor }  the same field for several Praktikan at once (Sama Rata)
 *            { sesiId, nim, absen }            marks a Praktikan Tidak Hadir (every field 0) or takes the mark off
 *            { sesiId, kirim }                 sends a group's scores, or opens them again
 */
// ===== Imports =====

import { and, eq, gte, inArray, ne } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { bolehIsiNilai } from "../../../src/lib/schedule/assignment.js";
import { anggota, kelompok, nilai, nilaiAbsen, nilaiKirim, sesi, sesiAnggota } from "../../../src/lib/schema.js";
import { NILAI_KOMPONEN, type NilaiKomponen } from "../../../src/lib/scores/components.js";
import { l1Otomatis, l1Tampil, skorSah } from "../../../src/lib/scores/rubric.js";
import { JEDA_SUNTING_DETIK } from "../../../src/lib/seelabs/robot.js";
import { dalamRentang } from "../../../src/lib/session/parallel.js";
import { blankCounts, l1PerKelompok } from "../reports/automatic-l1.js";
import { akunBelumSiap, antreNilai } from "../seelabs/robot-queue.js";
import { jsonBody, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { bolehPj, kunciDariSesi, muatKonteks, pjCtx } from "../team/teaching-attendance.js";
import { tpDariPenilaian } from "../tp/tp.js";
import { pemilikKelompok } from "./assignment.js";

// ===== Constants =====

const NILAI_KOMPONEN_SET: ReadonlySet<string> = new Set(NILAI_KOMPONEN);

/** Sama Rata writes a group at once; 40 is far above any group's size. */
const NIMS_MAX = 40;

// ===== Helpers =====

/** May this Asisten move an ended session's scoring (its PJ, or the full Pair right)? */
async function bolehAlihkan(
    db: Db,
    nim: string,
    s: { id: number; tanggal: string; slot: number | null; jenis: string | null; status: string },
): Promise<boolean> {
    if (s.status !== "selesai" || s.jenis === "tot") return false;
    const orang = await muatOrang(nim);
    if (!orang) return false;
    const kunci = await kunciDariSesi(db, s);
    const c = kunci ? await muatKonteks(db, kunci) : null;
    return c ? bolehPj(orang, pjCtx(c)) : bolehPj(orang, { pj: null });
}

/**
 * A score edit in a group already sent saves to SeeLabs again,
 * a minute later so a run of edits makes one save (the waiting job is
 * replaced each time). Runs after the answer; a failure here only logs.
 */
async function simpanUlangSeelabs(db: Db, sesiId: number, nims: string[], oleh: string) {
    try {
        const terkirim = await daftarKirim(db, sesiId);
        const nomor = new Set<number>();
        for (const nim of nims) {
            const kid = await kelompokNilai(db, sesiId, nim);
            if (kid === null) continue;
            const [g] = await db.select({ nomor: kelompok.nomor }).from(kelompok).where(eq(kelompok.id, kid)).limit(1);
            if (g && terkirim[g.nomor]) nomor.add(g.nomor);
        }
        for (const n of nomor) await antreNilai(db, sesiId, n, oleh, JEDA_SUNTING_DETIK);
    } catch (err) {
        console.error("[api/session nilai] SeeLabs robot re-save failed:", err);
    }
}

/**
 * POST /api/session/nilai { sesiId, kelompokId, kirim: true }:
 * Kirim Nilai. Only the group's holder (or anyone, while nobody holds it),
 * and only when every member has all eight components (Tidak Hadir members
 * have their zeros). Sending lets the group's Praktikan see their own
 * scores and gives the holder the group's payment unit once the session has
 * ended. Sending again keeps the first time; later edits show at once.
 */
async function kirimNilai(
    _req: ApiRequest,
    res: ApiResponse,
    session: SessionPayload,
    sesiId: number,
    kelompokId: number,
) {
    if (!Number.isInteger(sesiId) || sesiId <= 0 || !Number.isInteger(kelompokId)) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const db = getDb();
    const [target] = await db.select().from(sesi).where(eq(sesi.id, sesiId)).limit(1);
    const [g] = await db.select().from(kelompok).where(eq(kelompok.id, kelompokId)).limit(1);
    if (!target || !g) {
        res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
        return;
    }
    const pemilik = await pemilikKelompok(db, sesiId);
    if (!bolehIsiNilai(pemilik, kelompokId, session.nim)) {
        res.status(200).json({ ok: false, kode: "bukan_pemilik", pemilik: pemilik.get(kelompokId) });
        return;
    }
    // The same members the score table shows for this group: the session's
    // own roster when it has one (the next slot's start replaces the live
    // roster), else the live roster.
    const snap = await db
        .select({ nim: sesiAnggota.nim, nomor: sesiAnggota.kelompokNomor })
        .from(sesiAnggota)
        .where(eq(sesiAnggota.sesiId, sesiId));
    const members = snap.length
        ? snap.filter((x) => x.nomor === g.nomor).map((x) => ({ nim: x.nim }))
        : await db.select({ nim: anggota.nim }).from(anggota).where(eq(anggota.kelompokId, kelompokId));
    if (!members.length) {
        res.status(200).json({ ok: false, kode: "nim_tidak_ada" });
        return;
    }
    const rows = await db
        .select({ nim: nilai.nim })
        .from(nilai)
        .where(
            and(
                eq(nilai.sesiId, sesiId),
                inArray(
                    nilai.nim,
                    members.map((m) => m.nim),
                ),
            ),
        );
    const per = new Map<string, number>();
    for (const r of rows) per.set(r.nim, (per.get(r.nim) ?? 0) + 1);
    // L1 without a typed value is the system's: it counts as filled and is
    // stored below, so every later reader finds it as a plain score.
    const punyaL1 = new Set(
        (
            await db
                .select({ nim: nilai.nim })
                .from(nilai)
                .where(
                    and(
                        eq(nilai.sesiId, sesiId),
                        eq(nilai.komponen, "L1"),
                        inArray(
                            nilai.nim,
                            members.map((m) => m.nim),
                        ),
                    ),
                )
        ).map((r) => r.nim),
    );
    const tanpaL1 = members.filter((m) => !punyaL1.has(m.nim));
    for (const m of tanpaL1) per.set(m.nim, (per.get(m.nim) ?? 0) + 1);
    const kurang = members.reduce((a, m) => a + Math.max(0, NILAI_KOMPONEN.length - (per.get(m.nim) ?? 0)), 0);
    if (kurang > 0) {
        res.status(200).json({ ok: false, kode: "belum_lengkap", kurang });
        return;
    }
    // The group's SeeLabs account must be connected before anything is written:
    // a send without it would only mark the scores sent and leave SeeLabs unsaved.
    const akunMasalah = await akunBelumSiap(db, sesiId, g.nomor);
    if (akunMasalah) {
        res.status(200).json({ ok: false, kode: "akun_seelabs", alasan: akunMasalah });
        return;
    }
    // A typed L1 is never touched.
    const tulisL1 = new Set(tanpaL1.map((m) => m.nim));
    if (tulisL1.size) {
        const l1 = (await l1PerKelompok(db, sesiId, target.modul)).get(g.nomor) ?? 0;
        await db
            .insert(nilai)
            .values(
                [...tulisL1].map((nim) => ({
                    sesiId,
                    nim,
                    komponen: "L1" as const,
                    skor: l1,
                    diubahOleh: "otomatis",
                })),
            )
            .onConflictDoNothing();
    }
    await db
        .insert(nilaiKirim)
        .values({ sesiId, kelompokNomor: g.nomor, dikirimOleh: session.nim })
        .onConflictDoNothing();
    await writeAudit(session.nim, "nilai_kirim", { sesiId, kelompok: g.nomor });
    // Kirim Nilai is the go-ahead for the SeeLabs robot's save.
    let seelabs: Awaited<ReturnType<typeof antreNilai>> | null = null;
    try {
        seelabs = await antreNilai(db, sesiId, g.nomor, session.nim);
    } catch (err) {
        console.error("[api/session kirim] SeeLabs robot queue failed:", err);
    }
    res.status(200).json({ ok: true, seelabs });
}

/** Which groups of a session have their scores sent, by group number. */
async function daftarKirim(db: Db, sesiId: number): Promise<Record<number, { pada: string; oleh: string }>> {
    const rows = await db.select().from(nilaiKirim).where(eq(nilaiKirim.sesiId, sesiId));
    return Object.fromEntries(
        rows.map((r) => [r.kelompokNomor, { pada: r.dikirimPada.toISOString(), oleh: r.dikirimOleh }]),
    );
}

/** The group a Praktikan is scored in for this session, or null. */
async function kelompokNilai(db: Db, sesiId: number, nim: string): Promise<number | null> {
    // The session's own roster snapshot decides the student's group,
    // so scores of a past session stay editable after the roster moved on.
    // Sessions from before the snapshot fall back to the master roster.
    const [snap] = await db
        .select({ kelompokId: kelompok.id })
        .from(sesiAnggota)
        .innerJoin(kelompok, eq(kelompok.nomor, sesiAnggota.kelompokNomor))
        .where(and(eq(sesiAnggota.sesiId, sesiId), eq(sesiAnggota.nim, nim)))
        .limit(1);
    if (snap) return snap.kelompokId;
    const [member] = await db.select().from(anggota).where(eq(anggota.nim, nim)).limit(1);
    if (!member) return null;
    return (await kelompokDariNim(db, nim)) ?? member.kelompokId;
}

async function simpanNilai(
    db: Db,
    sesiId: number,
    nims: string[],
    komponen: NilaiKomponen[],
    skor: number,
    oleh: string,
) {
    await db
        .insert(nilai)
        .values(nims.flatMap((nim) => komponen.map((k) => ({ sesiId, nim, komponen: k, skor, diubahOleh: oleh }))))
        .onConflictDoUpdate({
            target: [nilai.sesiId, nilai.nim, nilai.komponen],
            set: { skor, diubahOleh: oleh, diubahPada: new Date() },
        });
}

async function daftarAbsen(db: Db, sesiId: number): Promise<Set<string>> {
    const rows = await db.select({ nim: nilaiAbsen.nim }).from(nilaiAbsen).where(eq(nilaiAbsen.sesiId, sesiId));
    return new Set(rows.map((r) => r.nim));
}

/** The member row for a NIM (its group), used by the score ownership check. */
async function kelompokDariNim(db: Db, nim: string): Promise<number | null> {
    const [m] = await db.select({ kelompokId: anggota.kelompokId }).from(anggota).where(eq(anggota.nim, nim)).limit(1);
    return m?.kelompokId ?? null;
}

// ===== Handlers =====

/**
 * GET /api/session/nilai?sesiId= — the grading tab's data source.
 * Keyed by sesiId (an explicit, given session), not "the currently running
 * session" the way most of this file's other actions are: a session's
 * grades are entered any time after it ends, often well after a new session
 * has started, so there is no "rollover" for this endpoint to guard
 * against the way praktikan cookies need one -- the id in the query string
 * IS the whole address, nothing implicit to go stale.
 */
export async function handleNilaiGet(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const sesiId = Number(req.query.sesiId);
    if (!Number.isInteger(sesiId) || sesiId <= 0) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }

    const db = getDb();
    const [running] = await db.select().from(sesi).where(eq(sesi.id, sesiId)).limit(1);
    if (!running) {
        res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
        return;
    }

    const pemilik = Object.fromEntries(await pemilikKelompok(db, sesiId));

    // Live poll: with ?sejak=<ISO> only the fields changed since then come
    // back (plus who changed them), so several assistants polling every 5 s
    // stay cheap and the grid can flash exactly the cells another one typed.
    const sejakParam = typeof req.query.sejak === "string" ? req.query.sejak : "";
    if (sejakParam) {
        const sejak = new Date(sejakParam);
        if (Number.isNaN(sejak.getTime())) {
            res.status(200).json({ ok: false, kode: "format_salah" });
            return;
        }
        const berubah = await db
            .select({
                nim: nilai.nim,
                komponen: nilai.komponen,
                skor: nilai.skor,
                diubahOleh: nilai.diubahOleh,
                diubahPada: nilai.diubahPada,
            })
            .from(nilai)
            .where(and(eq(nilai.sesiId, sesiId), gte(nilai.diubahPada, sejak)));
        // The whole Tidak Hadir list rides along: taking a mark off deletes
        // zeros, which a "changed since" list cannot show, so a client whose
        // list differs loads everything again.
        const absen = await daftarAbsen(db, sesiId);
        const terkirim = await daftarKirim(db, sesiId);
        // Blanks change without any score changing, so the automatic L1 rides
        // along (group number -> value).
        const l1 = Object.fromEntries(await l1PerKelompok(db, sesiId, running.modul));
        res.status(200).json({
            ok: true,
            berubah,
            pemilik,
            absen: [...absen],
            terkirim,
            l1,
            server: new Date().toISOString(),
        });
        return;
    }

    // The session's own roster when it has one (Penilaian opens
    // any past session, whose groups the live roster no longer holds).
    const snap = await db
        .select({ nomor: sesiAnggota.kelompokNomor, nim: sesiAnggota.nim, nama: sesiAnggota.nama })
        .from(sesiAnggota)
        .where(eq(sesiAnggota.sesiId, sesiId));
    const semuaGrup = await db.select().from(kelompok);
    const groups = snap.length
        ? semuaGrup.filter((g) => snap.some((x) => x.nomor === g.nomor))
        : semuaGrup.filter((g) => g.aktif);
    const idOf = new Map(semuaGrup.map((g) => [g.nomor, g.id]));
    const members = snap.length
        ? snap
              .filter((x) => idOf.has(x.nomor))
              .map((x) => ({ kelompokId: idOf.get(x.nomor)!, nim: x.nim, nama: x.nama }))
        : await db.select({ kelompokId: anggota.kelompokId, nim: anggota.nim, nama: anggota.nama }).from(anggota);
    const nilaiRows = await db.select().from(nilai).where(eq(nilai.sesiId, sesiId));
    const nilaiByNim = new Map<string, Partial<Record<NilaiKomponen, number>>>();
    // L1 that Kirim Nilai stored for nobody's typing is still the system's.
    const l1Sistem = new Set<string>();
    for (const r of nilaiRows) {
        const entry = nilaiByNim.get(r.nim) ?? {};
        entry[r.komponen] = r.skor;
        nilaiByNim.set(r.nim, entry);
        if (r.komponen === "L1" && r.diubahOleh === "otomatis") l1Sistem.add(r.nim);
    }
    const absen = await daftarAbsen(db, sesiId);
    const blank = await blankCounts(db, sesiId, running.modul);
    const l1Auto = new Map([...blank.benar].map(([nomor, b]) => [nomor, l1Otomatis(b, blank.total)]));

    const daftarKelompok = groups
        .filter((g) => dalamRentang(g.nomor, running))
        .sort((a, b) => a.nomor - b.nomor)
        .map((g) => {
            const anggotaKelompok = members.filter((m) => m.kelompokId === g.id);
            return {
                id: g.id,
                nomor: g.nomor,
                nama: g.nama,
                // The group's automatic L1; a member with no stored L1 shows it.
                l1: l1Auto.get(g.nomor) ?? 0,
                // For the L1 guide ("8 dari 12 blank benar") and the XLSX
                blank: { benar: blank.benar.get(g.nomor) ?? 0, total: blank.total },
                anggota: anggotaKelompok.map((m) => {
                    const skor = nilaiByNim.get(m.nim) ?? {};
                    // L1 without a stored value is the system's (0 when Tidak Hadir).
                    const efektif = {
                        ...skor,
                        L1: l1Tampil(skor.L1, absen.has(m.nim), l1Auto.get(g.nomor) ?? 0),
                    };
                    const diisi = NILAI_KOMPONEN.filter((k) => efektif[k] != null).length;
                    return {
                        nim: m.nim,
                        nama: m.nama,
                        skor,
                        total: NILAI_KOMPONEN.reduce((acc, k) => acc + (efektif[k] ?? 0), 0),
                        lengkap: diisi === NILAI_KOMPONEN.length,
                        absen: absen.has(m.nim),
                        l1Sistem: l1Sistem.has(m.nim),
                    };
                }),
            };
        });

    res.status(200).json({
        ok: true,
        sesi: { id: running.id, modul: running.modul, tanggal: running.tanggal },
        komponen: NILAI_KOMPONEN,
        kelompok: daftarKelompok,
        pemilik,
        terkirim: await daftarKirim(db, sesiId),
        // The PJ of an ended session may hand a group's scoring to
        // another Asisten (Alihkan Penilaian), also with the full Pair right.
        bolehAlih: await bolehAlihkan(db, session.nim, running),
        // Whose TP comes from TP grading (read only here).
        tpDari: await tpDariPenilaian(db, sesiId),
        server: new Date().toISOString(),
    });
}

/** POST /api/session/nilai { sesiId, nim, komponen, skor } — one
 *  field, one save: the grading tab autosaves on blur rather than batching a
 *  whole row, the same granularity BlankEditor's draft save already uses for
 *  code blanks, for the same reason (a lost connection mid-entry should
 *  cost at most one field, not a whole student's row).
 *
 *  `nims` instead of `nim` writes the same field for several Praktikan (Sama
 *  Rata), refused whole if any of them is not the caller's to score.
 *  `absen` instead of komponen and skor marks one Praktikan Tidak Hadir:
 *  every field but TP becomes 0, still editable (TP stays as it is, or 0 when
 *  there is none). Taking the mark off removes the fields that are still 0,
 *  except TP, so the row is empty again, not graded. */
export async function handleNilaiPost(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const sesiId = Number(body.sesiId);
    if (body.kirim === true) return kirimNilai(req, res, session, sesiId, Number(body.kelompokId));
    const nims = Array.isArray(body.nims)
        ? body.nims.map((x) => (typeof x === "string" ? x.trim() : ""))
        : [typeof body.nim === "string" ? body.nim.trim() : ""];
    const absen = typeof body.absen === "boolean" ? body.absen : null;
    // Clearing L1 takes the typed value away; the system's value shows again.
    const hapus = body.hapus === true;
    const komponen = typeof body.komponen === "string" ? body.komponen : "";
    // An empty field is no score, never 0 (Number("") and Number(null) are 0).
    const skor =
        typeof body.skor === "number"
            ? body.skor
            : typeof body.skor === "string" && body.skor.trim() !== ""
              ? Number(body.skor)
              : NaN;

    if (
        !Number.isInteger(sesiId) ||
        sesiId <= 0 ||
        nims.length === 0 ||
        nims.length > NIMS_MAX ||
        nims.some((n) => !n) ||
        (absen === null
            ? !NILAI_KOMPONEN_SET.has(komponen) || (hapus ? komponen !== "L1" : !skorSah(komponen, skor))
            : nims.length !== 1)
    ) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }

    const db = getDb();
    const [target] = await db.select().from(sesi).where(eq(sesi.id, sesiId)).limit(1);
    if (!target) {
        res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
        return;
    }
    // One assistant per group. Only the group's holder may write its
    // scores; an unassigned group stays open to anyone.
    const pemilik = await pemilikKelompok(db, sesiId);
    const kelompokDari = new Map<string, number>();
    for (const nim of new Set(nims)) {
        const kelompokId = await kelompokNilai(db, sesiId, nim);
        if (kelompokId === null) {
            res.status(200).json({ ok: false, kode: "nim_tidak_ada" });
            return;
        }
        if (!bolehIsiNilai(pemilik, kelompokId, session.nim)) {
            res.status(200).json({ ok: false, kode: "bukan_pemilik", pemilik: pemilik.get(kelompokId) });
            return;
        }
        kelompokDari.set(nim, kelompokId);
    }
    // A TP graded per question in Penilaian is the Per Modul seat's alone, so
    // the table can't write over it (the cell is read only there too).
    if (absen === null && komponen === "TP") {
        const dariTp = new Set(await tpDariPenilaian(db, sesiId));
        if (nims.some((n) => dariTp.has(n))) {
            res.status(200).json({ ok: false, kode: "tp_dari_penilaian" });
            return;
        }
    }
    /** After Kirim Nilai the Praktikan and the reports read the stored L1, so
     *  in a sent group these get the system's value stored again, not none.
     *  Gives back the ones whose group is not sent. */
    const l1SistemTerkirim = async (daftar: string[]): Promise<string[]> => {
        const terkirim = await daftarKirim(db, sesiId);
        const nomorDari = new Map(
            (await db.select({ id: kelompok.id, nomor: kelompok.nomor }).from(kelompok)).map((g) => [g.id, g.nomor]),
        );
        const nomorNim = (n: string) => nomorDari.get(kelompokDari.get(n) ?? -1) ?? -1;
        const sudah = daftar.filter((n) => terkirim[nomorNim(n)]);
        if (sudah.length) {
            const l1Auto = await l1PerKelompok(db, sesiId, target.modul);
            for (const nim of sudah) {
                await simpanNilai(db, sesiId, [nim], ["L1"], l1Auto.get(nomorNim(nim)) ?? 0, "otomatis");
            }
        }
        return daftar.filter((n) => !terkirim[nomorNim(n)]);
    };

    if (absen !== null) {
        const nim = nims[0];
        if (absen) {
            await db.insert(nilaiAbsen).values({ sesiId, nim, ditandaiOleh: session.nim }).onConflictDoNothing();
            // TP is homework handed in before the session, so Tidak Hadir keeps it:
            // only a member with no TP row gets a 0 there.
            await simpanNilai(
                db,
                sesiId,
                [nim],
                NILAI_KOMPONEN.filter((k) => k !== "TP"),
                0,
                session.nim,
            );
            await db
                .insert(nilai)
                .values({ sesiId, nim, komponen: "TP", skor: 0, diubahOleh: session.nim })
                .onConflictDoNothing();
        } else {
            await db.delete(nilaiAbsen).where(and(eq(nilaiAbsen.sesiId, sesiId), eq(nilaiAbsen.nim, nim)));
            await db
                .delete(nilai)
                .where(and(eq(nilai.sesiId, sesiId), eq(nilai.nim, nim), eq(nilai.skor, 0), ne(nilai.komponen, "TP")));
            // An L1 typed while the member was marked stays; only a missing one
            // gets the system's value back.
            const l1Ada = await db
                .select({ id: nilai.id })
                .from(nilai)
                .where(and(eq(nilai.sesiId, sesiId), eq(nilai.nim, nim), eq(nilai.komponen, "L1")))
                .limit(1);
            if (!l1Ada.length) await l1SistemTerkirim([nim]);
        }
        await writeAudit(session.nim, "nilai_absen", { sesiId, nim, absen });
        res.status(200).json({ ok: true });
        await simpanUlangSeelabs(db, sesiId, [nim], session.nim);
        return;
    }

    // Sama Rata skips Tidak Hadir members on the server too: a screen that
    // had not yet seen the mark still sent them.
    const tidakHadir = Array.isArray(body.nims) ? await daftarAbsen(db, sesiId) : new Set<string>();
    const unik = [...new Set(nims)].filter((n) => !tidakHadir.has(n));
    if (hapus) {
        // A Tidak Hadir member's L1 is their 0, not an override: it stays.
        const absenSemua = await daftarAbsen(db, sesiId);
        const lepas = unik.filter((n) => !absenSemua.has(n));
        const hapusan = await l1SistemTerkirim(lepas);
        if (hapusan.length) {
            await db
                .delete(nilai)
                .where(and(eq(nilai.sesiId, sesiId), inArray(nilai.nim, hapusan), eq(nilai.komponen, "L1")));
        }
        for (const nim of lepas) await writeAudit(session.nim, "nilai_set", { sesiId, nim, komponen, skor: null });
        res.status(200).json({ ok: true });
        await simpanUlangSeelabs(db, sesiId, lepas, session.nim);
        return;
    }
    if (unik.length) {
        await simpanNilai(db, sesiId, unik, [komponen as NilaiKomponen], skor, session.nim);
    }
    // One line per Praktikan, so the session's score history reads the same
    // whichever way the field was entered.
    for (const nim of unik) {
        await writeAudit(session.nim, "nilai_set", { sesiId, nim, komponen, skor });
    }
    res.status(200).json({ ok: true });
    await simpanUlangSeelabs(db, sesiId, unik, session.nim);
}
