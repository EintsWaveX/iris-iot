/**
 * The Asisten's slides per module.
 *
 * GET  slides         signed in: the active decks per module the caller may see,
 *                     { "1": {url, namaBerkas, jenis, bingkai, pilihan[]}, ... }
 * GET  slides-list    Asisten: every deck, including those without a module
 * POST slides-unggah  the upload: the PDF as the body
 * POST slides-save    { url, namaBerkas, modul }
 * POST slides-link    { url, modul, nama?, bahasa? }  a Canva view link, turned into its embed address by
 *                     src/lib/module/links.ts. bahasa "id" (the Reguler classes, the default) or "en" (Internasional)
 * POST slides-assign  { id, modul }  gives a deck a module, replacing that module's deck of the same kind
 * POST slides-delete  { id }
 */
// ===== Imports =====

import { and, desc, eq, ne } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { bacaTautan, TAUTAN_SLIDES } from "../../../src/lib/module/links.js";
import { presentasi } from "../../../src/lib/schema.js";
import { urlBerkasValid } from "../shared/files.js";
import { jsonBody, posInt, posIntTo, type ApiRequest, type ApiResponse } from "../shared/http.js";
import {
    bukaTautanPendek,
    hapusBlob,
    MAX_NAMA_LEN,
    modulBoleh,
    perModul,
    terimaBerkas,
    type Bahasa,
    type Jenis,
} from "./module-files.js";
import type { Handler } from "../shared/actions.js";

// ===== Constants =====

// Comfortably above a slide deck; well under what Blob itself allows.
const MAX_BYTES = 20 * 1024 * 1024;

// ===== Helpers =====

/** Makes `baru` the module's deck of its kind and class language: earlier
 *  decks of that module, kind and language go, and so do their blobs. An
 *  `id` moves that existing row in (slides-assign) instead of inserting one. */
async function simpanSlide(
    modul: number,
    baru: { namaBerkas: string; url: string; jenis: Jenis; bahasa: Bahasa; id?: number },
    nim: string,
) {
    const { row, lama } = await getDb().transaction(async (tx) => {
        const [r] = baru.id
            ? await tx.update(presentasi).set({ modul, aktif: false }).where(eq(presentasi.id, baru.id)).returning()
            : await tx
                  .insert(presentasi)
                  .values({
                      modul,
                      namaBerkas: baru.namaBerkas,
                      url: baru.url,
                      jenis: baru.jenis,
                      bahasa: baru.bahasa,
                      diunggahOleh: nim,
                  })
                  .returning();
        const old = await tx
            .delete(presentasi)
            .where(
                and(
                    eq(presentasi.modul, modul),
                    eq(presentasi.jenis, baru.jenis),
                    eq(presentasi.bahasa, baru.bahasa),
                    ne(presentasi.id, r.id),
                ),
            )
            .returning({ url: presentasi.url, jenis: presentasi.jenis });
        await tx.update(presentasi).set({ aktif: true }).where(eq(presentasi.id, r.id));
        return { row: { ...r, aktif: true }, lama: old };
    });
    await hapusBlob(lama, "slides");
    return row;
}

// ===== Handlers =====

export async function handleSlides(_req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const rows = await getDb()
        .select({
            modul: presentasi.modul,
            url: presentasi.url,
            namaBerkas: presentasi.namaBerkas,
            jenis: presentasi.jenis,
            bahasa: presentasi.bahasa,
        })
        .from(presentasi)
        .where(eq(presentasi.aktif, true));
    const aktif = perModul(rows, await modulBoleh(session), (r) => r.jenis === "tautan");
    res.status(200).json({ ok: true, aktif });
}

export async function handleSlidesList(_req: ApiRequest, res: ApiResponse) {
    const rows = await getDb().select().from(presentasi).orderBy(desc(presentasi.diunggahPada));
    res.status(200).json({ ok: true, daftar: rows });
}

export async function handleSlidesSave(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const url = typeof body.url === "string" ? body.url : "";
    const namaBerkas = typeof body.namaBerkas === "string" ? body.namaBerkas : "";
    const modul = posIntTo(4, body.modul);
    if (!urlBerkasValid(url) || !modul || !namaBerkas || namaBerkas.length > MAX_NAMA_LEN) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const row = await simpanSlide(modul, { namaBerkas, url, jenis: "berkas", bahasa: "id" }, session.nim);
    await writeAudit(session.nim, "presentasi_unggah", { id: row.id, modul, namaBerkas });
    res.status(200).json({ ok: true, presentasi: row });
}

export async function handleSlidesLink(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const modul = posIntTo(4, body.modul);
    const nama = typeof body.nama === "string" ? body.nama.trim() : "";
    const bahasa = body.bahasa === undefined ? "id" : body.bahasa;
    if (!modul || nama.length > MAX_NAMA_LEN || (bahasa !== "id" && bahasa !== "en")) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const t = await bukaTautanPendek(
        bacaTautan(typeof body.url === "string" ? body.url : "", TAUTAN_SLIDES),
        TAUTAN_SLIDES,
    );
    if (!t.ok) {
        res.status(200).json({ ok: false, kode: t.kode });
        return;
    }
    const row = await simpanSlide(
        modul,
        { namaBerkas: nama || "Canva", url: t.url, jenis: "tautan", bahasa },
        session.nim,
    );
    await writeAudit(session.nim, "presentasi_tautan", { id: row.id, modul, bahasa, url: t.url });
    res.status(200).json({ ok: true, presentasi: row });
}

export async function handleSlidesAssign(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const id = posInt(body.id);
    const modul = posIntTo(4, body.modul);
    if (!id || !modul) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const [cur] = await getDb()
        .select({
            namaBerkas: presentasi.namaBerkas,
            url: presentasi.url,
            jenis: presentasi.jenis,
            bahasa: presentasi.bahasa,
        })
        .from(presentasi)
        .where(eq(presentasi.id, id))
        .limit(1);
    if (!cur) {
        res.status(200).json({ ok: false, kode: "tidak_ada" });
        return;
    }
    await simpanSlide(modul, { ...cur, id }, session.nim);
    await writeAudit(session.nim, "presentasi_modul", { id, modul });
    res.status(200).json({ ok: true });
}

export async function handleSlidesDelete(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const id = posInt(jsonBody(req).id);
    if (!id) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const rows = await getDb()
        .delete(presentasi)
        .where(eq(presentasi.id, id))
        .returning({ url: presentasi.url, jenis: presentasi.jenis, modul: presentasi.modul });
    if (!rows.length) {
        res.status(200).json({ ok: false, kode: "tidak_ada" });
        return;
    }
    await hapusBlob(rows, "slides-delete");
    await writeAudit(session.nim, "presentasi_hapus", { id, modul: rows[0].modul });
    res.status(200).json({ ok: true });
}

export const handleUnggahSlides: Handler = (req, res, s) =>
    terimaBerkas(req, res, s, ["application/pdf"], MAX_BYTES, "slides-unggah");
