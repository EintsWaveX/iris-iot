/**
 * What the Asisten and the PJ ask of the teaching attendance: today's banner, Masuk, the PJ's changes and the Ambil
 * Alih answers. The rows themselves are kept by teaching-attendance.ts.
 *
 * GET  /api/session/hadirku   Asisten: { slot, nilai }, today's slot of the
 *        signed-in Asisten and how they stand in it.
 * POST /api/session/hadirku { aksi: "masuk" | "batal", kunci? }
 * POST /api/session/hadir { aksi: "status" | "geser" | "aa", ... } (PJ only,
 *        routed from session/attendance.ts; "asisten" there is Tandai Hadir)
 */
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { jsonBody, tolak } from "../shared/http.js";
import { ALASAN_MIN, catatKejadian } from "../session/incident-log.js";
import { muatOrang, type OrangHak } from "../shared/rights.js";
import { muatLupaSaya, muatNilaiTerbuka } from "../reports/missing-scores.js";
import { bayarUlangSlot } from "../schedule/slot-edit.js";
import { muatPengaturanJendela } from "../schedule/week.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { asisten, hadirJam, hadirMengajar, izin, sesi, sesiKejadian } from "../../../src/lib/schema.js";
import { writeAudit } from "../../../src/lib/auth.js";
import {
    batasNilai,
    pengingatNilai,
    type LupaSaya,
    type NilaiSaya,
    type TahapNilai,
} from "../../../src/lib/reports/missing-scores.js";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { bolehPenuh, lihatRpSemua } from "../../../src/lib/rights.js";
import { slotToMulai } from "../../../src/lib/schedule/timetable.js";
import { jamDariMenit, jendelaSlot, menitDariJam, menitSekarangWib } from "../../../src/lib/session/start-rules.js";
import {
    TELAT_MAKS,
    akhirSesiMaks,
    dinilai,
    instanWib,
    saringRp,
    type StatusHadir,
} from "../../../src/lib/team/teaching-attendance.js";
import {
    type SlotSaya,
    type BarisHadir,
    uraiKunci,
    tanggalWib,
    bolehPj,
    pjCtx,
    type Konteks,
    muatKonteks,
    kunciDariSesi,
    slotHariIni,
    masuk,
    batalMasuk,
    bukaMasuk,
    modulHari,
    tolakOtomatis,
    muatPotongan,
    statusOrang,
} from "./teaching-attendance.js";

interface AmbilAlih {
    nim: string;
    kelompok: number | null;
    oleh: string;
    pada: string;
}

/**
 * The Ambil Alih prompts: a group paired away (`pasangan` event) from someone
 * expected who has not checked in, is not on izin, and was not yet asked.
 */
async function ambilAlihTertunda(db: Db, c: Konteks, baris: BarisHadir[]): Promise<AmbilAlih[]> {
    if (!c.sesiId) return [];
    const rows = await db
        .select({ detail: sesiKejadian.detail, aktor: sesiKejadian.aktorNim, pada: sesiKejadian.pada })
        .from(sesiKejadian)
        .where(and(eq(sesiKejadian.sesiId, c.sesiId), eq(sesiKejadian.jenis, "pasangan")))
        .orderBy(asc(sesiKejadian.id));
    const dijawab = await db
        .select({ nim: hadirMengajar.nim, ya: hadirMengajar.ambilAlihDijawab })
        .from(hadirMengajar)
        .where(eq(hadirMengajar.kunci, c.kunci));
    const sudah = new Set(dijawab.filter((d) => d.ya).map((d) => d.nim));
    const layak = new Map(
        baris.filter((b) => b.diharapkan && !b.hadirPada && !b.izin && b.status !== "izin").map((b) => [b.nim, b]),
    );
    const out = new Map<string, AmbilAlih>();
    for (const r of rows) {
        const d = r.detail as { dari?: string | null; nomor?: number | null };
        if (!d.dari || !layak.has(d.dari) || sudah.has(d.dari)) continue;
        out.set(`${d.dari}:${d.nomor ?? ""}`, {
            nim: d.dari,
            kelompok: d.nomor ?? null,
            oleh: r.aktor,
            pada: r.pada.toISOString(),
        });
    }
    return [...out.values()];
}

/** What GET /api/session/hadir adds for a slot's key. */
export async function hadirUntukKunci(db: Db, kunci: string, orang: OrangHak | null, now: Date = new Date()) {
    const c = await muatKonteks(db, kunci);
    // A slot from before HADIR_SEJAK shows nothing judged, like a TOT session.
    if (!c || !dinilai(c.tanggal)) return null;
    const baris = await statusOrang(db, kunci, now, c);
    return {
        kunci,
        base: instanWib(c.tanggal, c.baseMenit).toISOString(),
        geser: c.geser ? { dari: jamDariMenit(c.geser.dariMenit), alasan: c.geser.alasan } : null,
        pj: c.pj,
        bolehPj: !!orang && bolehPj(orang, pjCtx(c)),
        // Other people's Rp cuts are for ADS and Admins; statuses stay.
        baris: saringRp(baris, orang?.nim ?? null, lihatRpSemua(orang)),
        potongan: await muatPotongan(db),
        ambilAlih: await ambilAlihTertunda(db, c, baris),
    };
}

/** A PJ's Izin for one person: the same row Penugasan writes, status "aktif". */
async function catatIzinPj(
    db: Db,
    p: { nim: string; jadwalId: number; tanggal: string; alasan: string; oleh: string },
): Promise<void> {
    await db
        .insert(izin)
        .values({
            nim: p.nim,
            jadwalId: p.jadwalId,
            tanggal: p.tanggal,
            alasan: p.alasan,
            status: "aktif",
            dibuatOleh: p.oleh,
        })
        .onConflictDoUpdate({
            target: [izin.nim, izin.jadwalId, izin.tanggal],
            set: {
                status: sql`CASE WHEN ${izin.status} = 'dibatalkan' THEN 'aktif' ELSE ${izin.status} END`,
            },
        });
    // An Izin given after the session ended changes its Bayar.
    await bayarUlangSlot(db, p.jadwalId, p.tanggal);
}

const STATUS_PJ: readonly string[] = ["tepat", "telat", "mm", "mangkir", "izin", "ikut"];

/** The slot to show an Asisten now: the first one not over yet, else the last. */
function pilihSlot(slots: SlotSaya[], now: Date): SlotSaya | null {
    if (slots.length === 0) return null;
    const belumLewat = slots.find((s) => {
        const akhir = akhirSesiMaks(s.tanggal, s.slot, s.base);
        return now.getTime() < s.base.getTime() + akhir * 60000;
    });
    return belumLewat ?? slots[slots.length - 1];
}

/** The score reminder for the banner and the home: what is still open. */
interface NilaiBanner {
    tahap: TahapNilai;
    /** The deadline, 23:59:59 WIB on the practicum day. */
    batas: string;
    saya: NilaiSaya[];
    /** The session's other holders' open groups, for its PJ from 22:30. */
    pj: NilaiSaya[];
    lupa: LupaSaya[];
}

/**
 * Today's groups that are not done: mine, the other holders' of a session
 * I am PJ of, and my Lupa Input Nilai records not put in yet. Null when
 * there is nothing to remind.
 */
export async function muatNilaiBanner(db: Db, nim: string, now: Date, semuaPj = false): Promise<NilaiBanner | null> {
    const hariIni = tanggalWib(now);
    // No Lupa Input Nilai is recorded before HADIR_SEJAK, so nothing to remind.
    if (!dinilai(hariIni)) return null;
    const hariRows = await db
        .select({ id: sesi.id, tanggal: sesi.tanggal, slot: sesi.slot, jenis: sesi.jenis })
        .from(sesi)
        .where(and(eq(sesi.tanggal, hariIni), eq(sesi.status, "selesai")));
    const terbuka = await muatNilaiTerbuka(
        db,
        hariRows.map((x) => x.id),
    );
    const saya = terbuka.filter((g) => g.pemegang === nim);
    const tahap = pengingatNilai(hariIni, now);
    let pj: NilaiSaya[] = [];
    const lain = terbuka.filter((g) => g.pemegang !== nim);
    if (lain.length && (semuaPj || tahap === "terakhir" || tahap === "robot")) {
        const [akunku] = await db.select({ kode: asisten.kode }).from(asisten).where(eq(asisten.nim, nim)).limit(1);
        const kode = akunku?.kode.toUpperCase() ?? "";
        for (const id of new Set(lain.map((g) => g.sesiId))) {
            const x = hariRows.find((r) => r.id === id);
            const kunci = x ? await kunciDariSesi(db, x) : null;
            const c = kunci ? await muatKonteks(db, kunci) : null;
            if (!c) continue;
            if ((c.pj && c.pj.toUpperCase() === kode) || c.pembuat === nim)
                pj = pj.concat(lain.filter((g) => g.sesiId === id));
        }
    }
    const lupa = await muatLupaSaya(db, nim, now);
    if (saya.length === 0 && pj.length === 0 && lupa.length === 0) return null;
    return {
        tahap: saya.length || pj.length ? tahap : "lewat",
        batas: batasNilai(hariIni).toISOString(),
        saya,
        pj,
        lupa,
    };
}

export async function handleHadirkuGet(_req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const db = getDb();
    const now = new Date();
    const slots = await slotHariIni(db, session.nim, now);
    const s = pilihSlot(slots, now);
    const nilai = await muatNilaiBanner(db, session.nim, now);
    if (!s) return res.status(200).json({ ok: true, slot: null, nilai });
    const c = await muatKonteks(db, s.kunci);
    const baris = await statusOrang(db, s.kunci, now, c);
    const saya = baris.find((b) => b.nim === session.nim) ?? null;
    const orang = await muatOrang(session.nim);

    // May this person start the slot now? Seated that date, or the full pair
    // right; a Susulan only by the full right; scheduled slots only inside
    // their start window (api/session/index.ts).
    let bolehMulai = false;
    const belumJalan = !s.sesi || s.sesi.status === "terjadwal";
    if (orang && belumJalan && s.tanggal === tanggalWib(now)) {
        const penuh = bolehPenuh(orang, "pair");
        if (s.slot === null) bolehMulai = penuh;
        else {
            const mulai = slotToMulai(s.slot);
            const jendela = c?.jadwalRow?.jendelaMulaiMenit ?? (await muatPengaturanJendela(db)).default;
            const dalam = mulai ? jendelaSlot(mulai, jendela, menitSekarangWib(now)).posisi === "buka" : false;
            bolehMulai = dalam && (penuh || s.diharapkan);
        }
    }
    // Not started yet: the module the lab clock would start, and why it
    // could not when it tried (the banner's alert).
    const modul = c?.sesi?.modul ?? (await modulHari(db, s.tanggal));
    const otomatisTolak = belumJalan ? await tolakOtomatis(db, s.kunci, s.tanggal) : null;
    // The banner waits for the check-in to open
    const buka = c ? await bukaMasuk(db, c) : null;
    res.status(200).json({
        ok: true,
        slot: {
            ...s,
            saya,
            modul,
            bolehMulai,
            otomatisTolak,
            buka: buka?.toISOString() ?? null,
            potongan: await muatPotongan(db),
        },
        nilai,
    });
}

export async function handleHadirkuPost(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const aksi = typeof body.aksi === "string" ? body.aksi : "";
    if (aksi !== "masuk" && aksi !== "batal") return tolak(res, "format_salah");
    const db = getDb();
    const now = new Date();
    let kunci = typeof body.kunci === "string" ? body.kunci : "";
    if (!kunci) {
        const s = pilihSlot(await slotHariIni(db, session.nim, now), now);
        if (!s) return tolak(res, "tidak_dijadwalkan");
        kunci = s.kunci;
    }
    if (aksi === "masuk") {
        const r = await masuk(db, session.nim, kunci, now);
        if (r.ok) await writeAudit(session.nim, "hadir_masuk", { kunci, hadirPada: r.hadirPada });
        return res.status(200).json(r);
    }
    const r = await batalMasuk(db, session.nim, kunci, now);
    if (r.ok) await writeAudit(session.nim, "hadir_batal", { kunci });
    return res.status(200).json(r);
}

/** The PJ's writes on /api/session/hadir: status, geser and aa. */
export async function handleHadirPj(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const aksi = typeof body.aksi === "string" ? body.aksi : "";
    const kunci = typeof body.kunci === "string" ? body.kunci : "";
    if (!uraiKunci(kunci)) return tolak(res, "format_salah");
    const alasan = typeof body.alasan === "string" ? body.alasan.trim().slice(0, 300) : "";
    const db = getDb();
    const now = new Date();
    const nim = typeof body.nim === "string" ? body.nim.trim().toUpperCase() : "";

    if (aksi === "status" || aksi === "geser") {
        if (alasan.length < ALASAN_MIN) return tolak(res, "alasan_kosong");
    }
    let status = "";
    let menit: number | null = null;
    if (aksi === "status") {
        status = typeof body.status === "string" ? body.status : "";
        if (!nim || !STATUS_PJ.includes(status)) return tolak(res, "format_salah");
        if (status === "telat") {
            menit = Number(body.menit);
            if (!Number.isInteger(menit) || menit < 1 || menit > TELAT_MAKS) return tolak(res, "format_salah");
        }
    } else if (aksi === "aa") {
        if (!nim || typeof body.izin !== "boolean") return tolak(res, "format_salah");
    } else if (aksi !== "geser") return tolak(res, "format_salah");

    let baseMenit: number | null = null;
    if (aksi === "geser") {
        if (body.jam !== null) {
            baseMenit = typeof body.jam === "string" ? menitDariJam(body.jam) : NaN;
            if (!Number.isFinite(baseMenit)) return tolak(res, "format_salah");
        }
    }

    const orang = await muatOrang(session.nim);
    const c = await muatKonteks(db, kunci);
    if (!orang || !c) return tolak(res, c ? "tanpa_hak" : "slot_tidak_ada", c ? 403 : 200);
    if (!bolehPj(orang, pjCtx(c))) return tolak(res, "tanpa_hak", 403);

    if (aksi === "geser") {
        // The Geser Jam dialog's range: 5 to 60 minutes after the slot's own clock.
        if (baseMenit !== null && (baseMenit < c.normal + 5 || baseMenit > c.normal + 60))
            return tolak(res, "format_salah");
        if (baseMenit === null) {
            await db.delete(hadirJam).where(eq(hadirJam.kunci, kunci));
        } else {
            await db
                .insert(hadirJam)
                .values({ kunci, baseMenit, dariMenit: c.normal, alasan, oleh: session.nim, pada: now })
                .onConflictDoUpdate({
                    target: hadirJam.kunci,
                    set: { baseMenit, dariMenit: c.normal, alasan, oleh: session.nim, pada: now },
                });
        }
        const detail = {
            kunci,
            dari: jamDariMenit(c.baseMenit),
            ke: jamDariMenit(baseMenit ?? c.normal),
            alasan,
        };
        if (c.sesiId) await catatKejadian(c.sesiId, "jam_geser", detail, session.nim);
        await writeAudit(session.nim, "hadir_geser", detail);
        return res.status(200).json({ ok: true, base: jamDariMenit(baseMenit ?? c.normal) });
    }

    // Everything below changes one person's row.
    if (!c.orang.has(nim)) return tolak(res, "tidak_ada");
    if (nim === session.nim && !bolehPenuh(orang, "hadir")) return tolak(res, "tanpa_hak", 403);
    // Only someone the slot has: expected, on Izin, or already in a row. Anyone
    // else is never judged, so a status on them would only count in reports.
    const [lama] = await db
        .select({ ubah: hadirMengajar.ubahStatus, diharapkan: hadirMengajar.diharapkan })
        .from(hadirMengajar)
        .where(and(eq(hadirMengajar.kunci, kunci), eq(hadirMengajar.nim, nim)))
        .limit(1);
    // Expected as the judge reads it: today's seat, or the row's own flag from
    // the start (a seat changed later still leaves them judged).
    const harap = c.diharapkan.has(nim) || !!lama?.diharapkan;
    if (!harap && !c.izin.has(nim) && !lama) return tolak(res, "tidak_ada");
    // Someone only in a row (neither expected nor on Izin) may just have an
    // override taken off ("ikut"), never a new status or an Ambil Alih answer.
    if (!harap && !c.izin.has(nim) && (aksi === "aa" || status !== "ikut")) return tolak(res, "tidak_ada");

    if (aksi === "aa") {
        await db
            .insert(hadirMengajar)
            .values({
                kunci,
                tanggal: c.tanggal,
                jadwalId: c.jadwalId,
                sesiId: c.sesiId,
                nim,
                diharapkan: c.diharapkan.has(nim),
                ambilAlihDijawab: true,
                diubahOleh: session.nim,
                diubahPada: now,
            })
            .onConflictDoUpdate({
                target: [hadirMengajar.kunci, hadirMengajar.nim],
                set: { ambilAlihDijawab: true, diubahOleh: session.nim, diubahPada: now },
            });
        if (body.izin === true && c.jadwalId !== null) {
            await catatIzinPj(db, {
                nim,
                jadwalId: c.jadwalId,
                tanggal: c.tanggal,
                alasan: "ambil_alih",
                oleh: session.nim,
            });
        }
        if (body.izin === true) {
            // A Susulan has no izin table row: the row itself carries the Izin.
            if (c.jadwalId === null)
                await db
                    .update(hadirMengajar)
                    .set({ ubahStatus: "izin", alasan: "ambil_alih" })
                    .where(and(eq(hadirMengajar.kunci, kunci), eq(hadirMengajar.nim, nim)));
            const d = { kunci, nim, via: "ambil_alih" };
            await writeAudit(session.nim, "hadir_izin", d);
            if (c.sesiId) await catatKejadian(c.sesiId, "hadir_izin", d, session.nim);
        }
        return res.status(200).json({ ok: true });
    }

    // aksi "status"
    const ubahStatus = status === "ikut" ? null : (status as StatusHadir);
    const ubahMenit = status === "telat" ? menit : null;
    const hitungMangkir = typeof body.hitungMangkir === "boolean" ? body.hitungMangkir : undefined;
    await db
        .insert(hadirMengajar)
        .values({
            kunci,
            tanggal: c.tanggal,
            jadwalId: c.jadwalId,
            sesiId: c.sesiId,
            nim,
            diharapkan: c.diharapkan.has(nim),
            ubahStatus,
            ubahMenit,
            ...(hitungMangkir === undefined ? {} : { hitungMangkir }),
            alasan,
            diubahOleh: session.nim,
            diubahPada: now,
        })
        .onConflictDoUpdate({
            target: [hadirMengajar.kunci, hadirMengajar.nim],
            set: {
                ubahStatus,
                ubahMenit,
                ...(hitungMangkir === undefined ? {} : { hitungMangkir }),
                alasan,
                diubahOleh: session.nim,
                diubahPada: now,
            },
        });
    if (c.jadwalId !== null) {
        if (status === "izin") {
            await catatIzinPj(db, {
                nim,
                jadwalId: c.jadwalId,
                tanggal: c.tanggal,
                alasan,
                oleh: session.nim,
            });
            await writeAudit(session.nim, "hadir_izin", { kunci, nim, alasan });
        } else if (lama?.ubah === "izin") {
            // Undoing the PJ's own Izin frees the seat again.
            await db
                .update(izin)
                .set({ status: "dibatalkan" })
                .where(
                    and(
                        eq(izin.nim, nim),
                        eq(izin.jadwalId, c.jadwalId),
                        eq(izin.tanggal, c.tanggal),
                        inArray(izin.status, ["aktif", "dicari"]),
                    ),
                );
        }
    }
    const detailStatus = {
        kunci,
        nim,
        status,
        menit: ubahMenit,
        hitungMangkir: hitungMangkir ?? null,
        alasan,
    };
    await writeAudit(session.nim, "hadir_status", detailStatus);
    if (c.sesiId) await catatKejadian(c.sesiId, "hadir_status", detailStatus, session.nim);
    return res.status(200).json({ ok: true });
}
