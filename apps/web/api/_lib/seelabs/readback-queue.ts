/**
 * When the robot reads SeeLabs back, and with whose account (jedaBaca in src/lib/seelabs/readback.ts): every connected
 * account every minute while scores move, every 30 minutes otherwise through the day, none in the quiet hours; one at a
 * time per account (a read still waiting or running holds the next back), one nightly pass over every module of the
 * semester, and at once from Periksa Sekarang. Score saves go first.
 */
// ===== Imports =====

import { and, eq, gte, inArray, ne, or } from "drizzle-orm";
import type { Db } from "../../../src/lib/db.js";
import { semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { hariIniWib } from "../../../src/lib/schedule/timetable.js";
import { pengaturan, seelabsAkses, seelabsTugas, sesi, unitBayar } from "../../../src/lib/schema.js";
import { akunPerluBaca, jedaBaca, RAMAI_JAM, waktunyaMalam } from "../../../src/lib/seelabs/readback.js";
import { KUNCI_ROBOT, PRAKTIKUM_SEELABS } from "../../../src/lib/seelabs/robot.js";
import { tulisSet } from "../tp/stored-settings.js";
import { aksesDari, antre, aturanRobot } from "./robot-queue.js";

// ===== Types =====

/** pengaturan seelabs_baca_jadwal: when each account's read was last queued, and the night pass. */
interface JadwalBaca {
    terakhir: Record<string, string>;
    malam: string | null;
}

// ===== Functions =====

async function bacaJadwal(db: Db): Promise<JadwalBaca> {
    const [r] = await db
        .select({ nilai: pengaturan.nilai })
        .from(pengaturan)
        .where(eq(pengaturan.kunci, KUNCI_ROBOT.baca))
        .limit(1);
    const v = r?.nilai as Partial<JadwalBaca> | undefined;
    return { terakhir: v?.terakhir ?? {}, malam: v?.malam ?? null };
}

const tambahHari = (tanggal: string, n: number) =>
    new Date(Date.parse(`${tanggal}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Modules with a session (no TOT, not cancelled) in the last 7 days, or the whole semester. */
async function modulAktif(db: Db, semua: boolean): Promise<number[]> {
    const hari = hariIniWib();
    const semester = semesterDariTanggal(hari);
    const rows = await db
        .select({ modul: sesi.modul, tanggal: sesi.tanggal })
        .from(sesi)
        .where(
            and(
                ne(sesi.jenis, "tot"),
                ne(sesi.status, "batal"),
                gte(sesi.tanggal, semua ? "0000-00-00" : tambahHari(hari, -7)),
            ),
        );
    const modul = rows
        .filter((r) => r.tanggal <= hari && semesterDariTanggal(r.tanggal) === semester)
        .map((r) => r.modul);
    return [...new Set(modul)].sort((a, b) => a - b);
}

/** Scores are moving: a session running or ended in the last RAMAI_JAM
 *  hours (not TOT), or a SeeLabs job other than a read still to run. */
async function nilaiBergerak(db: Db, sekarang: Date): Promise<boolean> {
    const sejak = new Date(sekarang.getTime() - RAMAI_JAM * 3_600_000);
    const [s] = await db
        .select({ id: sesi.id })
        .from(sesi)
        .where(
            and(
                ne(sesi.jenis, "tot"),
                or(eq(sesi.status, "berjalan"), and(eq(sesi.status, "selesai"), gte(sesi.selesaiPada, sejak))),
            ),
        )
        .limit(1);
    if (s) return true;
    const [t] = await db
        .select({ id: seelabsTugas.id })
        .from(seelabsTugas)
        .where(and(ne(seelabsTugas.jenis, "baca"), inArray(seelabsTugas.status, ["antre", "diambil"])))
        .limit(1);
    return !!t;
}

/** Accounts with a read still waiting or running. */
async function akunSibuk(db: Db): Promise<Set<string>> {
    const rows = await db
        .select({ nim: seelabsTugas.akunNim })
        .from(seelabsTugas)
        .where(and(eq(seelabsTugas.jenis, "baca"), inArray(seelabsTugas.status, ["antre", "diambil"])));
    return new Set(rows.map((r) => r.nim));
}

/**
 * One read of an account's saves (both classes, the active modules, Rekap
 * BAP). Null when the robot is off or the account isn't connected.
 */
export async function antreBaca(
    db: Db,
    akunNim: string,
    oleh: string,
    /** semua: the whole semester's modules; tambah: one more module to read. */
    opsi: { semua?: boolean; modul?: number[]; tambah?: number } = {},
): Promise<number | null> {
    const aturan = await aturanRobot(db);
    if (!aturan.nyala || !aturan.kunci) return null;
    const akses = await aksesDari(db, akunNim);
    if (!akses || akses.status !== "aktif") return null;
    // A read still waiting is replaced, so its modules come along (a press of
    // Periksa Sekarang never narrows a queued whole-semester read).
    const menunggu = await db
        .select({ isi: seelabsTugas.isi })
        .from(seelabsTugas)
        .where(
            and(eq(seelabsTugas.jenis, "baca"), eq(seelabsTugas.akunNim, akunNim), eq(seelabsTugas.status, "antre")),
        );
    const modul = [
        ...new Set([
            ...(opsi.modul ?? (await modulAktif(db, !!opsi.semua))),
            ...(opsi.tambah ? [opsi.tambah] : []),
            ...menunggu.flatMap((t) => ((t.isi as { modul?: number[] }).modul ?? []).filter(Number.isInteger)),
        ]),
    ].sort((a, b) => a - b);
    // Before the semester's first session no module is active, but a press of
    // Periksa Sekarang still reads Rekap BAP; the agent needs a module, so 1
    // comes along (the timer passes its modules and never gets here empty).
    if (!modul.length) modul.push(1);
    return antre(db, {
        jenis: "baca",
        akunNim,
        oleh,
        isi: { praktikum: Object.values(PRAKTIKUM_SEELABS), modul, bap: true },
    });
}

/** The heartbeat's hook: queues the reads that are due (never throws). */
export async function bacaBilaPerlu(db: Db, sekarang = new Date()): Promise<void> {
    try {
        const aturan = await aturanRobot(db);
        if (!aturan.nyala || !aturan.kunci) return;
        const jadwal = await bacaJadwal(db);
        const akun = await db.select({ nim: seelabsAkses.nim, status: seelabsAkses.status }).from(seelabsAkses);
        const malam = waktunyaMalam(sekarang, jadwal.malam);
        const jedaMs = malam ? 0 : jedaBaca(sekarang, await nilaiBergerak(db, sekarang));
        if (jedaMs === null) return;
        const nims = malam
            ? akun.filter((a) => a.status === "aktif").map((a) => a.nim)
            : akunPerluBaca({
                  akun,
                  terakhir: jadwal.terakhir,
                  jedaMs,
                  sekarang,
                  sibuk: await akunSibuk(db),
              });
        if (!nims.length) return;
        const modul = await modulAktif(db, malam);
        if (!modul.length) return;
        for (const nim of nims) await antreBaca(db, nim, "robot", { modul });
        const pada = sekarang.toISOString();
        await tulisSet(
            db,
            KUNCI_ROBOT.baca,
            {
                terakhir: { ...jadwal.terakhir, ...Object.fromEntries(nims.map((n) => [n, pada])) },
                malam: malam ? hariIniWib() : jadwal.malam,
            } satisfies JadwalBaca,
            null,
        );
    } catch (e) {
        console.error("[api/seelabs-baca] queueing reads failed:", e);
    }
}

/** Accounts read for one press of Periksa Sekarang (Task 7 widens it to lent accounts). */
export async function akunAktif(db: Db, nims: string[]): Promise<string[]> {
    if (!nims.length) return [];
    const rows = await db
        .select({ nim: seelabsAkses.nim })
        .from(seelabsAkses)
        .where(and(inArray(seelabsAkses.nim, nims), eq(seelabsAkses.status, "aktif")));
    return rows.map((r) => r.nim);
}

/** The accounts one press of Periksa Sekarang reads: mine, and every account
 *  my groups of the last 14 days were paid through (a lender's). */
export async function akunUntukPeriksa(db: Db, nim: string): Promise<string[]> {
    const sejak = tambahHari(hariIniWib(), -14);
    const lewat = await db
        .select({ akun: unitBayar.nimAkunSeelabs })
        .from(unitBayar)
        .where(and(eq(unitBayar.nimPenilai, nim), gte(unitBayar.tanggal, sejak)));
    const nims = [nim, ...lewat.map((r) => r.akun).filter((a): a is string => !!a)];
    return akunAktif(db, [...new Set(nims)]);
}
