/** What the guard in front of every request reads (server/zsh-jaga.ts). */
import { eq, gte } from "drizzle-orm";
import { SESSION_TTL_SEC } from "../../src/lib/auth.js";
import { getDb } from "../../src/lib/db.js";
import { pengaturan, sesiPutus } from "../../src/lib/schema.js";
import type { KeadaanJaga } from "../../server/zsh-jaga.js";
import { keadaanSesi, sesiDari } from "./zsh-sesi.js";

export const KUNCI_PERAWATAN = "perawatan";

export async function bacaKeadaanSitus(): Promise<KeadaanJaga> {
    const db = getDb();
    const [[p], putus] = await Promise.all([
        db.select({ nilai: pengaturan.nilai }).from(pengaturan).where(eq(pengaturan.kunci, KUNCI_PERAWATAN)),
        // Older cuts are over: every sign-in they ended has run out by itself.
        db
            .select()
            .from(sesiPutus)
            .where(gte(sesiPutus.sejak, new Date(Date.now() - SESSION_TTL_SEC * 1000))),
    ]);
    const n = p?.nilai as { nyala?: boolean; pesan?: string } | undefined;
    return {
        perawatan: n?.nyala === true ? { pesan: String(n.pesan ?? "") } : null,
        putus: new Map(putus.map((x) => [x.siapa, x.sejak.getTime()])),
    };
}

export async function sesiZshUntukJaga(token: string | undefined) {
    const s = await sesiDari(token);
    return s && { id: s.id, terbuka: keadaanSesi(s, Date.now()) === "terbuka" };
}
