/**
 * The schedule as it stands on a date: each slot's status, each group's seat, helpers, requests and izin.
 *
 * GET /api/session/schedule?semester=[&geser=|&senin=]  the week grid, the people, the start-window settings and the
 * semester's module count. For the current semester each slot's next date, the date `geser` weeks after it, or its day in
 * the week of Monday `senin` (Tim › Penugasan Slot's module weeks).
 */
// ===== Imports =====

import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { getDb, type Db, type Tx } from "../../../src/lib/db.js";
import { hariDariTanggal, semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { asistenModul } from "../../../src/lib/schedule/per-module.js";
import { hariIniWib } from "../../../src/lib/schedule/timetable.js";
import {
    GESER_MAKS,
    orangTanggal,
    pasanganTanggal,
    seninSah,
    statusSlotTanggal,
    tanggalMinggu,
    type IzinInfo,
    type MingguSlot,
    type TugasInfo,
} from "../../../src/lib/schedule/week.js";
import { asisten, izin, jadwal, pengaturan, penugasanSlot } from "../../../src/lib/schema.js";
import {
    JENDELA_DEFAULT,
    JENDELA_MAX,
    JENDELA_MIN,
    jendelaValid,
    SILENCE_DEFAULT,
    silenceOk,
} from "../../../src/lib/session/start-rules.js";
import { tambahHari } from "../../../src/lib/tp/tp.js";
import { tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { klpSlot, konteksModul, mingguModul, modulDiajar, modulPerSlot } from "./module-pairing.js";
import type { JadwalRow } from "../../../src/lib/schema/schedule.js";

// ===== Types =====

interface PengaturanJendela {
    default: number;
    min: number;
    max: number;
    /** Silent minutes after which a board counts as stopped. */
    silence: number;
}

// ===== Helpers =====

/** Weeks past the next date (0 = the next date), or null when out of range */
export const bacaGeser = (v: unknown) => {
    const n = v === undefined || v === "" ? 0 : Number(Array.isArray(v) ? v[0] : v);
    return Number.isInteger(n) && n >= 0 && n <= GESER_MAKS ? n : null;
};

export async function muatPengaturanJendela(db: Db): Promise<PengaturanJendela> {
    const rows = await db
        .select()
        .from(pengaturan)
        .where(inArray(pengaturan.kunci, ["jendela_mulai_default", "jendela_mulai_batas", "board_silence"]));
    const def = rows.find((r) => r.kunci === "jendela_mulai_default")?.nilai;
    const batas = rows.find((r) => r.kunci === "jendela_mulai_batas")?.nilai as
        { min?: unknown; max?: unknown } | undefined;
    const min = jendelaValid(batas?.min, JENDELA_MIN);
    const max = Math.max(min, jendelaValid(batas?.max, JENDELA_MAX));
    const silence = rows.find((r) => r.kunci === "board_silence")?.nilai;
    return {
        default: Math.min(max, Math.max(min, jendelaValid(def, JENDELA_DEFAULT))),
        min,
        max,
        silence: silenceOk(silence) ? silence : SILENCE_DEFAULT,
    };
}

/** Seat changes on one slot wait for each other: the first step of a transaction that writes seats. */
export const lockSlot = (tx: Tx, jadwalId: number) =>
    tx.select({ id: jadwal.id }).from(jadwal).where(eq(jadwal.id, jadwalId)).for("update");

/** Locks the slot, then: does somebody other than `nim` hold this group on that date by now? */
export async function seatTaken(tx: Tx, jadwalId: number, tanggal: string, nomor: number, nim: string) {
    await lockSlot(tx, jadwalId);
    const [other] = await tx
        .select({ id: penugasanSlot.id })
        .from(penugasanSlot)
        .where(
            and(
                eq(penugasanSlot.jadwalId, jadwalId),
                eq(penugasanSlot.tanggal, tanggal),
                eq(penugasanSlot.kelompokNomor, nomor),
                eq(penugasanSlot.status, "diterima"),
                ne(penugasanSlot.nim, nim),
            ),
        )
        .limit(1);
    return !!other;
}

/** For each slot row: its next date (or the one `geser` weeks after it)
 *  and who teaches it then. */
export async function muatMinggu(
    db: Db,
    rows: JadwalRow[],
    hariIni = hariIniWib(),
    geser = 0,
    paksa?: ReadonlyMap<number, number>,
): Promise<Map<number, MingguSlot>> {
    return muatTanggal(db, rows, new Map(rows.map((j) => [j.id, tanggalMinggu(j.hari, hariIni, geser)])), paksa);
}

/** The same for any date per slot (a TP's practicum week).
 *  While the semester pairs per module, each date's seats come from its
 *  module's list; `paksa` names the module where the caller knows it. */
export async function muatTanggal(
    db: Db,
    rows: JadwalRow[],
    tanggalOf: ReadonlyMap<number, string>,
    paksa?: ReadonlyMap<number, number>,
): Promise<Map<number, MingguSlot>> {
    const out = new Map<number, MingguSlot>();
    if (rows.length === 0) return out;
    const ids = rows.map((j) => j.id);
    const konteks = await konteksModul(db, rows[0].semester);
    const modulOf = await modulPerSlot(db, rows, tanggalOf, konteks, paksa);
    const orang = await db.select({ nim: asisten.nim, kode: asisten.kode }).from(asisten);
    const kodeOf = new Map(orang.map((o) => [o.nim, o.kode.toUpperCase()]));
    const tugasRows = await db
        .select()
        .from(penugasanSlot)
        .where(inArray(penugasanSlot.jadwalId, ids))
        .orderBy(asc(penugasanSlot.id));
    const izinRows = await db.select().from(izin).where(inArray(izin.jadwalId, ids)).orderBy(asc(izin.id));
    for (const j of rows) {
        const tanggal = tanggalOf.get(j.id)!;
        const tugas: TugasInfo[] = tugasRows
            .filter((t) => t.jadwalId === j.id && t.tanggal === tanggal)
            .map((t) => ({
                id: t.id,
                nim: t.nim,
                kode: kodeOf.get(t.nim) ?? t.nim,
                kelompokNomor: t.kelompokNomor,
                jenis: t.jenis,
                status: t.status,
                tag: t.tag,
                dimintaOleh: t.dimintaOleh,
                dikonfirmasiOleh: t.dikonfirmasiOleh,
            }));
        const iz: IzinInfo[] = izinRows
            .filter((x) => x.jadwalId === j.id && x.tanggal === tanggal)
            .map((x) => ({
                id: x.id,
                nim: x.nim,
                kode: kodeOf.get(x.nim) ?? x.nim,
                status: x.status,
                alasan: x.alasan,
                penggantiNim: x.penggantiNim,
            }));
        const mod = modulOf.get(j.id) ?? { modul: null, sumber: null };
        // A module past the semester's count has no list of its own.
        const daftar = mod.modul && mod.modul <= konteks.jumlah ? mod.modul : null;
        out.set(j.id, {
            tanggal,
            status: statusSlotTanggal(j, tanggal),
            kursi: pasanganTanggal(asistenModul(j, daftar, konteks.aktif), j.jumlahKelompok, tugas, iz),
            tugas,
            izin: iz,
            modul: mod.modul,
            modulSumber: mod.sumber,
        });
    }
    return out;
}

/** Whether `kode` teaches (or helps) the slot on its next date, or is one
 *  of its listed substitutes. Used for start and start-window rights. */
export function diSlotMinggu(j: JadwalRow, m: MingguSlot | undefined, kode: string): boolean {
    const k = kode.toUpperCase();
    if (j.pengganti.some((p) => p.kode.toUpperCase() === k)) return true;
    if (!m) return j.asisten.some((x) => x.toUpperCase() === k);
    return orangTanggal(m.kursi, m.tugas).has(k);
}

/** The schedule slot a session occupies, if one was imported. */
export async function jadwalUntuk(db: Db, tanggal: string, slot: number | null) {
    if (slot === null) return null;
    const hari = hariDariTanggal(tanggal);
    const [row] = await db
        .select()
        .from(jadwal)
        .where(and(eq(jadwal.semester, semesterDariTanggal(tanggal)), eq(jadwal.hari, hari), eq(jadwal.slot, slot)))
        .limit(1);
    return row ?? null;
}

// ===== Handlers =====

export async function handleScheduleGet(req: ApiRequest, res: ApiResponse) {
    const semester = typeof req.query.semester === "string" ? req.query.semester : "";
    const geser = bacaGeser(req.query.geser);
    if (geser === null) return tolak(res, "format_salah", 400);
    // Tim › Penugasan Slot's module week: each slot's date in that Monday's week.
    const senin = typeof req.query.senin === "string" ? req.query.senin : "";
    if (senin && !seninSah(senin)) return tolak(res, "format_salah", 400);
    const db = getDb();
    const rows = await db
        .select()
        .from(jadwal)
        .where(semester ? eq(jadwal.semester, semester) : undefined)
        .orderBy(asc(jadwal.hari), asc(jadwal.slot));
    const daftarAsisten = await db
        .select({ nim: asisten.nim, kode: asisten.kode, nama: asisten.nama, status: asisten.status })
        .from(asisten)
        .orderBy(asc(asisten.kode));
    const kini = semesterDariTanggal(hariIniWib());
    const rowsKini = rows.filter((r) => r.semester === kini);
    const minggu =
        !semester || semester === kini
            ? Object.fromEntries(
                  senin
                      ? await muatTanggal(
                            db,
                            rowsKini,
                            new Map(rowsKini.map((j) => [j.id, tambahHari(senin, j.hari - 1)])),
                        )
                      : await muatMinggu(db, rowsKini, hariIniWib(), geser),
              )
            : {};
    // Jadwal › Per Modul: the switch, each module's week and what each slot
    // already taught.
    const sem = semester || kini;
    const semRows = rows.filter((r) => r.semester === sem);
    const konteks = await konteksModul(db, sem, true);
    const diajar = Object.fromEntries(await modulDiajar(db, semRows));
    res.status(200).json({
        ok: true,
        jadwal: rows,
        asisten: daftarAsisten,
        minggu,
        jendela: await muatPengaturanJendela(db),
        bergilir: konteks.aktif,
        jumlahModul: konteks.jumlah,
        modulMinggu: mingguModul(konteks),
        tunda: konteks.tunda,
        diajar,
        klp: await klpSlot(db, sem),
    });
}
