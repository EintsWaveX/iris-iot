/**
 * The wiring schematic per module.
 *
 * GET  schematics         signed in, as the slides; a module in `boleh` but not in `aktif` has its bundled one
 * GET  skema-bawaan?modul=  signed in: the bundled PNG (Modules 1 to 3)
 * GET  schematic-list     Asisten: every upload
 * POST schematic-unggah   the upload, PNG/JPEG/WebP as the body
 * POST schematic-save     { url, namaBerkas, modul }
 * POST schematic-link     { url, modul }  a Wokwi, Tinkercad or Canva link or a direct image address instead of an upload
 * POST schematic-activate { id }
 * POST schematic-default  { modul }  back to the bundled schematic
 * POST schematic-delete   { id }
 */
// ===== Imports =====

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { and, desc, eq, ne } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { bacaTautan, namaLayanan, TAUTAN_SKEMA, tautanBingkai } from "../../../src/lib/module/links.js";
import { skema } from "../../../src/lib/schema.js";
import { urlBerkasValid } from "../shared/files.js";
import { jsonBody, posInt, posIntTo, type ApiRequest, type ApiResponse } from "../shared/http.js";
import {
    bukaTautanPendek,
    hapusBlob,
    MAX_NAMA_LEN,
    modulBoleh,
    perModul,
    terimaBerkas,
    type Jenis,
} from "./module-files.js";
import type { Handler } from "../shared/actions.js";

// ===== Constants =====

const SKEMA_MAX_BYTES = 8 * 1024 * 1024;

const SKEMA_TYPES = ["image/png", "image/jpeg", "image/webp"];

const here = fileURLToPath(new URL(".", import.meta.url));

// ===== Helpers =====

/** Makes `baru` the module's schematic of its kind: earlier rows of that
 *  module and kind go, and so do their blobs. */
async function simpanSkema(modul: number, baru: { namaBerkas: string; url: string; jenis: Jenis }, nim: string) {
    const { row, lama } = await getDb().transaction(async (tx) => {
        // Replaces the module's source of the same kind only: an image and a
        // link can both stay.
        await tx
            .update(skema)
            .set({ aktif: false })
            .where(and(eq(skema.modul, modul), eq(skema.jenis, baru.jenis), eq(skema.aktif, true)));
        const [r] = await tx
            .insert(skema)
            .values({ modul, ...baru, diunggahOleh: nim, aktif: true })
            .returning();
        const old = await tx
            .delete(skema)
            .where(and(eq(skema.modul, modul), eq(skema.jenis, baru.jenis), ne(skema.id, r.id)))
            .returning({ url: skema.url, jenis: skema.jenis });
        return { row: r, lama: old };
    });
    await hapusBlob(lama, "schematic");
    return row;
}

/** The PNG's bytes, or null for a module without one (Module 4). */
function bacaSkemaBawaan(modul: number): Buffer | null {
    if (![1, 2, 3].includes(modul)) return null;
    try {
        return readFileSync(path.join(here, "../../../bundled/schematics", `Module ${modul}.png`));
    } catch {
        return null;
    }
}

// ===== Handlers =====

/** A bundled schematic's PNG, for a module the caller may see. */
export async function handleSkemaBawaan(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const modul = Number(req.query.modul);
    if (!(await modulBoleh(session)).has(modul)) return res.status(403).json({ ok: false, kode: "ditolak" });
    const png = bacaSkemaBawaan(modul);
    if (!png) return res.status(404).json({ ok: false, kode: "tidak_ditemukan" });
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "private, max-age=600");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.status(200).end(png);
}

export async function handleSchematics(_req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const rows = await getDb()
        .select({
            modul: skema.modul,
            url: skema.url,
            namaBerkas: skema.namaBerkas,
            jenis: skema.jenis,
        })
        .from(skema)
        .where(eq(skema.aktif, true));
    const boleh = await modulBoleh(session);
    const aktif = perModul(rows, boleh, (r) => r.jenis === "tautan" && tautanBingkai(r.url));
    res.status(200).json({ ok: true, aktif, boleh: [...boleh].sort() });
}

export async function handleSchematicList(_req: ApiRequest, res: ApiResponse) {
    const rows = await getDb().select().from(skema).orderBy(desc(skema.diunggahPada));
    res.status(200).json({ ok: true, daftar: rows });
}

export async function handleSchematicSave(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const url = typeof body.url === "string" ? body.url : "";
    const namaBerkas = typeof body.namaBerkas === "string" ? body.namaBerkas : "";
    const modul = posIntTo(4, body.modul);
    if (!urlBerkasValid(url) || !modul || !namaBerkas || namaBerkas.length > MAX_NAMA_LEN) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const row = await simpanSkema(modul, { namaBerkas, url, jenis: "berkas" }, session.nim);
    await writeAudit(session.nim, "skema_unggah", { id: row.id, modul, namaBerkas });
    res.status(200).json({ ok: true, skema: row });
}

export async function handleSchematicLink(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const modul = posIntTo(4, body.modul);
    if (!modul) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const t = await bukaTautanPendek(
        bacaTautan(typeof body.url === "string" ? body.url : "", TAUTAN_SKEMA),
        TAUTAN_SKEMA,
    );
    if (!t.ok) {
        res.status(200).json({ ok: false, kode: t.kode });
        return;
    }
    const row = await simpanSkema(modul, { namaBerkas: namaLayanan(t.url), url: t.url, jenis: "tautan" }, session.nim);
    await writeAudit(session.nim, "skema_tautan", { id: row.id, modul, url: t.url });
    res.status(200).json({ ok: true, skema: row });
}

export async function handleSchematicActivate(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const id = posInt(jsonBody(req).id);
    if (!id) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const modul = await getDb().transaction(async (tx) => {
        const [row] = await tx
            .select({ modul: skema.modul, jenis: skema.jenis })
            .from(skema)
            .where(eq(skema.id, id))
            .limit(1);
        if (!row) return null;
        await tx
            .update(skema)
            .set({ aktif: false })
            .where(and(eq(skema.modul, row.modul), eq(skema.jenis, row.jenis), eq(skema.aktif, true)));
        await tx.update(skema).set({ aktif: true }).where(eq(skema.id, id));
        return row.modul;
    });
    if (modul === null) {
        res.status(200).json({ ok: false, kode: "tidak_ada" });
        return;
    }
    await writeAudit(session.nim, "skema_aktifkan", { id, modul });
    res.status(200).json({ ok: true });
}

export async function handleSchematicDefault(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const modul = posIntTo(4, jsonBody(req).modul);
    if (!modul) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    await getDb()
        .update(skema)
        .set({ aktif: false })
        .where(and(eq(skema.modul, modul), eq(skema.aktif, true)));
    await writeAudit(session.nim, "skema_bawaan", { modul });
    res.status(200).json({ ok: true });
}

export async function handleSchematicDelete(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const id = posInt(jsonBody(req).id);
    if (!id) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const rows = await getDb()
        .delete(skema)
        .where(eq(skema.id, id))
        .returning({ url: skema.url, jenis: skema.jenis, modul: skema.modul });
    if (!rows.length) {
        res.status(200).json({ ok: false, kode: "tidak_ada" });
        return;
    }
    await hapusBlob(rows, "schematic-delete");
    await writeAudit(session.nim, "skema_hapus", { id, modul: rows[0].modul });
    res.status(200).json({ ok: true });
}

export const handleUnggahSkema: Handler = (req, res, s) =>
    terimaBerkas(req, res, s, SKEMA_TYPES, SKEMA_MAX_BYTES, "schematic-unggah");
