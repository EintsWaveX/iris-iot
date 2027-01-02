/**
 * Loads the fictional dataset into the rig database. Run with `rig/rig seed` (never directly: the rig's
 * preload refuses anything but a local iris_rig* database). Idempotent: re-running adds nothing twice.
 *
 * Stage 1 (this file): people, schedule, rosters. Later stages (sessions, TP, recruitment) live in
 * sibling files and are called from main() below.
 */
import { sql } from "drizzle-orm";
import { getDb } from "../../src/lib/db.js";
import { asisten, jabatanPemegang, jadwal, pengaturan, praktikan, rosterSlot } from "../../src/lib/schema.js";
import { tierUntuk } from "../../src/lib/rights.js";
import { ASISTEN, divisiNama, praktikan as fakePraktikan } from "./people.js";

export const SEMESTER = "2026-ganjil";
/** Monday to Wednesday, slots 1 and 2: six reguler slots of 5 groups x 4 members. */
const SLOTS = [1, 2, 3].flatMap((hari) => [1, 2].map((slot) => ({ hari, slot })));
const GROUPS = 5;
const PER_GROUP = 4;

export async function seedPeople(): Promise<void> {
    const db = getDb();
    for (const a of ASISTEN) {
        const dn = divisiNama(a.divisi);
        await db
            .insert(asisten)
            .values({
                nim: a.nim,
                nama: a.nama,
                kode: a.kode,
                divisiId: dn.id,
                divisiEn: dn.en,
                divisi: a.divisi,
                tier: tierUntuk(a.jabatan ?? null),
                badges: a.badges ?? [],
                status: "aktif",
                tampilProfil: true,
            })
            .onConflictDoNothing();
        if (a.jabatan) {
            await db
                .insert(jabatanPemegang)
                .values({ kategori: a.jabatan, nim: a.nim, diberikanOleh: "rig-seed" })
                .onConflictDoNothing();
        }
    }
}

export async function seedSchedule(): Promise<void> {
    const db = getDb();
    // The anggota codes that teach: every non-Inti Asisten, in a stable order.
    const pengajar = ASISTEN.filter((a) => !a.jabatan?.match(/^(ketua|wakil|sekretaris|bendahara)$/)).map(
        (a) => a.kode,
    );
    const praktikanSemua = fakePraktikan(SLOTS.length * GROUPS * PER_GROUP);
    await db
        .insert(praktikan)
        .values(
            praktikanSemua.map((p) => ({
                nim: p.nim,
                nama: p.nama,
                kelas: "reguler" as const,
                semester: SEMESTER,
                dibuatOleh: "rig-seed",
            })),
        )
        .onConflictDoNothing();

    let i = 0;
    let r = 0;
    for (const { hari, slot } of SLOTS) {
        const kode = Array.from({ length: GROUPS }, (_, g) => pengajar[(i * 2 + g) % pengajar.length]);
        await db
            .insert(jadwal)
            .values({
                semester: SEMESTER,
                hari,
                slot,
                kelas: "reguler",
                status: "aktif",
                asisten: kode,
                pj: kode[0],
                jumlahKelompok: GROUPS,
                anggotaPerKelompok: PER_GROUP,
                diubahOleh: "rig-seed",
            })
            // The migrations create every slot as an empty "kosong" row, so this must update, not skip.
            .onConflictDoUpdate({
                target: [jadwal.semester, jadwal.hari, jadwal.slot],
                set: {
                    kelas: "reguler",
                    status: "aktif",
                    asisten: kode,
                    pj: kode[0],
                    jumlahKelompok: GROUPS,
                    anggotaPerKelompok: PER_GROUP,
                    diubahOleh: "rig-seed",
                },
            });
        const rows = [];
        for (let g = 1; g <= GROUPS; g++) {
            for (let u = 0; u < PER_GROUP; u++) {
                rows.push({
                    semester: SEMESTER,
                    hari,
                    slot,
                    kelompokNomor: g,
                    nim: praktikanSemua[r].nim,
                    urutan: u,
                });
                r++;
            }
        }
        await db.insert(rosterSlot).values(rows).onConflictDoNothing();
        i++;
    }
    // Module 1 is open (as in a fresh edition); the rig's own marker lets tests tell it from production.
    await db
        .insert(pengaturan)
        .values({
            kunci: "rig_seed",
            nilai: sql`'{"seeded": true}'::jsonb` as never,
            diubahOleh: "rig-seed",
        })
        .onConflictDoNothing();
}

async function main(): Promise<void> {
    await seedPeople();
    await seedSchedule();
    const db = getDb();
    const [{ n }] = (await db.execute(sql`select count(*)::int as n from asisten`)).rows as {
        n: number;
    }[];
    const [{ p }] = (await db.execute(sql`select count(*)::int as p from praktikan`)).rows as {
        p: number;
    }[];
    console.log(`[seed] ${n} asisten, ${p} praktikan, ${SLOTS.length} slots (${SEMESTER})`);
    process.exit(0);
}

void main().catch((e) => {
    console.error("[seed] failed:", e);
    process.exit(1);
});
