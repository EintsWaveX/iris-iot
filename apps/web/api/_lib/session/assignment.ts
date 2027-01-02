/**
 * Who holds each group of a session.
 *
 * GET  /api/session/assignment?sesiId=  group to Asisten for one session, plus the slot's substitutes
 * POST /api/session/assignment { sesiId, kelompokId, asistenNim|null, alasan }  assign, claim, take over or clear
 */
// ===== Imports =====

import { and, asc, eq, inArray } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import type { Kelas } from "../../../src/lib/language.js";
import { asisten, kelompok, sesi, sesiAsisten } from "../../../src/lib/schema.js";
import { dalamRentang, nomorTampil } from "../../../src/lib/session/parallel.js";
import { jadwalUntuk, muatMinggu } from "../schedule/week.js";
import { jsonBody, posInt, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { orangSesi, cekPasangan } from "./control-rights.js";
import { ALASAN_MIN, catatPasangan } from "./incident-log.js";

// ===== Constants =====

const ALASAN = new Set(["ubah", "klaim", "ambil_alih", "hapus"]);

// ===== Helpers =====

/**
 * Called right after a session is created: take its class type from the
 * schedule (unless the assistant chose one explicitly) and prefill one
 * assistant per group from the slot's default codes. Best effort: a slot
 * with no schedule row simply starts unassigned.
 */
export async function siapkanSesiDariJadwal(
    db: Db,
    created: {
        id: number;
        tanggal: string;
        slot: number | null;
        modul?: number;
        kelompokDari: number;
        jumlahKelompok: number;
    },
    kelasDiminta: Kelas | null,
): Promise<{ kelas: Kelas; ditugaskan: number }> {
    const slotRow = await jadwalUntuk(db, created.tanggal, created.slot);
    const kelas: Kelas = kelasDiminta ?? (slotRow?.kelas as Kelas | undefined) ?? "reguler";
    await db.update(sesi).set({ kelas }).where(eq(sesi.id, created.id));
    if (!slotRow) return { kelas, ditugaskan: 0 };
    // That date's seats: the pairing (the started module's own while the
    // semester pairs per module) with its izin and covers, group by group;
    // groups past the slot's count stay open.
    const paksa = created.modul ? new Map([[slotRow.id, created.modul]]) : undefined;
    const m = (await muatMinggu(db, [slotRow], created.tanggal, 0, paksa)).get(slotRow.id);
    if (!m || m.status !== "aktif") return { kelas, ditugaskan: 0 };
    const groups = await db
        .select({ id: kelompok.id, nomor: kelompok.nomor })
        .from(kelompok)
        .where(eq(kelompok.aktif, true))
        .orderBy(asc(kelompok.nomor));
    const kursi = m.kursi;
    const kode = [...new Set(kursi.map((k) => k.kode).filter((k): k is string => !!k))];
    if (kode.length === 0) return { kelas, ditugaskan: 0 };
    const kodeKeNim = new Map(
        (
            await db.select({ nim: asisten.nim, kode: asisten.kode }).from(asisten).where(inArray(asisten.kode, kode))
        ).map((r) => [r.kode.toUpperCase(), r.nim]),
    );
    const peta = petaKursi(groups, kursi, kodeKeNim, created);
    if (peta.size === 0) return { kelas, ditugaskan: 0 };
    await db
        .insert(sesiAsisten)
        .values(
            [...peta.entries()].map(([kelompokId, asistenNim]) => ({
                sesiId: created.id,
                kelompokId,
                asistenNim,
            })),
        )
        .onConflictDoNothing();
    return { kelas, ditugaskan: peta.size };
}

/**
 * Which Asisten holds which group, from the slot's seats: seat 1 is the session's own Kelompok 1, whatever
 * its stored number (several sessions may run, src/lib/session/parallel.ts); groups of other sessions get none.
 */
export function petaKursi(
    groups: { id: number; nomor: number }[],
    kursi: { kode: string | null }[],
    kodeKeNim: Map<string, string>,
    s: { kelompokDari: number; jumlahKelompok: number },
): Map<number, string> {
    const peta = new Map<number, string>();
    for (const g of groups) {
        if (!dalamRentang(g.nomor, s)) continue;
        const k = kursi[nomorTampil(g.nomor, s) - 1]?.kode;
        const nim = k ? kodeKeNim.get(k) : undefined;
        if (nim) peta.set(g.id, nim);
    }
    return peta;
}

/**
 * After a running session changes module (Ganti Modul): while the semester
 * pairs per module, each group still held by the old module's Asisten
 * moves to the new module's. A group changed by hand stays as it is.
 */
export async function pindahKursiModul(
    db: Db,
    s: {
        id: number;
        tanggal: string;
        slot: number | null;
        kelompokDari: number;
        jumlahKelompok: number;
    },
    dari: number,
    ke: number,
    aktorNim: string,
): Promise<number> {
    const slotRow = await jadwalUntuk(db, s.tanggal, s.slot);
    if (!slotRow) return 0;
    const kursiDi = async (m: number) =>
        (await muatMinggu(db, [slotRow], s.tanggal, 0, new Map([[slotRow.id, m]]))).get(slotRow.id)?.kursi ?? [];
    const [lama, baru] = await Promise.all([kursiDi(dari), kursiDi(ke)]);
    if (lama.every((k, i) => k.kode === baru[i]?.kode)) return 0;
    const [groups, orang, pegang] = await Promise.all([
        db.select({ id: kelompok.id, nomor: kelompok.nomor }).from(kelompok).where(eq(kelompok.aktif, true)),
        db.select({ nim: asisten.nim, kode: asisten.kode }).from(asisten),
        pemilikKelompok(db, s.id),
    ]);
    const nimOf = new Map(orang.map((o) => [o.kode.toUpperCase(), o.nim]));
    let pindah = 0;
    for (const g of groups) {
        // The session's own seat for this group (several sessions may run, src/lib/session/parallel.ts).
        if (!dalamRentang(g.nomor, s)) continue;
        const kursiKe = nomorTampil(g.nomor, s) - 1;
        const a = lama[kursiKe]?.kode;
        const b = baru[kursiKe]?.kode;
        const sekarang = pegang.get(g.id) ?? null;
        const nimA = a ? (nimOf.get(a) ?? null) : null;
        const nimB = b ? (nimOf.get(b) ?? null) : null;
        if (sekarang !== nimA || nimA === nimB) continue;
        if (nimB)
            await db
                .insert(sesiAsisten)
                .values({ sesiId: s.id, kelompokId: g.id, asistenNim: nimB })
                .onConflictDoUpdate({
                    target: [sesiAsisten.sesiId, sesiAsisten.kelompokId],
                    set: { asistenNim: nimB, diubahPada: new Date() },
                });
        else await db.delete(sesiAsisten).where(and(eq(sesiAsisten.sesiId, s.id), eq(sesiAsisten.kelompokId, g.id)));
        await catatPasangan(db, {
            sesiId: s.id,
            kelompokId: g.id,
            dari: nimA,
            ke: nimB,
            alasan: "ganti_modul",
            aktorNim,
        });
        pindah++;
    }
    return pindah;
}

/** Group id -> assigned assistant NIM for one session. */
export async function pemilikKelompok(db: Db, sesiId: number): Promise<Map<number, string>> {
    const rows = await db
        .select({ kelompokId: sesiAsisten.kelompokId, asistenNim: sesiAsisten.asistenNim })
        .from(sesiAsisten)
        .where(eq(sesiAsisten.sesiId, sesiId));
    return new Map(rows.map((r) => [r.kelompokId, r.asistenNim]));
}

// ===== Handlers =====

export async function handleAssignmentGet(req: ApiRequest, res: ApiResponse) {
    const sesiId = posInt(req.query.sesiId);
    if (!sesiId) return tolak(res, "format_salah");
    const db = getDb();
    const [s] = await db.select().from(sesi).where(eq(sesi.id, sesiId)).limit(1);
    if (!s) {
        res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
        return;
    }
    const rows = await db
        .select({
            kelompokId: sesiAsisten.kelompokId,
            asistenNim: sesiAsisten.asistenNim,
            kode: asisten.kode,
            nama: asisten.nama,
            diubahPada: sesiAsisten.diubahPada,
        })
        .from(sesiAsisten)
        .innerJoin(asisten, eq(asisten.nim, sesiAsisten.asistenNim))
        .where(eq(sesiAsisten.sesiId, sesiId));
    const slotRow = await jadwalUntuk(db, s.tanggal, s.slot);
    const daftarAsisten = await db
        .select({ nim: asisten.nim, kode: asisten.kode, nama: asisten.nama })
        .from(asisten)
        .orderBy(asc(asisten.kode));
    res.status(200).json({
        ok: true,
        kelas: s.kelas,
        penugasan: rows,
        jadwal: slotRow ? { asisten: slotRow.asisten, pengganti: slotRow.pengganti, kelas: slotRow.kelas } : null,
        asisten: daftarAsisten,
    });
}

export async function handleAssignmentPost(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const sesiId = posInt(body.sesiId);
    const kelompokId = posInt(body.kelompokId);
    const alasan = typeof body.alasan === "string" ? body.alasan : "ubah";
    const asistenNim =
        alasan === "klaim" || alasan === "ambil_alih"
            ? session.nim
            : typeof body.asistenNim === "string" && body.asistenNim.trim()
              ? body.asistenNim.trim()
              : null;
    if (!sesiId || !kelompokId || !ALASAN.has(alasan) || (alasan !== "hapus" && !asistenNim)) {
        return tolak(res, "format_salah");
    }
    const db = getDb();
    const [s] = await db
        .select({ id: sesi.id, tanggal: sesi.tanggal, slot: sesi.slot, jenis: sesi.jenis })
        .from(sesi)
        .where(eq(sesi.id, sesiId))
        .limit(1);
    if (!s) {
        res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
        return;
    }
    // The "pair" right. Own slot for an Asisten, any for the rest.
    // A TOT session has no slot and is everyone's practice: any Asisten may
    // take a group in it (Mode TOT).
    const slotRow = await jadwalUntuk(db, s.tanggal, s.slot);
    const hariItu = s.jenis === "tot" ? new Set<string>() : await orangSesi(db, slotRow, s.tanggal);
    const hak = await cekPasangan(db, session.nim, sesiId, (kode) => {
        const k = kode.toUpperCase();
        if (s.jenis === "tot") return true;
        return (
            !!slotRow &&
            (slotRow.asisten.some((x) => x.toUpperCase() === k) ||
                slotRow.pengganti.some((p) => p.kode.toUpperCase() === k) ||
                hariItu.has(k))
        );
    });
    if (hak !== "ok") {
        res.status(403).json({ ok: false, kode: hak, hak: "pair" });
        return;
    }
    const sebelum = (await pemilikKelompok(db, sesiId)).get(kelompokId) ?? null;
    // A claim only takes a free group; taking over an owned one is its own,
    // explicitly confirmed action so it can never happen by accident.
    if (alasan === "klaim" && sebelum && sebelum !== session.nim) {
        res.status(200).json({ ok: false, kode: "sudah_dipegang", pemilik: sebelum });
        return;
    }
    const ke = alasan === "hapus" ? null : asistenNim;
    // A group losing the assistant it had needs a reason (c-run).
    const catatan = typeof body.catatan === "string" ? body.catatan.trim().slice(0, 300) : "";
    const berubah = sebelum !== ke;
    if (berubah && sebelum && catatan.length < ALASAN_MIN) {
        res.status(200).json({ ok: false, kode: "alasan_kosong" });
        return;
    }
    if (alasan === "hapus") {
        await db.delete(sesiAsisten).where(and(eq(sesiAsisten.sesiId, sesiId), eq(sesiAsisten.kelompokId, kelompokId)));
    } else {
        const [ada] = await db.select({ nim: asisten.nim }).from(asisten).where(eq(asisten.nim, asistenNim!)).limit(1);
        if (!ada) {
            res.status(200).json({ ok: false, kode: "asisten_tidak_ada" });
            return;
        }
        if (alasan === "klaim") {
            // Two Asisten pressing Pegang at once both read the group as free;
            // only the insert decides, the other is told who won.
            const masuk = await db
                .insert(sesiAsisten)
                .values({ sesiId, kelompokId, asistenNim: session.nim })
                .onConflictDoNothing()
                .returning({ id: sesiAsisten.id });
            if (!masuk.length) {
                const kini = (await pemilikKelompok(db, sesiId)).get(kelompokId) ?? null;
                res.status(200).json(
                    kini === session.nim
                        ? { ok: true, pemilik: kini }
                        : { ok: false, kode: "sudah_dipegang", pemilik: kini },
                );
                return;
            }
        } else
            await db
                .insert(sesiAsisten)
                .values({ sesiId, kelompokId, asistenNim: asistenNim! })
                .onConflictDoUpdate({
                    target: [sesiAsisten.sesiId, sesiAsisten.kelompokId],
                    set: { asistenNim: asistenNim!, diubahPada: new Date() },
                });
    }
    if (berubah) {
        await catatPasangan(db, {
            sesiId,
            kelompokId,
            dari: sebelum,
            ke,
            alasan: catatan || null,
            aktorNim: session.nim,
        });
    }
    await writeAudit(session.nim, alasan === "ambil_alih" ? "penugasan_ambil_alih" : "penugasan_ubah", {
        sesiId,
        kelompokId,
        dari: sebelum,
        ke: asistenNim,
        ...(catatan ? { alasan: catatan } : {}),
    });
    res.status(200).json({ ok: true, pemilik: asistenNim });
}
