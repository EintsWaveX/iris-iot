/**
 * The PC's side of the queue, over its heartbeat (api/agent): it takes jobs and hands in results.
 */
// ===== Imports =====

import { and, asc, eq, inArray, lte, ne, or, sql } from "drizzle-orm";
import { writeAudit } from "../../../src/lib/auth.js";
import type { Db } from "../../../src/lib/db.js";
import { asisten, seelabsAkses, seelabsEkspor, seelabsTugas, server } from "../../../src/lib/schema.js";
import { dasarDariBaris } from "../../../src/lib/seelabs/readback.js";
import {
    bacaInfoSeelabs,
    BATAS_DIAMBIL_DETIK,
    GALAT_ROBOT,
    jenisDiambil,
    KUNCI_ROBOT,
    PROTOKOL_ROBOT,
    setelahGagal,
    statusAksesSetelah,
    type AlamatSeelabs,
    type BarisRobot,
    type JenisTugas,
    type KunciRobot,
    type StatusAkses,
} from "../../../src/lib/seelabs/robot.js";
import { siarkan } from "../shared/broadcast.js";
import { pgErrorCode } from "../shared/http.js";
import { LABEL_SEGEL } from "../shared/secrets-rekey.js";
import { buka } from "../shared/secrets.js";
import { tulisSet } from "../tp/stored-settings.js";
import { antreBaca } from "./readback-queue.js";
import { bacaBukti, terimaBaca } from "./readback.js";
import { aksesDari, akunMasihSah, aturanRobot, pindahAkun } from "./robot-queue.js";

// ===== Types =====

interface TugasPc {
    id: number;
    jenis: string;
    akun: string;
    pengguna: string;
    segel: string;
    alamat: AlamatSeelabs;
    isi: Record<string, unknown>;
    token?: string;
}

interface HasilMasuk {
    id: number;
    status: "selesai" | "gagal";
    kode?: string;
    rinci?: string;
    bukti?: Record<string, unknown>;
}

// ===== Constants =====

const KLAIM_PER_DENYUT = 5;

// ===== Functions =====

/** This server's agent protocol when it is the approved robot, speaks protocol 6 and still
 *  has the approved key; else null. */
async function pcRobot(db: Db, serverId: number, kunci: KunciRobot | null): Promise<number | null> {
    if (!kunci || kunci.serverId !== serverId) return null;
    const [s] = await db.select({ info: server.infoSistem }).from(server).where(eq(server.id, serverId)).limit(1);
    const info = s?.info as { protokol?: number } | null;
    const protokol = info?.protokol ?? 0;
    return protokol >= PROTOKOL_ROBOT && bacaInfoSeelabs(info)?.sidik === kunci.sidik ? protokol : null;
}

/**
 * Jobs a PC could take now, for the heartbeat's pace: "kerja" (a save or
 * another job someone waits on: the fast pace), "baca" (only reads, which
 * run every minute: a quarter-minute pace), or null.
 */
export async function adaTugasRobot(db: Db, serverId: number): Promise<"kerja" | "baca" | null> {
    const aturan = await aturanRobot(db);
    if (!aturan.nyala || aturan.kunci?.serverId !== serverId) return null;
    // Only kinds this agent can take, or an old agent would beat fast forever.
    const protokol = await pcRobot(db, serverId, aturan.kunci);
    if (protokol === null) return null;
    const rows = await db
        .select({ jenis: seelabsTugas.jenis })
        .from(seelabsTugas)
        .where(
            and(
                inArray(seelabsTugas.status, ["antre", "diambil"]),
                inArray(seelabsTugas.jenis, jenisDiambil(protokol)),
                lte(seelabsTugas.jalanPada, new Date()),
            ),
        )
        .orderBy(sql`(${seelabsTugas.jenis} = 'baca')`)
        .limit(1);
    return rows.length ? (rows[0].jenis === "baca" ? "baca" : "kerja") : null;
}

/**
 * Claims up to KLAIM_PER_DENYUT due jobs for the robot PC, each with its
 * account's seal unwrapped. A job whose seal was made for another key, or
 * can't be unwrapped, fails here as segel_rusak and never leaves the site.
 */
export async function ambilTugas(db: Db, serverId: number): Promise<TugasPc[]> {
    const aturan = await aturanRobot(db);
    const protokol = aturan.nyala ? await pcRobot(db, serverId, aturan.kunci) : null;
    if (protokol === null) return [];
    await sapuDiambil(db);

    // A job kind this agent doesn't know waits for its update (baca needs 8).
    const jenis = jenisDiambil(protokol);
    const klaimDari = async (daftar: JenisTugas[], batas: number): Promise<number[]> => {
        const klaim = await db.execute<{ id: number }>(sql`
      UPDATE seelabs_tugas SET status = 'diambil', diambil = now(), server_id = ${serverId}
      WHERE id IN (
        SELECT id FROM seelabs_tugas WHERE status = 'antre' AND jalan_pada <= now()
          AND jenis IN (${sql.join(
              daftar.map((j) => sql`${j}`),
              sql`, `,
          )})
        ORDER BY jalan_pada, id LIMIT ${batas} FOR UPDATE SKIP LOCKED
      ) RETURNING id`);
        return (
            (klaim as unknown as { rows?: { id: number }[] }).rows?.map((r) => r.id) ??
            (klaim as unknown as { id: number }[]).map((r) => r.id)
        );
    };
    // Every account is read every minute: saves and the other
    // jobs go first, and a read only when this server holds none, so a save
    // never waits behind more than one read.
    const kerja = jenis.filter((j) => j !== "baca");
    const ids = kerja.length ? await klaimDari(kerja, KLAIM_PER_DENYUT) : [];
    if (jenis.includes("baca")) {
        const [dipegang] = await db
            .select({ id: seelabsTugas.id })
            .from(seelabsTugas)
            .where(
                and(
                    eq(seelabsTugas.jenis, "baca"),
                    eq(seelabsTugas.status, "diambil"),
                    eq(seelabsTugas.serverId, serverId),
                ),
            )
            .limit(1);
        if (!dipegang) ids.push(...(await klaimDari(["baca"], 1)));
    }
    if (!ids.length) return [];

    const rows = await db
        .select({ t: seelabsTugas, a: seelabsAkses, akun: asisten.seelabsAkun })
        .from(seelabsTugas)
        .leftJoin(seelabsAkses, eq(seelabsAkses.nim, seelabsTugas.akunNim))
        .leftJoin(asisten, eq(asisten.nim, seelabsTugas.akunNim))
        .where(inArray(seelabsTugas.id, ids))
        .orderBy(sql`(${seelabsTugas.jenis} = 'baca')`, asc(seelabsTugas.id));
    const keluar: TugasPc[] = [];
    for (const { t, a, akun } of rows) {
        if (!(await akunMasihSah(db, t))) {
            await pindahAkun(db, t, t.oleh);
            continue;
        }
        const segel = a && a.sidikKunci === aturan.kunci!.sidik ? buka(a.segel, a.nim, LABEL_SEGEL) : null;
        if (!segel || (a!.status === "ditolak" && t.jenis !== "uji")) {
            const kode = !segel ? "segel_rusak" : "ditolak";
            await db
                .update(seelabsTugas)
                .set({ status: "gagal", galatKode: kode, selesai: new Date() })
                .where(eq(seelabsTugas.id, t.id));
            if (a && !segel)
                await db.update(seelabsAkses).set({ status: "kunci_lain" }).where(eq(seelabsAkses.nim, a.nim));
            continue;
        }
        keluar.push({
            id: t.id,
            jenis: t.jenis,
            akun: t.akunNim,
            pengguna: akun || t.akunNim,
            segel,
            alamat: aturan.alamat,
            isi: t.isi,
            ...(t.token ? { token: t.token } : {}),
        });
    }
    return keluar;
}

/** A claimed job the PC never answered goes back to the queue (or ends after its tries). */
async function sapuDiambil(db: Db): Promise<void> {
    const batas = new Date(Date.now() - BATAS_DIAMBIL_DETIK * 1000);
    const basi = await db
        .select({ id: seelabsTugas.id, percobaan: seelabsTugas.percobaan })
        .from(seelabsTugas)
        .where(and(eq(seelabsTugas.status, "diambil"), lte(seelabsTugas.diambil, batas)));
    for (const b of basi) {
        const lanjut = setelahGagal("pc_diam", b.percobaan, new Date());
        await db
            .update(seelabsTugas)
            .set({
                ...lanjut,
                galatKode: "pc_diam",
                ...(lanjut.status === "gagal" ? { selesai: new Date() } : {}),
            })
            .where(and(eq(seelabsTugas.id, b.id), eq(seelabsTugas.status, "diambil")));
    }
}

function bacaHasil(v: unknown): HasilMasuk | null {
    if (typeof v !== "object" || v === null) return null;
    const h = v as Record<string, unknown>;
    if (typeof h.id !== "number" || (h.status !== "selesai" && h.status !== "gagal")) return null;
    const kode =
        typeof h.kode === "string" && (GALAT_ROBOT as readonly string[]).includes(h.kode)
            ? h.kode
            : h.status === "gagal"
              ? "bentuk_berubah"
              : undefined;
    const bukti =
        typeof h.bukti === "object" && h.bukti !== null && !Array.isArray(h.bukti)
            ? (h.bukti as Record<string, unknown>)
            : undefined;
    if (bukti && JSON.stringify(bukti).length > 200_000) return null;
    return {
        id: h.id,
        status: h.status,
        kode,
        rinci: typeof h.rinci === "string" ? h.rinci.slice(0, 300) : undefined,
        bukti,
    };
}

/** The PC's results from `hasilSeelabs`; returns true when anything changed. */
export async function terimaHasil(db: Db, serverId: number, masuk: unknown): Promise<boolean> {
    if (!Array.isArray(masuk) || !masuk.length) return false;
    let berubah = false;
    for (const item of masuk.slice(0, 50)) {
        const h = bacaHasil(item);
        if (!h) continue;
        const [t] = await db
            .select()
            .from(seelabsTugas)
            .where(
                and(eq(seelabsTugas.id, h.id), eq(seelabsTugas.serverId, serverId), eq(seelabsTugas.status, "diambil")),
            )
            .limit(1);
        if (!t) continue;
        // A read comes once a minute for each account: it wakes the pages only
        // when it changed something, or failed for good.
        if (t.jenis !== "baca") berubah = true;
        const akses = await aksesDari(db, t.akunNim);
        const sekarang = new Date();

        if (h.status === "selesai") {
            // A read's bukti is every group's scores and the whole Rekap BAP: it
            // lands in seelabs_baca, the job keeps only the counts.
            const baca = t.jenis === "baca" ? bacaBukti(h.bukti) : null;
            await db
                .update(seelabsTugas)
                .set({
                    status: "selesai",
                    bukti:
                        t.jenis === "baca"
                            ? { kelompok: baca?.nilai.length ?? 0, bap: baca?.bap?.length ?? null }
                            : (h.bukti ?? {}),
                    token: null,
                    galatKode: null,
                    galatRinci: null,
                    selesai: sekarang,
                })
                .where(eq(seelabsTugas.id, t.id));
            if (akses && statusAksesSetelah(null, akses.status as StatusAkses) !== akses.status) berubah = true;
            if (akses)
                await db
                    .update(seelabsAkses)
                    .set({
                        status: statusAksesSetelah(null, akses.status as StatusAkses),
                        galat: null,
                        berhasilPada: sekarang,
                        ...(t.jenis === "uji" ? { diujiPada: sekarang } : {}),
                        ...(t.jenis === "jaga" && typeof t.isi.sidik === "string" ? { jagaSidik: t.isi.sidik } : {}),
                    })
                    .where(eq(seelabsAkses.nim, t.akunNim));
            // An account that has just become active was never read, so what
            // SeeLabs already holds for it (scores typed there by hand) stays unknown
            // until the timer's next pass, which can be 30 minutes or the night away.
            // Its first read goes in now, over the whole semester (NAT).
            if (akses && akses.status !== "aktif" && t.jenis !== "baca")
                await antreBaca(db, t.akunNim, "robot", { semua: true }).catch((e) =>
                    console.error("[seelabs-baca] first read after connecting failed:", t.akunNim, e),
                );
            if (t.jenis === "nilai") await tandaiTersimpan(db, t);
            if (t.jenis === "baca") {
                if (baca) {
                    const ubah = await terimaBaca(db, t, baca).catch((e) => {
                        console.error("[seelabs-baca] read-back failed:", t.id, e);
                        return false;
                    });
                    if (ubah) berubah = true;
                } else console.error("[seelabs-baca] read result has the wrong shape:", t.id);
                // Reads run every minute: finished ones go after an hour, failed
                // ones (the Admin log shows them) after two days.
                await db
                    .delete(seelabsTugas)
                    .where(
                        and(
                            eq(seelabsTugas.jenis, "baca"),
                            or(
                                and(
                                    inArray(seelabsTugas.status, ["selesai", "batal"]),
                                    lte(seelabsTugas.dibuat, new Date(sekarang.getTime() - 3_600_000)),
                                ),
                                and(
                                    eq(seelabsTugas.status, "gagal"),
                                    lte(seelabsTugas.dibuat, new Date(sekarang.getTime() - 2 * 86_400_000)),
                                ),
                            ),
                        ),
                    );
            }
            if (t.jenis === "kelompok" && h.bukti?.kelompok)
                await tulisSet(
                    db,
                    KUNCI_ROBOT.kelompok,
                    { pada: sekarang.toISOString(), oleh: t.akunNim, kelompok: h.bukti.kelompok },
                    t.oleh,
                );
            continue;
        }

        const kode = h.kode ?? "bentuk_berubah";
        const lanjut = setelahGagal(kode, t.percobaan, sekarang);
        if (lanjut.status === "gagal") berubah = true;
        const isi = { ...lanjut, galatKode: kode, galatRinci: h.rinci ?? null, bukti: h.bukti ?? null };
        try {
            await db
                .update(seelabsTugas)
                .set({
                    ...isi,
                    ...(lanjut.status === "gagal" ? { selesai: sekarang, token: null } : {}),
                })
                .where(eq(seelabsTugas.id, t.id));
        } catch (err) {
            // Only one waiting job per account and group may exist (seelabs_tugas_satu_antre). A failed
            // job that wants its retry slot while a twin already waits there is finished instead; left
            // to throw, it failed every heartbeat of the server and no command ever reached it.
            if (lanjut.status !== "antre" || pgErrorCode(err) !== "23505") throw err;
            berubah = true;
            await db
                .update(seelabsTugas)
                .set({ ...isi, status: "gagal", selesai: sekarang, token: null })
                .where(eq(seelabsTugas.id, t.id));
        }
        if (akses) {
            const status = statusAksesSetelah(kode, akses.status as StatusAkses);
            if (status !== akses.status) berubah = true;
            await db
                .update(seelabsAkses)
                .set({ status, galat: kode, ...(t.jenis === "uji" ? { diujiPada: sekarang } : {}) })
                .where(eq(seelabsAkses.nim, t.akunNim));
            // A refused password stops every other waiting job of that account: no retry storm.
            if (status === "ditolak")
                await db
                    .update(seelabsTugas)
                    .set({ status: "gagal", galatKode: "ditolak", selesai: sekarang })
                    .where(and(eq(seelabsTugas.akunNim, t.akunNim), eq(seelabsTugas.status, "antre")));
        }
        // A read retries every few minutes on its own: only its last failure is logged.
        if (t.jenis !== "baca" || lanjut.status === "gagal")
            await writeAudit(t.akunNim, "seelabs_tugas", {
                tugas: t.id,
                jenis: t.jenis,
                kode,
                sesiId: t.sesiId,
                nomor: t.kelompokNomor,
            });
    }
    if (berubah) await siarkan(["seelabs", "nilai"]);
    return berubah;
}

/** A verified save marks the group saved once every KLP of that send is in. */
async function tandaiTersimpan(db: Db, t: typeof seelabsTugas.$inferSelect): Promise<void> {
    if (!t.sesiId || !t.kelompokNomor || !t.sidik) return;
    const [sisa] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(seelabsTugas)
        .where(
            and(
                eq(seelabsTugas.jenis, "nilai"),
                eq(seelabsTugas.sesiId, t.sesiId),
                eq(seelabsTugas.kelompokNomor, t.kelompokNomor),
                eq(seelabsTugas.sidik, t.sidik),
                ne(seelabsTugas.status, "selesai"),
                ne(seelabsTugas.status, "batal"),
            ),
        );
    if ((sisa?.n ?? 0) > 0) return;
    const selesai = await db
        .select({ klp: seelabsTugas.klp, isi: seelabsTugas.isi })
        .from(seelabsTugas)
        .where(
            and(
                eq(seelabsTugas.sesiId, t.sesiId),
                eq(seelabsTugas.kelompokNomor, t.kelompokNomor),
                eq(seelabsTugas.sidik, t.sidik),
                eq(seelabsTugas.status, "selesai"),
            ),
        );
    const klp = selesai.map((r) => r.klp).filter(Boolean);
    // What the save put in SeeLabs: the read-back's baseline.
    const dasar = dasarDariBaris(
        selesai.flatMap((r) => ((r.isi as { baris?: BarisRobot[] }).baris ?? []) as BarisRobot[]),
    );
    const modul = Number((t.isi as { modul?: number }).modul ?? 0);
    await db.insert(seelabsEkspor).values({
        sesiId: t.sesiId,
        kelompokNomor: t.kelompokNomor,
        klp: [...new Set(klp)].join(",") || null,
        modul,
        akunNim: t.akunNim,
        payloadHash: t.sidik,
        disimpanPada: new Date(),
        cara: "robot",
        nilai: dasar,
    });
    await writeAudit(t.akunNim, "seelabs_simpan", {
        sesiId: t.sesiId,
        nomor: t.kelompokNomor,
        akun: t.akunNim,
        cara: "robot",
    });
}
