/**
 * Who covers a group (the Console home's Saya Bantu). Accepting a cover fills the izin and seats the person in the open group.
 *
 * GET  /api/session/penugasan   today's slots that need help, requests to me, offers waiting for me, and my own offers
 * POST /api/session/penugasan { aksi }
 *      minta      { jadwalId, kelompok, nim }  ask someone to cover a group
 *      umumkan    { jadwalId, nim }   an izin looks for cover in everyone's Saya Bantu
 *      bantu      { jadwalId }        I offer to help (Sukarela)
 *      jawab      { id, terima }      I answer a request to me
 *      konfirmasi { id, terima }      the slot's Asisten (or the jadwal right) answers an offer
 *      batal      { id }              I take back my own offer
 *      pengaturan { default, min, max }  start-window settings (the jadwal right)
 */
// ===== Imports =====

import { asc, eq, sql } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { boleh } from "../../../src/lib/rights.js";
import { semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { hariIniWib } from "../../../src/lib/schedule/timetable.js";
import { orangTanggal, type IzinInfo, type MingguSlot, type TugasInfo } from "../../../src/lib/schedule/week.js";
import { izin, jadwal, pengaturan, penugasanSlot } from "../../../src/lib/schema.js";
import { JENDELA_MAX, JENDELA_MIN, silenceOk } from "../../../src/lib/session/start-rules.js";
import { jsonBody, posInt, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { muatMinggu, seatTaken } from "./week.js";
import { type JadwalRow } from "../../../src/lib/schema/schedule.js";

// ===== Types =====

interface SlotBantu {
    jadwalId: number;
    hari: number;
    slot: number;
    kelas: string;
    tanggal: string;
    /** Open groups that date (an izin without cover, or an empty seat). */
    kosong: number[];
    izin: { kode: string; nim: string; status: string }[];
    saya: "diminta" | "diterima" | "ditolak" | null;
    /** Who answered my offer. */
    oleh: string | null;
}

// ===== Handlers =====

export async function handlePenugasanGet(_req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const db = getDb();
    const me = await muatOrang(session.nim);
    if (!me) return tolak(res, "tanpa_hak", 403);
    const hariIni = hariIniWib();
    const semester = semesterDariTanggal(hariIni);
    const rows = await db
        .select()
        .from(jadwal)
        .where(eq(jadwal.semester, semester))
        .orderBy(asc(jadwal.hari), asc(jadwal.slot));
    const minggu = await muatMinggu(db, rows, hariIni);
    const kodeSaya = me.kode.toUpperCase();

    // Saya Bantu: today's running slots that need someone.
    const bantu: SlotBantu[] = [];
    for (const j of rows) {
        const m = minggu.get(j.id)!;
        if (m.tanggal !== hariIni || m.status !== "aktif") continue;
        const kosong = m.kursi.filter((k) => !k.kode).map((k) => k.nomor);
        const cari = m.izin.filter((x) => x.status !== "dibatalkan" && !x.penggantiNim);
        // My own offer stays listed whatever came of it, so I see the answer.
        const tugasSaya = m.tugas.find((t) => t.nim === me.nim && t.jenis === "sukarela");
        const saya = tugasSaya?.status ?? null;
        if (!saya) {
            if (kosong.length === 0 && cari.length === 0) continue;
            if (orangTanggal(m.kursi, m.tugas).has(kodeSaya)) continue;
            if (m.kursi.some((k) => k.tetap === kodeSaya)) continue;
        }
        bantu.push({
            jadwalId: j.id,
            hari: j.hari,
            slot: j.slot,
            kelas: j.kelas,
            tanggal: m.tanggal,
            kosong,
            izin: cari.map((x) => ({ kode: x.kode, nim: x.nim, status: x.status })),
            saya,
            oleh: tugasSaya?.dikonfirmasiOleh ?? null,
        });
    }

    // Requests to me, offers I may confirm, my own offers.
    const permintaan: (TugasInfo & {
        jadwalId: number;
        hari: number;
        slot: number;
        tanggal: string;
    })[] = [];
    const tawaran: typeof permintaan = [];
    const milikku: typeof permintaan = [];
    const izinList: (IzinInfo & { jadwalId: number; hari: number; slot: number; tanggal: string })[] = [];
    for (const j of rows) {
        const m = minggu.get(j.id)!;
        const ctx = { jadwalId: j.id, hari: j.hari, slot: j.slot, tanggal: m.tanggal };
        const bolehKonfirmasi = boleh(me, "jadwal") || m.kursi.some((k) => k.kode === kodeSaya || k.tetap === kodeSaya);
        for (const t of m.tugas) {
            if (t.status !== "diminta") continue;
            if (t.nim === me.nim && t.dimintaOleh !== me.nim) permintaan.push({ ...t, ...ctx });
            else if (t.nim === me.nim) milikku.push({ ...t, ...ctx });
            else if (t.dimintaOleh === t.nim && bolehKonfirmasi) tawaran.push({ ...t, ...ctx });
        }
        if (boleh(me, "jadwal")) for (const x of m.izin) if (x.status !== "dibatalkan") izinList.push({ ...x, ...ctx });
    }
    res.status(200).json({ ok: true, hariIni, bantu, permintaan, tawaran, milikku, izin: izinList });
}

export async function handlePenugasanPost(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const aksi = typeof body.aksi === "string" ? body.aksi : "";
    const db = getDb();
    const me = await muatOrang(session.nim);
    if (!me) return tolak(res, "tanpa_hak", 403);
    const hariIni = hariIniWib();
    const semester = semesterDariTanggal(hariIni);

    if (aksi === "pengaturan") {
        if (!boleh(me, "jadwal")) return res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "jadwal" });
        const min = Number(body.min);
        const max = Number(body.max);
        const def = Number(body.default);
        const ok = (n: number) => Number.isInteger(n) && n >= JENDELA_MIN && n <= JENDELA_MAX;
        if (!ok(min) || !ok(max) || !ok(def) || min > def || def > max || !silenceOk(body.silence))
            return tolak(res, "format_salah");
        await db
            .insert(pengaturan)
            .values([
                { kunci: "jendela_mulai_default", nilai: def },
                { kunci: "jendela_mulai_batas", nilai: { min, max } },
                { kunci: "board_silence", nilai: body.silence },
            ])
            .onConflictDoUpdate({ target: pengaturan.kunci, set: { nilai: sql`excluded.nilai` } });
        await writeAudit(session.nim, "jadwal_pengaturan", { default: def, min, max, silence: body.silence });
        res.status(200).json({ ok: true });
        return;
    }

    // Everything else is about one slot's next date.
    const muatSlot = async (jadwalId: number) => {
        const [j] = await db.select().from(jadwal).where(eq(jadwal.id, jadwalId)).limit(1);
        if (!j || j.semester !== semester) return null;
        return { j, m: (await muatMinggu(db, [j], hariIni)).get(j.id)! };
    };
    const urusSlot = ({ j, m }: { j: JadwalRow; m: MingguSlot }) =>
        boleh(me, "jadwal") ||
        j.pj?.toUpperCase() === me.kode.toUpperCase() ||
        m.kursi.some((k) => k.kode === me.kode.toUpperCase() || k.tetap === me.kode.toUpperCase());

    if (aksi === "bantu") {
        const s = await muatSlot(posInt(body.jadwalId) ?? 0);
        if (!s) return tolak(res, "tidak_ditemukan");
        if (me.status !== "aktif") return tolak(res, "orang_tidak_aktif");
        if (s.m.status !== "aktif") return tolak(res, "slot_tidak_aktif");
        if (orangTanggal(s.m.kursi, s.m.tugas).has(me.kode.toUpperCase())) return tolak(res, "sudah_di_slot");
        await db
            .insert(penugasanSlot)
            .values({
                jadwalId: s.j.id,
                tanggal: s.m.tanggal,
                nim: me.nim,
                jenis: "sukarela",
                status: "diminta",
                dimintaOleh: me.nim,
            })
            .onConflictDoUpdate({
                target: [penugasanSlot.jadwalId, penugasanSlot.tanggal, penugasanSlot.nim],
                set: { status: "diminta", jenis: "sukarela", dimintaOleh: me.nim, kelompokNomor: null },
            });
        await writeAudit(session.nim, "penugasan_bantu", { jadwalId: s.j.id, tanggal: s.m.tanggal });
        res.status(200).json({ ok: true });
        return;
    }

    if (aksi === "minta") {
        const s = await muatSlot(posInt(body.jadwalId) ?? 0);
        const kelompokNomor = posInt(body.kelompok);
        const nim = typeof body.nim === "string" ? body.nim : "";
        if (!s) return tolak(res, "tidak_ditemukan");
        if (!urusSlot(s)) return res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "jadwal" });
        const target = nim ? await muatOrang(nim) : null;
        if (!target || !kelompokNomor || kelompokNomor > s.j.jumlahKelompok) return tolak(res, "format_salah");
        if (target.status !== "aktif") return tolak(res, "orang_tidak_aktif");
        if (orangTanggal(s.m.kursi, s.m.tugas).has(target.kode.toUpperCase())) return tolak(res, "sudah_di_slot");
        await db
            .insert(penugasanSlot)
            .values({
                jadwalId: s.j.id,
                tanggal: s.m.tanggal,
                kelompokNomor,
                nim: target.nim,
                jenis: "pengganti",
                status: "diminta",
                dimintaOleh: me.nim,
            })
            .onConflictDoUpdate({
                target: [penugasanSlot.jadwalId, penugasanSlot.tanggal, penugasanSlot.nim],
                set: { kelompokNomor, jenis: "pengganti", status: "diminta", dimintaOleh: me.nim },
            });
        await writeAudit(session.nim, "penugasan_minta", {
            jadwalId: s.j.id,
            tanggal: s.m.tanggal,
            kelompokNomor,
            nim: target.nim,
        });
        res.status(200).json({ ok: true });
        return;
    }

    if (aksi === "umumkan") {
        const s = await muatSlot(posInt(body.jadwalId) ?? 0);
        const nim = typeof body.nim === "string" ? body.nim : "";
        if (!s) return tolak(res, "tidak_ditemukan");
        if (!urusSlot(s)) return res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "jadwal" });
        const x = s.m.izin.find((i) => i.nim === nim && i.status !== "dibatalkan");
        if (!x) return tolak(res, "izin_tidak_ada");
        await db.update(izin).set({ status: "dicari" }).where(eq(izin.id, x.id));
        await writeAudit(session.nim, "izin_umumkan", { jadwalId: s.j.id, tanggal: s.m.tanggal, nim });
        res.status(200).json({ ok: true });
        return;
    }

    if (aksi === "jawab" || aksi === "konfirmasi" || aksi === "batal") {
        const id = posInt(body.id);
        if (!id) return tolak(res, "format_salah");
        const [t] = await db.select().from(penugasanSlot).where(eq(penugasanSlot.id, id)).limit(1);
        if (!t || t.status !== "diminta") return tolak(res, "tidak_ditemukan");
        const s = await muatSlot(t.jadwalId);
        if (!s || s.m.tanggal !== t.tanggal) return tolak(res, "tidak_ditemukan");

        if (aksi === "batal") {
            if (t.nim !== me.nim) return res.status(403).json({ ok: false, kode: "tanpa_hak" });
            await db.delete(penugasanSlot).where(eq(penugasanSlot.id, t.id));
            await writeAudit(session.nim, "penugasan_batal", { id });
            res.status(200).json({ ok: true });
            return;
        }
        // jawab: the asked person answers; konfirmasi: the slot answers an offer.
        if (aksi === "jawab" && (t.nim !== me.nim || t.dimintaOleh === me.nim))
            return res.status(403).json({ ok: false, kode: "tanpa_hak" });
        if (aksi === "konfirmasi" && (t.dimintaOleh !== t.nim || !urusSlot(s)))
            return res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "jadwal" });
        const terima = body.terima === true;
        if (!terima) {
            await db
                .update(penugasanSlot)
                .set({ status: "ditolak", dikonfirmasiOleh: me.nim })
                .where(eq(penugasanSlot.id, t.id));
        } else {
            // Seat them: the asked group if it's still open, else the first open
            // group, else as a helper without one.
            const terbuka = s.m.kursi.filter((k) => !k.kode).map((k) => k.nomor);
            const open =
                t.kelompokNomor != null && terbuka.includes(t.kelompokNomor) ? t.kelompokNomor : (terbuka[0] ?? null);
            const kursi = await db.transaction(async (tx) => {
                const seat = open != null && !(await seatTaken(tx, t.jadwalId, t.tanggal, open, t.nim)) ? open : null;
                await tx
                    .update(penugasanSlot)
                    .set({ status: "diterima", kelompokNomor: seat, dikonfirmasiOleh: me.nim })
                    .where(eq(penugasanSlot.id, t.id));
                return seat;
            });
            // The izin of whoever held that seat is now covered.
            const tetap = kursi != null ? s.m.kursi[kursi - 1]?.tetap : null;
            const x = tetap ? s.m.izin.find((i) => i.kode === tetap && !i.penggantiNim) : null;
            if (x) await db.update(izin).set({ penggantiNim: t.nim, status: "aktif" }).where(eq(izin.id, x.id));
        }
        await writeAudit(session.nim, aksi === "jawab" ? "penugasan_jawab" : "penugasan_konfirmasi", {
            id,
            terima,
        });
        res.status(200).json({ ok: true });
        return;
    }

    tolak(res, "format_salah");
}
