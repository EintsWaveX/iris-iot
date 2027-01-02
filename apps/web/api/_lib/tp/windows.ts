/**
 * When a TP is open, and for whom.
 *
 * GET  kalender   windows, practicum weeks, postponed weeks; a Praktikan's own close and practicum day
 * POST perpanjang { modul, nim, sampai|null, alasan? }  one Praktikan's own extension
 * POST perpanjang-semua   the same for everybody who has not handed in
 * POST jendela { modul, buka, tutup } | { modul, hapus } | { pola }  (the jadwal right)
 * POST kecuali { nim, alasan } | { nim, hapus }  leave a registered Praktikan out of TP, or take them back (the tp right)
 */
// ===== Imports =====

import { and, eq, sql } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { boleh, hakPenuh } from "../../../src/lib/rights.js";
import { semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { hariIniWib, SLOT_MULAI } from "../../../src/lib/schedule/timetable.js";
import { daftarLibur } from "../../../src/lib/schedule/week.js";
import { jadwal, praktikan, rosterSlot, tpPerpanjang } from "../../../src/lib/schema.js";
import { acaraKalender } from "../../../src/lib/tp/calendar.js";
import { isoWib, JAM_RE, TANGGAL_RE, type PolaJendela } from "../../../src/lib/tp/tp.js";
import { bacaTunda } from "../schedule/module-postpone.js";
import { jsonBody, posIntTo, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { bacaSet, KUNCI_TP, nimKecuali, perpanjangTp, ubahSet, type KecualiSet } from "./stored-settings.js";
import { nimAsistenTim } from "./tp.js";

// ===== Handlers =====

/**
 * One Praktikan's own extension (in IRIS now): their window
 * closes at `sampai`; null takes it back. The group's TP grader, the TP
 * right, or an Admin.
 */
export async function handlePerpanjang(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const m = posIntTo(4, b.modul);
    const nim = typeof b.nim === "string" ? b.nim.trim() : "";
    const hapus = b.sampai === null;
    const sampai = typeof b.sampai === "string" ? new Date(b.sampai) : null;
    const alasan = typeof b.alasan === "string" ? b.alasan.trim().slice(0, 200) : "";
    if (!m || !nim || (!hapus && (!sampai || Number.isNaN(sampai.getTime())))) return tolak(res, "format_salah");
    if (sampai && sampai.getTime() <= Date.now()) return tolak(res, "sudah_lewat");
    const db = getDb();
    const set = await bacaSet(db);
    // Only the TP right (ASO) and the Admin tier give extensions, not whoever
    // holds the group's seat; the right can still be overridden.
    const orang = await muatOrang(s.nim);
    if (!orang || !(boleh(orang, "tp") || hakPenuh(orang)))
        return res.status(200).json({ ok: false, kode: "bukan_pemegang", pemegang: null });
    const [p] = await db
        .select({ nim: praktikan.nim })
        .from(praktikan)
        .where(and(eq(praktikan.semester, set.semester), eq(praktikan.nim, nim)))
        .limit(1);
    if (!p) return tolak(res, "bukan_praktikan");
    const kunci = and(eq(tpPerpanjang.semester, set.semester), eq(tpPerpanjang.modul, m), eq(tpPerpanjang.nim, nim));
    if (hapus) await db.delete(tpPerpanjang).where(kunci);
    else
        await db
            .insert(tpPerpanjang)
            .values({
                semester: set.semester,
                modul: m,
                nim,
                sampai: sampai!,
                alasan: alasan || null,
                oleh: s.nim,
            })
            .onConflictDoUpdate({
                target: [tpPerpanjang.semester, tpPerpanjang.modul, tpPerpanjang.nim],
                set: { sampai: sampai!, alasan: alasan || null, oleh: s.nim, pada: new Date() },
            });
    await writeAudit(s.nim, "tp_perpanjang", {
        modul: m,
        nim,
        sampai: sampai?.toISOString() ?? null,
        alasan: alasan || null,
    });
    res.status(200).json({ ok: true, sampai: sampai?.toISOString() ?? null });
}

/** One extension for every Praktikan in TP on a module: the TP
 *  right and Admins reopen it for everyone. Those left out of TP and the
 *  Asisten's own are skipped, and a later extension already there stays. */
export async function handlePerpanjangSemua(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const m = posIntTo(4, b.modul);
    const sampai = typeof b.sampai === "string" ? new Date(b.sampai) : null;
    const alasan = typeof b.alasan === "string" ? b.alasan.trim().slice(0, 200) : "";
    if (!m || !sampai || Number.isNaN(sampai.getTime())) return tolak(res, "format_salah");
    if (sampai.getTime() <= Date.now()) return tolak(res, "sudah_lewat");
    const orang = await muatOrang(s.nim);
    if (!orang || !(boleh(orang, "tp") || hakPenuh(orang)))
        return res.status(200).json({ ok: false, kode: "bukan_pemegang", pemegang: null });
    const db = getDb();
    const set = await bacaSet(db);
    const lewati = new Set([...nimKecuali(set), ...(await nimAsistenTim(db))]);
    const nims = (await db.select({ nim: praktikan.nim }).from(praktikan).where(eq(praktikan.semester, set.semester)))
        .map((p) => p.nim)
        .filter((n) => !lewati.has(n));
    if (nims.length)
        await db
            .insert(tpPerpanjang)
            .values(
                nims.map((nim) => ({
                    semester: set.semester,
                    modul: m,
                    nim,
                    sampai,
                    alasan: alasan || null,
                    oleh: s.nim,
                })),
            )
            .onConflictDoUpdate({
                target: [tpPerpanjang.semester, tpPerpanjang.modul, tpPerpanjang.nim],
                set: {
                    sampai: sql`greatest(${tpPerpanjang.sampai}, excluded.sampai)`,
                    alasan: sql`case when excluded.sampai > ${tpPerpanjang.sampai} then excluded.alasan else ${tpPerpanjang.alasan} end`,
                    oleh: sql`case when excluded.sampai > ${tpPerpanjang.sampai} then excluded.oleh else ${tpPerpanjang.oleh} end`,
                    pada: new Date(),
                },
            });
    await writeAudit(s.nim, "tp_perpanjang_semua", {
        modul: m,
        sampai: sampai.toISOString(),
        alasan: alasan || null,
        jumlah: nims.length,
    });
    res.status(200).json({ ok: true, jumlah: nims.length, sampai: sampai.toISOString() });
}

export async function handleJendela(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const orang = await muatOrang(s.nim);
    if (!orang) return tolak(res, "tidak_berhak", 403);
    const db = getDb();
    if (b.pola !== undefined) {
        if (!boleh(orang, "jadwal")) return tolak(res, "tidak_berhak", 403);
        const p = b.pola as Partial<PolaJendela>;
        const hari = (v: unknown) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 7;
        if (
            !p ||
            !hari(p.hariBuka) ||
            !hari(p.hariTutup) ||
            !JAM_RE.test(String(p.jamBuka)) ||
            !JAM_RE.test(String(p.jamTutup))
        )
            return tolak(res, "format_salah");
        const pola: PolaJendela = {
            hariBuka: p.hariBuka!,
            jamBuka: p.jamBuka!,
            hariTutup: p.hariTutup!,
            jamTutup: p.jamTutup!,
        };
        await ubahSet(db, KUNCI_TP.jendela, s.nim, (set) => ({ ...set.jendela, pola }));
        await writeAudit(s.nim, "tp_jendela", { pola });
        return res.status(200).json({ ok: true });
    }
    if (!boleh(orang, "jadwal")) return tolak(res, "tidak_berhak", 403);
    const m = posIntTo(4, b.modul);
    if (!m) return tolak(res, "format_salah");
    let window: { buka: string; tutup: string } | undefined;
    if (b.hapus !== true) {
        const bagian = (v: unknown) => {
            const o = v as { tanggal?: unknown; jam?: unknown } | undefined;
            return o && TANGGAL_RE.test(String(o.tanggal)) && JAM_RE.test(String(o.jam))
                ? isoWib(String(o.tanggal), String(o.jam))
                : null;
        };
        const buka = bagian(b.buka);
        const tutup = bagian(b.tutup);
        if (!buka || !tutup || Date.parse(tutup) <= Date.parse(buka)) return tolak(res, "format_salah");
        window = { buka, tutup };
    }
    await ubahSet(db, KUNCI_TP.jendela, s.nim, (set) => {
        const modul = { ...set.jendela.modul };
        if (window) modul[String(m)] = window;
        else delete modul[String(m)];
        return { ...set.jendela, modul };
    });
    await writeAudit(s.nim, "tp_jendela", { modul: m, ...window });
    res.status(200).json({ ok: true });
}

/** Leave a registered Praktikan out of TP, or take them back. */
export async function handleKecuali(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const orang = await muatOrang(s.nim);
    if (!orang || !boleh(orang, "tp")) return tolak(res, "tidak_berhak", 403);
    const b = jsonBody(req);
    const nim = typeof b.nim === "string" ? b.nim.trim() : "";
    if (!/^\d{6,15}$/.test(nim)) return tolak(res, "format_salah");
    const db = getDb();
    const baru: KecualiSet["daftar"] = [];
    if (b.hapus !== true) {
        const [p] = await db
            .select({ nim: praktikan.nim })
            .from(praktikan)
            .where(and(eq(praktikan.semester, semesterDariTanggal(hariIniWib())), eq(praktikan.nim, nim)))
            .limit(1);
        if (!p) return tolak(res, "bukan_praktikan");
        const alasan = typeof b.alasan === "string" ? b.alasan.trim().slice(0, 200) : "";
        baru.push({ nim, alasan, oleh: s.nim, pada: new Date().toISOString() });
    }
    const { daftar } = await ubahSet(db, KUNCI_TP.kecuali, s.nim, (set) => ({
        semester: set.semester,
        daftar: [...set.kecuali.filter((k) => k.nim !== nim), ...baru],
    }));
    await writeAudit(s.nim, "tp_kecuali", { nim, hapus: b.hapus === true });
    res.status(200).json({ ok: true, jumlah: daftar.length });
}

/**
 * The TP calendar (the LMS Kalender's): every module's window
 * and practicum week and the postponed weeks. A Praktikan gets their own
 * close (an extension) and their practicum day, nothing about anyone else.
 */
export async function handleKalender(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const set = await bacaSet(db);
    const jendela = Object.fromEntries(
        Object.entries(set.jendela.modul).map(([m, j]) => [Number(m), j ? { buka: j.buka, tutup: j.tutup } : null]),
    );
    const tunda = (await bacaTunda(db, set.semester)).map((x) => x.senin);
    let pribadi: Parameters<typeof acaraKalender>[0]["pribadi"];
    if (s.role === "praktikan") {
        const [r] = await db
            .select({ hari: rosterSlot.hari, slot: rosterSlot.slot })
            .from(rosterSlot)
            .where(and(eq(rosterSlot.semester, set.semester), eq(rosterSlot.nim, s.nim)))
            .limit(1);
        const [j] = r
            ? await db
                  .select({ libur: jadwal.liburTanggal })
                  .from(jadwal)
                  .where(and(eq(jadwal.semester, set.semester), eq(jadwal.hari, r.hari), eq(jadwal.slot, r.slot)))
                  .limit(1)
            : [];
        const pj = await perpanjangTp(db, set);
        pribadi = {
            perpanjang: new Map([...pj].flatMap(([m, per]) => (per.has(s.nim) ? [[m, per.get(s.nim)!] as const] : []))),
            hari: r?.hari ?? null,
            jam: r ? (SLOT_MULAI[r.slot] ?? null) : null,
            libur: daftarLibur(j?.libur ?? null),
        };
    }
    res.status(200).json({
        ok: true,
        semester: set.semester,
        hariIni: hariIniWib(),
        acara: acaraKalender({ jendela, tunda, pribadi }),
    });
}
