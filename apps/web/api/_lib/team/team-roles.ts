/** The writes every change to an Asisten shares: reading a name or code, positions, alumni, signing out, the last Admin. */
import { and, eq, isNull } from "drizzle-orm";
import type { ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { carryCode, KodeDipakai } from "./assistant-code.js";
import { type Db, type Tx } from "../../../src/lib/db.js";
import { asisten, audit, jabatanPemegang, sesiPutus } from "../../../src/lib/schema.js";
import {
    DIVISI_DEV,
    boleh,
    divisiKepala,
    isDivisi,
    tierUntuk,
    type Kategori,
    type StatusOrang,
} from "../../../src/lib/rights.js";
import { KODE_RE } from "../../../src/lib/recruitment/admission/admission.js";
import { bolehDuduk } from "../../../src/lib/recruitment/rights.js";
import { kategoriLabel } from "../../../src/lib/labels.js";
import { kodeKembali } from "../../../src/lib/team/assistant-code.js";

export const NIM_RE = /^\d{8,15}$/;

/** A full name with single spaces, or a code in capitals; null when it is not one. */
export const readName = (v: unknown) => {
    const nama = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
    return nama.length >= 3 && nama.length <= 120 ? nama : null;
};

export const readCode = (v: unknown) => {
    const kode = typeof v === "string" ? v.trim().toUpperCase() : "";
    return KODE_RE.test(kode) ? kode : null;
};

/** Whoever asks, while they are still in the lab: a cookie outlives the status. */
export async function sayaAktif(res: ApiResponse, nim: string) {
    const saya = await muatOrang(nim);
    if (saya && bolehDuduk(saya.status)) return saya;
    res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "own" });
    return null;
}

export async function pemegangDari(db: Db | Tx, kategori: Kategori) {
    const [row] = await db
        .select()
        .from(jabatanPemegang)
        .where(and(eq(jabatanPemegang.kategori, kategori), isNull(jabatanPemegang.selesai)))
        .limit(1);
    return row ?? null;
}

/**
 * What a person's position and division bring with them: the position in words (Akun shows it) and, after a move to
 * another division, the DEV badge of ASO and ARM. A badge given by hand stays until the division changes.
 */
export async function rapikanDivisi(tx: Tx, nim: string, divisiLama: string | null) {
    const [o] = await tx
        .select({ divisi: asisten.divisi, badges: asisten.badges })
        .from(asisten)
        .where(eq(asisten.nim, nim))
        .limit(1);
    const [j] = await tx
        .select({ kategori: jabatanPemegang.kategori })
        .from(jabatanPemegang)
        .where(and(eq(jabatanPemegang.nim, nim), isNull(jabatanPemegang.selesai)))
        .limit(1);
    if (!o) return;
    const kategori = (j?.kategori as Kategori | undefined) ?? null;
    const kepala = kategori ? divisiKepala(kategori) : null;
    const dev = isDivisi(o.divisi) && DIVISI_DEV.includes(o.divisi);
    await tx
        .update(asisten)
        .set({
            divisiId: kategori ? kategoriLabel(kategori, "id") : o.divisi ? `Anggota Divisi ${o.divisi}` : "Inti",
            divisiEn: kepala
                ? `Chief of ${kepala} Division`
                : kategori
                  ? kategoriLabel(kategori, "en")
                  : o.divisi
                    ? `Member of ${o.divisi} Division`
                    : "Core",
            ...(o.divisi !== divisiLama
                ? { badges: [...(dev ? ["dev"] : []), ...o.badges.filter((b) => b !== "dev")] }
                : {}),
        })
        .where(eq(asisten.nim, nim));
}

/** Gives `nim` the head role (or none), closing what they held, and sets the
 *  tier and division that follow. The role must be free (checked by the
 *  caller inside the same transaction). */
export async function pasangJabatan(tx: Tx, nim: string, kategori: Kategori | null, oleh: string) {
    const sekarang = new Date();
    await tx
        .update(jabatanPemegang)
        .set({ selesai: sekarang })
        .where(and(eq(jabatanPemegang.nim, nim), isNull(jabatanPemegang.selesai)));
    if (kategori) {
        await tx.insert(jabatanPemegang).values({ kategori, nim, mulai: sekarang, diberikanOleh: oleh });
    }
    const div = kategori ? divisiKepala(kategori) : null;
    const [lama] = await tx.select({ divisi: asisten.divisi }).from(asisten).where(eq(asisten.nim, nim)).limit(1);
    await tx
        .update(asisten)
        .set({ tier: tierUntuk(kategori), ...(div ? { divisi: div } : {}) })
        .where(eq(asisten.nim, nim));
    await rapikanDivisi(tx, nim, lama?.divisi ?? null);
}

/** Every open sign-in of this person ends now. */
export async function endSessions(tx: Tx, nim: string) {
    const sejak = new Date();
    await tx
        .insert(sesiPutus)
        .values({ siapa: nim, sejak })
        .onConflictDoUpdate({ target: sesiPutus.siapa, set: { sejak } });
}

/** What somebody was before they became alumni; it stands in the audit, and `restoreAlumni` puts it back. */
export interface BeforeAlumni {
    nim: string;
    status: StatusOrang;
    tampilProfil: boolean;
    role: Kategori | null;
}

/** Makes somebody alumni: no sign-in and no head role any more, and still on the public Lab Profile. */
export async function makeAlumni(tx: Tx, nim: string, oleh: string, edisi: number) {
    const [{ status, tampilProfil }] = await tx.select().from(asisten).where(eq(asisten.nim, nim)).for("update");
    const [held] = await tx
        .select({ kategori: jabatanPemegang.kategori })
        .from(jabatanPemegang)
        .where(and(eq(jabatanPemegang.nim, nim), isNull(jabatanPemegang.selesai)));
    const before: BeforeAlumni = { nim, status, tampilProfil, role: (held?.kategori as Kategori) ?? null };
    await tx
        .insert(audit)
        .values({ aktorNim: oleh, aksi: "rec_pn_alumni", detail: JSON.stringify({ edisi, ...before }) });
    await tx.update(asisten).set({ status: "alumni", tampilProfil: true }).where(eq(asisten.nim, nim));
    if (held) await pasangJabatan(tx, nim, null, oleh);
    await endSessions(tx, nim);
}

/** Takes `makeAlumni` back: their status, and their code and head role unless somebody else has those by now. */
export async function restoreAlumni(tx: Tx, { nim, status, tampilProfil, role }: BeforeAlumni, oleh: string) {
    await codeOnReturn(tx, nim);
    await tx.update(asisten).set({ status, tampilProfil }).where(eq(asisten.nim, nim));
    if (role && !(await pemegangDari(tx, role))) await pasangJabatan(tx, nim, role, oleh);
}

/** Somebody who left comes back: a new code, when theirs was given on meanwhile. */
export async function codeOnReturn(tx: Tx, nim: string) {
    const semua = await tx.select().from(asisten);
    const kini = semua.find((o) => o.nim === nim)!;
    const baru = kodeKembali(kini, semua);
    if (!baru) return;
    await tx.update(asisten).set({ kode: baru }).where(eq(asisten.nim, nim));
    // Only a code with a number surely is theirs alone in the schedule.
    if (!KODE_RE.test(kini.kode)) await carryCode(tx, kini.kode, baru);
}

/** Rolls a change back that would leave the lab without anyone holding the Tim right. */
export class AdminTerakhir extends Error {}

/** Somebody must stay who can open this page's doors again. */
export async function jagaAdmin(tx: Tx) {
    const sisa = await tx.select().from(asisten).where(eq(asisten.status, "aktif"));
    if (!sisa.some((o) => boleh(o, "tim"))) throw new AdminTerakhir();
}

export function tolakGalat(e: unknown) {
    if (e instanceof AdminTerakhir) return { ok: false as const, kode: "admin_terakhir" };
    if (e instanceof KodeDipakai) return { ok: false as const, kode: "kode_dipakai" };
    throw e;
}
