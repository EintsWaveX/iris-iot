/** Handing a head position to somebody else: asked, answered or taken back. */
import { eq, inArray } from "drizzle-orm";
import type { ApiResponse } from "../shared/http.js";
import { tolak } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { getDb } from "../../../src/lib/db.js";
import { asisten, serahTerima } from "../../../src/lib/schema.js";
import { writeAudit } from "../../../src/lib/auth.js";
import { isKategori, isPencipta, type Kategori } from "../../../src/lib/rights.js";
import { bolehDuduk } from "../../../src/lib/recruitment/rights.js";
import { NIM_RE, pemegangDari, pasangJabatan, jagaAdmin, tolakGalat } from "./team-roles.js";

export async function serahMinta(res: ApiResponse, body: Record<string, unknown>, oleh: string, admin: boolean) {
    const kategori = body.kategori;
    const keNim = typeof body.keNim === "string" ? body.keNim : "";
    if (!isKategori(kategori) || !NIM_RE.test(keNim)) return tolak(res, "format_salah");
    const db = getDb();
    const holder = await pemegangDari(db, kategori);
    if (!holder) return tolak(res, "jabatan_kosong");
    if (holder.nim === keNim) return tolak(res, "sudah_memegang");
    if (!admin && holder.nim !== oleh) return res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "tim" });
    const penerima = await muatOrang(keNim);
    if (!penerima) return tolak(res, "tidak_ditemukan");
    if (!bolehDuduk(penerima.status)) return tolak(res, "orang_tidak_aktif");
    try {
        await db.insert(serahTerima).values({ kategori, dariNim: holder.nim, keNim, dimintaOleh: oleh });
    } catch {
        return tolak(res, "sudah_ada_permintaan");
    }
    await writeAudit(oleh, "tim_serah_terima", {
        kategori,
        dari: holder.nim,
        ke: keNim,
        status: "menunggu",
    });
    res.status(200).json({ ok: true });
}

export async function serahPutus(res: ApiResponse, body: Record<string, unknown>, oleh: string, admin: boolean) {
    const id = Number(body.id);
    const terima = body.terima === true;
    if (!Number.isInteger(id) || id <= 0) return tolak(res, "format_salah");
    const db = getDb();
    const hasil = await db
        .transaction(async (tx) => {
            const [st] = await tx.select().from(serahTerima).where(eq(serahTerima.id, id)).limit(1);
            if (!st || st.status !== "menunggu") return { ok: false as const, kode: "tidak_menunggu" };
            if (!admin && st.dariNim !== oleh) return { ok: false as const, kode: "tanpa_hak" };
            const kategori = st.kategori as Kategori;
            const holder = await pemegangDari(tx, kategori);
            const sekarang = new Date();
            // The role moved some other way meanwhile: this request is moot.
            if (!holder || holder.nim !== st.dariNim) {
                await tx
                    .update(serahTerima)
                    .set({ status: "dibatalkan", diputusOleh: oleh, diputusPada: sekarang })
                    .where(eq(serahTerima.id, id));
                return { ok: false as const, kode: "sudah_berubah" };
            }
            if (terima) {
                const pihak = await tx
                    .select()
                    .from(asisten)
                    .where(inArray(asisten.nim, [st.dariNim, st.keNim]));
                // The Pencipta's place in the lab is theirs to change.
                if (pihak.some((o) => isPencipta(o) && o.nim !== oleh))
                    return { ok: false as const, kode: "tanpa_hak" };
                if (!bolehDuduk(pihak.find((o) => o.nim === st.keNim)?.status))
                    return { ok: false as const, kode: "orang_tidak_aktif" };
                // The old holder becomes a member of their division; the new holder
                // leaves any head role they had and takes this one.
                await pasangJabatan(tx, st.dariNim, null, oleh);
                await pasangJabatan(tx, st.keNim, kategori, oleh);
                await jagaAdmin(tx);
            }
            await tx
                .update(serahTerima)
                .set({ status: terima ? "diterima" : "ditolak", diputusOleh: oleh, diputusPada: sekarang })
                .where(eq(serahTerima.id, id));
            return { ok: true as const, st };
        })
        .catch(tolakGalat);
    if (!hasil.ok) return res.status(200).json(hasil);
    await writeAudit(oleh, "tim_serah_terima", {
        kategori: hasil.st.kategori,
        dari: hasil.st.dariNim,
        ke: hasil.st.keNim,
        status: terima ? "diterima" : "ditolak",
    });
    res.status(200).json({ ok: true });
}

export async function serahBatal(res: ApiResponse, body: Record<string, unknown>, oleh: string, admin: boolean) {
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) return tolak(res, "format_salah");
    const db = getDb();
    const [st] = await db.select().from(serahTerima).where(eq(serahTerima.id, id)).limit(1);
    if (!st || st.status !== "menunggu") return tolak(res, "tidak_menunggu");
    if (!admin && st.dimintaOleh !== oleh) return res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "tim" });
    await db
        .update(serahTerima)
        .set({ status: "dibatalkan", diputusOleh: oleh, diputusPada: new Date() })
        .where(eq(serahTerima.id, id));
    await writeAudit(oleh, "tim_serah_terima", {
        kategori: st.kategori,
        dari: st.dariNim,
        ke: st.keNim,
        status: "dibatalkan",
    });
    res.status(200).json({ ok: true });
}
