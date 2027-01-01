/**
 * Giving a code of somebody who left to somebody new, and giving it back (src/lib/kode-asisten.ts has the idea). The
 * schedule names people by code, so the old holder's new code is written there too: whoever gets the code never gets
 * their seats, or the right of their PJ, along with it.
 */
import { and, eq, like, ne, or, sql, type SQL } from "drizzle-orm";
import type { getDb } from "../../src/lib/db.js";
import { asisten, audit } from "../../src/lib/schema.js";
import { kodeLepas, sudahPergi } from "../../src/lib/kode-asisten.js";

type Tx = Pick<ReturnType<typeof getDb>, "select" | "update" | "insert" | "execute">;

/** Somebody who is still here has the code. Thrown, so nothing of the save stays. */
export class KodeDipakai extends Error {}

/** One save at a time gives out codes: two of them would not see each other's. Taken before any row is locked. */
export const kunciKode = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('asisten-kode'))`);

/** Writes `kode` for `lama` in the schedule: the seats, the lists per module, the covers and the PJ. */
export async function gantiKodeJadwal(tx: Tx, lama: string, kode: string) {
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
}

async function pindah(tx: Tx, nim: string, dari: string, ke: string, oleh: string) {
    await tx.update(asisten).set({ kode: ke }).where(eq(asisten.nim, nim));
    await gantiKodeJadwal(tx, dari, ke);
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
