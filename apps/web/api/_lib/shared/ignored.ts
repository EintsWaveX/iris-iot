/**
 * GET/POST /api/session/abaikan: what this Asisten put aside (src/lib/ignored.ts). One row of `pengaturan` a person,
 * key to the time it was put aside; a write drops what is older than a semester. Nobody reads or changes another's.
 */
import { eq, sql } from "drizzle-orm";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { HARI_ABAIKAN, bacaPermintaan } from "../../../src/lib/ignored.js";
import { getDb } from "../../../src/lib/db.js";
import { pengaturan } from "../../../src/lib/schema.js";
import { jsonBody, type ApiRequest, type ApiResponse } from "./http.js";

const baris = (nim: string) => `abaikan:${nim}`;

export async function handleAbaikanGet(res: ApiResponse, session: SessionPayload) {
    const [r] = await getDb()
        .select({ nilai: pengaturan.nilai })
        .from(pengaturan)
        .where(eq(pengaturan.kunci, baris(session.nim)))
        .limit(1);
    res.status(200).json({ ok: true, kunci: Object.keys((r?.nilai as object) ?? {}) });
}

export async function handleAbaikanPost(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const p = bacaPermintaan(jsonBody(req));
    if (!p) {
        res.status(400).json({ ok: false, error: "tidak_sah" });
        return;
    }
    const kini = new Date();
    const batas = new Date(kini.getTime() - HARI_ABAIKAN * 86_400_000).toISOString();
    const baru = p.abai ? Object.fromEntries(p.kunci.map((k) => [k, kini.toISOString()])) : {};
    const buang = JSON.stringify(p.abai ? [] : p.kunci);
    await getDb()
        .insert(pengaturan)
        .values({ kunci: baris(session.nim), nilai: baru, diubahOleh: session.nim })
        .onConflictDoUpdate({
            target: pengaturan.kunci,
            set: {
                // the kept ones, without the old and the taken back, then the new
                nilai: sql`(select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from jsonb_each_text(${pengaturan.nilai}) as t(k, v)
          where v > ${batas} and not (${buang}::jsonb ? k)) || ${JSON.stringify(baru)}::jsonb`,
                diubahOleh: session.nim,
                diubahPada: kini,
            },
        });
    res.status(200).json({ ok: true });
}
