/**
 * Changing somebody's code, giving a code of somebody who left to somebody new, and giving it back
 * (src/lib/team/assistant-code.ts has the idea). The schedule and the mentors of Tubes name people by code, so a new code
 * is written there too: whoever gets the old one never gets their seats, or the right of their PJ, along with it.
 */
import { and, eq, inArray, like, ne, or, sql, type SQL } from "drizzle-orm";
import type { getDb } from "../../../src/lib/db.js";
import { asisten, audit, recAcceptance, recEdition, recTeam } from "../../../src/lib/schema.js";
import { kodeLepas, sudahPergi } from "../../../src/lib/team/assistant-code.js";

type Tx = Pick<ReturnType<typeof getDb>, "select" | "update" | "insert" | "execute">;

/** Somebody who is still here has the code. Thrown, so nothing of the save stays. */
export class KodeDipakai extends Error {}

/** One save at a time gives out codes: two of them would not see each other's. Taken before any row is locked. */
export const kunciKode = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('asisten-kode'))`);

const liveEdition = (tx: Tx) => tx.select({ id: recEdition.id }).from(recEdition).where(eq(recEdition.status, "live"));

/** Writes `kode` for `lama` where people are found by it: the seats, the lists per module, the covers and the PJ of the schedule, and the mentors of the running edition. */
export async function carryCode(tx: Tx, lama: string, kode: string) {
    const ganti = (daftar: SQL) =>
        sql`coalesce((select jsonb_agg(case when x = ${lama} then ${kode}::text else x end) from jsonb_array_elements_text(${daftar}) x), '[]'::jsonb)`;
    await tx.execute(sql`
    update jadwal set
      asisten = ${ganti(sql`asisten`)},
      asisten_modul = coalesce((select jsonb_object_agg(m.key, ${ganti(sql`m.value`)}) from jsonb_each(asisten_modul) m), '{}'::jsonb),
      pengganti = coalesce((select jsonb_agg(case when p->>'kode' = ${lama} then jsonb_set(p, '{kode}', to_jsonb(${kode}::text)) else p end)
                 from jsonb_array_elements(pengganti) p), '[]'::jsonb),
      pj = case when pj = ${lama} then ${kode}::text else pj end
    where asisten ? ${lama} or pj = ${lama} or pengganti @> ${JSON.stringify([{ kode: lama }])}::jsonb
       or jsonb_path_exists(asisten_modul, '$.*[*] ? (@ == $k)', ${JSON.stringify({ k: lama })}::jsonb)`);
    // A mentor is free text, "CAD dan BAR": only a whole name between its separators, as `mentori` reads it.
    const between = String.raw`[,/&]|\mdan\M|\mand\M`;
    const found = `(?<=(^|${between})\\s*)${lama}(?=\\s*($|${between}))`;
    await tx
        .update(recTeam)
        .set({ mentor: sql`regexp_replace(${recTeam.mentor}, ${found}, ${kode}, 'gi')` })
        .where(and(inArray(recTeam.editionId, liveEdition(tx)), sql`${recTeam.mentor} ~* ${found}`));
}

async function pindah(tx: Tx, nim: string, dari: string, ke: string, oleh: string) {
    await tx.update(asisten).set({ kode: ke }).where(eq(asisten.nim, nim));
    await carryCode(tx, dari, ke);
    await tx.insert(audit).values({ aktorNim: oleh, aksi: "tim_ubah", detail: JSON.stringify({ nim, kode: ke }) });
}

/** Frees `kode` for `untuk`: whoever left gives it up. Throws KodeDipakai when somebody who is still here has it. */
export async function operKode(tx: Tx, kode: string, untuk: string, oleh: string) {
    await kunciKode(tx);
    const punya = await tx
        .select({ nim: asisten.nim, status: asisten.status })
        .from(asisten)
        .where(and(eq(asisten.kode, kode), ne(asisten.nim, untuk)));
    if (punya.some((o) => !sudahPergi(o.status))) throw new KodeDipakai();
    for (const o of punya) {
        const semua = await tx
            .select({ kode: asisten.kode })
            .from(asisten)
            .where(like(asisten.kode, `${kode}-%`));
        await pindah(
            tx,
            o.nim,
            kode,
            kodeLepas(
                kode,
                semua.map((x) => x.kode),
            ),
            oleh,
        );
    }
}

/** Gives somebody another code, with everything that finds them by it; the code they had. Throws KodeDipakai as `operKode` does. */
export async function changeCode(tx: Tx, nim: string, kode: string, oleh: string): Promise<string> {
    await operKode(tx, kode, nim, oleh);
    const [now] = await tx
        .select({ kode: asisten.kode, status: asisten.status })
        .from(asisten)
        .where(eq(asisten.nim, nim));
    await tx.update(asisten).set({ kode }).where(eq(asisten.nim, nim));
    // Somebody who left may share their letters with whoever got them since: those seats stay.
    const [other] = await tx.select({ nim: asisten.nim }).from(asisten).where(eq(asisten.kode, now.kode));
    if (!other || !sudahPergi(now.status)) await carryCode(tx, now.kode, kode);
    // The list of Penerimaan reads the code of who has an account there, and may give the old one to somebody else.
    await tx
        .update(recAcceptance)
        .set({ code: null })
        .where(and(eq(recAcceptance.promotedNim, nim), inArray(recAcceptance.editionId, liveEdition(tx))));
    return now.kode;
}

/** The way back, once nobody has `kode` any more: whoever gave it up last gets it again, if they have not come back since. */
export async function kembalikanKode(tx: Tx, kode: string, oleh: string) {
    const semua = await tx
        .select({ nim: asisten.nim, kode: asisten.kode, status: asisten.status })
        .from(asisten)
        .where(or(eq(asisten.kode, kode), like(asisten.kode, `${kode}-%`)));
    if (semua.some((o) => o.kode === kode)) return;
    const nomor = (o: { kode: string }) => Number(o.kode.slice(kode.length + 1));
    const [akhir] = semua.sort((a, b) => nomor(b) - nomor(a));
    if (akhir && sudahPergi(akhir.status)) await pindah(tx, akhir.nim, akhir.kode, kode, oleh);
}
