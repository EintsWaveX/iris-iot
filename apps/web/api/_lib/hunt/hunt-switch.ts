/**
 * Mulai and Selesai Perburuan: the Asisten's switch for the
 * Module 4 hunt in a running session. Starting a Module 4 session no longer
 * touches the network; Mulai turns modul4.service on (queued for the one
 * enrolled PC) and unlocks the Praktikan's Perburuan step, and Selesai (or
 * ending the session) turns the scoreboard off again. On the "iris_iot"
 * network (src/lib/hunt/network.ts) Mulai first turns the PC's IRIS_IOT hotspot
 * on and Selesai turns it off; on "internet" the PC makes no hotspot, each
 * group's own phone does, for its Beacon and Hunter.
 *
 * POST /api/session/perburuan { langkah: "mulai" | "selesai" }  (Asisten)
 *
 * One record per session in `pengaturan` (no migration).
 */
import { eq } from "drizzle-orm";
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { jsonBody } from "../shared/http.js";
import { getDb } from "../../../src/lib/db.js";
import { pengaturan } from "../../../src/lib/schema.js";
import { currentSesi, sesiModul4 } from "../../../src/lib/session/sessions.js";
import { queueSoloServerCommand } from "../../../src/lib/pc/commands.js";
import { bacaJaringanHunt } from "../../../src/lib/hunt/network-setting.js";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { bacaPerburuanSesi as baca, type PerburuanSesi } from "../../../src/lib/hunt/hunt.js";

function kunciPerburuan(sesiId: number): string {
    return `perburuan_sesi_${sesiId}`;
}

export async function bacaPerburuanSesi(sesiId: number): Promise<PerburuanSesi | null> {
    const [r] = await getDb()
        .select({ nilai: pengaturan.nilai })
        .from(pengaturan)
        .where(eq(pengaturan.kunci, kunciPerburuan(sesiId)))
        .limit(1);
    return baca(r?.nilai);
}

async function simpan(sesiId: number, nilai: PerburuanSesi, nim: string): Promise<void> {
    await getDb()
        .insert(pengaturan)
        .values({ kunci: kunciPerburuan(sesiId), nilai, diubahOleh: nim })
        .onConflictDoUpdate({
            target: pengaturan.kunci,
            set: { nilai, diubahOleh: nim, diubahPada: new Date() },
        });
}

/** The scoreboard off, and the IRIS_IOT hotspot with it on that network; true
 *  when the PC could be chosen. */
async function matikan(nim: string): Promise<boolean> {
    const ap = (await bacaJaringanHunt()) === "iris_iot" ? await queueSoloServerCommand("ap.mati", nim) : true;
    const henti = await queueSoloServerCommand("layanan.henti", nim, { layanan: "modul4" });
    return ap && henti;
}

/**
 * A session that ends (or is cancelled, or replaced) closes its hunt and
 * turns the scoreboard off, whether or not Mulai was ever pressed: an old
 * scoreboard (and its join code) must never outlive its session.
 */
export async function tutupPerburuan(sesiId: number, modul: number, nim: string): Promise<void> {
    if (modul !== 4) return;
    const p = await bacaPerburuanSesi(sesiId);
    if (p?.mulai && !p.selesai) {
        await simpan(sesiId, { ...p, selesai: new Date().toISOString() }, nim);
    }
    await matikan(nim);
}

export async function handlePerburuanPost(req: ApiRequest, res: ApiResponse, session: SessionPayload): Promise<void> {
    const body = jsonBody(req);
    const langkah = body.langkah;
    if (langkah !== "mulai" && langkah !== "selesai") {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    // The Module 4 session first, whichever other sessions run too (src/lib/session/parallel.ts).
    const running = (await sesiModul4()) ?? (await currentSesi());
    if (!running || running.status !== "berjalan") {
        res.status(200).json({ ok: false, kode: "tidak_ada_sesi" });
        return;
    }
    if (running.modul !== 4) {
        res.status(200).json({ ok: false, kode: "bukan_modul4" });
        return;
    }

    const lama = await bacaPerburuanSesi(running.id);
    const kini = new Date().toISOString();

    if (langkah === "mulai") {
        // Pressed again while it runs: send the commands again (a PC that missed
        // them), keep the first start time.
        const nilai: PerburuanSesi = {
            mulai: lama?.mulai && !lama.selesai ? lama.mulai : kini,
            selesai: null,
            oleh: session.nim,
        };
        await simpan(running.id, nilai, session.nim);
        // IRIS_IOT: the hotspot first, and the scoreboard only once it could be queued.
        const lokal = (await bacaJaringanHunt()) === "iris_iot";
        const apDiantre = lokal ? await queueSoloServerCommand("ap.nyala", session.nim) : true;
        const diantre =
            apDiantre && (await queueSoloServerCommand("layanan.mulai", session.nim, { layanan: "modul4" }));
        await writeAudit(session.nim, "perburuan_mulai", { sesiId: running.id, diantre });
        res.status(200).json({ ok: true, perburuan: nilai, diantre });
        return;
    }

    if (!lama?.mulai) {
        res.status(200).json({ ok: false, kode: "belum_mulai" });
        return;
    }
    const nilai: PerburuanSesi = { ...lama, selesai: lama.selesai ?? kini };
    await simpan(running.id, nilai, session.nim);
    const diantre = await matikan(session.nim);
    await writeAudit(session.nim, "perburuan_selesai", { sesiId: running.id, diantre });
    res.status(200).json({ ok: true, perburuan: nilai, diantre });
}
