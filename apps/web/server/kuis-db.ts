/**
 * The quiz room's database side: which session is running, who a cookie is,
 * and the room's snapshot. The snapshot is one row per session in
 * `pengaturan` (key `kuis_<sesiId>`), so the game needs no migration.
 */
import { eq } from "drizzle-orm";
import { bacaBankKuis } from "../api/_lib/quiz/question-bank.js";
import { siarkan } from "../api/_lib/shared/broadcast.js";
import { readSessionCookie, writeAudit } from "../src/lib/auth.js";
import { getDb } from "../src/lib/db.js";
import { bacaAturan, KUNCI_ATURAN_KUIS } from "../src/lib/quiz/rules.js";
import { nilai as tabelNilai, pengaturan } from "../src/lib/schema.js";
import { sesiModul4 } from "../src/lib/session/sessions.js";
import type { KonteksKuis, SimpananRuang } from "./kuis.js";

function kunciKuis(sesiId: number): string {
    return `kuis_${sesiId}`;
}

export function konteksKuisDb(): KonteksKuis {
    return {
        async sesiAktif() {
            // The Kuis is Module 4's: its session, whichever other sessions run too (src/lib/session/parallel.ts).
            const s = await sesiModul4();
            return s ? { id: s.id, modul: s.modul, kelas: s.kelas, tot: s.jenis === "tot" } : null;
        },
        bacaCookie: (nilai) => readSessionCookie(nilai),
        async muat(sesiId) {
            const [r] = await getDb()
                .select({ nilai: pengaturan.nilai })
                .from(pengaturan)
                .where(eq(pengaturan.kunci, kunciKuis(sesiId)))
                .limit(1);
            return (r?.nilai as SimpananRuang | undefined) ?? null;
        },
        async simpan(sesiId, nilai) {
            await getDb()
                .insert(pengaturan)
                .values({ kunci: kunciKuis(sesiId), nilai })
                .onConflictDoUpdate({
                    target: pengaturan.kunci,
                    set: { nilai, diubahPada: new Date() },
                });
        },
        async aturan() {
            const [r] = await getDb()
                .select({ nilai: pengaturan.nilai })
                .from(pengaturan)
                .where(eq(pengaturan.kunci, KUNCI_ATURAN_KUIS));
            return bacaAturan(r?.nilai);
        },
        soal: async () => (await bacaBankKuis(getDb())).soal,
        async isiTA(sesiId, baris, oleh) {
            if (!baris.length) return { masuk: 0, sudah: 0, nim: [] };
            // A score somebody typed, or a 0 from Tidak Hadir, stays.
            const baru = await getDb()
                .insert(tabelNilai)
                .values(
                    baris.map((b) => ({
                        sesiId,
                        nim: b.nim,
                        komponen: "TA" as const,
                        skor: b.ta,
                        diubahOleh: oleh,
                    })),
                )
                .onConflictDoNothing()
                .returning({ nim: tabelNilai.nim, skor: tabelNilai.skor });
            const h = {
                masuk: baru.length,
                sudah: baris.length - baru.length,
                nim: baru.map((b) => b.nim),
            };
            // The same line a typed score leaves, so the session's score history shows these too.
            for (const b of baru)
                await writeAudit(oleh, "nilai_set", {
                    sesiId,
                    nim: b.nim,
                    komponen: "TA",
                    skor: b.skor,
                    sumber: "kuis",
                });
            await siarkan(["nilai"]);
            return h;
        },
    };
}
