/**
 * Copying a roster into a starting session (Phase 9 Stage 3).
 *
 * Rosters belong to the weekly schedule slot (roster_slot, with each
 * group's running flag and SeeLabs KLP in roster_kelompok) and are reused
 * every week; a Praktikum Susulan has its own one-off roster on its draft
 * session (roster_susulan). Sign-in and scoring still read the practicum's
 * one live roster, `kelompok` and `anggota`, so starting a session rewrites
 * those from the slot's roster and snapshots the result into sesi_anggota,
 * which keeps every past session's groups as they were.
 *
 * `kelompok` rows are only ever updated, never deleted: sesi_kelompok,
 * sesi_asisten and jawaban cascade from them, so deleting one would erase
 * past sessions. Groups past the count are switched off instead.
 *
 * A source roster with nobody in it changes nothing: the live roster stays
 * as it was (the way sessions started before Phase 9), and is snapshotted.
 */
import { and, asc, between, eq, gt, inArray, notInArray, or, sql } from "drizzle-orm";
import type { getDb } from "../../src/lib/db.js";
import {
    anggota,
    kelompok,
    praktikan,
    rosterKelompok,
    rosterSlot,
    rosterSusulan,
    sesiAnggota,
} from "../../src/lib/schema.js";

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type SumberRoster =
    | { jenis: "slot"; semester: string; hari: number; slot: number }
    | { jenis: "susulan"; sesiId: number }
    /** A session's own snapshot, to bring it back (Lanjutkan) next to the running ones. */
    | { jenis: "sesi"; sesiId: number; dari: number };

/** A start next to running sessions: where its groups go, and the ranges it must not touch. */
interface Paralel {
    dari: number;
    lain: { dari: number; sampai: number }[];
    /** The lab clock skips a NIM already in a running session instead of refusing the start. */
    lewatiBentrok: boolean;
}

interface GrupInfo {
    aktif: boolean;
    klp: string | null;
}

/**
 * The roster merge of a parallel start, without the database: the groups to write (stored after `p.dari`,
 * named by their own number from 1), the members to add, and the NIMs already sitting in a running
 * session's group (`sudahDi`: NIM to its stored group number), refused or, for the lab clock, skipped.
 */
export function rencanaParalel(
    orang: Anggota[],
    grupInfo: Map<number, GrupInfo>,
    jumlah: number,
    p: Paralel,
    sudahDi: Map<string, number>,
): {
    grup: { nomor: number; nama: string; aktif: boolean; klp: string | null }[];
    anggota: Anggota[];
    bentrok: string[];
    dilewati: string[];
} {
    const grup = Array.from({ length: jumlah }, (_, i) => {
        const g = grupInfo.get(i + 1);
        return {
            nomor: p.dari + i + 1,
            nama: `Kelompok ${i + 1}`,
            aktif: g?.aktif ?? true,
            klp: g?.klp ?? null,
        };
    });
    const sibuk = (nim: string) => {
        const n = sudahDi.get(nim);
        return n !== undefined && p.lain.some((r) => n >= r.dari && n <= r.sampai);
    };
    const anggota: Anggota[] = [];
    const bentrok: string[] = [];
    const dilewati: string[] = [];
    for (const o of orang) {
        if (o.nomor < 1 || o.nomor > jumlah) continue;
        if (sibuk(o.nim)) (p.lewatiBentrok ? dilewati : bentrok).push(o.nim);
        else anggota.push({ ...o, nomor: p.dari + o.nomor });
    }
    return { grup, anggota, bentrok, dilewati };
}

interface Anggota {
    nomor: number;
    nim: string;
    nama: string;
}

async function bacaSumber(tx: Tx, sumber: SumberRoster) {
    if (sumber.jenis === "slot") {
        const where = and(
            eq(rosterSlot.semester, sumber.semester),
            eq(rosterSlot.hari, sumber.hari),
            eq(rosterSlot.slot, sumber.slot),
        );
        const orang: Anggota[] = await tx
            .select({ nomor: rosterSlot.kelompokNomor, nim: rosterSlot.nim, nama: praktikan.nama })
            .from(rosterSlot)
            .innerJoin(praktikan, eq(praktikan.nim, rosterSlot.nim))
            .where(where)
            .orderBy(asc(rosterSlot.kelompokNomor), asc(rosterSlot.urutan));
        const grup = await tx
            .select({
                nomor: rosterKelompok.nomor,
                aktif: rosterKelompok.aktif,
                klp: rosterKelompok.klpSeelabs,
            })
            .from(rosterKelompok)
            .where(
                and(
                    eq(rosterKelompok.semester, sumber.semester),
                    eq(rosterKelompok.hari, sumber.hari),
                    eq(rosterKelompok.slot, sumber.slot),
                ),
            );
        return { orang, grup };
    }
    if (sumber.jenis === "sesi") {
        const snap = await tx
            .select({ nomor: sesiAnggota.kelompokNomor, nim: sesiAnggota.nim, nama: sesiAnggota.nama })
            .from(sesiAnggota)
            .where(eq(sesiAnggota.sesiId, sumber.sesiId))
            .orderBy(asc(sesiAnggota.kelompokNomor), asc(sesiAnggota.id));
        const orang: Anggota[] = snap.map((o) => ({ ...o, nomor: o.nomor - sumber.dari }));
        return { orang, grup: [] as { nomor: number; aktif: boolean; klp: string | null }[] };
    }
    const orang: Anggota[] = await tx
        .select({
            nomor: rosterSusulan.kelompokNomor,
            nim: rosterSusulan.nim,
            nama: rosterSusulan.nama,
        })
        .from(rosterSusulan)
        .where(eq(rosterSusulan.sesiId, sumber.sesiId))
        .orderBy(asc(rosterSusulan.kelompokNomor), asc(rosterSusulan.urutan));
    return { orang, grup: [] as { nomor: number; aktif: boolean; klp: string | null }[] };
}

/**
 * Inside the session-start transaction: make `kelompok`/`anggota` the
 * source roster with `jumlah` groups, then snapshot them for `sesiId`.
 * Returns how many people were copied (0 when the source was empty and
 * the live roster was kept).
 */
export async function salinRosterKeSesi(
    tx: Tx,
    sesiId: number,
    sumber: SumberRoster,
    jumlah: number,
    paralel: Paralel | null = null,
): Promise<{ disalin: number; dilewati: string[] } | { bentrok: string[] }> {
    const { orang, grup } = await bacaSumber(tx, sumber);
    if (paralel) return salinParalel(tx, sesiId, orang, grup, jumlah, paralel);
    const dipakai = orang.filter((o) => o.nomor >= 1 && o.nomor <= jumlah);

    if (dipakai.length > 0) {
        const info = new Map(grup.map((g) => [g.nomor, g]));
        for (let n = 1; n <= jumlah; n++) {
            const g = info.get(n);
            await tx
                .insert(kelompok)
                .values({
                    nomor: n,
                    nama: `Kelompok ${n}`,
                    aktif: g?.aktif ?? true,
                    klpSeelabs: g?.klp ?? null,
                })
                .onConflictDoUpdate({
                    target: kelompok.nomor,
                    set: { nama: `Kelompok ${n}`, aktif: g?.aktif ?? true, klpSeelabs: g?.klp ?? null },
                });
        }
        await tx.update(kelompok).set({ aktif: false }).where(gt(kelompok.nomor, jumlah));
        await tx.delete(anggota);
        const ids = new Map(
            (await tx.select({ id: kelompok.id, nomor: kelompok.nomor }).from(kelompok)).map((k) => [k.nomor, k.id]),
        );
        await tx
            .insert(anggota)
            .values(dipakai.map((o) => ({ kelompokId: ids.get(o.nomor)!, nim: o.nim, nama: o.nama })));
    }

    // The snapshot: everyone in a running group, as the session starts.
    await tx.execute(sql`
    INSERT INTO ${sesiAnggota} (sesi_id, kelompok_nomor, nim, nama)
    SELECT ${sesiId}, k.nomor, a.nim, a.nama
    FROM ${anggota} a JOIN ${kelompok} k ON k.id = a.kelompok_id
    WHERE k.aktif
    ON CONFLICT (sesi_id, nim) DO NOTHING
  `);
    return { disalin: dipakai.length, dilewati: [] };
}

/** Of the live groups, those whose members a parallel start keeps: the other running sessions' only. A
 *  range used again after its session ended is cleared, so its old members don't sit in the new groups. */
export function anggotaDisimpan(
    grup: { id: number; nomor: number }[],
    lain: { dari: number; sampai: number }[],
): number[] {
    return grup.filter((g) => lain.some((r) => g.nomor >= r.dari && g.nomor <= r.sampai)).map((g) => g.id);
}

/**
 * The parallel start: the running sessions' groups and members stay as they are; this session's groups are
 * written after them, members left from sessions no longer running are cleared, and only this session's
 * range is snapshotted.
 */
async function salinParalel(
    tx: Tx,
    sesiId: number,
    orang: Anggota[],
    grup: { nomor: number; aktif: boolean; klp: string | null }[],
    jumlah: number,
    p: Paralel,
): Promise<{ disalin: number; dilewati: string[] } | { bentrok: string[] }> {
    const nims = orang.map((o) => o.nim);
    const sudahDi = new Map(
        nims.length
            ? (
                  await tx
                      .select({ nim: anggota.nim, nomor: kelompok.nomor })
                      .from(anggota)
                      .innerJoin(kelompok, eq(kelompok.id, anggota.kelompokId))
                      .where(inArray(anggota.nim, nims))
              ).map((r) => [r.nim, r.nomor])
            : [],
    );
    const r = rencanaParalel(orang, new Map(grup.map((g) => [g.nomor, g])), jumlah, p, sudahDi);
    if (r.bentrok.length) return { bentrok: r.bentrok };

    for (const g of r.grup) {
        await tx
            .insert(kelompok)
            .values({ nomor: g.nomor, nama: g.nama, aktif: g.aktif, klpSeelabs: g.klp })
            .onConflictDoUpdate({
                target: kelompok.nomor,
                set: { nama: g.nama, aktif: g.aktif, klpSeelabs: g.klp },
            });
    }
    // Every range in use: the running sessions' and this one's. Groups outside them belong to no running
    // session any more: switched off, their members cleared (kelompok rows are never deleted, see above).
    const dipakai = [...p.lain, { dari: p.dari + 1, sampai: p.dari + jumlah }];
    const diRentang = or(...dipakai.map((x) => between(kelompok.nomor, x.dari, x.sampai)))!;
    const simpan = (await tx.select({ id: kelompok.id }).from(kelompok).where(diRentang)).map((k) => k.id);
    await tx.update(kelompok).set({ aktif: false }).where(notInArray(kelompok.id, simpan));
    // Members: only the other running sessions' stay (this range may be one an ended session left).
    const tetap = anggotaDisimpan(await tx.select({ id: kelompok.id, nomor: kelompok.nomor }).from(kelompok), p.lain);
    await tx.delete(anggota).where(tetap.length ? notInArray(anggota.kelompokId, tetap) : undefined);
    if (r.anggota.length) {
        const ids = new Map(
            (
                await tx
                    .select({ id: kelompok.id, nomor: kelompok.nomor })
                    .from(kelompok)
                    .where(between(kelompok.nomor, p.dari + 1, p.dari + jumlah))
            ).map((k) => [k.nomor, k.id]),
        );
        await tx
            .insert(anggota)
            .values(r.anggota.map((o) => ({ kelompokId: ids.get(o.nomor)!, nim: o.nim, nama: o.nama })))
            .onConflictDoNothing();
    }

    await tx.execute(sql`
    INSERT INTO ${sesiAnggota} (sesi_id, kelompok_nomor, nim, nama)
    SELECT ${sesiId}, k.nomor, a.nim, a.nama
    FROM ${anggota} a JOIN ${kelompok} k ON k.id = a.kelompok_id
    WHERE k.aktif AND k.nomor BETWEEN ${p.dari + 1} AND ${p.dari + jumlah}
    ON CONFLICT (sesi_id, nim) DO NOTHING
  `);
    return { disalin: r.anggota.length, dilewati: r.dilewati };
}
