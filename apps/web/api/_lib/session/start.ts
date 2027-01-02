/**
 * Starting a session, the part that needs no person: POST /api/session
 * (api/session/index.ts) checks who may start it and calls this, and the
 * lab clock (api/_lib/session/lab-clock.ts) calls it to start a slot at its own time.
 * The rules are the ones that file's header lists; an automatic start
 * (`otomatis`) goes past a soft lab check by itself and logs which checks
 * failed, while a hard refusal stays a refusal.
 *
 * A session never runs past the next slot's automatic start that day
 * (akhirSesiMaks), whatever length was asked for.
 */
// ===== Imports =====

import { and, eq, ne, sql } from "drizzle-orm";
import { writeAudit } from "../../../src/lib/auth.js";
import type { Db } from "../../../src/lib/db.js";
import { isKelas } from "../../../src/lib/language.js";
import { hariDariTanggal, semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { KELOMPOK_MAKS, SESI_CAP_DETIK } from "../../../src/lib/schedule/timetable.js";
import type { MingguSlot } from "../../../src/lib/schedule/week.js";
import { pengaturan, rosterSusulan, sesi } from "../../../src/lib/schema.js";
import {
    bolehParalel,
    cukupNomor,
    kelompokDariBaru,
    kelompokTerpakai,
    rentangKelompok,
} from "../../../src/lib/session/parallel.js";
import { sesiBerjalanSemua } from "../../../src/lib/session/sessions.js";
import { ALASAN_PAKSA_MIN, gagalMulai } from "../../../src/lib/session/start-check.js";
import {
    bacaJumlahKelompok,
    jendelaSlot,
    jendelaValid,
    menitSekarangWib,
} from "../../../src/lib/session/start-rules.js";
import { bacaModeTot } from "../../../src/lib/session/tot-setting.js";
import { akhirSesiMaks } from "../../../src/lib/team/teaching-attendance.js";
import { tutupPerburuan } from "../hunt/hunt-switch.js";
import { jadwalUntuk, muatMinggu } from "../schedule/week.js";
import { pgErrorCode } from "../shared/http.js";
import { kunciSlot, kunciSusulan, muatKonteks, pastikanBaris, tanggalWib } from "../team/teaching-attendance.js";
import { isiTpSesi } from "../tp/tp.js";
import { siapkanSesiDariJadwal } from "./assignment.js";
import { catatKejadian } from "./incident-log.js";
import { salinRosterKeSesi, type SumberRoster } from "./roster.js";
import { cekSiapMulai } from "./start-check.js";
import type { JadwalRow } from "../../../src/lib/schema/schedule.js";
import type { SesiRow } from "../../../src/lib/schema/session.js";

// ===== Types =====

interface MulaiInput {
    jenis: "reguler" | "susulan" | "tot";
    tanggal: string;
    mulai: string;
    modul: number;
    slot: number | null;
    /** A susulan draft (status terjadwal) to start instead of a new row. */
    draftId: number | null;
    /** The class type asked for, or null for the schedule's. */
    kelasDiminta: unknown;
    /** Asked length; the next slot's automatic start may cut it shorter. */
    durasiMenit: number;
    /** The group count as sent, checked here (absent: the slot's or draft's own). */
    jumlahKelompok?: unknown;
    butuhAp: boolean;
    paksa: string;
    otomatis?: boolean;
    /** The lab clock's now; a request uses the real one. */
    now?: Date;
}

type MulaiHasil =
    | {
          ok: true;
          created: SesiRow;
          /** Sessions this start ended (none when it runs alongside them). */
          demoted: { id: number; modul: number }[];
          disalin: number;
          persiapan: { kelas: string; ditugaskan: number };
          /** The slot's attendance key and who it expects, for checking the starter in. */
          hadir: { kunci: string; diharapkan: Set<string>; izin: Set<string> } | null;
      }
    | { ok: false; kode: string; extra?: Record<string, unknown> };

/** May the person asking start this scheduled slot? Asked once the slot's
 *  week is known, before the start window, as the route always did. */
type BolehSlot = (slotRow: JadwalRow | null, minggu: MingguSlot | undefined) => boolean;

// ===== Constants =====

/** The advisory lock every session start (and Lanjutkan) takes first: one at a time picks a group range. */
export const KUNCI_MULAI = 715_2026;

/** The automatic start's reason in the audit log and the session's events. */
const ALASAN_OTOMATIS = "Dimulai otomatis";

// ===== Functions =====

/** Thrown inside the start's transaction to undo it: these NIMs already sit in a running session. */
class NimBentrok extends Error {
    constructor(readonly nim: string[]) {
        super("nim_bentrok");
    }
}

/** Thrown inside the start's transaction: the lab has `sisa` group numbers left next to the running ones. */
class KelompokPenuh extends Error {
    constructor(readonly sisa: number) {
        super("kelompok_penuh");
    }
}

/** Thrown inside the start's transaction: a TOT practice never ends a session that runs. */
class SesiMasihBerjalan extends Error {}

async function jendelaDefault(db: Db): Promise<number> {
    const [row] = await db
        .select({ nilai: pengaturan.nilai })
        .from(pengaturan)
        .where(eq(pengaturan.kunci, "jendela_mulai_default"))
        .limit(1);
    return jendelaValid(row?.nilai);
}

/**
 * Starts one session. `aktor` is the NIM in the audit log and the events
 * ("otomatis" for the lab clock). A refusal names its `kode`; `bukan_slotmu`
 * comes only from `bolehSlot`. Errors other than the slot already taken
 * (`sudah_ada`) are thrown.
 */
export async function mulaiSesi(db: Db, m: MulaiInput, aktor: string, bolehSlot?: BolehSlot): Promise<MulaiHasil> {
    const { tanggal, mulai, modul, slot, butuhAp, kelasDiminta } = m;
    const tot = m.jenis === "tot";
    const susulan = m.jenis === "susulan";
    const now = m.now ?? new Date();
    try {
        let draft: SesiRow | null = null;
        if (m.draftId !== null) {
            [draft] = await db.select().from(sesi).where(eq(sesi.id, m.draftId)).limit(1);
            if (!draft || draft.status !== "terjadwal" || draft.jenis !== "susulan") {
                return { ok: false, kode: "draf_tidak_ada" };
            }
            // Without its own roster it would take over whoever the lab's roster still holds, and no one can be added once it runs.
            const [ada] = await db
                .select({ id: rosterSusulan.id })
                .from(rosterSusulan)
                .where(eq(rosterSusulan.sesiId, draft.id))
                .limit(1);
            if (!ada) return { ok: false, kode: "roster_kosong" };
        }

        const slotRow = await jadwalUntuk(db, tanggal, slot);
        if (!susulan && !tot) {
            // A holiday or No Practicum slot doesn't start.
            const minggu = slotRow ? (await muatMinggu(db, [slotRow], tanggal)).get(slotRow.id) : undefined;
            if (minggu?.status === "libur") return { ok: false, kode: "slot_libur" };
            if (minggu?.status === "kosong") return { ok: false, kode: "slot_kosong" };
            if (bolehSlot && !bolehSlot(slotRow, minggu)) {
                return { ok: false, kode: "bukan_slotmu", extra: { hak: "pair" } };
            }
            // The start window, on the lab's clock.
            const jendela = slotRow?.jendelaMulaiMenit ?? (await jendelaDefault(db));
            const hariIni = tanggalWib(now);
            const j = jendelaSlot(mulai, jendela, menitSekarangWib(now));
            const posisi = tanggal === hariIni ? j.posisi : tanggal < hariIni ? "lewat" : "belum";
            if (posisi !== "buka") {
                return {
                    ok: false,
                    kode: "di_luar_jendela",
                    extra: { jendela: { ...j, posisi, menit: jendela } },
                };
            }
        }

        // The lab check (src/lib/session/start-check.ts). Mode TOT's side and a closed
        // module refuse outright; an offline server, a stopped service or the
        // Module 4 hotspot left off can be forced past with a reason, and the
        // lab clock forces past them by itself.
        const { cek, serverId } = await cekSiapMulai({ modul, tot, butuhAp });
        const { keras, lunak } = gagalMulai(cek);
        if (keras.length) {
            const k = keras[0].id === "tot" ? (tot ? "tot_mati" : "mode_tot") : "modul_tertutup";
            return { ok: false, kode: k, extra: { cek, serverId } };
        }
        const paksa = m.otomatis ? ALASAN_OTOMATIS : m.paksa;
        if (lunak.length && paksa.length < ALASAN_PAKSA_MIN) {
            return { ok: false, kode: "belum_siap", extra: { cek, serverId } };
        }
        const dipaksa = lunak.length ? { alasan: paksa, gagal: lunak.map((c) => c.id) } : null;

        // A TOT session has one group per division taking part (the /tot page).
        const jumlahKelompok = tot
            ? (await bacaModeTot()).atur.divisi.length
            : bacaJumlahKelompok(m.jumlahKelompok, draft?.jumlahKelompok ?? slotRow?.jumlahKelompok ?? undefined);
        if (jumlahKelompok === null) return { ok: false, kode: "format_salah" };

        // Never past the next slot's automatic start (Friday's slot 3 is the
        // one where that bites).
        const mulaiPada = now;
        const durasiMenit = Math.min(m.durasiMenit, akhirSesiMaks(tanggal, slot, mulaiPada));

        // Close sessions already past their length first, so they neither count as running here nor hold a
        // group range (src/lib/session/sessions.ts closes them on read).
        await sesiBerjalanSemua();
        const jenis = tot ? ("tot" as const) : susulan ? ("susulan" as const) : ("reguler" as const);
        const hasil = await db.transaction(async (tx) => {
            // One start at a time: two starts in the same moment would read the same running sessions and
            // take the same group range (src/lib/session/parallel.ts).
            await tx.execute(sql`select pg_advisory_xact_lock(${KUNCI_MULAI})`);
            // Parallel sessions (src/lib/session/parallel.ts): next to running reguler/susulan sessions this one runs
            // alongside, its groups after theirs; otherwise it ends every running session, as before.
            const berjalan = await tx
                .select({
                    id: sesi.id,
                    jenis: sesi.jenis,
                    modul: sesi.modul,
                    kelompokDari: sesi.kelompokDari,
                    jumlahKelompok: sesi.jumlahKelompok,
                })
                .from(sesi)
                .where(eq(sesi.status, "berjalan"));
            if (tot && berjalan.length) throw new SesiMasihBerjalan();
            const paralel = bolehParalel({ jenis, modul }, berjalan);
            // One lab: at most KELOMPOK_MAKS groups across every running session.
            if (paralel && !cukupNomor(berjalan, jumlahKelompok, KELOMPOK_MAKS))
                throw new KelompokPenuh(KELOMPOK_MAKS - kelompokTerpakai(berjalan));
            const demotedRows = paralel
                ? []
                : await tx
                      .update(sesi)
                      .set({
                          status: "selesai",
                          selesaiPada: sql`now()`,
                          durasiDetik: sql`extract(epoch from now() - coalesce(${sesi.mulaiPada}, ${sesi.dibuatPada}))::int`,
                      })
                      .where(eq(sesi.status, "berjalan"))
                      .returning({ id: sesi.id, modul: sesi.modul });
            const kelompokDari = paralel ? kelompokDariBaru(berjalan, jumlahKelompok) : 0;
            const nilai = {
                modul,
                butuhAp,
                status: "berjalan" as const,
                mulaiPada,
                durasiMenit,
                jumlahKelompok,
                kelompokDari,
                jenis,
            };
            const [row] = draft
                ? await tx.update(sesi).set(nilai).where(eq(sesi.id, draft.id)).returning()
                : await tx
                      .insert(sesi)
                      .values({ ...nilai, tanggal, mulai, slot })
                      .returning();
            // A TOT session (like a susulan with no roster of its own) copies
            // nothing: the live roster is kept as it is and snapshotted.
            const sumber: SumberRoster =
                !susulan && !tot && slot !== null
                    ? {
                          jenis: "slot",
                          semester: semesterDariTanggal(tanggal),
                          hari: hariDariTanggal(tanggal),
                          slot,
                      }
                    : { jenis: "susulan", sesiId: row.id };
            const salin = await salinRosterKeSesi(
                tx,
                row.id,
                sumber,
                jumlahKelompok,
                paralel
                    ? { dari: kelompokDari, lain: berjalan.map(rentangKelompok), lewatiBentrok: !!m.otomatis }
                    : null,
            );
            // A NIM already in a running session: nothing of this start is kept.
            if ("bentrok" in salin) throw new NimBentrok(salin.bentrok);
            return {
                created: row,
                demoted: demotedRows,
                disalin: salin.disalin,
                dilewati: salin.dilewati,
            };
        });
        const { created, demoted, disalin, dilewati } = hasil;
        if (dilewati.length) await catatKejadian(created.id, "nim_bentrok", { nim: dilewati }, aktor);

        // Class type and one-assistant-per-group prefill from the
        // schedule. Best effort -- a failure here must never undo a session
        // that already started, so it is caught and logged on its own.
        let persiapan: { kelas: string; ditugaskan: number } = { kelas: "reguler", ditugaskan: 0 };
        try {
            persiapan = await siapkanSesiDariJadwal(db, created, isKelas(kelasDiminta) ? kelasDiminta : null);
        } catch (err) {
            console.error("[api/session] schedule prefill failed:", err);
        }

        // TP totals graded before the session go into its table.
        await isiTpSesi(db, created.id);

        const otomatis = m.otomatis ? { otomatis: true } : {};
        await catatKejadian(
            created.id,
            "mulai",
            { modul, slot, jenis: created.jenis, ...otomatis, ...(dipaksa ? { dipaksa } : {}) },
            aktor,
        );
        await writeAudit(aktor, "sesi_mulai", {
            tanggal,
            mulai,
            modul,
            slot,
            butuhAp,
            jenis: created.jenis,
            durasiMenit,
            jumlahKelompok,
            disalin,
            ...persiapan,
            ...otomatis,
            ...(dipaksa ? { dipaksa } : {}),
        });

        // Starting a session never touches the network; the hotspot
        // comes with the Asisten's Mulai Perburuan. A Module 4 session this one
        // replaced closes its hunt so its hotspot doesn't outlive it.
        for (const d of demoted) await tutupPerburuan(d.id, d.modul, aktor);

        // The slot's teaching rows know their session (a TOT session
        // is never judged). Best effort, like the prefill.
        let hadir: { kunci: string; diharapkan: Set<string>; izin: Set<string> } | null = null;
        try {
            const kunci = tot
                ? null
                : susulan
                  ? kunciSusulan(created.id)
                  : slotRow
                    ? kunciSlot(slotRow.id, tanggal)
                    : null;
            // The start writes down who is expected, from who holds a group now.
            const c = kunci ? await muatKonteks(db, kunci, { pemegangSekarang: true }) : null;
            if (kunci && c) {
                await pastikanBaris(db, kunci, { tanggal, jadwalId: slotRow?.id ?? null, sesiId: created.id }, [
                    ...c.diharapkan,
                ]);
                hadir = { kunci, diharapkan: c.diharapkan, izin: c.izin };
            }
        } catch (err) {
            console.error("[api/session] attendance rows failed:", err);
        }

        return { ok: true, created, demoted, disalin, persiapan, hadir };
    } catch (err) {
        if (err instanceof NimBentrok) return { ok: false, kode: "nim_bentrok", extra: { nim: err.nim } };
        if (err instanceof SesiMasihBerjalan) return { ok: false, kode: "sesi_berjalan" };
        if (err instanceof KelompokPenuh) return { ok: false, kode: "kelompok_penuh", extra: { sisa: err.sisa } };
        // Postgres unique_violation on (tanggal, modul, mulai) -- the same
        // slot was already scheduled today.
        if (pgErrorCode(err) !== "23505") throw err;
        // Say which session holds the slot, so the console can offer the
        // right way out: show it if it is already running, or offer to
        // reopen it if it was ended early and is still inside its cap.
        const [lama] = await db
            .select({
                id: sesi.id,
                status: sesi.status,
                mulaiPada: sesi.mulaiPada,
                dibuatPada: sesi.dibuatPada,
            })
            .from(sesi)
            .where(
                and(eq(sesi.tanggal, tanggal), eq(sesi.modul, modul), eq(sesi.mulai, mulai), ne(sesi.status, "batal")),
            )
            .limit(1);
        const mulaiLama = lama ? (lama.mulaiPada ?? lama.dibuatPada).getTime() : 0;
        return {
            ok: false,
            kode: "sudah_ada",
            extra: {
                sesiLama: lama
                    ? {
                          id: lama.id,
                          status: lama.status,
                          bisaDilanjutkan: lama.status === "selesai" && Date.now() - mulaiLama < SESI_CAP_DETIK * 1000,
                      }
                    : null,
            },
        };
    }
}
