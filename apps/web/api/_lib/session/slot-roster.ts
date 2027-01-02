/**
 * A slot's roster: who sits in which group. Rosters belong to the slot and are reused every week; a Praktikan sits in one
 * slot per semester. Editing one takes the Jadwal right or being on that slot; a Praktikum Susulan draft's takes the full
 * "pair" right, like starting one.
 *
 * GET  rosterslot?hari=&slot=   a weekly slot's roster: its group count and size, each group's running flag and SeeLabs KLP,
 *                               and who sits where
 * GET  rosterslot?sesiId=       a Praktikum Susulan draft's roster
 * POST rosterslot { hari, slot | sesiId, jumlahKelompok, anggotaPerKelompok, kelompok: [{ nomor, aktif, klp }],
 *                   anggota: [{ nim, nomor }] }   replaces that roster
 */
// ===== Imports =====

import { and, asc, desc, eq, inArray, ne, or, sql } from "drizzle-orm";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db, type Tx } from "../../../src/lib/db.js";
import { boleh, bolehPenuh } from "../../../src/lib/rights.js";
import { KELOMPOK_MAKS } from "../../../src/lib/schedule/timetable.js";
import { orangTanggal } from "../../../src/lib/schedule/week.js";
import {
    asisten,
    audit,
    jadwal,
    praktikan,
    rosterKelompok,
    rosterSlot,
    rosterSusulan,
    sesi,
} from "../../../src/lib/schema.js";
import { lockSlot, muatMinggu } from "../schedule/week.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatOrang, type OrangHak } from "../shared/rights.js";
import { semesterIni } from "./preparation.js";

// ===== Types =====

interface Isian {
    jumlahKelompok: number;
    anggotaPerKelompok: number;
    kelompok: { nomor: number; aktif: boolean; klp: string | null }[];
    anggota: { nim: string; nomor: number }[];
}

// ===== Helpers =====

async function slotRow(hari: number, slot: number) {
    const [row] = await getDb()
        .select()
        .from(jadwal)
        .where(and(eq(jadwal.semester, semesterIni()), eq(jadwal.hari, hari), eq(jadwal.slot, slot)))
        .limit(1);
    return row ?? null;
}

/** The slot's own Asisten, its listed substitutes, and anyone covering or
 *  helping on its next date. */
async function diSlot(o: OrangHak, row: typeof jadwal.$inferSelect): Promise<boolean> {
    const k = o.kode.toUpperCase();
    if (row.asisten.some((x) => x.toUpperCase() === k) || row.pengganti.some((p) => p.kode.toUpperCase() === k))
        return true;
    const m = (await muatMinggu(getDb(), [row])).get(row.id);
    return !!m && orangTanggal(m.kursi, m.tugas).has(k);
}

async function draftRow(id: number) {
    const [row] = await getDb().select().from(sesi).where(eq(sesi.id, id)).limit(1);
    return row && row.status === "terjadwal" && row.jenis === "susulan" ? row : null;
}

/**
 * A roster's version: its newest audit row ("roster_slot" for a slot,
 * "roster_susulan" for a makeup draft). The editor sends back the one it loaded; a newer one means someone saved after it
 * opened, and the save stops with `versi_berubah` (the 409 view).
 */
async function versiRoster(db: Db | Tx, dari: { hari: number; slot: number } | { sesiId: number }) {
    const [v] = await db
        .select({ pada: audit.pada, nim: audit.aktorNim, nama: asisten.nama, kode: asisten.kode })
        .from(audit)
        .leftJoin(asisten, eq(asisten.nim, audit.aktorNim))
        .where(
            and(
                eq(audit.aksi, "sesiId" in dari ? "roster_susulan" : "roster_slot"),
                ...Object.entries(dari).map(([k, v]) => sql`(${audit.detail})::jsonb->>${k}::text = ${String(v)}`),
            ),
        )
        .orderBy(desc(audit.pada), desc(audit.id))
        .limit(1);
    return v ? { pada: v.pada.toISOString(), nim: v.nim, nama: v.nama, kode: v.kode } : null;
}

function bacaIsian(body: Record<string, unknown>): Isian | null {
    const jumlah = Number(body.jumlahKelompok);
    const per = Number(body.anggotaPerKelompok);
    if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > KELOMPOK_MAKS) return null;
    if (!Number.isInteger(per) || per < 1 || per > 8) return null;
    if (!Array.isArray(body.anggota) || !Array.isArray(body.kelompok ?? [])) return null;
    const anggota: Isian["anggota"] = [];
    const seen = new Set<string>();
    for (const a of body.anggota as unknown[]) {
        const x = a as { nim?: unknown; nomor?: unknown };
        const nim = typeof x.nim === "string" ? x.nim : "";
        const nomor = Number(x.nomor);
        if (!/^\d{5,15}$/.test(nim) || seen.has(nim)) return null;
        if (!Number.isInteger(nomor) || nomor < 1 || nomor > jumlah) return null;
        seen.add(nim);
        anggota.push({ nim, nomor });
    }
    const kelompok: Isian["kelompok"] = [];
    for (const k of (body.kelompok ?? []) as unknown[]) {
        const x = k as { nomor?: unknown; aktif?: unknown; klp?: unknown };
        const nomor = Number(x.nomor);
        if (!Number.isInteger(nomor) || nomor < 1 || nomor > jumlah) return null;
        const klp = typeof x.klp === "string" ? x.klp.trim().slice(0, 20) : "";
        kelompok.push({ nomor, aktif: x.aktif !== false, klp: klp || null });
    }
    return { jumlahKelompok: jumlah, anggotaPerKelompok: per, kelompok, anggota };
}

// ===== Handlers =====

export async function handleRosterSlotGet(req: ApiRequest, res: ApiResponse) {
    const db = getDb();
    const q = req.query;
    if (q.sesiId != null) {
        const d = await draftRow(Number(q.sesiId));
        if (!d) return tolak(res, "draf_tidak_ada");
        const [anggota, versi] = await Promise.all([
            db
                .select({
                    nim: rosterSusulan.nim,
                    nama: rosterSusulan.nama,
                    nomor: rosterSusulan.kelompokNomor,
                    urutan: rosterSusulan.urutan,
                })
                .from(rosterSusulan)
                .where(eq(rosterSusulan.sesiId, d.id))
                .orderBy(asc(rosterSusulan.kelompokNomor), asc(rosterSusulan.urutan)),
            versiRoster(db, { sesiId: d.id }),
        ]);
        return res.status(200).json({
            ok: true,
            versi,
            jumlahKelompok: d.jumlahKelompok,
            anggotaPerKelompok: 4,
            kelompok: [],
            anggota,
        });
    }
    const hari = Number(q.hari);
    const slot = Number(q.slot);
    if (!Number.isInteger(hari) || hari < 1 || hari > 6 || ![1, 2, 3, 4].includes(slot)) {
        return tolak(res, "format_salah");
    }
    const row = await slotRow(hari, slot);
    if (!row) return tolak(res, "slot_tidak_ada");
    const semester = semesterIni();
    const [kelompok, anggota, versi] = await Promise.all([
        db
            .select({
                nomor: rosterKelompok.nomor,
                aktif: rosterKelompok.aktif,
                klp: rosterKelompok.klpSeelabs,
            })
            .from(rosterKelompok)
            .where(
                and(
                    eq(rosterKelompok.semester, semester),
                    eq(rosterKelompok.hari, hari),
                    eq(rosterKelompok.slot, slot),
                ),
            ),
        db
            .select({
                nim: rosterSlot.nim,
                nama: praktikan.nama,
                nomor: rosterSlot.kelompokNomor,
                urutan: rosterSlot.urutan,
            })
            .from(rosterSlot)
            .innerJoin(praktikan, eq(praktikan.nim, rosterSlot.nim))
            .where(and(eq(rosterSlot.semester, semester), eq(rosterSlot.hari, hari), eq(rosterSlot.slot, slot)))
            .orderBy(asc(rosterSlot.kelompokNomor), asc(rosterSlot.urutan)),
        versiRoster(db, { hari, slot }),
    ]);
    res.status(200).json({
        ok: true,
        versi,
        kelas: row.kelas,
        jumlahKelompok: row.jumlahKelompok,
        anggotaPerKelompok: row.anggotaPerKelompok,
        kelompok,
        anggota,
    });
}

export async function handleRosterSlotPost(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const isian = bacaIsian(body);
    if (!isian) return tolak(res, "format_salah");
    const orang = await muatOrang(session.nim);
    if (!orang) return tolak(res, "tanpa_hak");
    const db = getDb();
    const semester = semesterIni();
    // `versi` is what the editor loaded (null for a roster never saved);
    // `paksa` is "Simpan Versiku" after comparing.
    const dimuat = typeof body.versi === "string" || body.versi === null ? body.versi : undefined;
    const basi = async (tx: Tx, dari: Parameters<typeof versiRoster>[1]) => {
        if (dimuat === undefined || body.paksa === true) return null;
        const kini = await versiRoster(tx, dari);
        return (kini?.pada ?? null) === dimuat ? null : { ok: false as const, kode: "versi_berubah", versi: kini };
    };

    // A susulan draft: its own one-off roster.
    if (body.sesiId != null) {
        const d = await draftRow(Number(body.sesiId));
        if (!d) return tolak(res, "draf_tidak_ada");
        if (!bolehPenuh(orang, "pair")) {
            return res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "pair" });
        }
        const nims = isian.anggota.map((a) => a.nim);
        const nama = new Map(
            nims.length
                ? (
                      await db
                          .select({ nim: praktikan.nim, nama: praktikan.nama })
                          .from(praktikan)
                          .where(inArray(praktikan.nim, nims))
                  ).map((p) => [p.nim, p.nama])
                : [],
        );
        if (isian.anggota.some((a) => !nama.has(a.nim))) return tolak(res, "praktikan_tidak_ada");
        const hasil = await db.transaction(async (tx) => {
            // The lock makes two saves at the same moment take turns, so the second one sees the first.
            const [s] = await tx.select({ status: sesi.status }).from(sesi).where(eq(sesi.id, d.id)).for("update");
            if (s?.status !== "terjadwal") return { ok: false as const, kode: "draf_tidak_ada" }; // started while this waited
            const lama = await basi(tx, { sesiId: d.id });
            if (lama) return lama;
            await tx.delete(rosterSusulan).where(eq(rosterSusulan.sesiId, d.id));
            if (isian.anggota.length) {
                await tx.insert(rosterSusulan).values(
                    isian.anggota.map((a, i) => ({
                        sesiId: d.id,
                        kelompokNomor: a.nomor,
                        nim: a.nim,
                        nama: nama.get(a.nim)!,
                        urutan: i,
                    })),
                );
            }
            await tx.update(sesi).set({ jumlahKelompok: isian.jumlahKelompok }).where(eq(sesi.id, d.id));
            const [a] = await tx
                .insert(audit)
                .values({
                    aktorNim: session.nim,
                    aksi: "roster_susulan",
                    detail: JSON.stringify({
                        sesiId: d.id,
                        jumlahKelompok: isian.jumlahKelompok,
                        praktikan: isian.anggota.length,
                        ...(body.paksa === true ? { paksa: true } : {}),
                    }),
                })
                .returning({ pada: audit.pada });
            return { ok: true as const, versi: a.pada.toISOString() };
        });
        return res.status(200).json(hasil);
    }

    const hari = Number(body.hari);
    const slot = Number(body.slot);
    if (!Number.isInteger(hari) || hari < 1 || hari > 6 || ![1, 2, 3, 4].includes(slot)) {
        return tolak(res, "format_salah");
    }
    const row = await slotRow(hari, slot);
    if (!row) return tolak(res, "slot_tidak_ada");
    if (!boleh(orang, "jadwal") && !(await diSlot(orang, row))) {
        return res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "jadwal" });
    }

    const nims = isian.anggota.map((a) => a.nim);
    const hasil = await db.transaction(async (tx) => {
        await lockSlot(tx, row.id);
        const lama = await basi(tx, { hari, slot });
        if (lama) return lama;
        if (nims.length) {
            // Everyone must be on the semester's list, and in no other slot.
            const ada = await tx.select({ nim: praktikan.nim }).from(praktikan).where(inArray(praktikan.nim, nims));
            if (ada.length !== nims.length) return { ok: false as const, kode: "praktikan_tidak_ada" };
            const bentrok = await tx
                .select({ nim: rosterSlot.nim, hari: rosterSlot.hari, slot: rosterSlot.slot })
                .from(rosterSlot)
                .where(
                    and(
                        eq(rosterSlot.semester, semester),
                        inArray(rosterSlot.nim, nims),
                        or(ne(rosterSlot.hari, hari), ne(rosterSlot.slot, slot)),
                    ),
                );
            if (bentrok.length) return { ok: false as const, kode: "di_slot_lain", bentrok };
        }
        const where = and(eq(rosterSlot.semester, semester), eq(rosterSlot.hari, hari), eq(rosterSlot.slot, slot));
        await tx.delete(rosterSlot).where(where);
        if (isian.anggota.length) {
            const urut = new Map<number, number>();
            await tx.insert(rosterSlot).values(
                isian.anggota.map((a) => {
                    const u = urut.get(a.nomor) ?? 0;
                    urut.set(a.nomor, u + 1);
                    return { semester, hari, slot, kelompokNomor: a.nomor, nim: a.nim, urutan: u };
                }),
            );
        }
        await tx
            .delete(rosterKelompok)
            .where(
                and(
                    eq(rosterKelompok.semester, semester),
                    eq(rosterKelompok.hari, hari),
                    eq(rosterKelompok.slot, slot),
                ),
            );
        if (isian.kelompok.length) {
            await tx.insert(rosterKelompok).values(
                isian.kelompok.map((k) => ({
                    semester,
                    hari,
                    slot,
                    nomor: k.nomor,
                    aktif: k.aktif,
                    klpSeelabs: k.klp,
                })),
            );
        }
        await tx
            .update(jadwal)
            .set({
                jumlahKelompok: isian.jumlahKelompok,
                anggotaPerKelompok: isian.anggotaPerKelompok,
            })
            .where(eq(jadwal.id, row.id));
        // The audit row is the new version, so it is written in the same
        // transaction as the roster.
        const [a] = await tx
            .insert(audit)
            .values({
                aktorNim: session.nim,
                aksi: "roster_slot",
                detail: JSON.stringify({
                    hari,
                    slot,
                    jumlahKelompok: isian.jumlahKelompok,
                    praktikan: isian.anggota.length,
                    ...(body.paksa === true ? { paksa: true } : {}),
                }),
            })
            .returning({ pada: audit.pada });
        return { ok: true as const, versi: a.pada.toISOString() };
    });
    if (!hasil.ok) return res.status(200).json(hasil);
    res.status(200).json({ ok: true, versi: hasil.versi });
}
