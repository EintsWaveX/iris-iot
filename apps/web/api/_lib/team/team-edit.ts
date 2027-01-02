/** Changing one Asisten: name, code, division, position, status, SeeLabs account or single rights. ZSH changes people through here too. */
import { and, eq, isNull } from "drizzle-orm";
import type { ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { changeCode, kunciKode } from "./assistant-code.js";
import { getDb } from "../../../src/lib/db.js";
import { asisten, jabatanPemegang } from "../../../src/lib/schema.js";
import { writeAudit } from "../../../src/lib/auth.js";
import { HAK, STATUS_ORANG, isDivisi, isKategori, isPencipta, type Kategori } from "../../../src/lib/rights.js";
import { sudahPergi } from "../../../src/lib/team/assistant-code.js";
import {
    NIM_RE,
    readName,
    readCode,
    pemegangDari,
    rapikanDivisi,
    pasangJabatan,
    endSessions,
    codeOnReturn,
    jagaAdmin,
    tolakGalat,
} from "./team-roles.js";

export async function ubah(res: ApiResponse, body: Record<string, unknown>, oleh: string, admin: boolean) {
    const r = await ubahOrang(body, oleh, admin);
    if (!r.ok && r.kode === "tanpa_hak" && "hak" in r) return res.status(403).json(r);
    res.status(200).json(r);
}

const tidak = (kode: string, extra: { hak?: string; pemegang?: string } = {}) =>
    ({ ok: false, kode, ...extra }) as const;

/** ZSH acts under this name: no Asisten, so the rules about oneself never apply. */
export const OLEH_ZSH = "ZSH";

/** Changes one person's place, status, rights or badge. `admin`: whoever asks holds the Tim right (ZSH always does). */
export async function ubahOrang(body: Record<string, unknown>, oleh: string, admin: boolean) {
    const nim = typeof body.nim === "string" ? body.nim : "";
    if (!NIM_RE.test(nim)) return tidak("format_salah");
    const target = await muatOrang(nim);
    if (!target) return tidak("tidak_ditemukan");

    const sendiri = nim === oleh;
    const mau = Object.keys(body).filter((k) => !["aksi", "nim"].includes(k));
    // Without the Tim right, a person may only set their own SeeLabs account.
    if (!admin && !(sendiri && mau.every((k) => k === "seelabs"))) {
        return tidak("tanpa_hak", { hak: "tim" });
    }

    const set: Partial<typeof asisten.$inferInsert> = {};
    if ("seelabs" in body) {
        const v = typeof body.seelabs === "string" ? body.seelabs.trim().slice(0, 80) : "";
        set.seelabsAkun = v || null;
    }
    if ("nama" in body) {
        const nama = readName(body.nama);
        if (!nama) return tidak("format_salah");
        set.nama = nama;
    }
    if ("kode" in body) {
        const kode = readCode(body.kode);
        if (!kode) return tidak("format_salah");
        set.kode = kode;
    }
    if ("status" in body) {
        if (!(STATUS_ORANG as readonly unknown[]).includes(body.status)) return tidak("format_salah");
        // These shut the sign-in: nobody does that to themselves, a Pencipta could not be let back in by anyone.
        if (sendiri && sudahPergi(String(body.status))) return tidak("status_sendiri");
        set.status = body.status as (typeof STATUS_ORANG)[number];
    }
    if ("divisi" in body) {
        if (body.divisi !== null && !isDivisi(body.divisi)) return tidak("format_salah");
        set.divisi = body.divisi as string | null;
    }
    // One right at a time, so two Admins with the same person open never undo each other. The whole map (an old open tab) is refused.
    if ("hakOverride" in body) return tidak("format_salah");
    const hak = "hak" in body ? body.hak : {};
    if (
        typeof hak !== "object" ||
        hak === null ||
        !Object.entries(hak).every(
            ([k, v]) => (HAK as readonly string[]).includes(k) && (v === null || typeof v === "boolean"),
        )
    )
        return tidak("format_salah");

    if ("dev" in body && typeof body.dev !== "boolean") return tidak("format_salah");

    let jabatan: Kategori | null | undefined;
    if ("jabatan" in body) {
        if (body.jabatan === "anggota" || body.jabatan === null) jabatan = null;
        else if (isKategori(body.jabatan)) jabatan = body.jabatan;
        else return tidak("format_salah");
    }
    // The Pencipta's place in the lab is theirs to change.
    if (
        isPencipta(target) &&
        !sendiri &&
        oleh !== OLEH_ZSH &&
        (jabatan !== undefined || set.divisi !== undefined || set.status || set.nama || set.kode || "dev" in body)
    )
        return tidak("tanpa_hak");

    const db = getDb();
    const hasil = await db
        .transaction(async (tx) => {
            if (set.status || set.kode) await kunciKode(tx);
            const [kini] = await tx.select().from(asisten).where(eq(asisten.nim, nim)).for("update");
            // Their own code sent along is no change: a return still has to look whose it is now (codeOnReturn).
            if (set.kode === kini.kode) delete set.kode;
            // The Pencipta holds every right; overrides on them mean nothing.
            if (Object.keys(hak).length && !isPencipta(kini)) {
                const jadi: Record<string, boolean | null> = { ...kini.hakOverride, ...hak };
                set.hakOverride = Object.fromEntries(
                    Object.entries(jadi).filter((x): x is [string, boolean] => x[1] !== null),
                );
            }
            if (jabatan !== undefined) {
                const sekarang = await tx
                    .select({ kategori: jabatanPemegang.kategori })
                    .from(jabatanPemegang)
                    .where(and(eq(jabatanPemegang.nim, nim), isNull(jabatanPemegang.selesai)))
                    .limit(1);
                const punya = (sekarang[0]?.kategori as Kategori | undefined) ?? null;
                if (punya !== jabatan) {
                    if (jabatan) {
                        const holder = await pemegangDari(tx, jabatan);
                        if (holder && holder.nim !== nim) {
                            return { ok: false as const, kode: "jabatan_dipegang", pemegang: holder.nim };
                        }
                    }
                    await pasangJabatan(tx, nim, jabatan, oleh);
                }
            }
            if (set.kode) await changeCode(tx, nim, set.kode, oleh);
            else if (set.status && sudahPergi(kini.status) && !sudahPergi(set.status)) await codeOnReturn(tx, nim);
            if (Object.keys(set).length) await tx.update(asisten).set(set).where(eq(asisten.nim, nim));
            if (set.status && sudahPergi(set.status)) await endSessions(tx, nim);
            if (set.divisi !== undefined) await rapikanDivisi(tx, nim, kini.divisi);
            // After the division, which brings or takes the badge by itself.
            if ("dev" in body) {
                const [{ badges }] = await tx
                    .select({ badges: asisten.badges })
                    .from(asisten)
                    .where(eq(asisten.nim, nim));
                const lain = badges.filter((b) => b !== "dev");
                await tx
                    .update(asisten)
                    .set({ badges: body.dev ? ["dev", ...lain] : lain })
                    .where(eq(asisten.nim, nim));
            }
            await jagaAdmin(tx);
            return { ok: true as const };
        })
        .catch(tolakGalat);
    if (!hasil.ok) return hasil;
    await writeAudit(oleh, "tim_ubah", {
        nim,
        ...set,
        ...(jabatan !== undefined ? { jabatan: jabatan ?? "anggota" } : {}),
        ...("dev" in body ? { dev: body.dev } : {}),
    });
    return { ok: true } as const;
}
