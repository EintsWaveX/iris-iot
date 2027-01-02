/**
 * The questions of a module's TP, with their keys (never to a Praktikan). tp_paket holds each module's variants and
 * the final set's pick; with no row a module uses the default bank in default-bank.ts. Writing needs the jadwal or kode right.
 *
 * GET  paket?modul=   the question bank, the final set's pick and who may edit it
 * POST paket  { modul, versi, varian, pilih, petunjuk }  save the bank
 * POST pilih  { modul, versi, pilih }   a new draw or a hand pick
 * POST bawaan { modul }                 back to the default bank
 *
 * `versi` is the one the page loaded: a newer save refuses it and sends the latest.
 */
// ===== Imports =====

import { randomInt } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb, type Db } from "../../../src/lib/db.js";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { boleh, type Orang } from "../../../src/lib/rights.js";
import { asisten, tpPaket } from "../../../src/lib/schema.js";
import {
    BAHASA_TP,
    KODE_VARIAN,
    MAKS_VARIAN,
    nomorBeda,
    soalAkhir,
    tampilSoal,
    TP_NOMOR,
    type BahasaTp,
    type IsiSoal,
    type SoalTampil,
    type SoalTp,
    type VarianTp,
} from "../../../src/lib/tp/tp.js";
import { jsonBody, posIntTo, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { PETUNJUK_BAWAAN, TP_BAWAAN } from "./default-bank.js";
import { bacaSet, ringkasJendela } from "./stored-settings.js";

// ===== Types =====

/* ======================================================= the question bank */

interface PaketTp {
    modul: number;
    varian: VarianTp[];
    /** Which variant each number of the final set comes from. */
    pilih: number[];
    /** The PDF's instructions per language. */
    petunjuk: Record<BahasaTp, string>;
    /** Bumped on every save; a save from an older one is refused. 0: default. */
    versi: number;
    bawaan: boolean;
    diubahOleh: string | null;
    diubahPada: string | null;
}

// ===== Constants =====

const BATAS = { teks: 3000, bagian: 8, kunci: 30000, nama: 40, gambar: 6, gambarB: 900_000 };

const GAMBAR_RE = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/;

// ===== Helpers =====

/** Who may edit a TP bank: the jadwal right (module content) or kode
 *  (the ASO division's journal code). */
export const bolehSoal = (o: Orang | null) => !!o && (boleh(o, "jadwal") || boleh(o, "kode"));

/** A bank as the page shows it: its last saver by code and name. */
async function paketBernama(db: Db, paket: PaketTp) {
    const [oleh] = paket.diubahOleh
        ? await db
              .select({ kode: asisten.kode, nama: asisten.nama })
              .from(asisten)
              .where(eq(asisten.nim, paket.diubahOleh))
              .limit(1)
        : [];
    return { ...paket, diubahOleh: oleh ? { kode: oleh.kode.toUpperCase(), nama: oleh.nama } : null };
}

/** The refusal of a save made from an older bank, with the newer one. */
const sudahBerubah = async (db: Db, res: ApiResponse, terbaru: PaketTp) =>
    void res.status(200).json({ ok: false, kode: "versi_berubah", terbaru: await paketBernama(db, terbaru) });

/** The edit right and the module, or the refusal already sent. */
async function bolehUbahSoal(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const m = posIntTo(4, b.modul);
    if (!m) {
        tolak(res, "format_salah");
        return null;
    }
    if (!bolehSoal(await muatOrang(s.nim))) {
        tolak(res, "tidak_berhak", 403);
        return null;
    }
    const versi = Number(b.versi);
    return { b, m, versi: Number.isInteger(versi) && versi >= 0 ? versi : -1 };
}

function paketBawaan(modul: number): PaketTp {
    return {
        modul,
        varian: TP_BAWAAN[String(modul)] ?? [],
        pilih: Array(TP_NOMOR).fill(0),
        petunjuk: { ...PETUNJUK_BAWAAN },
        versi: 0,
        bawaan: true,
        diubahOleh: null,
        diubahPada: null,
    };
}

export async function muatPaket(db: Db, modul: number): Promise<PaketTp> {
    const [r] = await db.select().from(tpPaket).where(eq(tpPaket.modul, modul)).limit(1);
    if (!r) return paketBawaan(modul);
    return {
        modul,
        varian: r.varian,
        pilih: r.pilih,
        petunjuk: { ...PETUNJUK_BAWAAN, ...r.petunjuk },
        versi: r.versi,
        bawaan: false,
        diubahOleh: r.diubahOleh,
        diubahPada: r.diubahPada.toISOString(),
    };
}

/** The final set as a Praktikan reads it, in one language. */
export function soalPaket(p: PaketTp, b: BahasaTp): SoalTampil[] {
    return soalAkhir(p.varian, p.pilih).map((s) => tampilSoal(s, b));
}

const str = (v: unknown, max: number): string | null => (typeof v === "string" && v.length <= max ? v : null);

function periksaIsi(v: unknown): IsiSoal | null {
    const o = v as Partial<IsiSoal> | null;
    if (!o || typeof o !== "object") return null;
    const teks = str(o.teks, BATAS.teks);
    const kunci = str(o.kunci ?? "", BATAS.kunci);
    if (teks === null || kunci === null) return null;
    if (o.bagian === undefined) return { teks, kunci };
    if (!Array.isArray(o.bagian) || o.bagian.length > BATAS.bagian) return null;
    const bagian = o.bagian.map((x) => str(x, BATAS.teks));
    if (bagian.some((x) => x === null)) return null;
    const isi = (bagian as string[]).filter((x) => x.trim());
    return isi.length ? { teks, bagian: isi, kunci } : { teks, kunci };
}

/** An edited bank from the editor, cleaned, or null when it breaks a rule. */
export function periksaVarian(v: unknown): VarianTp[] | null {
    if (!Array.isArray(v) || v.length < 1 || v.length > MAKS_VARIAN) return null;
    const out: VarianTp[] = [];
    for (const [i, x] of v.entries()) {
        const o = x as Partial<VarianTp> | null;
        const nama = str(o?.nama ?? "", BATAS.nama);
        if (!o || nama === null || !Array.isArray(o.soal) || o.soal.length !== TP_NOMOR) return null;
        const soal: SoalTp[] = [];
        for (const q of o.soal as unknown[]) {
            const s = q as Partial<SoalTp> | null;
            const isi = BAHASA_TP.map((b) => periksaIsi(s?.[b]));
            if (isi.some((y) => !y)) return null;
            const [id, en] = isi as IsiSoal[];
            if (!id.teks.trim() || !en.teks.trim()) return null;
            const g = s?.gambar ?? [];
            if (
                !Array.isArray(g) ||
                g.length > BATAS.gambar ||
                g.some((u) => typeof u !== "string" || u.length > BATAS.gambarB || !GAMBAR_RE.test(u))
            )
                return null;
            soal.push(g.length ? { id, en, gambar: g as string[] } : { id, en });
        }
        out.push({ kode: KODE_VARIAN[i], nama: nama.trim(), soal });
    }
    return out;
}

export function periksaPilih(v: unknown, n: number): number[] | null {
    if (!Array.isArray(v) || v.length !== TP_NOMOR) return null;
    return v.every((x) => Number.isInteger(x) && x >= 0 && x < n) ? (v as number[]) : null;
}

export function periksaPetunjuk(v: unknown): Record<BahasaTp, string> | null {
    const o = v as Partial<Record<BahasaTp, unknown>> | null;
    if (!o || typeof o !== "object") return null;
    const out = {} as Record<BahasaTp, string>;
    for (const b of BAHASA_TP) {
        const s = str(o[b] ?? "", BATAS.teks);
        if (s === null) return null;
        out[b] = s;
    }
    return out;
}

/**
 * Saves a module's bank when `versiLama` is still the latest (0 for the
 * default); otherwise nothing changes and the caller gets the newer one.
 * A new row starts at a random number: a reset deletes the row, and starting
 * again at 1 would let a page opened before the reset overwrite the new bank.
 */
async function simpanPaket(
    db: Db,
    modul: number,
    isi: Pick<PaketTp, "varian" | "pilih" | "petunjuk">,
    versiLama: number,
    oleh: string,
): Promise<{ ok: true; versi: number } | { ok: false; terbaru: PaketTp }> {
    const nilaiBaru = { ...isi, diubahOleh: oleh, diubahPada: new Date() };
    const r =
        versiLama === 0
            ? await db
                  .insert(tpPaket)
                  .values({ modul, ...nilaiBaru, versi: randomInt(1, 2 ** 30) })
                  .onConflictDoNothing()
                  .returning({ versi: tpPaket.versi })
            : await db
                  .update(tpPaket)
                  .set({ ...nilaiBaru, versi: versiLama + 1 })
                  .where(and(eq(tpPaket.modul, modul), eq(tpPaket.versi, versiLama)))
                  .returning({ versi: tpPaket.versi });
    if (r[0]) return { ok: true, versi: r[0].versi };
    return { ok: false, terbaru: await muatPaket(db, modul) };
}

/** Back to the default bank (the row goes), if `versi` is still the latest; false when it is not. */
async function hapusPaket(db: Db, modul: number, versi: number): Promise<boolean> {
    const r = await db
        .delete(tpPaket)
        .where(and(eq(tpPaket.modul, modul), eq(tpPaket.versi, versi)))
        .returning({ modul: tpPaket.modul });
    return r.length > 0;
}

// ===== Handlers =====

export async function handlePaket(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const m = posIntTo(4, req.query.modul);
    if (!m) return tolak(res, "format_salah");
    const db = getDb();
    const [set, paket, orang] = await Promise.all([bacaSet(db), muatPaket(db, m), muatOrang(s.nim)]);
    res.status(200).json({
        ok: true,
        paket: await paketBernama(db, paket),
        beda: nomorBeda(paket.varian),
        ...ringkasJendela(set, m),
        semester: set.semester,
        bolehUbah: bolehSoal(orang),
    });
}

export async function handleSimpanPaket(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const x = await bolehUbahSoal(req, res, s);
    if (!x) return;
    const varian = periksaVarian(x.b.varian);
    const pilih = varian && periksaPilih(x.b.pilih, varian.length);
    const petunjuk = periksaPetunjuk(x.b.petunjuk);
    if (!varian || !pilih || !petunjuk || x.versi < 0) return tolak(res, "format_salah");
    const db = getDb();
    const r = await simpanPaket(db, x.m, { varian, pilih, petunjuk }, x.versi, s.nim);
    if (!r.ok) return sudahBerubah(db, res, r.terbaru);
    await writeAudit(s.nim, "tp_paket", { modul: x.m, varian: varian.length, versi: r.versi });
    res.status(200).json({ ok: true, versi: r.versi });
}

export async function handlePilih(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const x = await bolehUbahSoal(req, res, s);
    if (!x) return;
    const db = getDb();
    const paket = await muatPaket(db, x.m);
    const pilih = periksaPilih(x.b.pilih, paket.varian.length);
    if (!pilih || x.versi < 0) return tolak(res, "format_salah");
    if (x.versi !== paket.versi) return sudahBerubah(db, res, paket);
    const r = await simpanPaket(db, x.m, { varian: paket.varian, pilih, petunjuk: paket.petunjuk }, x.versi, s.nim);
    if (!r.ok) return sudahBerubah(db, res, r.terbaru);
    await writeAudit(s.nim, "tp_pilih", { modul: x.m, pilih });
    res.status(200).json({ ok: true, versi: r.versi });
}

export async function handleBawaan(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const x = await bolehUbahSoal(req, res, s);
    if (!x) return;
    const db = getDb();
    // The default only replaces the bank the asker saw: a colleague's newer save is shown first.
    if (!(await hapusPaket(db, x.m, x.versi))) return sudahBerubah(db, res, await muatPaket(db, x.m));
    await writeAudit(s.nim, "tp_bawaan", { modul: x.m });
    res.status(200).json({ ok: true, versi: 0 });
}
