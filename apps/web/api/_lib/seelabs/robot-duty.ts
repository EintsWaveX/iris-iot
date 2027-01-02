/**
 * Input Jaga: the teaching slots an Asisten registers on SeeLabs, and the robot's once-a-day work.
 */
// ===== Imports =====

import { and, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import type { Db } from "../../../src/lib/db.js";
import { semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { hariIniWib } from "../../../src/lib/schedule/timetable.js";
import { asisten, jadwal, penugasanSlot, seelabsAkses, seelabsTugas } from "../../../src/lib/schema.js";
import { KUNCI_ROBOT, sidikJaga, slotJaga, type KelompokTarik } from "../../../src/lib/seelabs/robot.js";
import { tulisSet } from "../tp/stored-settings.js";
import { aksesDari, antre, aturanRobot, bacaKunci } from "./robot-queue.js";

// ===== Functions =====

/** Seated covers (Substitute or Volunteer with a group, accepted) on a
 *  date from today on. */
const tutupanKini = () =>
    and(
        eq(penugasanSlot.status, "diterima"),
        isNotNull(penugasanSlot.kelompokNomor),
        gte(penugasanSlot.tanggal, hariIniWib()),
    );

/** The weekly slots an Asisten teaches this semester, from jadwal, and each
 *  slot they cover on a date still to come: SeeLabs takes scores on an
 *  off-shift once it's in Input Jaga, within its rules.
 *  A cover's slot stays registered after the date (jaga never removes). */
async function mengajar(db: Db, nim: string) {
    const [orang] = await db.select({ kode: asisten.kode }).from(asisten).where(eq(asisten.nim, nim)).limit(1);
    if (!orang) return [];
    const semester = semesterDariTanggal(hariIniWib());
    const [rows, tutup] = await Promise.all([
        db
            .select({
                id: jadwal.id,
                hari: jadwal.hari,
                slot: jadwal.slot,
                kelas: jadwal.kelas,
                asisten: jadwal.asisten,
                status: jadwal.status,
            })
            .from(jadwal)
            .where(eq(jadwal.semester, semester)),
        db
            .select({ jadwalId: penugasanSlot.jadwalId })
            .from(penugasanSlot)
            .where(and(eq(penugasanSlot.nim, nim), tutupanKini())),
    ]);
    const kode = orang.kode.toUpperCase();
    const ditutup = new Set(tutup.map((t) => t.jadwalId));
    return rows
        .filter(
            (r) =>
                r.status !== "kosong" && (r.asisten.some((k) => k.trim().toUpperCase() === kode) || ditutup.has(r.id)),
        )
        .map((r) => ({ hari: r.hari, slot: r.slot, kelas: r.kelas }));
}

/**
 * After covers change (Jadwal, Tim › Penugasan): the jaga check for every
 * connected account seated as a cover on a date still to come, so the
 * cover's shift is in Input Jaga before their scores go out. It signs in
 * only where the wanted slots changed. Runs after the answer; a failure
 * here only logs.
 */
export async function jagaPengganti(db: Db): Promise<void> {
    try {
        const aturan = await aturanRobot(db);
        if (!aturan.nyala || !aturan.kunci) return;
        const rows = await db
            .selectDistinct({ nim: penugasanSlot.nim })
            .from(penugasanSlot)
            .innerJoin(seelabsAkses, eq(seelabsAkses.nim, penugasanSlot.nim))
            .where(and(tutupanKini(), eq(seelabsAkses.status, "aktif")));
        for (const r of rows) await antreJaga(db, r.nim, "robot", false);
    } catch (err) {
        console.error("[seelabs-robot] cover jaga check failed:", err);
    }
}

/** Input Jaga: one job per praktikum with slots, only when the wanted slots changed (or paksa). */
export async function antreJaga(db: Db, nim: string, oleh: string, paksa: boolean) {
    const akses = await aksesDari(db, nim);
    if (!akses || akses.status !== "aktif") return { antre: false as const, alasan: "akun_belum_terhubung" };
    const tarik =
        (await bacaKunci<{ kelompok?: Record<string, KelompokTarik[]> }>(db, KUNCI_ROBOT.kelompok))?.kelompok ?? {};
    const { perPraktikum, tanpaMinggu } = slotJaga(await mengajar(db, nim), tarik);
    const sidik = sidikJaga(perPraktikum);
    if (!perPraktikum.size) return { antre: false as const, alasan: "tanpa_slot", tanpaMinggu };
    if (!paksa && akses.jagaSidik === sidik) return { antre: false as const, alasan: "sama", tanpaMinggu };
    // The same set already waiting or running (the sidik is kept only once
    // the PC reports): every Jadwal or Penugasan save checks covers now.
    if (!paksa) {
        const [menunggu] = await db
            .select({ id: seelabsTugas.id })
            .from(seelabsTugas)
            .where(
                and(
                    eq(seelabsTugas.jenis, "jaga"),
                    eq(seelabsTugas.akunNim, nim),
                    inArray(seelabsTugas.status, ["antre", "diambil"]),
                    sql`${seelabsTugas.isi}->>'sidik' = ${sidik}`,
                ),
            )
            .limit(1);
        if (menunggu) return { antre: false as const, alasan: "sama", tanpaMinggu };
    }
    const tugas: number[] = [];
    for (const [praktikum, slot] of perPraktikum)
        tugas.push(
            await antre(db, {
                jenis: "jaga",
                akunNim: nim,
                oleh,
                klp: String(praktikum),
                isi: { praktikum, slot, sidik },
            }),
        );
    return { antre: true as const, tugas, tanpaMinggu };
}

/**
 * The day's robot chores, from the first beat after 06:00 WIB: pull the KLP
 * list with the account that last pulled it, then the jaga check for every
 * connected account (it signs in only where the wanted slots changed).
 */
export async function harianBilaPerlu(db: Db): Promise<void> {
    const hari = hariIniWib();
    const jam = Number(
        new Intl.DateTimeFormat("en-GB", {
            timeZone: "Asia/Jakarta",
            hour: "2-digit",
            hour12: false,
        }).format(new Date()),
    );
    if (jam < 6) return;
    const aturan = await aturanRobot(db);
    if (!aturan.nyala || !aturan.kunci) return;
    if ((await bacaKunci<string>(db, KUNCI_ROBOT.harian)) === hari) return;
    await tulisSet(db, KUNCI_ROBOT.harian, hari, null);

    const tarik = await bacaKunci<{ oleh?: string }>(db, KUNCI_ROBOT.kelompok);
    if (tarik?.oleh) {
        const a = await aksesDari(db, tarik.oleh);
        if (a?.status === "aktif")
            await antre(db, {
                jenis: "kelompok",
                akunNim: tarik.oleh,
                oleh: "robot",
                isi: { praktikum: [237, 238] },
            });
    }
    for (const a of await db
        .select({ nim: seelabsAkses.nim })
        .from(seelabsAkses)
        .where(eq(seelabsAkses.status, "aktif")))
        await antreJaga(db, a.nim, "robot", false);
}
