/**
 * The Tim page's data and actions (Phase 9 Stage 2), served from
 * /api/session/tim so the function count stays under Vercel's cap.
 *
 * GET  every Asisten with position, tier, badges, status and SeeLabs
 *      account; the ten head-role holders; handovers; slots this week.
 *      Every Asisten can read it; other people's rights and overrides go
 *      only to the audit and Tim rights (Admins), like their trails.
 * POST { aksi }:
 *   tambah       add an Asisten (needs the Tim right)
 *   hapus        remove somebody nothing is kept under (Tim right): without
 *                `yakin` it only says what there is, { terkait }
 *   ubah         change name, code, division, position, status, SeeLabs account or
 *                single rights, { hak: { tp: false, audit: null } } where
 *                null drops the exception, or the DEV badge, { dev: true }
 *                (Tim right; anyone may set their own SeeLabs)
 *   serah_minta  ask to move a head role to someone (Tim right or holder)
 *   serah_putus  accept or decline a handover (the holder or Tim right)
 *   serah_batal  withdraw a handover (whoever asked, or Tim right)
 *   sandi_reset  clear an Asisten's own password, so they sign in with the
 *                starting one again (Tim right; not oneself, not the Pencipta)
 *   impor        match the table against the handbook roster (Tim right):
 *                without `terapkan` it only reports; with a list of NIMs
 *                it adds those people and takes the handbook's names and
 *                codes for them (a code change follows into the schedule)
 *
 * A head role has one holder. Taking a role someone holds is never a plain
 * save: it becomes a handover request, and the holder keeps the role until
 * it is accepted. Accepting closes the old holding and opens the new one in
 * one transaction, and recomputes both tiers.
 */
import { and, asc, desc, eq, inArray, isNull, like, ne, or, sql } from "drizzle-orm";
import type { ApiRequest, ApiResponse } from "./http.js";
import { jsonBody, tolak } from "./http.js";
import { muatOrang, petaHak } from "./hak.js";
import { handbookRoster } from "./handbook.js";
import { gantiKodeJadwal, kembalikanKode, KodeDipakai, kunciKode, operKode } from "./kode-asisten.js";
import { getDb } from "../../src/lib/db.js";
import { asisten, audit, jabatanPemegang, jadwal, serahTerima, sesiPutus } from "../../src/lib/schema.js";
import { writeAudit } from "../../src/lib/auth.js";
import type { SessionPayload } from "../../src/lib/auth.js";
import {
    DIVISI_DEV,
    HAK,
    STATUS_ORANG,
    boleh,
    bolehResetSandi,
    lihatHakOrang,
    divisiKepala,
    isDivisi,
    isKategori,
    isPencipta,
    tierUntuk,
    type Kategori,
    type StatusOrang,
} from "../../src/lib/hak.js";
import { KODE_RE } from "../../src/lib/recruitment/penerimaan.js";
import { bolehDuduk } from "../../src/lib/recruitment/rights.js";
import { kategoriLabel } from "../../src/lib/labels.js";
import { kodeKembali, sudahPergi } from "../../src/lib/kode-asisten.js";
import { hariIniWib } from "../../src/lib/jadwal.js";
import { semesterDariTanggal } from "../../src/lib/jadwal-parser.js";

const NIM_RE = /^\d{8,15}$/;

/** A full name with single spaces, or a code in capitals; null when it is not one. */
const readName = (v: unknown) => {
    const nama = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
    return nama.length >= 3 && nama.length <= 120 ? nama : null;
};
const readCode = (v: unknown) => {
    const kode = typeof v === "string" ? v.trim().toUpperCase() : "";
    return KODE_RE.test(kode) ? kode : null;
};

type Db = ReturnType<typeof getDb>;
type Tx = Pick<Db, "select" | "insert" | "update" | "delete" | "execute">;

/** Whoever asks, while they are still in the lab: a cookie outlives the status. */
async function sayaAktif(res: ApiResponse, nim: string) {
    const saya = await muatOrang(nim);
    if (saya && bolehDuduk(saya.status)) return saya;
    res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "own" });
    return null;
}

/* ------------------------------------------------------------------ GET */

export async function handleTimGet(_req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const saya = await sayaAktif(res, session.nim);
    if (!saya) return;
    const db = getDb();
    const [orang, pemegang, serah, slots] = await Promise.all([
        db
            .select({
                nim: asisten.nim,
                nama: asisten.nama,
                kode: asisten.kode,
                divisi: asisten.divisi,
                tier: asisten.tier,
                badges: asisten.badges,
                status: asisten.status,
                seelabsAkun: asisten.seelabsAkun,
                hakOverride: asisten.hakOverride,
                terakhirAktif: asisten.terakhirAktif,
                punyaSandi: sql<boolean>`${asisten.passwordHash} is not null`,
                sandiSejak: asisten.passwordDiaturPada,
            })
            .from(asisten)
            .orderBy(asc(asisten.kode)),
        db
            .select({
                kategori: jabatanPemegang.kategori,
                nim: jabatanPemegang.nim,
                mulai: jabatanPemegang.mulai,
            })
            .from(jabatanPemegang)
            .where(isNull(jabatanPemegang.selesai)),
        db.select().from(serahTerima).orderBy(desc(serahTerima.dibuatPada)).limit(20),
        db
            .select({
                hari: jadwal.hari,
                slot: jadwal.slot,
                kelas: jadwal.kelas,
                asisten: jadwal.asisten,
                pengganti: jadwal.pengganti,
                status: jadwal.status,
            })
            .from(jadwal)
            .where(eq(jadwal.semester, semesterDariTanggal(hariIniWib()))),
    ]);

    // Slots a week per code, from the weekly schedule: the count of slots
    // they teach, and the list with substitute seats too.
    type SlotOrang = { hari: number; slot: number; kelas: string; peran: "tetap" | "pengganti" };
    const slotMinggu: Record<string, number> = {};
    const slotDaftar: Record<string, SlotOrang[]> = {};
    const tambahSlot = (k: string, s: SlotOrang) => (slotDaftar[k] ??= []).push(s);
    for (const j of slots) {
        if (j.status !== "aktif") continue;
        const tetap = new Set(j.asisten.map((x) => x.toUpperCase()));
        for (const k of tetap) {
            slotMinggu[k] = (slotMinggu[k] ?? 0) + 1;
            tambahSlot(k, { hari: j.hari, slot: j.slot, kelas: j.kelas, peran: "tetap" });
        }
        for (const p of j.pengganti) {
            const k = p.kode.toUpperCase();
            if (!tetap.has(k)) tambahSlot(k, { hari: j.hari, slot: j.slot, kelas: j.kelas, peran: "pengganti" });
        }
    }
    for (const list of Object.values(slotDaftar)) {
        list.sort((a, b) => a.hari - b.hari || a.slot - b.slot);
    }

    // Whether someone set their own password is for the Tim right only.
    const admin = boleh(saya, "tim");
    const lihatHak = lihatHakOrang(saya);
    res.status(200).json({
        ok: true,
        orang: orang.map(({ punyaSandi, sandiSejak, hakOverride, ...o }) => ({
            ...o,
            ...(lihatHak || o.nim === session.nim ? { hakOverride, hak: petaHak({ ...o, hakOverride }) } : {}),
            ...(admin ? { punyaSandi, sandiSejak } : {}),
        })),
        pemegang,
        serahTerima: serah,
        slotMinggu,
        slotDaftar,
        saya: { nim: saya.nim, hak: petaHak(saya) },
    });
}

/** The audit trail of one person (Tim edits about them): one's own, or
 *  anyone's for the audit and Tim rights. */
export async function handleTimJejak(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const nim = typeof req.query.nim === "string" ? req.query.nim : "";
    if (!NIM_RE.test(nim)) return tolak(res, "format_salah");
    const saya = await sayaAktif(res, session.nim);
    if (!saya) return;
    if (nim !== session.nim && !lihatHakOrang(saya))
        return res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "audit" });
    const rows = await getDb()
        .select()
        .from(audit)
        .where(
            and(
                inArray(audit.aksi, ["tim_tambah", "tim_ubah", "tim_serah_terima", "tim_impor", "sandi_direset"]),
                // Only this person's lines, before the limit; which field names them is checked below.
                like(audit.detail, `%"${nim}"%`),
            ),
        )
        .orderBy(desc(audit.pada), desc(audit.id))
        .limit(100);
    const mine = rows.filter((r) => {
        try {
            const d = JSON.parse(r.detail ?? "{}") as { nim?: string; ke?: string; dari?: string };
            return d.nim === nim || d.ke === nim || d.dari === nim;
        } catch {
            return false;
        }
    });
    res.status(200).json({ ok: true, jejak: mine.slice(0, 30) });
}

/* ----------------------------------------------------------------- POST */

export async function handleTimPost(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const aksi = body.aksi;
    const saya = await sayaAktif(res, session.nim);
    if (!saya) return;
    const admin = boleh(saya, "tim");

    if (aksi === "tambah") {
        if (!admin) return res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "tim" });
        return tambah(res, body, session.nim);
    }
    if (aksi === "impor") {
        if (!admin) return res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "tim" });
        return impor(res, body.terapkan, session.nim);
    }
    if (aksi === "ubah") return ubah(res, body, session.nim, admin);
    if (aksi === "hapus") return hapus(res, body, session.nim, admin);
    if (aksi === "sandi_reset") return resetSandi(res, body, session.nim, admin);
    if (aksi === "serah_minta") return serahMinta(res, body, session.nim, admin);
    if (aksi === "serah_putus") return serahPutus(res, body, session.nim, admin);
    if (aksi === "serah_batal") return serahBatal(res, body, session.nim, admin);
    tolak(res, "format_salah");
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
async function rapikanDivisi(tx: Tx, nim: string, divisiLama: string | null) {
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
async function codeOnReturn(tx: Tx, nim: string) {
    const semua = await tx.select().from(asisten);
    const kini = semua.find((o) => o.nim === nim)!;
    const baru = kodeKembali(kini, semua);
    if (!baru) return;
    await tx.update(asisten).set({ kode: baru }).where(eq(asisten.nim, nim));
    // Only a code with a number surely is theirs alone in the schedule.
    if (!KODE_RE.test(kini.kode)) await gantiKodeJadwal(tx, kini.kode, baru);
}

async function tambah(res: ApiResponse, body: Record<string, unknown>, oleh: string) {
    const nim = typeof body.nim === "string" ? body.nim.trim() : "";
    const nama = readName(body.nama);
    const kode = readCode(body.kode);
    const divisi = body.divisi === null || body.divisi === "" ? null : body.divisi;
    const jabatan = body.jabatan === "anggota" || body.jabatan == null ? null : body.jabatan;
    const seelabs = typeof body.seelabs === "string" ? body.seelabs.trim().slice(0, 80) : "";
    const mintaSerah = body.mintaSerah === true;

    if (!NIM_RE.test(nim) || !nama || !kode) return tolak(res, "format_salah");
    if (divisi !== null && !isDivisi(divisi)) return tolak(res, "format_salah");
    if (jabatan !== null && !isKategori(jabatan)) return tolak(res, "format_salah");

    const db = getDb();
    const hasil = await db
        .transaction(async (tx) => {
            const [adaNim] = await tx.select({ nim: asisten.nim }).from(asisten).where(eq(asisten.nim, nim)).limit(1);
            if (adaNim) return { ok: false as const, kode: "nim_dipakai" };

            const holder = jabatan ? await pemegangDari(tx, jabatan) : null;
            if (holder && !mintaSerah) return { ok: false as const, kode: "jabatan_dipegang", pemegang: holder.nim };

            await operKode(tx, kode, nim, oleh);

            const div = jabatan ? (divisiKepala(jabatan) ?? divisi) : divisi;
            await tx.insert(asisten).values({
                nim,
                nama,
                kode,
                divisi: div,
                divisiId: div ? `Anggota Divisi ${div}` : "Inti",
                divisiEn: div ? `Member of ${div} Division` : "Core",
                badges: div === "ASO" || div === "ARM" ? ["dev"] : [],
                // The SeeLabs username is the NIM unless one is given (2026-10-09).
                seelabsAkun: seelabs || nim,
            });
            if (jabatan && !holder) await pasangJabatan(tx, nim, jabatan, oleh);
            if (jabatan && holder) {
                await tx
                    .insert(serahTerima)
                    .values({ kategori: jabatan, dariNim: holder.nim, keNim: nim, dimintaOleh: oleh });
            }
            return { ok: true as const };
        })
        .catch(tolakGalat);
    if (!hasil.ok) return res.status(200).json(hasil);
    await writeAudit(oleh, "tim_tambah", { nim, kode, jabatan, mintaSerah });
    res.status(200).json({ ok: true });
}

/* ---------------------------------------------------------------- impor */

const KUNCI_JABATAN: Record<string, Kategori> = {
    ketua: "ketua",
    wakil: "wakil",
    sekretaris: "sekretaris",
    bendahara: "bendahara",
};

async function impor(res: ApiResponse, terapkan: unknown, oleh: string) {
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
                if (u.kodeBaru) {
                    await operKode(tx, u.kodeBaru[1], u.nim, oleh);
                    // Read again now that nobody else can change it: the seats of an older code can be somebody else's by now.
                    const [kini] = await tx.select({ kode: asisten.kode }).from(asisten).where(eq(asisten.nim, u.nim));
                    u.kodeBaru[0] = kini.kode;
                }
                await tx
                    .update(asisten)
                    .set({
                        ...(u.nama ? { nama: u.nama[1] } : {}),
                        ...(u.kodeBaru ? { kode: u.kodeBaru[1] } : {}),
                    })
                    .where(eq(asisten.nim, u.nim));
                if (u.kodeBaru) {
                    const [lama, kode] = u.kodeBaru;
                    await gantiKodeJadwal(tx, lama, kode);
                }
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

/** Rolls a change back that would leave the lab without anyone holding the Tim right. */
export class AdminTerakhir extends Error {}

/** Somebody must stay who can open this page's doors again. */
export async function jagaAdmin(tx: Tx) {
    const sisa = await tx.select().from(asisten).where(eq(asisten.status, "aktif"));
    if (!sisa.some((o) => boleh(o, "tim"))) throw new AdminTerakhir();
}

function tolakGalat(e: unknown) {
    if (e instanceof AdminTerakhir) return { ok: false as const, kode: "admin_terakhir" };
    if (e instanceof KodeDipakai) return { ok: false as const, kode: "kode_dipakai" };
    throw e;
}

async function ubah(res: ApiResponse, body: Record<string, unknown>, oleh: string, admin: boolean) {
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
            if (set.kode) {
                await operKode(tx, set.kode, nim, oleh);
                // Somebody who left may share their letters with whoever got them since: those seats stay.
                const [other] = await tx
                    .select({ nim: asisten.nim })
                    .from(asisten)
                    .where(and(eq(asisten.kode, kini.kode), ne(asisten.nim, nim)));
                if (!other || !sudahPergi(kini.status)) await gantiKodeJadwal(tx, kini.kode, set.kode);
            } else if (set.status && sudahPergi(kini.status) && !sudahPergi(set.status)) await codeOnReturn(tx, nim);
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

/** What is kept under somebody's name, by kind. Their row going would take it along, or leave it without a name. */
async function keptUnder(tx: Tx, nim: string, kode: string): Promise<Record<string, number>> {
    const cover = JSON.stringify([{ kode }]);
    const { rows } = await tx.execute<{ kind: string; n: number }>(sql`
    select kind, n::int from (
      select 'jadwal' kind, count(*) n from jadwal where asisten ? ${kode} or pj = ${kode} or pengganti @> ${cover}::jsonb
      union all select 'sesi', count(*) from sesi_asisten where asisten_nim = ${nim}
      union all select 'hadir', (select count(*) from hadir_mengajar where nim = ${nim})
        + (select count(*) from izin where nim = ${nim} or pengganti_nim = ${nim})
        + (select count(*) from penugasan_slot where nim = ${nim})
      union all select 'nilai', count(*) from nilai where diubah_oleh = ${nim}
      union all select 'bayar', (select count(*) from transfer where nim = ${nim})
        + (select count(*) from kas_pengecualian where nim = ${nim})
      union all select 'seelabs', (select count(*) from seelabs_tugas where akun_nim = ${nim})
        + (select count(*) from seelabs_ekspor where akun_nim = ${nim})
        + (select count(*) from seelabs_giliran where nim = ${nim})
      union all select 'laporan', count(*) from laporan where penulis_nim = ${nim}
      union all select 'umpan', count(*) from umpan_balik where asisten_nim = ${nim}
      union all select 'rekrutmen', (select count(*) from rec_committee where asisten_nim = ${nim})
        + (select count(*) from rec_pair where asisten_nim = ${nim})
        + (select count(*) from rec_slot_examiner where asisten_nim = ${nim})
        + (select count(*) from rec_team_examiner where asisten_nim = ${nim})
        + (select count(*) from rec_sheet where grader_nim = ${nim})
        + (select count(*) from rec_rubric_score where grader_nim = ${nim})
        + (select count(*) from rec_team_sheet where grader_nim = ${nim})
        + (select count(*) from rec_acceptance where promoted_nim = ${nim})
    ) x where n > 0`);
    return Object.fromEntries(rows.map((r) => [r.kind, r.n]));
}

/** Removes somebody from the table for good, as long as nothing is kept under them; a past makes them an alumnus instead. */
async function hapus(res: ApiResponse, body: Record<string, unknown>, oleh: string, admin: boolean) {
    const nim = typeof body.nim === "string" ? body.nim : "";
    if (!NIM_RE.test(nim)) return tolak(res, "format_salah");
    const hapusBaris = async (tx: Tx) => {
        await kunciKode(tx);
        const [kini] = await tx.select().from(asisten).where(eq(asisten.nim, nim)).for("update");
        if (!kini) return { ok: false as const, kode: "tidak_ditemukan" };
        if (!admin || nim === oleh || isPencipta(kini)) return { ok: false as const, kode: "tanpa_hak" };
        const terkait = await keptUnder(tx, nim, kini.kode);
        if (body.yakin !== true) return { ok: true as const, terkait };
        if (Object.keys(terkait).length) return { ok: false as const, kode: "ada_riwayat", terkait };
        await tx.insert(audit).values({
            aktorNim: oleh,
            aksi: "tim_hapus",
            detail: JSON.stringify({ nim, nama: kini.nama, kode: kini.kode, status: kini.status }),
        });
        await tx.delete(jabatanPemegang).where(eq(jabatanPemegang.nim, nim));
        await tx
            .update(serahTerima)
            .set({ status: "dibatalkan", diputusOleh: oleh, diputusPada: new Date() })
            .where(
                and(eq(serahTerima.status, "menunggu"), or(eq(serahTerima.dariNim, nim), eq(serahTerima.keNim, nim))),
            );
        await tx.delete(asisten).where(eq(asisten.nim, nim));
        await kembalikanKode(tx, kini.kode, oleh);
        await endSessions(tx, nim);
        await jagaAdmin(tx);
        return { ok: true as const };
    };
    res.status(200).json(await getDb().transaction(hapusBaris).catch(tolakGalat));
}

async function resetSandi(res: ApiResponse, body: Record<string, unknown>, oleh: string, admin: boolean) {
    const nim = typeof body.nim === "string" ? body.nim : "";
    if (!NIM_RE.test(nim)) return tolak(res, "format_salah");
    const target = await muatOrang(nim);
    if (!target) return tolak(res, "tidak_ditemukan");
    if (!bolehResetSandi(admin, nim === oleh, target)) {
        return res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "tim" });
    }
    const [row] = await getDb()
        .update(asisten)
        .set({ passwordHash: null, passwordDiaturPada: null })
        .where(and(eq(asisten.nim, nim), sql`${asisten.passwordHash} is not null`))
        .returning({ nim: asisten.nim });
    if (!row) return tolak(res, "tanpa_sandi");
    await writeAudit(oleh, "sandi_direset", { nim });
    res.status(200).json({ ok: true });
}

async function serahMinta(res: ApiResponse, body: Record<string, unknown>, oleh: string, admin: boolean) {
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

async function serahPutus(res: ApiResponse, body: Record<string, unknown>, oleh: string, admin: boolean) {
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

async function serahBatal(res: ApiResponse, body: Record<string, unknown>, oleh: string, admin: boolean) {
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
