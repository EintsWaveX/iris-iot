/**
 * Session and roster queries — "which session is running right now" and
 * "which group does this NIM belong to in it". Kept separate from auth.ts
 * because these are read models other things will also need (a dashboard
 * showing the live session, the eventual layer X-ray) whereas auth.ts is
 * specifically about verifying a login attempt.
 *
 * "Currently running" is the newest session marked status = 'berjalan'; several may run at once (parallel.ts).
 */
// ===== Imports =====

import { and, between, desc, eq, inArray, ne } from "drizzle-orm";
import { getDb } from "../db.js";
import { bacaPerburuanSesi, perburuanBerjalan } from "../hunt/hunt.js";
import { semesterDariTanggal } from "../schedule/parser.js";
import { durasiSesi, hariIniWib, idHuntSusulan, slotToMulai } from "../schedule/timetable.js";
import {
    anggota,
    kelompok,
    pengaturan,
    praktikan,
    rosterKelompok,
    rosterSlot,
    sesi,
    sesiAsisten,
    sesiKelompok,
} from "../schema.js";
import { cacheTunggal } from "../single-cache.js";
import { konteksSesi } from "./context.js";
import { namaKelompok } from "./group-names.js";
import { dalamRentang, dalamSaring, pilihSesi, pilihUntukNomor, rentangKelompok, saringNomor } from "./parallel.js";
import { bacaModeTot } from "./tot-setting.js";
import type { SesiRow } from "../schema/session.js";

// ===== Types =====

interface ResolvedPraktikan {
    nim: string;
    nama: string;
    sesiId: number;
    kelompokId: number;
    kelompokNomor: number;
    kelompokNama: string;
}

interface Berjalan {
    rows: SesiRow[];
    /** Which Asisten hold a group in which running session; filled only when several run. */
    asistenDi: Map<number, Set<string>>;
}

export interface JadwalModul4 {
    hari: string;
    sesi: Array<{
        id: number;
        mulai: string;
        regu: Record<string, { nama: string; aktif: boolean; anggota: Array<{ nim: string; nama: string }> }>;
        /** When the Asisten pressed Mulai Perburuan for this slot's running
         *  session (until Selesai): the PC's hunt starts this round at once,
         *  whatever its clock window says. */
        berburu?: string;
    }>;
}

type SlotJadwal = JadwalModul4["sesi"][number];

// ===== Constants =====

/**
 * Which sessions are running, asked by nearly every request (the banner, sign-in, every console). The server
 * keeps the answer for a second, shared by everyone asking at once, and drops it after every write
 * (lib/single-cache.ts), so a session started or ended shows at once.
 */
export const cacheSesiBerjalan = cacheTunggal(muatSesiBerjalan, (b): Berjalan => ({
    rows: b.rows.map((r) => ({ ...r })),
    asistenDi: b.asistenDi,
}));

// ===== Functions =====

/**
 * Whichever session is marked "berjalan", auto-ending it first if it has
 * already run past its cap: whoever asks what is running never waits for the
 * lab clock's next minute.
 */
export async function currentSesi() {
    const b = await cacheSesiBerjalan.ambil();
    const k = konteksSesi();
    return pilihSesi(b.rows, k ? k.siapa() : null, k?.diminta ?? null, b.asistenDi);
}

/**
 * A session that ended while others still run switches its groups off, so the others' lists and the
 * roster merge of the next start leave them out (src/lib/session/parallel.ts). A lone session ending changes
 * nothing, as before.
 */
export async function serahkanRentang(s: { kelompokDari: number; jumlahKelompok: number }) {
    const r = rentangKelompok(s);
    await getDb()
        .update(kelompok)
        .set({ aktif: false })
        .where(between(kelompok.nomor, r.dari, r.sampai));
}

/** Every running session, newest first (parallel sessions, src/lib/session/parallel.ts). */
export async function sesiBerjalanSemua() {
    return (await cacheSesiBerjalan.ambil()).rows;
}

/** The running Module 4 session: at most one runs (src/lib/session/parallel.ts), whichever else runs too. */
export async function sesiModul4(): Promise<SesiRow | null> {
    return (await sesiBerjalanSemua()).find((s) => s.modul === 4) ?? null;
}

/** The running session that holds stored group `nomor` (several may run); a lone one answers for any. */
export async function sesiUntukNomor(nomor: number): Promise<SesiRow | null> {
    return pilihUntukNomor(await sesiBerjalanSemua(), nomor);
}

async function muatSesiBerjalan(): Promise<Berjalan> {
    const db = getDb();
    const rows = await db.select().from(sesi).where(eq(sesi.status, "berjalan")).orderBy(desc(sesi.dibuatPada));

    const hidup: SesiRow[] = [];
    const habis: SesiRow[] = [];
    for (const row of rows) {
        const startedAt = row.mulaiPada ?? row.dibuatPada;
        const elapsedSec = (Date.now() - startedAt.getTime()) / 1000;
        // The session's own length, not one fixed cap.
        const batasDetik = durasiSesi(row) * 60;
        if (elapsedSec < batasDetik) {
            hidup.push(row);
            continue;
        }
        // Past the cap: the session's canonical end is the cap itself, not
        // whenever this lazy check happened to run, so selesaiPada/durasiDetik
        // record that rather than "now".
        await db
            .update(sesi)
            .set({
                status: "selesai",
                selesaiPada: new Date(startedAt.getTime() + batasDetik * 1000),
                durasiDetik: batasDetik,
            })
            .where(eq(sesi.id, row.id));
        cacheSesiBerjalan.batalkan();
        habis.push(row);
    }
    if (hidup.length) for (const row of habis) await serahkanRentang(row);

    const asistenDi = new Map<number, Set<string>>();
    if (hidup.length > 1) {
        const pegang = await db
            .select({ sesiId: sesiAsisten.sesiId, nim: sesiAsisten.asistenNim })
            .from(sesiAsisten)
            .where(
                inArray(
                    sesiAsisten.sesiId,
                    hidup.map((r) => r.id),
                ),
            );
        for (const p of pegang) {
            if (!p.nim) continue;
            const set = asistenDi.get(p.sesiId) ?? new Set<string>();
            set.add(p.nim);
            asistenDi.set(p.sesiId, set);
        }
    }
    return { rows: hidup, asistenDi };
}

/**
 * Resolve a NIM against whichever session is currently running. Returns
 * null for: no session running, NIM not in any group, or the NIM's group
 * has been deactivated -- either at the roster level (`kelompok.aktif`) or
 * just for this session (`sesi_kelompok.aktif`, e.g. Module 4's beacon
 * exclusion). All refusal cases are deliberately indistinguishable from the
 * return value alone -- the caller decides what to tell the student.
 *
 * Reads the master roster (`anggota` -> `kelompok`), then the running session
 * whose group range holds that group (several may run, src/lib/session/parallel.ts)
 * and its `sesi_kelompok` override, dropping `sesiId` from the roster lookup
 * itself -- which is what makes a roster pasted once visible to every
 * module's session, not just the one it was entered under.
 *
 *
 */
export async function resolvePraktikan(nim: string): Promise<ResolvedPraktikan | null> {
    const semua = await sesiBerjalanSemua();
    if (!semua.length) return null;

    const db = getDb();

    const [row] = await db
        .select({
            nim: anggota.nim,
            nama: anggota.nama,
            kelompokId: kelompok.id,
            kelompokNomor: kelompok.nomor,
            kelompokNama: kelompok.nama,
            kelompokAktif: kelompok.aktif,
        })
        .from(anggota)
        .innerJoin(kelompok, eq(anggota.kelompokId, kelompok.id))
        .where(eq(anggota.nim, nim))
        .limit(1);

    if (!row || !row.kelompokAktif) return null;
    // Parallel sessions (src/lib/session/parallel.ts): the session whose groups hold theirs.
    const running = semua.length === 1 ? semua[0] : semua.find((s) => dalamRentang(row.kelompokNomor, s));
    if (!running) return null;

    const [override] = await db
        .select({ aktif: sesiKelompok.aktif })
        .from(sesiKelompok)
        .where(and(eq(sesiKelompok.kelompokId, row.kelompokId), eq(sesiKelompok.sesiId, running.id)))
        .limit(1);
    if (override && !override.aktif) return null;

    return {
        nim: row.nim,
        nama: row.nama,
        sesiId: running.id,
        kelompokId: row.kelompokId,
        kelompokNomor: row.kelompokNomor,
        kelompokNama: row.kelompokNama,
    };
}

/**
 * The running session a praktikan signs in to (its code is the one they must type): the one holding their
 * group when several run, else whatever currentSesi() answers.
 */
export async function sesiUntukNim(nim: string): Promise<SesiRow | null> {
    const milik = await resolvePraktikan(nim);
    const s = milik ? (await sesiBerjalanSemua()).find((x) => x.id === milik.sesiId) : undefined;
    return s ?? currentSesi();
}

/** The roster lookup without a session (signing in between sessions):
 *  the student's own group, if that group is active on the roster.
 *
 *  The live roster only holds the slot that started last (salinRosterKeSesi
 *  swaps it in), so everyone else is found on this semester's slot roster. */
export async function resolvePraktikanTanpaSesi(nim: string): Promise<Omit<ResolvedPraktikan, "sesiId"> | null> {
    return (await dariRosterHidup(nim)) ?? (await dariRosterSlot(nim)) ?? (await dariCadanganTot(nim));
}

/** While TOT holds the group list, whoever was only in that one (added by hand, a Susulan) is found in what it put away. */
async function dariCadanganTot(nim: string): Promise<Omit<ResolvedPraktikan, "sesiId"> | null> {
    const { cadangan } = await bacaModeTot();
    const a = cadangan?.anggota.find((x) => x.nim === nim);
    const k = a && cadangan?.kelompok.find((x) => x.id === a.kelompokId);
    if (!a || !k?.aktif) return null;
    return { nim, nama: a.nama, kelompokId: k.id, kelompokNomor: k.nomor, kelompokNama: k.nama };
}

async function dariRosterSlot(nim: string): Promise<Omit<ResolvedPraktikan, "sesiId"> | null> {
    const db = getDb();
    const semester = semesterDariTanggal(hariIniWib());
    const [r] = await db
        .select({
            nama: praktikan.nama,
            nomor: rosterSlot.kelompokNomor,
            aktif: rosterKelompok.aktif,
        })
        .from(rosterSlot)
        .innerJoin(praktikan, eq(praktikan.nim, rosterSlot.nim))
        .leftJoin(
            rosterKelompok,
            and(
                eq(rosterKelompok.semester, rosterSlot.semester),
                eq(rosterKelompok.hari, rosterSlot.hari),
                eq(rosterKelompok.slot, rosterSlot.slot),
                eq(rosterKelompok.nomor, rosterSlot.kelompokNomor),
            ),
        )
        .where(and(eq(rosterSlot.semester, semester), eq(rosterSlot.nim, nim)))
        .limit(1);
    if (!r || r.aktif === false) return null;
    // Group ids are shared by every slot's Group N. One that no session has
    // made yet has no journals either, so 0 simply finds none.
    const [k] = await db
        .select({ id: kelompok.id, nama: kelompok.nama })
        .from(kelompok)
        .where(eq(kelompok.nomor, r.nomor))
        .limit(1);
    return {
        nim,
        nama: r.nama,
        kelompokId: k?.id ?? 0,
        kelompokNomor: r.nomor,
        kelompokNama: k?.nama ?? `Kelompok ${r.nomor}`,
    };
}

async function dariRosterHidup(nim: string): Promise<Omit<ResolvedPraktikan, "sesiId"> | null> {
    const [row] = await getDb()
        .select({
            nim: anggota.nim,
            nama: anggota.nama,
            kelompokId: kelompok.id,
            kelompokNomor: kelompok.nomor,
            kelompokNama: kelompok.nama,
            aktif: kelompok.aktif,
        })
        .from(anggota)
        .innerJoin(kelompok, eq(anggota.kelompokId, kelompok.id))
        .where(eq(anggota.nim, nim))
        .limit(1);
    if (!row || !row.aktif) return null;
    return {
        nim: row.nim,
        nama: row.nama,
        kelompokId: row.kelompokId,
        kelompokNomor: row.kelompokNomor,
        kelompokNama: row.kelompokNama,
    };
}

/**
 * Today's Module 4 slots, in the exact shape iris-iot-modul4/server.py's own
 * jadwal_set()/jadwal_muat() already expect (`{hari, sesi: [{id, mulai,
 * regu}]}`) -- so the PC-side import can hand each slot straight
 * to that same validated write path rather than re-deriving it. Includes
 * NIMs: unlike publicRoster() this never reaches a student's browser, only
 * an authenticated agent's heartbeat response, and the PC's own scoreboard
 * already carries NIMs for its assistant-only "papan lengkap" view.
 *
 * Returns null when today has no Module 4 session at all, so the heartbeat
 * handler can skip the field entirely rather than send an empty schedule
 * every single cycle for every server, all day, every day a session isn't
 * even running.
 */
export async function jadwalModul4Hari(tanggal: string): Promise<JadwalModul4 | null> {
    const db = getDb();

    const slots = await db
        .select({
            id: sesi.id,
            slot: sesi.slot,
            mulai: sesi.mulai,
            status: sesi.status,
            kelompokDari: sesi.kelompokDari,
            jumlahKelompok: sesi.jumlahKelompok,
        })
        .from(sesi)
        .where(and(eq(sesi.tanggal, tanggal), eq(sesi.modul, 4), ne(sesi.status, "batal")));
    // Next to another running session the live roster holds its groups too (src/lib/session/parallel.ts).
    const jumlahBerjalan = (await sesiBerjalanSemua()).length;

    type Baris = (typeof slots)[number];
    const withSlot = slots.filter((s): s is Baris & { slot: number } => s.slot !== null);
    // A Module 4 Praktikum Susulan has no slot, so it borrows the
    // nearest free one (idHuntSusulan) and keeps its own start time; before,
    // it never reached the PC and its Praktikan couldn't join the hunt.
    const dipakai = new Set(withSlot.map((s) => s.slot));
    const susulan = slots.filter((s) => s.slot === null).sort((a, b) => a.mulai.localeCompare(b.mulai));
    const semua: (Baris & { slot: number; susulan: boolean })[] = withSlot.map((s) => ({
        ...s,
        susulan: false,
    }));
    for (const s of susulan) {
        const id = idHuntSusulan(s.mulai, dipakai);
        if (id === null) continue;
        dipakai.add(id);
        semua.push({ ...s, slot: id, susulan: true });
    }
    if (semua.length === 0) return null;

    const sesiOut: JadwalModul4["sesi"] = [];
    for (const s of semua) {
        // `regu` is iris-iot-modul4's own wire format (jadwal_set()/jadwal_muat()):
        // renaming the key would break the import on the PC.
        const kelompokSesi: JadwalModul4["sesi"][number]["regu"] = {};
        // An ended session hands its slot back empty: the PC's hunt
        // refuses a NIM that sits in two slots of the day, so a re-run of the
        // same people (a TOT rehearsal, a session ended by mistake) was locked
        // out of the hunt until the ended slot let them go.
        if (s.status === "selesai") {
            sesiOut.push({
                id: s.slot,
                mulai: s.susulan ? s.mulai : (slotToMulai(s.slot) ?? s.mulai),
                regu: kelompokSesi,
            });
            continue;
        }

        const rows = await db
            .select({
                nomor: kelompok.nomor,
                nama: kelompok.nama,
                kelompokAktif: kelompok.aktif,
                sesiAktif: sesiKelompok.aktif,
                nim: anggota.nim,
                anggotaNama: anggota.nama,
            })
            .from(kelompok)
            .leftJoin(anggota, eq(anggota.kelompokId, kelompok.id))
            .leftJoin(sesiKelompok, and(eq(sesiKelompok.kelompokId, kelompok.id), eq(sesiKelompok.sesiId, s.id)));

        const rentang = s.status === "berjalan" ? saringNomor(s, jumlahBerjalan) : null;
        for (const row of rows) {
            if (!dalamSaring(row.nomor, rentang)) continue;
            const key = String(row.nomor);
            if (!kelompokSesi[key]) {
                kelompokSesi[key] = {
                    // The star name when the roster left "Kelompok N" (the hunt's
                    // reveal and headings show it, like the web does), by the
                    // session's own number from 1.
                    nama: namaKelompok(row.nomor - s.kelompokDari, row.nama),
                    aktif: row.kelompokAktif && (row.sesiAktif ?? true),
                    anggota: [],
                };
            }
            if (row.nim) kelompokSesi[key].anggota.push({ nim: row.nim, nama: row.anggotaNama ?? "" });
        }

        // The running session's Mulai Perburuan, while it lasts.
        let berburu: string | undefined;
        if (s.status === "berjalan") {
            const [p] = await db
                .select({ nilai: pengaturan.nilai })
                .from(pengaturan)
                .where(eq(pengaturan.kunci, `perburuan_sesi_${s.id}`))
                .limit(1);
            const h = bacaPerburuanSesi(p?.nilai);
            if (perburuanBerjalan(h)) berburu = h!.mulai!;
        }

        sesiOut.push({
            id: s.slot,
            mulai: s.susulan ? s.mulai : (slotToMulai(s.slot) ?? s.mulai),
            regu: kelompokSesi,
            ...(berburu ? { berburu } : {}),
        });
    }

    sesiOut.sort((a, b) => a.id - b.id);
    // Every unfinished slot above got the same people; the PC refuses a NIM that
    // sits in two slots, so each one stays in the slot that is being played.
    const berjalan = new Set(semua.filter((s) => s.status === "berjalan").map((s) => s.slot));
    return { hari: tanggal, sesi: satuSlotPerNim(sesiOut, berjalan) };
}

/**
 * Each NIM stays in one slot: the one whose hunt is on (`berburu`), else a
 * running session, else the earliest slot. A group that loses all its members
 * to another slot is dropped from this one; a group that never had any stays.
 */
export function satuSlotPerNim(slots: readonly SlotJadwal[], berjalan: ReadonlySet<number>): SlotJadwal[] {
    const urutan = [...slots].sort((a, b) => {
        const rank = (s: SlotJadwal) => (s.berburu ? 0 : berjalan.has(s.id) ? 1 : 2);
        return rank(a) - rank(b) || a.id - b.id;
    });

    const dipakai = new Set<string>();
    const hasil = new Map<number, SlotJadwal>();
    for (const slot of urutan) {
        const regu: SlotJadwal["regu"] = {};
        for (const [nomor, kelompok] of Object.entries(slot.regu)) {
            const anggota = kelompok.anggota.filter((a) => !dipakai.has(a.nim));
            if (anggota.length === 0 && kelompok.anggota.length > 0) continue;
            for (const a of anggota) dipakai.add(a.nim);
            regu[nomor] = { ...kelompok, anggota };
        }
        hasil.set(slot.id, { ...slot, regu });
    }
    return slots.map((s) => hasil.get(s.id)!);
}
