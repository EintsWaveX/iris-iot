/** Tim › Impor: a pasted list of Asisten, previewed and then written. */
import { eq } from "drizzle-orm";
import type { ApiResponse } from "../shared/http.js";
import { tolak } from "../shared/http.js";
import { changeCode, operKode } from "./assistant-code.js";
import { getDb } from "../../../src/lib/db.js";
import { asisten } from "../../../src/lib/schema.js";
import { writeAudit } from "../../../src/lib/auth.js";
import { isKategori, type Kategori } from "../../../src/lib/rights.js";
import { sudahPergi } from "../../../src/lib/team/assistant-code.js";
import { pemegangDari, pasangJabatan, tolakGalat } from "./team-roles.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { parseHandbookRoster, type HandbookAsisten } from "../../../src/lib/team/handbook-roster.js";

/**
 * The vendored handbook roster (scripts/data_asisten.typ), read once per
 * function instance. The literal path lets node-file-trace see the file;
 * vercel.json also lists it in includeFiles for api/session/[aksi].ts.
 */

const here = fileURLToPath(new URL(".", import.meta.url));
let cache: HandbookAsisten[] | null = null;

export function handbookRoster(): HandbookAsisten[] {
    cache ??= parseHandbookRoster(readFileSync(path.join(here, "../../../scripts/data_asisten.typ"), "utf-8"));
    return cache;
}

const KUNCI_JABATAN: Record<string, Kategori> = {
    ketua: "ketua",
    wakil: "wakil",
    sekretaris: "sekretaris",
    bendahara: "bendahara",
};

export async function impor(res: ApiResponse, terapkan: unknown, oleh: string) {
    const pilihan = Array.isArray(terapkan) ? new Set(terapkan) : null;
    if (terapkan !== undefined && !pilihan) return tolak(res, "format_salah");
    if (pilihan?.size === 0) return tolak(res, "tidak_ada_pilihan");
    let buku;
    try {
        buku = handbookRoster();
    } catch {
        return tolak(res, "data_modul_rusak");
    }
    const db = getDb();
    const ada = await db
        .select({ nim: asisten.nim, nama: asisten.nama, kode: asisten.kode, status: asisten.status })
        .from(asisten);
    const perNim = new Map(ada.map((a) => [a.nim, a]));
    const pemilikKode = new Map(ada.filter((a) => !sudahPergi(a.status)).map((a) => [a.kode, a.nim]));
    const diBuku = new Set(buku.map((h) => h.nim));

    const baru: {
        nim: string;
        nama: string;
        kode: string;
        divisi: string | null;
        jabatan: string;
    }[] = [];
    const ubahan: {
        nim: string;
        kode: string;
        sekarang: string;
        nama?: [string, string];
        kodeBaru?: [string, string];
    }[] = [];
    const bentrok: { nim: string; nama: string; kode: string; dipakai: string }[] = [];
    for (const h of buku) {
        const a = perNim.get(h.nim);
        const pemilik = pemilikKode.get(h.kode);
        if (!a) {
            if (pemilik) bentrok.push({ nim: h.nim, nama: h.nama, kode: h.kode, dipakai: pemilik });
            else
                baru.push({
                    nim: h.nim,
                    nama: h.nama,
                    kode: h.kode,
                    divisi: h.divisi,
                    jabatan: h.divisiId,
                });
            continue;
        }
        const u: (typeof ubahan)[number] = { nim: h.nim, kode: a.kode, sekarang: a.nama };
        if (a.nama !== h.nama) u.nama = [a.nama, h.nama];
        // Somebody who left and gave their code on does not get it back from here.
        if (a.kode !== h.kode && !a.kode.startsWith(`${h.kode}-`)) {
            if (pemilik && pemilik !== h.nim)
                bentrok.push({ nim: h.nim, nama: h.nama, kode: h.kode, dipakai: pemilik });
            else u.kodeBaru = [a.kode, h.kode];
        }
        if (u.nama || u.kodeBaru) ubahan.push(u);
    }
    const diluar = ada.filter((a) => !diBuku.has(a.nim)).map((a) => ({ nim: a.nim, nama: a.nama, kode: a.kode }));
    const laporan = { total: buku.length, baru, ubah: ubahan, bentrok, diluar };
    if (!pilihan) return res.status(200).json({ ok: true, diterapkan: false, ...laporan });
    laporan.baru = baru.filter((b) => pilihan.has(b.nim));
    laporan.ubah = ubahan.filter((u) => pilihan.has(u.nim));

    const gagal = await db
        .transaction(async (tx) => {
            for (const b of laporan.baru) {
                const h = buku.find((x) => x.nim === b.nim)!;
                await operKode(tx, h.kode, h.nim, oleh);
                await tx.insert(asisten).values({
                    nim: h.nim,
                    nama: h.nama,
                    kode: h.kode,
                    divisi: h.divisi,
                    divisiId: h.divisiId,
                    divisiEn: h.divisiEn,
                    badges: h.divisi === "ASO" || h.divisi === "ARM" ? ["dev"] : [],
                });
                // The handbook's head role goes to the new person only while it is free.
                const kat =
                    KUNCI_JABATAN[h.kunci] ??
                    (h.kunci.startsWith("k-") && isKategori(`kepala-${h.divisi}`)
                        ? (`kepala-${h.divisi}` as Kategori)
                        : null);
                if (kat && !(await pemegangDari(tx, kat))) await pasangJabatan(tx, h.nim, kat, oleh);
            }
            for (const u of laporan.ubah) {
                // The code they had is read again there, now that nobody else can change it.
                if (u.kodeBaru) u.kodeBaru[0] = await changeCode(tx, u.nim, u.kodeBaru[1], oleh);
                if (u.nama) await tx.update(asisten).set({ nama: u.nama[1] }).where(eq(asisten.nim, u.nim));
            }
        })
        .then(() => null, tolakGalat);
    if (gagal) return res.status(200).json(gagal);
    for (const b of laporan.baru) await writeAudit(oleh, "tim_impor", { nim: b.nim, baru: true });
    for (const u of laporan.ubah)
        await writeAudit(oleh, "tim_impor", {
            nim: u.nim,
            ...(u.nama ? { nama: u.nama } : {}),
            ...(u.kodeBaru ? { kode: u.kodeBaru } : {}),
        });
    res.status(200).json({ ok: true, diterapkan: true, ...laporan });
}
