/**
 * The Tim page's data and actions, served from /api/session/tim.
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
import { and, asc, desc, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { jsonBody, tolak } from "../shared/http.js";
import { muatOrang, petaHak } from "../shared/rights.js";
import { kembalikanKode, kunciKode, operKode } from "./assistant-code.js";
import { getDb, type Tx } from "../../../src/lib/db.js";
import { asisten, audit, jabatanPemegang, jadwal, serahTerima } from "../../../src/lib/schema.js";
import { writeAudit } from "../../../src/lib/auth.js";
import type { SessionPayload } from "../../../src/lib/auth.js";
import {
    boleh,
    bolehResetSandi,
    lihatHakOrang,
    divisiKepala,
    isDivisi,
    isKategori,
    isPencipta,
} from "../../../src/lib/rights.js";
import { hariIniWib } from "../../../src/lib/schedule/timetable.js";
import { semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import {
    NIM_RE,
    readName,
    readCode,
    sayaAktif,
    pemegangDari,
    pasangJabatan,
    endSessions,
    jagaAdmin,
    tolakGalat,
} from "./team-roles.js";
import { impor } from "./team-import.js";
import { serahMinta, serahPutus, serahBatal } from "./team-handover.js";
import { ubah } from "./team-edit.js";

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
                inArray(audit.aksi, [
                    "tim_tambah",
                    "tim_ubah",
                    "tim_serah_terima",
                    "tim_impor",
                    "sandi_direset",
                    "rec_kode_setuju",
                    "rec_kode_tetap",
                ]),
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
                // The SeeLabs username is the NIM unless one is given.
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
