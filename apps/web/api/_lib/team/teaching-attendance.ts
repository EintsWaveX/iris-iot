/**
 * Teaching attendance, server side: an Asisten's own check-in
 * (Masuk), and who stands how on a slot. The rule itself (clock, statuses, cuts) is in
 * src/lib/team/teaching-attendance.ts; this file keeps the rows.
 *
 * A slot is named by its `kunci`: "j:<jadwalId>:<tanggal>" for a scheduled
 * slot, "s:<sesiId>" for a Susulan, so attendance can exist before the
 * session does (the automatic start fills the rows early).
 */
import { and, asc, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { catatKejadian } from "../session/incident-log.js";
import { muatMinggu, muatPengaturanJendela } from "../schedule/week.js";
import { konteksModul } from "../schedule/module-pairing.js";
import { type Db } from "../../../src/lib/db.js";
import {
    asisten,
    audit,
    hadirJam,
    hadirMengajar,
    izin,
    jadwal,
    pengaturan,
    sesi,
    sesiAsisten,
    sesiKejadian,
} from "../../../src/lib/schema.js";
import { writeAudit } from "../../../src/lib/auth.js";
import { bolehPenuh } from "../../../src/lib/rights.js";
import { slotToMulai } from "../../../src/lib/schedule/timetable.js";
import { hariDariTanggal, semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { statusSlotTanggal } from "../../../src/lib/schedule/week.js";
import { orangTanggal, pjTanggal } from "../../../src/lib/schedule/week.js";
import { modulTanggal } from "../../../src/lib/schedule/per-module.js";
import { menitDariJam } from "../../../src/lib/session/start-rules.js";
import {
    akhirSesiMaks,
    baseSlot,
    baseSusulan,
    dinilai,
    potonganPada,
    hitungHadir,
    instanWib,
    potonganHadir,
    type StatusHadir,
    type StatusLive,
} from "../../../src/lib/team/teaching-attendance.js";

/** A check-in may be taken back within this many seconds of the press. */
const BATAL_DETIK = 15;

export interface SlotSaya {
    kunci: string;
    tanggal: string;
    jadwalId: number | null;
    sesiId: number | null;
    slot: number | null;
    /** The clock the check-in is measured from (a PJ's shift included). */
    base: Date;
    diharapkan: boolean;
    izin: boolean;
    pj: string | null;
    sesi: { id: number; status: string } | null;
}

export interface BarisHadir {
    nim: string;
    kode: string;
    nama: string;
    diharapkan: boolean;
    izin: boolean;
    hadirPada: string | null;
    status: StatusLive;
    menit: number | null;
    potong: number;
    nolkanUnit: boolean;
    hitungMangkir: boolean;
    ubah: {
        status: StatusHadir;
        menit: number | null;
        alasan: string | null;
        oleh: string | null;
    } | null;
}

export const kunciSlot = (jadwalId: number, tanggal: string) => `j:${jadwalId}:${tanggal}`;

export const kunciSusulan = (sesiId: number) => `s:${sesiId}`;

type KunciUrai = { jenis: "j"; jadwalId: number; tanggal: string } | { jenis: "s"; sesiId: number };

/** Reads a key back; null when it is neither shape. */
export function uraiKunci(kunci: unknown): KunciUrai | null {
    if (typeof kunci !== "string") return null;
    const j = /^j:(\d+):(\d{4}-\d{2}-\d{2})$/.exec(kunci);
    if (j) return { jenis: "j", jadwalId: Number(j[1]), tanggal: j[2] };
    const s = /^s:(\d+)$/.exec(kunci);
    if (s) return { jenis: "s", sesiId: Number(s[1]) };
    return null;
}

/** WIB date of an instant, "YYYY-MM-DD". */
export const tanggalWib = (now: Date) => new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);

/**
 * Who may act as the slot's PJ: the hadir right (ADS and Admins, on every
 * slot), the slot's PJ code, or the Asisten who made a Susulan.
 */
export function bolehPj(
    orang: {
        tier: string;
        badges: readonly string[];
        divisi?: string | null;
        kode?: string;
        nim?: string;
        hakOverride?: Readonly<Partial<Record<string, boolean>>>;
    },
    ctx: { pj: string | null; pembuat?: string | null; susulan?: boolean },
): boolean {
    if (bolehPenuh({ hakOverride: {}, ...orang } as Parameters<typeof bolehPenuh>[0], "hadir")) return true;
    // A Susulan has no PJ code: the creator, or anyone with the full Pair right.
    if (ctx.susulan && bolehPenuh({ hakOverride: {}, ...orang } as Parameters<typeof bolehPenuh>[0], "pair"))
        return true;
    if (ctx.pj && orang.kode && orang.kode.toUpperCase() === ctx.pj.toUpperCase()) return true;
    return !!ctx.pembuat && !!orang.nim && orang.nim === ctx.pembuat;
}

/** The `bolehPj` context of a loaded slot. */
export const pjCtx = (c: { pj: string | null; pembuat: string | null; jadwalId: number | null }) => ({
    pj: c.pj,
    pembuat: c.pembuat,
    susulan: c.jadwalId === null,
});

export interface Konteks {
    kunci: string;
    tanggal: string;
    jadwalId: number | null;
    sesiId: number | null;
    slot: number | null;
    sesi: { id: number; status: string; modul: number; mulai: string } | null;
    jadwalRow: typeof jadwal.$inferSelect | null;
    /** The slot is a normal teaching day (not a holiday or No Practicum). */
    aktif: boolean;
    /** Base minute without a shift, and the one in force. */
    normal: number;
    baseMenit: number;
    geser: { dariMenit: number; alasan: string; oleh: string; pada: Date } | null;
    pj: string | null;
    pembuat: string | null;
    /** NIMs expected to teach (seated, helping, or holding a Susulan's group). */
    diharapkan: Set<string>;
    /** NIMs excused for this slot. */
    izin: Set<string>;
    orang: Map<string, { nim: string; kode: string; nama: string }>;
}

/**
 * Loads everything the rule needs about one slot; null when the key names
 * nothing. `pemegangSekarang`: a Susulan's expected people from who holds a
 * group now even once it runs (only its start, which writes them down).
 */
export async function muatKonteks(
    db: Db,
    kunci: string,
    opsi: { pemegangSekarang?: boolean } = {},
): Promise<Konteks | null> {
    const u = uraiKunci(kunci);
    if (!u) return null;
    const semua = await db.select({ nim: asisten.nim, kode: asisten.kode, nama: asisten.nama }).from(asisten);
    const orang = new Map(semua.map((o) => [o.nim, o]));
    const nimDariKode = new Map(semua.map((o) => [o.kode.toUpperCase(), o.nim]));

    const [geser] = await db.select().from(hadirJam).where(eq(hadirJam.kunci, kunci)).limit(1);
    const geserOut = geser
        ? { dariMenit: geser.dariMenit, alasan: geser.alasan, oleh: geser.oleh, pada: geser.pada }
        : null;

    if (u.jenis === "j") {
        const [row] = await db.select().from(jadwal).where(eq(jadwal.id, u.jadwalId)).limit(1);
        if (!row) return null;
        const [s] = await db
            .select({ id: sesi.id, status: sesi.status, modul: sesi.modul, mulai: sesi.mulai })
            .from(sesi)
            .where(
                and(
                    eq(sesi.tanggal, u.tanggal),
                    eq(sesi.slot, row.slot),
                    sql`${sesi.status} <> 'batal'`,
                    sql`${sesi.jenis} <> 'tot'`,
                ),
            )
            .orderBy(desc(sesi.id))
            .limit(1);
        const minggu = (await muatMinggu(db, [row], u.tanggal)).get(row.id);
        const diharapkan = new Set<string>();
        const kodes = minggu
            ? orangTanggal(minggu.kursi, minggu.tugas)
            : new Set(row.asisten.map((k) => k.toUpperCase()));
        for (const k of kodes) {
            const nim = nimDariKode.get(k.toUpperCase());
            if (nim) diharapkan.add(nim);
        }
        const iz = new Set<string>();
        for (const x of minggu?.izin ?? []) {
            if (x.status === "dibatalkan") continue;
            iz.add(x.nim);
            diharapkan.add(x.nim);
        }
        const normal = baseSlot(u.tanggal, row.slot);
        return {
            kunci,
            tanggal: u.tanggal,
            jadwalId: row.id,
            sesiId: s?.id ?? null,
            slot: row.slot,
            sesi: s ?? null,
            jadwalRow: row,
            aktif: statusSlotTanggal(row, u.tanggal) === "aktif",
            normal,
            baseMenit: geserOut ? geser.baseMenit : normal,
            geser: geserOut,
            // A cover seated in the default PJ's place acts as PJ that date.
            pj: minggu ? pjTanggal(row.pj, minggu.kursi) : (row.pj ?? null),
            pembuat: null,
            diharapkan,
            izin: iz,
            orang,
        };
    }

    const [s] = await db
        .select({
            id: sesi.id,
            status: sesi.status,
            modul: sesi.modul,
            mulai: sesi.mulai,
            tanggal: sesi.tanggal,
        })
        .from(sesi)
        .where(eq(sesi.id, u.sesiId))
        .limit(1);
    if (!s) return null;
    // A Susulan has no creator column; its draft's audit row names who made it.
    const [dibuat] = await db
        .select({ nim: audit.aktorNim })
        .from(audit)
        .where(and(eq(audit.aksi, "susulan_draf"), sql`(${audit.detail}::jsonb ->> 'sesiId')::int = ${s.id}`))
        .orderBy(asc(audit.id))
        .limit(1);
    // Without a draft row (a Susulan opened straight away), whoever started it made it.
    const [pembuka] = dibuat
        ? []
        : await db
              .select({ nim: sesiKejadian.aktorNim })
              .from(sesiKejadian)
              .where(and(eq(sesiKejadian.sesiId, s.id), eq(sesiKejadian.jenis, "mulai")))
              .limit(1);
    const pembuat = dibuat?.nim ?? pembuka?.nim ?? null;
    // Until it starts, whoever holds a group now and its creator. From the
    // start on, the people its start wrote down (pastikanBaris): a cover who
    // takes over later, or a group moved after the end, is never judged.
    let diharapkan: Set<string>;
    if (s.status === "terjadwal" || opsi.pemegangSekarang) {
        const pegang = await db
            .select({ nim: sesiAsisten.asistenNim })
            .from(sesiAsisten)
            .where(eq(sesiAsisten.sesiId, s.id));
        diharapkan = new Set(pegang.map((p) => p.nim));
        if (pembuat) diharapkan.add(pembuat);
    } else {
        const tercatat = await db
            .select({ nim: hadirMengajar.nim, diharapkan: hadirMengajar.diharapkan })
            .from(hadirMengajar)
            .where(and(eq(hadirMengajar.kunci, kunci), eq(hadirMengajar.diharapkan, true)));
        diharapkan = new Set(tercatat.filter((r) => r.diharapkan).map((r) => r.nim));
    }
    const normal = baseSusulan(s.mulai);
    return {
        kunci,
        tanggal: s.tanggal,
        jadwalId: null,
        sesiId: s.id,
        slot: null,
        sesi: { id: s.id, status: s.status, modul: s.modul, mulai: s.mulai },
        jadwalRow: null,
        aktif: s.status !== "batal",
        normal,
        baseMenit: geserOut ? geser.baseMenit : normal,
        geser: geserOut,
        pj: null,
        pembuat,
        diharapkan,
        izin: new Set(),
        orang,
    };
}

/** The key of the session the room is running (null for a TOT session or one without a slot). */
export async function kunciDariSesi(
    db: Db,
    s: { id: number; tanggal: string; slot: number | null; jenis?: string | null },
): Promise<string | null> {
    if (s.jenis === "tot") return null;
    if (s.jenis === "susulan") return kunciSusulan(s.id);
    if (s.slot === null) return null;
    const [row] = await db
        .select({ id: jadwal.id })
        .from(jadwal)
        .where(
            and(
                eq(jadwal.semester, semesterDariTanggal(s.tanggal)),
                eq(jadwal.hari, hariDariTanggal(s.tanggal)),
                eq(jadwal.slot, s.slot),
            ),
        )
        .limit(1);
    return row ? kunciSlot(row.id, s.tanggal) : null;
}

/** Today's slots (and Susulan) this person is seated in, holds a group in, or is PJ of. */
export async function slotHariIni(db: Db, nim: string, now: Date): Promise<SlotSaya[]> {
    const hariIni = tanggalWib(now);
    if (!dinilai(hariIni)) return [];
    const [saya] = await db.select({ kode: asisten.kode }).from(asisten).where(eq(asisten.nim, nim)).limit(1);
    const kode = saya?.kode.toUpperCase() ?? "";
    const baris = await db
        .select({ id: jadwal.id })
        .from(jadwal)
        .where(and(eq(jadwal.semester, semesterDariTanggal(hariIni)), eq(jadwal.hari, hariDariTanggal(hariIni))));
    const susulan = await db
        .select({ id: sesi.id })
        .from(sesi)
        .where(and(eq(sesi.tanggal, hariIni), eq(sesi.jenis, "susulan"), sql`${sesi.status} <> 'batal'`));
    const kunci = [...baris.map((b) => kunciSlot(b.id, hariIni)), ...susulan.map((s) => kunciSusulan(s.id))];
    const out: SlotSaya[] = [];
    for (const k of kunci) {
        const c = await muatKonteks(db, k);
        if (!c || !c.aktif) continue;
        const diharapkan = c.diharapkan.has(nim);
        const izinKu = c.izin.has(nim);
        const jadiPj = (!!c.pj && c.pj.toUpperCase() === kode) || c.pembuat === nim;
        let pegang = false;
        if (!diharapkan && !jadiPj && c.sesiId !== null) {
            const [p] = await db
                .select({ id: sesiAsisten.id })
                .from(sesiAsisten)
                .where(and(eq(sesiAsisten.sesiId, c.sesiId), eq(sesiAsisten.asistenNim, nim)))
                .limit(1);
            pegang = !!p;
        }
        if (!diharapkan && !izinKu && !jadiPj && !pegang) continue;
        out.push({
            kunci: k,
            tanggal: c.tanggal,
            jadwalId: c.jadwalId,
            sesiId: c.sesiId,
            slot: c.slot,
            base: instanWib(c.tanggal, c.baseMenit),
            diharapkan,
            izin: izinKu,
            pj: c.pj,
            sesi: c.sesi ? { id: c.sesi.id, status: c.sesi.status } : null,
        });
    }
    return out.sort((a, b) => a.base.getTime() - b.base.getTime());
}

/**
 * Makes sure each expected person has a row for the slot and that the rows
 * know their session once it exists. Never touches a check-in.
 */
export async function pastikanBaris(
    db: Db,
    kunci: string,
    ctx: { tanggal: string; jadwalId?: number | null; sesiId?: number | null },
    diharapkan: string[],
): Promise<void> {
    if (diharapkan.length > 0) {
        await db
            .insert(hadirMengajar)
            .values(
                diharapkan.map((nim) => ({
                    kunci,
                    tanggal: ctx.tanggal,
                    jadwalId: ctx.jadwalId ?? null,
                    sesiId: ctx.sesiId ?? null,
                    nim,
                    diharapkan: true,
                })),
            )
            .onConflictDoUpdate({
                target: [hadirMengajar.kunci, hadirMengajar.nim],
                set: { diharapkan: true },
            });
    }
    if (ctx.sesiId) {
        await db.update(hadirMengajar).set({ sesiId: ctx.sesiId }).where(eq(hadirMengajar.kunci, kunci));
    }
}

/** One person's check-in: the first press stands; a second keeps it and answers `sudah`. */
export async function masuk(
    db: Db,
    nim: string,
    kunci: string,
    now: Date = new Date(),
): Promise<
    | { ok: true; hadirPada: string }
    | { ok: false; kode: "tidak_dijadwalkan" | "sudah" | "belum_buka" | "sudah_selesai" }
> {
    // An Asisten on Izin may still check in; the status stays Izin, never cut.
    const slot = (await slotHariIni(db, nim, now)).find((s) => s.kunci === kunci);
    if (!slot) return { ok: false, kode: "tidak_dijadwalkan" };
    const c = await muatKonteks(db, kunci);
    if (!c) return { ok: false, kode: "tidak_dijadwalkan" };
    if (sudahSelesai(c, now)) return { ok: false, kode: "sudah_selesai" };
    const buka = await bukaMasuk(db, c);
    if (buka && now < buka) return { ok: false, kode: "belum_buka" };
    await db
        .insert(hadirMengajar)
        .values({
            kunci,
            tanggal: slot.tanggal,
            jadwalId: slot.jadwalId,
            sesiId: slot.sesiId,
            nim,
            diharapkan: slot.diharapkan,
        })
        .onConflictDoNothing();
    const [r] = await db
        .update(hadirMengajar)
        .set({
            hadirPada: now,
            diubahOleh: nim,
            diubahPada: now,
            ...(slot.sesiId ? { sesiId: slot.sesiId } : {}),
        })
        .where(and(eq(hadirMengajar.kunci, kunci), eq(hadirMengajar.nim, nim), isNull(hadirMengajar.hadirPada)))
        .returning({ hadirPada: hadirMengajar.hadirPada });
    if (!r) return { ok: false, kode: "sudah" };
    return { ok: true, hadirPada: (r.hadirPada ?? now).toISOString() };
}

/** Takes a check-in back, only the person's own and only just after pressing. */
export async function batalMasuk(
    db: Db,
    nim: string,
    kunci: string,
    now: Date = new Date(),
): Promise<{ ok: true } | { ok: false; kode: "tidak_ada" | "terlalu_lama" }> {
    const [r] = await db
        .select({
            hadirPada: hadirMengajar.hadirPada,
            oleh: hadirMengajar.diubahOleh,
            ubah: hadirMengajar.ubahStatus,
        })
        .from(hadirMengajar)
        .where(and(eq(hadirMengajar.kunci, kunci), eq(hadirMengajar.nim, nim)))
        .limit(1);
    if (!r?.hadirPada || r.oleh !== nim || r.ubah) return { ok: false, kode: "tidak_ada" };
    if (now.getTime() - r.hadirPada.getTime() > BATAL_DETIK * 1000) return { ok: false, kode: "terlalu_lama" };
    await db
        .update(hadirMengajar)
        .set({ hadirPada: null, diubahPada: now })
        .where(and(eq(hadirMengajar.kunci, kunci), eq(hadirMengajar.nim, nim)));
    return { ok: true };
}

/** Whether the slot's session is over for the rule: ended, or past its longest run. */
function sudahSelesai(c: Konteks, now: Date): boolean {
    if (c.sesi?.status === "selesai") return true;
    const akhir = akhirSesiMaks(c.tanggal, c.slot, instanWib(c.tanggal, c.baseMenit));
    return now.getTime() >= instanWib(c.tanggal, c.baseMenit).getTime() + akhir * 60000;
}

/** When the check-in opens: the start window's opening (a Susulan: from its
 *  own start); null when the slot has no start clock. */
export async function bukaMasuk(db: Db, c: Konteks): Promise<Date | null> {
    const mulai = c.slot !== null ? slotToMulai(c.slot) : (c.sesi?.mulai ?? null);
    if (!mulai) return null;
    const jendela = c.jadwalRow?.jendelaMulaiMenit ?? (await muatPengaturanJendela(db)).default;
    const m = menitDariJam(mulai) - jendela;
    return Number.isNaN(m) ? null : instanWib(c.tanggal, m);
}

/** A date's module when no session names it: its TP week's module, else the
 *  highest open one (read even while the semester doesn't pair per module). */
export async function modulHari(db: Db, tanggal: string): Promise<number | null> {
    const k = await konteksModul(db, semesterDariTanggal(tanggal), true);
    return modulTanggal({
        tanggal,
        hariIni: tanggal,
        jendela: k.jendela,
        terbuka: k.terbuka,
        tunda: k.tunda,
    }).modul;
}

/** The lab clock's refusal for a slot that never started (api/_lib/session/lab-clock.ts), if any. */
export async function tolakOtomatis(
    db: Db,
    kunci: string,
    tanggal: string,
): Promise<{ kode: string; pada: string } | null> {
    const [r] = await db
        .select({ detail: audit.detail, pada: audit.pada })
        .from(audit)
        .where(
            and(
                eq(audit.aksi, "sesi_otomatis_tolak"),
                gte(audit.pada, instanWib(tanggal, 0)),
                sql`${audit.detail}::jsonb ->> 'kunci' = ${kunci}`,
            ),
        )
        .orderBy(desc(audit.id))
        .limit(1);
    if (!r?.detail) return null;
    const kode = (JSON.parse(r.detail) as { kode?: unknown }).kode;
    return typeof kode === "string" ? { kode, pada: r.pada.toISOString() } : null;
}

/** The cut setting (pengaturan `potongan_telat`), each field falling back by itself. */
export async function muatPotongan(db: Db, tanggal?: string) {
    const [r] = await db
        .select({ nilai: pengaturan.nilai })
        .from(pengaturan)
        .where(eq(pengaturan.kunci, "potongan_telat"))
        .limit(1);
    return potonganPada(r?.nilai, tanggal);
}

/** Everyone's standing in one slot, by the clock and the PJ's overrides. */
export async function statusOrang(db: Db, kunci: string, now: Date, ctxAda?: Konteks | null): Promise<BarisHadir[]> {
    const c = ctxAda ?? (await muatKonteks(db, kunci));
    // Before HADIR_SEJAK nobody is judged: no Mangkir, no cut, no zeroed unit.
    if (!c || !dinilai(c.tanggal)) return [];
    const rows = await db.select().from(hadirMengajar).where(eq(hadirMengajar.kunci, kunci));
    const potongan = await muatPotongan(db, c.tanggal);
    const selesai = sudahSelesai(c, now);
    const base = instanWib(c.tanggal, c.baseMenit);
    const rowOf = new Map(rows.map((r) => [r.nim, r]));
    const semuaNim = new Set([...c.diharapkan, ...c.izin, ...rows.map((r) => r.nim)]);
    const out: BarisHadir[] = [];
    for (const nim of semuaNim) {
        const o = c.orang.get(nim);
        if (!o) continue;
        const r = rowOf.get(nim);
        const diharapkan = c.diharapkan.has(nim) || !!r?.diharapkan;
        // A PJ's own status wins over an izin written earlier by someone else.
        const ubah = r?.ubahStatus ? { status: r.ubahStatus, menit: r.ubahMenit } : null;
        const izinKu = c.izin.has(nim) && !ubah;
        const hitung = hitungHadir({
            hadir: r?.hadirPada ?? null,
            base,
            izin: izinKu,
            diharapkan,
            selesai,
            now,
            ubah,
        });
        const hitungMangkir = r?.hitungMangkir ?? true;
        const { potong, nolkanUnit } = potonganHadir(hitung, hitungMangkir, potongan);
        out.push({
            nim,
            kode: o.kode.toUpperCase(),
            nama: o.nama,
            diharapkan,
            izin: hitung.status === "izin",
            hadirPada: r?.hadirPada ? r.hadirPada.toISOString() : null,
            status: hitung.status,
            menit: hitung.menit,
            potong,
            nolkanUnit,
            hitungMangkir,
            ubah: r?.ubahStatus
                ? {
                      status: r.ubahStatus,
                      menit: r.ubahMenit ?? null,
                      alasan: r.alasan ?? null,
                      oleh: r.diubahOleh ?? null,
                  }
                : null,
        });
    }
    return out.sort((a, b) => a.kode.localeCompare(b.kode));
}

/** Tandai Hadir: the PJ stamps someone's arrival at now (kept if they already checked in). */
export async function tandaiHadir(db: Db, p: { kunci: string; nim: string; oleh: string; now?: Date }): Promise<void> {
    const now = p.now ?? new Date();
    const c = await muatKonteks(db, p.kunci);
    if (!c) return;
    await db
        .insert(hadirMengajar)
        .values({
            kunci: p.kunci,
            tanggal: c.tanggal,
            jadwalId: c.jadwalId,
            sesiId: c.sesiId,
            nim: p.nim,
            diharapkan: c.diharapkan.has(p.nim),
            hadirPada: now,
            diubahOleh: p.oleh,
            diubahPada: now,
        })
        .onConflictDoNothing();
    await db
        .update(hadirMengajar)
        .set({ hadirPada: now, diubahOleh: p.oleh, diubahPada: now })
        .where(and(eq(hadirMengajar.kunci, p.kunci), eq(hadirMengajar.nim, p.nim), isNull(hadirMengajar.hadirPada)));
    await writeAudit(p.oleh, "hadir_tandai", { kunci: p.kunci, nim: p.nim });
    if (c.sesiId) await catatKejadian(c.sesiId, "hadir_tandai", { kunci: p.kunci, nim: p.nim }, p.oleh);
}
