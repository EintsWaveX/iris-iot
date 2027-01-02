/**
 * GET /api/session/riwayat: every held session (running or finished) with what each Reports tab sums: pairing, attendance,
 * scores, blanks, lab feedback, delays, covers. Filters run in the browser (src/lib/reports/reports.ts), so one fetch serves
 * every tab.
 */
// ===== Imports =====

import { and, desc, eq, gte, inArray, isNull, not, sql } from "drizzle-orm";
import { getDb, type Db } from "../../../src/lib/db.js";
import { partKosong, type SesiLaporan } from "../../../src/lib/reports/reports.js";
import {
    anggota,
    jadwal,
    jawaban,
    kelompok,
    nilai,
    nilaiAbsen,
    penugasanSlot,
    percobaanMasuk,
    sesi,
    sesiAnggota,
    sesiAsisten,
    sesiKejadian,
    telemetriLog,
    umpanBalik,
} from "../../../src/lib/schema.js";
import { jumlahCelahPer } from "../module/active-code.js";
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { DATE_RE } from "../../../src/lib/guards.js";

// ===== Helpers =====

/** Members per session: the snapshot taken at start, or for older
 *  sessions without one, today's master roster. */
export async function anggotaPerSesi(db: Db, ids: number[]) {
    const snap = ids.length
        ? await db
              .select({
                  sesiId: sesiAnggota.sesiId,
                  nomor: sesiAnggota.kelompokNomor,
                  nim: sesiAnggota.nim,
              })
              .from(sesiAnggota)
              .where(inArray(sesiAnggota.sesiId, ids))
        : [];
    const per = new Map<number, { nomor: number; nim: string }[]>();
    for (const r of snap) per.set(r.sesiId, [...(per.get(r.sesiId) ?? []), r]);
    if (ids.some((id) => !per.has(id))) {
        const master = await db
            .select({ nomor: kelompok.nomor, nim: anggota.nim })
            .from(anggota)
            .innerJoin(kelompok, eq(kelompok.id, anggota.kelompokId));
        for (const id of ids) if (!per.has(id)) per.set(id, master);
    }
    return per;
}

// ===== Handlers =====

export async function handleRiwayatLaporan(req: ApiRequest, res: ApiResponse) {
    const dari = typeof req.query.dari === "string" ? req.query.dari : null;
    if (dari && !DATE_RE.test(dari)) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    // Mode TOT: practice runs are listed apart (?tot=1), never mixed in.
    const tot = req.query.tot === "1";
    const db = getDb();
    const rows = await db
        .select()
        .from(sesi)
        .where(
            and(
                inArray(sesi.status, ["berjalan", "selesai"]),
                tot ? eq(sesi.jenis, "tot") : not(eq(sesi.jenis, "tot")),
                dari ? gte(sesi.tanggal, dari) : undefined,
            ),
        )
        .orderBy(desc(sesi.tanggal), desc(sesi.mulai));
    const ids = rows.map((r) => r.id);
    if (!ids.length) {
        res.status(200).json({ ok: true, sesi: [] });
        return;
    }

    const mulaiPaling = rows.reduce<Date | null>((a, r) => {
        const m = r.mulaiPada ?? r.dibuatPada;
        return !a || m < a ? m : a;
    }, null);
    const [tugas, member, masuk, masukLama, skor, blank, delay, lab, pasangan, tutup, absen] = await Promise.all([
        db
            .select({ sesiId: sesiAsisten.sesiId, nomor: kelompok.nomor, nim: sesiAsisten.asistenNim })
            .from(sesiAsisten)
            .innerJoin(kelompok, eq(kelompok.id, sesiAsisten.kelompokId))
            .where(inArray(sesiAsisten.sesiId, ids)),
        anggotaPerSesi(db, ids),
        db
            .selectDistinct({ sesiId: percobaanMasuk.sesiId, nim: percobaanMasuk.nim })
            .from(percobaanMasuk)
            .where(
                and(
                    eq(percobaanMasuk.jenis, "praktikan"),
                    eq(percobaanMasuk.berhasil, true),
                    inArray(percobaanMasuk.sesiId, ids),
                ),
            ),
        // Logins recorded before attempts carried a session: matched
        // to a session by time.
        db
            .select({ nim: percobaanMasuk.nim, pada: percobaanMasuk.pada })
            .from(percobaanMasuk)
            .where(
                and(
                    eq(percobaanMasuk.jenis, "praktikan"),
                    eq(percobaanMasuk.berhasil, true),
                    isNull(percobaanMasuk.sesiId),
                    mulaiPaling ? gte(percobaanMasuk.pada, mulaiPaling) : undefined,
                ),
            ),
        db
            .select({
                sesiId: nilai.sesiId,
                nim: nilai.nim,
                komponen: nilai.komponen,
                skor: nilai.skor,
            })
            .from(nilai)
            .where(inArray(nilai.sesiId, ids)),
        db
            .select({
                sesiId: jawaban.sesiId,
                benar: sql<number>`count(*) filter (where ${jawaban.benar})::int`,
            })
            .from(jawaban)
            .where(inArray(jawaban.sesiId, ids))
            .groupBy(jawaban.sesiId),
        db
            .select({
                sesiId: telemetriLog.sesiId,
                jumlah: sql<number>`coalesce(sum(${telemetriLog.delayMs}), 0)::float`,
                n: sql<number>`count(${telemetriLog.delayMs})::int`,
            })
            .from(telemetriLog)
            .where(inArray(telemetriLog.sesiId, ids))
            .groupBy(telemetriLog.sesiId),
        db
            .select({
                sesiId: umpanBalik.sesiId,
                jumlah: sql<number>`sum(${umpanBalik.ratingLab})::int`,
                n: sql<number>`count(*)::int`,
            })
            .from(umpanBalik)
            .where(inArray(umpanBalik.sesiId, ids))
            .groupBy(umpanBalik.sesiId),
        db
            .select({ sesiId: sesiKejadian.sesiId, detail: sesiKejadian.detail })
            .from(sesiKejadian)
            .where(and(inArray(sesiKejadian.sesiId, ids), eq(sesiKejadian.jenis, "pasangan"))),
        db
            .select({
                tanggal: penugasanSlot.tanggal,
                nim: penugasanSlot.nim,
                slot: jadwal.slot,
                nomor: penugasanSlot.kelompokNomor,
            })
            .from(penugasanSlot)
            .innerJoin(jadwal, eq(jadwal.id, penugasanSlot.jadwalId))
            .where(
                and(
                    inArray(penugasanSlot.jenis, ["pengganti", "sukarela"]),
                    eq(penugasanSlot.status, "diterima"),
                    inArray(penugasanSlot.tanggal, [...new Set(rows.map((r) => r.tanggal))]),
                ),
            ),
        db
            .select({ sesiId: nilaiAbsen.sesiId, nim: nilaiAbsen.nim })
            .from(nilaiAbsen)
            .where(inArray(nilaiAbsen.sesiId, ids)),
    ]);

    const group = <T extends { sesiId: number | null }>(xs: T[]) => {
        const m = new Map<number, T[]>();
        for (const x of xs) if (x.sesiId != null) m.set(x.sesiId, [...(m.get(x.sesiId) ?? []), x]);
        return m;
    };
    const tugasPer = group(tugas);
    const masukPer = group(masuk);
    const skorPer = group(skor);
    const absenPer = group(absen);
    const pasanganPer = group(pasangan);
    const blankPer = new Map(blank.map((b) => [b.sesiId, b.benar]));
    const delayPer = new Map(delay.map((d) => [d.sesiId, d]));
    const labPer = new Map(lab.map((l) => [l.sesiId, l]));

    const celahPer = await jumlahCelahPer(rows.map((r) => r.modul));
    const out: SesiLaporan[] = rows.map((r) => {
        const mem = member.get(r.id) ?? [];
        const nims = new Set(mem.map((m) => m.nim));
        const hadir = new Set((masukPer.get(r.id) ?? []).map((x) => x.nim));
        const awal = r.mulaiPada ?? r.dibuatPada;
        const akhir = r.selesaiPada ?? new Date();
        for (const x of masukLama) if (x.pada >= awal && x.pada <= akhir) hadir.add(x.nim);
        const skorRows = skorPer.get(r.id) ?? [];
        const dinilai = new Set(skorRows.map((x) => x.nim));
        const nomorKelompok = new Set(mem.map((m) => m.nomor));
        const pas = (tugasPer.get(r.id) ?? [])
            .map((t) => ({ nomor: t.nomor, nim: t.nim }))
            .sort((a, b) => a.nomor - b.nomor);
        const ganti = new Set<string>();
        for (const p of pasanganPer.get(r.id) ?? []) {
            const d = p.detail as { ke?: string | null; awal?: string | null };
            if (d.ke && d.ke !== d.awal) ganti.add(d.ke);
        }
        for (const c of tutup) if (c.tanggal === r.tanggal && c.slot === r.slot) ganti.add(c.nim);
        const d = delayPer.get(r.id);
        const l = labPer.get(r.id);
        return {
            id: r.id,
            tanggal: r.tanggal,
            mulai: r.mulai,
            slot: r.slot,
            modul: r.modul,
            kelas: r.kelas,
            status: r.status as "berjalan" | "selesai",
            jenis: r.jenis,
            durasiDetik: r.durasiDetik,
            kelompokDari: r.kelompokDari,
            pasangan: pas,
            hadir: [[...hadir].filter((n) => nims.has(n)).length, nims.size],
            dinilai: [[...dinilai].filter((n) => nims.has(n)).length, nims.size],
            kosong: partKosong([...nims], skorRows, new Set((absenPer.get(r.id) ?? []).map((x) => x.nim))),
            skor: { jumlah: skorRows.reduce((a, x) => a + x.skor, 0), n: skorRows.length },
            blank: [blankPer.get(r.id) ?? 0, (celahPer.get(r.modul) ?? 0) * nomorKelompok.size],
            lab: { jumlah: l?.jumlah ?? 0, n: l?.n ?? 0 },
            delay: { jumlah: Number(d?.jumlah ?? 0), n: d?.n ?? 0 },
            ganti: [...ganti],
        };
    });
    res.status(200).json({ ok: true, sesi: out });
}
