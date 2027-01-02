/**
 * The practicums a Praktikan attended.
 *
 * GET /api/session/mine      every one, with its scores once it ended and whether they gave feedback
 * GET /api/session/results   own scores for one session, once it ended
 */
// ===== Imports =====

import { and, asc, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { hariIniWib } from "../../../src/lib/schedule/timetable.js";
import {
    asisten,
    jawaban,
    jurnalTangkapan,
    kelompok,
    nilai,
    nilaiKirim,
    percobaanMasuk,
    sesi,
    sesiAnggota,
    sesiAsisten,
    telemetriLog,
    umpanBalik,
} from "../../../src/lib/schema.js";
import { NILAI_KOMPONEN } from "../../../src/lib/scores/components.js";
import { jumlahCelahModul, kodeModul } from "../module/active-code.js";
import { bacaJumlah } from "../schedule/module-pairing.js";
import { posInt, type ApiRequest, type ApiResponse } from "../shared/http.js";

// ===== Helpers =====

/** Sessions this student attended (signed in to while it ran), newest
 *  first. The same attendance rule as module/access.ts's modulDiikuti. */
export async function sesiDiikuti(nim: string) {
    return getDb()
        .selectDistinct({
            id: sesi.id,
            modul: sesi.modul,
            tanggal: sesi.tanggal,
            slot: sesi.slot,
            status: sesi.status,
            kelas: sesi.kelas,
        })
        .from(percobaanMasuk)
        .innerJoin(sesi, eq(sesi.id, percobaanMasuk.sesiId))
        .where(
            and(
                eq(percobaanMasuk.nim, nim),
                eq(percobaanMasuk.jenis, "praktikan"),
                eq(percobaanMasuk.berhasil, true),
                inArray(sesi.status, ["berjalan", "selesai"]),
            ),
        )
        .orderBy(desc(sesi.tanggal), desc(sesi.id));
}

/** The session a student's request is about: an explicit sesiId they
 *  attended, else the one their cookie belongs to, else their latest. */
export async function sesiPraktikan(session: SessionPayload, diminta?: unknown) {
    const id = diminta === undefined || diminta === null || diminta === "" ? null : posInt(diminta);
    if (id === null && session.sesiId) {
        const [s] = await getDb().select().from(sesi).where(eq(sesi.id, session.sesiId)).limit(1);
        if (s) return s;
    }
    const ikut = await sesiDiikuti(session.nim);
    const pilih = id === null ? ikut[0] : ikut.find((x) => x.id === id);
    if (!pilih) return null;
    const [s] = await getDb().select().from(sesi).where(eq(sesi.id, pilih.id)).limit(1);
    return s ?? null;
}

// ===== Handlers =====

/** GET /api/session/mine — praktikan: every practicum they attended, with
 *  their scores once it ended and whether they gave feedback. Feedback
 *  stays open for any ended practicum, at any later time. */
export async function handleMine(_req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const ikut = await sesiDiikuti(session.nim);
    const ids = ikut.map((x) => x.id);
    const db = getDb();
    const [fb, skor, kirim, grup] = ids.length
        ? await Promise.all([
              db
                  .select({ sesiId: umpanBalik.sesiId })
                  .from(umpanBalik)
                  .where(and(eq(umpanBalik.nim, session.nim), inArray(umpanBalik.sesiId, ids))),
              db
                  .select({ sesiId: nilai.sesiId, komponen: nilai.komponen, skor: nilai.skor })
                  .from(nilai)
                  .where(and(eq(nilai.nim, session.nim), inArray(nilai.sesiId, ids))),
              db
                  .select({ sesiId: nilaiKirim.sesiId, nomor: nilaiKirim.kelompokNomor })
                  .from(nilaiKirim)
                  .where(inArray(nilaiKirim.sesiId, ids)),
              db
                  .select({ sesiId: sesiAnggota.sesiId, nomor: sesiAnggota.kelompokNomor })
                  .from(sesiAnggota)
                  .where(and(eq(sesiAnggota.nim, session.nim), inArray(sesiAnggota.sesiId, ids))),
          ])
        : [[], [], [], []];
    const sudah = new Set(fb.map((r) => r.sesiId));
    // Their group in each session (the roster snapshot, else today's group),
    // and whether its Asisten sent the scores (Kirim Nilai).
    const grupDi = new Map(grup.map((r) => [r.sesiId, r.nomor]));
    const terkirim = (sesiId: number) => {
        const nomor = grupDi.get(sesiId) ?? session.kelompokNomor ?? null;
        return kirim.some((k) => k.sesiId === sesiId && (nomor === null || k.nomor === nomor));
    };
    const praktikum = ikut.map((x) => {
        const kirimDi = terkirim(x.id);
        const mine = kirimDi ? skor.filter((r) => r.sesiId === x.id) : [];
        const isi = mine.map((r) => r.skor);
        return {
            sesiId: x.id,
            modul: x.modul,
            tanggal: x.tanggal,
            slot: x.slot,
            status: x.status,
            kelas: x.kelas,
            sudahUmpanBalik: sudah.has(x.id),
            terkirim: kirimDi,
            // Only their own row, never a groupmate's.
            skor: kirimDi ? Object.fromEntries(mine.map((r) => [r.komponen, r.skor])) : null,
            rataRata: isi.length ? Math.round(isi.reduce((a, b) => a + b, 0) / isi.length) : null,
        };
    });
    const jumlahModul = await bacaJumlah(db, semesterDariTanggal(hariIniWib()));
    res.status(200).json({ ok: true, jumlahModul, praktikum });
}

export async function handleResults(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const s = await sesiPraktikan(session, req.query.sesiId);
    if (!s) {
        res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
        return;
    }
    const db = getDb();
    const [fb] = await db
        .select({ id: umpanBalik.id })
        .from(umpanBalik)
        .where(and(eq(umpanBalik.sesiId, s.id), eq(umpanBalik.nim, session.nim)))
        .limit(1);
    // The student's group in THIS session comes from the
    // session's roster snapshot; the cookie's group is the fallback.
    const [snap] = await db
        .select({ nomor: sesiAnggota.kelompokNomor })
        .from(sesiAnggota)
        .where(and(eq(sesiAnggota.sesiId, s.id), eq(sesiAnggota.nim, session.nim)))
        .limit(1);
    let kelompokId = session.sesiId === s.id ? (session.kelompokId ?? null) : null;
    let kelompokNomor = session.sesiId === s.id ? (session.kelompokNomor ?? null) : null;
    if (snap) {
        const [k] = await db.select({ id: kelompok.id }).from(kelompok).where(eq(kelompok.nomor, snap.nomor)).limit(1);
        kelompokId = k?.id ?? kelompokId;
        kelompokNomor = snap.nomor;
    }
    let pemilik: { kode: string; nama: string } | null = null;
    if (kelompokId) {
        const [p] = await db
            .select({ kode: asisten.kode, nama: asisten.nama })
            .from(sesiAsisten)
            .innerJoin(asisten, eq(asisten.nim, sesiAsisten.asistenNim))
            .where(and(eq(sesiAsisten.sesiId, s.id), eq(sesiAsisten.kelompokId, kelompokId)))
            .limit(1);
        pemilik = p?.kode ? { kode: p.kode, nama: p.nama } : null;
    }
    // Groupmates' names only (never a NIM), the blanks, and the timeline.
    const [teman, isian, masuk, tangkap, tunda, dataPertama] = await Promise.all([
        kelompokNomor
            ? db
                  .select({ nama: sesiAnggota.nama })
                  .from(sesiAnggota)
                  .where(and(eq(sesiAnggota.sesiId, s.id), eq(sesiAnggota.kelompokNomor, kelompokNomor)))
                  .orderBy(asc(sesiAnggota.nama))
            : Promise.resolve([] as { nama: string }[]),
        kelompokId
            ? db
                  .select({
                      benar: jawaban.benar,
                      percobaan: jawaban.percobaan,
                      pada: jawaban.diubahPada,
                  })
                  .from(jawaban)
                  .where(and(eq(jawaban.sesiId, s.id), eq(jawaban.kelompokId, kelompokId)))
            : Promise.resolve([] as { benar: boolean; percobaan: number; pada: Date }[]),
        db
            .select({ pada: percobaanMasuk.pada })
            .from(percobaanMasuk)
            .where(
                and(
                    eq(percobaanMasuk.sesiId, s.id),
                    eq(percobaanMasuk.nim, session.nim),
                    eq(percobaanMasuk.jenis, "praktikan"),
                    eq(percobaanMasuk.berhasil, true),
                ),
            )
            .orderBy(asc(percobaanMasuk.pada))
            .limit(1),
        kelompokId
            ? db
                  .select({ pada: jurnalTangkapan.dibuatPada, jenis: jurnalTangkapan.jenis })
                  .from(jurnalTangkapan)
                  .where(and(eq(jurnalTangkapan.sesiId, s.id), eq(jurnalTangkapan.kelompokId, kelompokId)))
                  .orderBy(asc(jurnalTangkapan.id))
            : Promise.resolve([] as { pada: Date; jenis: string }[]),
        kelompokNomor
            ? db
                  .select({ rata: sql<number | null>`round(avg(${telemetriLog.delayMs}))::int` })
                  .from(telemetriLog)
                  .where(
                      and(
                          eq(telemetriLog.sesiId, s.id),
                          eq(telemetriLog.kelompokNomor, kelompokNomor),
                          isNotNull(telemetriLog.delayMs),
                      ),
                  )
            : Promise.resolve([] as { rata: number | null }[]),
        // The session log: the group's first reading.
        kelompokNomor
            ? db
                  .select({ pada: sql<Date | null>`min(${telemetriLog.dicatatPada})` })
                  .from(telemetriLog)
                  .where(and(eq(telemetriLog.sesiId, s.id), eq(telemetriLog.kelompokNomor, kelompokNomor)))
            : Promise.resolve([] as { pada: Date | null }[]),
    ]);
    const benar = isian.filter((x) => x.benar);
    const total = jumlahCelahModul(await kodeModul(s.modul));
    const linimasa: { pada: string; jenis: string; n?: number; dari?: number; teks?: string }[] = [];
    const iso = (d: Date | string) => new Date(d).toISOString();
    if (s.mulaiPada) linimasa.push({ pada: iso(s.mulaiPada), jenis: "mulai" });
    if (masuk[0]) linimasa.push({ pada: masuk[0].pada.toISOString(), jenis: "masuk" });
    // Every right blank in the order it came: "1 of 5", "2 of 5", ...
    [...benar]
        .sort((a, b) => a.pada.getTime() - b.pada.getTime())
        .forEach((b, i) => linimasa.push({ pada: b.pada.toISOString(), jenis: "blank", n: i + 1, dari: total }));
    for (const x of isian)
        if (!x.benar && x.percobaan > 0) linimasa.push({ pada: x.pada.toISOString(), jenis: "salah" });
    if (dataPertama[0]?.pada) linimasa.push({ pada: iso(dataPertama[0].pada), jenis: "data" });
    if (s.pengumuman && s.pengumumanPada)
        linimasa.push({ pada: iso(s.pengumumanPada), jenis: "info", teks: s.pengumuman });
    for (const t of tangkap)
        linimasa.push({ pada: t.pada.toISOString(), jenis: t.jenis === "jarak" ? "jarak" : "tangkap" });
    if (s.selesaiPada) linimasa.push({ pada: s.selesaiPada.toISOString(), jenis: "selesai" });
    linimasa.sort((a, b) => a.pada.localeCompare(b.pada));
    // Who the student can credit: the session's assigned assistants and anyone
    // who graded in it; when neither exists yet, every assistant with a code.
    const [ditugaskan, penilai] = await Promise.all([
        db.select({ nim: sesiAsisten.asistenNim }).from(sesiAsisten).where(eq(sesiAsisten.sesiId, s.id)),
        db.selectDistinct({ nim: nilai.diubahOleh }).from(nilai).where(eq(nilai.sesiId, s.id)),
    ]);
    const terlibat = [...new Set([...ditugaskan, ...penilai].map((r) => r.nim).filter((n): n is string => !!n))];
    const kodeRows = await db
        .select({ kode: asisten.kode, nama: asisten.nama })
        .from(asisten)
        .where(terlibat.length ? inArray(asisten.nim, terlibat) : undefined);
    const namaKode = new Map<string, string>();
    for (const r of kodeRows) if (r.kode) namaKode.set(r.kode.toUpperCase(), r.nama);
    const pilihanAsisten = [...namaKode.keys()].sort();
    // The feedback picker shows "Full Name (CODE)".
    const pilihanOrang = pilihanAsisten.map((kode) => ({ kode, nama: namaKode.get(kode) ?? kode }));
    const base = {
        ok: true,
        sesi: {
            id: s.id,
            modul: s.modul,
            status: s.status,
            kelas: s.kelas,
            tanggal: s.tanggal,
            selesaiPada: s.selesaiPada,
            kelompokDari: s.kelompokDari,
        },
        asisten: pemilik,
        pilihanAsisten,
        pilihanOrang,
        sudahUmpanBalik: Boolean(fb),
        kelompok: kelompokNomor ? { nomor: kelompokNomor, anggota: teman.map((x) => x.nama) } : null,
        blank: { benar: benar.length, total },
        tangkapan: tangkap.filter((x) => x.jenis === "paket").length,
        delayRata: tunda[0]?.rata ?? null,
        linimasa,
    };
    // Scores show once the group's Asisten sent them (Kirim Nilai),
    // while the session runs or after; only the caller's own.
    const [kirim] = kelompokNomor
        ? await db
              .select({ id: nilaiKirim.id })
              .from(nilaiKirim)
              .where(and(eq(nilaiKirim.sesiId, s.id), eq(nilaiKirim.kelompokNomor, kelompokNomor)))
              .limit(1)
        : [];
    if (!kirim) {
        res.status(200).json({ ...base, terkirim: false, skor: null });
        return;
    }
    const rows = await db
        .select({ komponen: nilai.komponen, skor: nilai.skor })
        .from(nilai)
        .where(and(eq(nilai.sesiId, s.id), eq(nilai.nim, session.nim)));
    const skor: Partial<Record<(typeof NILAI_KOMPONEN)[number], number>> = {};
    for (const r of rows) skor[r.komponen] = r.skor;
    const isi = NILAI_KOMPONEN.filter((k) => skor[k] != null);
    const rata = isi.length ? Math.round(isi.reduce((a, k) => a + (skor[k] ?? 0), 0) / isi.length) : null;
    res.status(200).json({
        ...base,
        terkirim: true,
        skor,
        rataRata: rata,
        lengkap: isi.length === NILAI_KOMPONEN.length,
    });
}
