/** What the guard in front of every request reads (server/zsh-jaga.ts). */
import { gte, inArray } from "drizzle-orm";
import { SESSION_TTL_SEC } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { pengaturan, sesiPutus } from "../../../src/lib/schema.js";
import type { KeadaanJaga } from "../../../server/zsh-jaga.js";
import { readSiteState, SITE_KEYS } from "../../../src/lib/site-state.js";
import { keadaanSesi, sesiDari } from "./session.js";

export async function bacaKeadaanSitus(): Promise<KeadaanJaga> {
    const db = getDb();
    const [setelan, putus] = await Promise.all([
        db
            .select({ kunci: pengaturan.kunci, nilai: pengaturan.nilai })
            .from(pengaturan)
            .where(inArray(pengaturan.kunci, Object.values(SITE_KEYS))),
        // Older cuts are over: every sign-in they ended has run out by itself.
        db
            .select()
            .from(sesiPutus)
            .where(gte(sesiPutus.sejak, new Date(Date.now() - SESSION_TTL_SEC * 1000))),
    ]);
    return {
        situs: readSiteState(Object.fromEntries(setelan.map((s) => [s.kunci, s.nilai])), Date.now()),
        putus: new Map(putus.map((x) => [x.siapa, x.sejak.getTime()])),
    };
}

export async function sesiZshUntukJaga(token: string | undefined) {
    const s = await sesiDari(token);
    return s && { id: s.id, terbuka: keadaanSesi(s, Date.now()) === "terbuka" };
}
