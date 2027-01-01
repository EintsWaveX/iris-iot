/**
 * /api/presentasi/:aksi — the Asisten's slides and wiring schematics, one
 * set per module. The one dynamic-segment function for both, same
 * consolidation reasoning as api/session/[aksi].ts and api/modul/[aksi].ts:
 * the Vercel Hobby plan's serverless function ceiling.
 *
 * Files are kept in the database (table `berkas`, _lib/berkas.ts) and served
 * at /f/<id>/<name>; before 9 Nov 2026 they were Vercel Blob objects. The
 * upload actions take the file's bytes as the request body (a binary content
 * type, up to 21 MB, see server/app.ts), check who may and the type, size and
 * first bytes, and answer with the file's address. The save actions then
 * record that address.
 *
 * Both kinds work the same way (2026-10-08): per module, one uploaded file
 * (berkas) and one link (tautan) may be active, and a new one of a kind
 * replaces the old one, its blob included. Both are for signed-in users
 * only, and a Praktikan sees a module's only once they did its practicum
 * (akses.ts modulDiikuti); an Asisten sees all four.
 *
 * GET  /api/presentasi/slides          — signed in. The active decks per
 *                                        module the caller may see, as
 *                                        { "1": {url, namaBerkas, jenis,
 *                                        bingkai, pilihan[]}, ... }.
 * GET  /api/presentasi/slides-list     — asisten. Every deck, including
 *                                        those from before decks went per
 *                                        module (modul null).
 * POST /api/presentasi/slides-unggah   — asisten. The upload: the PDF as the body.
 * POST /api/presentasi/slides-save     { url, namaBerkas, modul } — asisten.
 * POST /api/presentasi/slides-link     { url, modul, nama?, bahasa? } —
 *                                        asisten. A Canva view link, turned
 *                                        into its embed address by
 *                                        src/lib/tautan.ts. bahasa "id" (the
 *                                        Reguler classes, the default) or
 *                                        "en" (Internasional): one link each.
 * POST /api/presentasi/slides-assign   { id, modul } — asisten. Gives an
 *                                        older deck a module, replacing that
 *                                        module's deck of the same kind.
 * POST /api/presentasi/slides-delete   { id } — asisten.
 *
 * GET  /api/presentasi/schematics         — signed in, as slides above; a
 *                                            module in `boleh` but not in
 *                                            `aktif` has its bundled one.
 * GET  /api/presentasi/skema-bawaan?modul= — signed in, as schematics: the
 *                                            bundled PNG (Modules 1 to 3).
 * GET  /api/presentasi/schematic-list     — asisten. Every upload.
 * POST /api/presentasi/schematic-unggah   — asisten. The upload, PNG/JPEG/WebP
 *                                            as the body.
 * POST /api/presentasi/schematic-save     { url, namaBerkas, modul } —
 *                                            asisten.
 * POST /api/presentasi/schematic-link     { url, modul } (Phase 9) —
 *                                            asisten. A Wokwi, Tinkercad or
 *                                            Canva link or a direct image
 *                                            address instead of an upload.
 * POST /api/presentasi/schematic-activate { id } — asisten.
 * POST /api/presentasi/schematic-default  { modul } — asisten. Back to the
 *                                            bundled schematic.
 * POST /api/presentasi/schematic-delete   { id } — asisten.
 *
 * GET  /api/presentasi/pin                — anyone. Each module's pin table
 *                                            as set (_lib/pin.ts).
 * POST /api/presentasi/pin-simpan         { modul, baris | null } —
 *                                            asisten. The code follows.
 */
import { cekHak } from "../_lib/hak.js";
import { hapusBerkas, terimaUnggah, urlBerkasValid } from "../_lib/berkas.js";
import { LAMPIRAN_MAKS, LAMPIRAN_TIPE } from "../_lib/dokumen.js";
import type { ApiRequest, ApiResponse } from "../_lib/http.js";
import { requireMethod, jsonBody, noStore, posInt, posIntTo } from "../_lib/http.js";
import { requireRole, requireAnyRole, tolakPraktikanTot } from "../_lib/session.js";
import { getDb } from "../../src/lib/db.js";
import { presentasi, skema } from "../../src/lib/schema.js";
import { writeAudit } from "../../src/lib/auth.js";
import type { SessionPayload } from "../../src/lib/auth.js";
import { modulDiikuti } from "../../src/lib/akses.js";
import { and, eq, desc, ne } from "drizzle-orm";
import {
    bacaTautan,
    type HasilTautan,
    type JenisTautan,
    namaLayanan,
    tautanBingkai,
    TAUTAN_SKEMA,
    TAUTAN_SLIDES,
} from "../../src/lib/tautan.js";
import { denganSiaran } from "../_lib/siaran.js";
import { bacaSkemaBawaan } from "../_lib/skema-bawaan.js";
import { handlePinGet, handlePinGrupGet, handlePinGrupPost, handlePinSimpan } from "../_lib/pin.js";

// Comfortably above a slide deck; well under what Blob itself allows.
const MAX_BYTES = 20 * 1024 * 1024;
const MAX_NAMA_LEN = 200;
const SKEMA_MAX_BYTES = 8 * 1024 * 1024;
const SKEMA_TYPES = ["image/png", "image/jpeg", "image/webp"];

type Jenis = "berkas" | "tautan";
type Bahasa = "id" | "en";

/** Best effort: a file that is already gone must not strand its row. */
async function hapusBlob(list: { url: string; jenis: Jenis }[], asal: string) {
    await hapusBerkas(
        list.filter((o) => o.jenis === "berkas").map((o) => o.url),
        `api/presentasi/${asal}`,
    );
}

/** The modules whose slides and schematics this caller may see: all four
 *  for an Asisten, the ones a Praktikan did a practicum of. */
async function modulBoleh(session: SessionPayload): Promise<Set<number>> {
    return new Set(session.role === "asisten" ? [1, 2, 3, 4] : await modulDiikuti(session.nim));
}

/** A bundled schematic's PNG, for a module the caller may see. */
async function handleSkemaBawaan(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const modul = Number(req.query.modul);
    if (!(await modulBoleh(session)).has(modul)) return res.status(403).json({ ok: false, kode: "ditolak" });
    const png = bacaSkemaBawaan(modul);
    if (!png) return res.status(404).json({ ok: false, kode: "tidak_ditemukan" });
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "private, max-age=600");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.status(200).end(png);
}

/** Active rows per module, the file first, then `pilihan` with every active
 *  one (a file and a link at most, a link per class language for slides)
 *  for the viewer's switch. `bingkai`: show it in a frame, not as an image
 *  or a PDF. */
function perModul(
    rows: { modul: number | null; url: string; namaBerkas: string; jenis: Jenis; bahasa?: Bahasa }[],
    boleh: Set<number>,
    bingkai: (r: { url: string; jenis: Jenis }) => boolean,
) {
    type Pilihan = {
        url: string;
        namaBerkas: string;
        bingkai: boolean;
        jenis: Jenis;
        bahasa?: Bahasa;
    };
    const aktif: Record<string, Pilihan & { pilihan: Pilihan[] }> = {};
    const urut = [...rows].sort((a, b) => (a.jenis === b.jenis ? 0 : a.jenis === "berkas" ? -1 : 1));
    for (const r of urut) {
        if (r.modul === null || !boleh.has(r.modul)) continue;
        const p: Pilihan = {
            url: r.url,
            namaBerkas: r.namaBerkas,
            bingkai: bingkai(r),
            jenis: r.jenis,
            ...(r.bahasa ? { bahasa: r.bahasa } : {}),
        };
        const k = String(r.modul);
        if (aktif[k]) aktif[k].pilihan.push(p);
        else aktif[k] = { ...p, pilihan: [p] };
    }
    return aktif;
}

/** An upload: the file's bytes in the request body (see _lib/berkas.ts). */
async function terimaBerkas(
    req: ApiRequest,
    res: ApiResponse,
    session: SessionPayload,
    tipe: string[],
    maks: number,
    asal: string,
) {
    try {
        await terimaUnggah(req, res, session.nim, { tipe, maks, asal });
    } catch (err) {
        console.error(`[api/presentasi/${asal}] unexpected error:`, err);
        res.status(500).json({ ok: false, kode: "unggah_gagal" });
    }
}

/**
 * A canva.link short link, followed to the /design/.../view address it
 * stands for (2026-10-07), so it is saved and framed like a design link.
 * Only Canva's own hosts are followed, at most four hops, 8 s each.
 */
async function bukaTautanPendek(t: HasilTautan, boleh: readonly JenisTautan[]): Promise<HasilTautan> {
    if (!t.ok || !t.pendek) return t;
    let url = t.url;
    for (let i = 0; i < 4; i++) {
        let r: Response;
        try {
            r = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(8000) });
        } catch {
            return { ok: false, kode: "canva_pendek" };
        }
        const ke = r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
        if (!ke) return { ok: false, kode: "canva_pendek" };
        url = new URL(ke, url).href;
        const h = bacaTautan(url, boleh);
        if (h.ok && !h.pendek) return h;
        if (!h.ok && h.kode === "canva_edit") return h;
        const host = new URL(url).hostname;
        if (!(h.ok && h.pendek) && host !== "canva.com" && !host.endsWith(".canva.com"))
            return { ok: false, kode: "canva_pendek" };
    }
    return { ok: false, kode: "canva_pendek" };
}

/* ----------------------------------------------------------------- slides */

async function handleSlides(_req: ApiRequest, res: ApiResponse, session: SessionPayload) {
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

async function handleSlidesList(_req: ApiRequest, res: ApiResponse) {
    const rows = await getDb().select().from(presentasi).orderBy(desc(presentasi.diunggahPada));
    res.status(200).json({ ok: true, daftar: rows });
}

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

async function handleSlidesSave(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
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

async function handleSlidesLink(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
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

async function handleSlidesAssign(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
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

async function handleSlidesDelete(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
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

/* ------------------------------------------------------ wiring schematics */

async function handleSchematics(_req: ApiRequest, res: ApiResponse, session: SessionPayload) {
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

async function handleSchematicList(_req: ApiRequest, res: ApiResponse) {
    const rows = await getDb().select().from(skema).orderBy(desc(skema.diunggahPada));
    res.status(200).json({ ok: true, daftar: rows });
}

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

async function handleSchematicSave(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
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

async function handleSchematicLink(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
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

async function handleSchematicActivate(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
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

async function handleSchematicDefault(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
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

async function handleSchematicDelete(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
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

/* ------------------------------------------------------------------ routes */

type Post = (req: ApiRequest, res: ApiResponse, s: SessionPayload) => Promise<void>;

const handleUnggahSlides: Post = (req, res, s) =>
    terimaBerkas(req, res, s, ["application/pdf"], MAX_BYTES, "slides-unggah");
const handleUnggahSkema: Post = (req, res, s) =>
    terimaBerkas(req, res, s, SKEMA_TYPES, SKEMA_MAX_BYTES, "schematic-unggah");

const POST: Record<string, Post> = {
    "slides-unggah": handleUnggahSlides,
    "slides-save": handleSlidesSave,
    "slides-link": handleSlidesLink,
    "slides-assign": handleSlidesAssign,
    "slides-delete": handleSlidesDelete,
    "schematic-unggah": handleUnggahSkema,
    "schematic-save": handleSchematicSave,
    "schematic-link": handleSchematicLink,
    "schematic-activate": handleSchematicActivate,
    "schematic-default": handleSchematicDefault,
    "schematic-delete": handleSchematicDelete,
    "pin-simpan": handlePinSimpan,
};

async function handler(req: ApiRequest, res: ApiResponse) {
    noStore(res);
    if (await tolakPraktikanTot(req, res)) return;

    const aksi = req.query.aksi;

    // The pins are in the public handbook too: anyone may read them.
    if (aksi === "pin") {
        if (!requireMethod(req, res, "GET")) return;
        return handlePinGet(req, res);
    }

    // A group's own wiring in the running session: its Praktikan rewire it,
    // an Asisten reads any group's (handlePinGrup*).
    if (aksi === "pin-grup") {
        const session = requireAnyRole(req, res, ["asisten", "praktikan"]);
        if (!session) return;
        if (req.method === "POST") {
            if (session.role !== "praktikan") return res.status(403).json({ ok: false, kode: "ditolak" });
            return handlePinGrupPost(req, res, session);
        }
        if (!requireMethod(req, res, "GET")) return;
        return handlePinGrupGet(req, res, session);
    }

    // The bundled schematic, under the same rule as an uploaded one.
    if (aksi === "skema-bawaan") {
        if (!requireMethod(req, res, "GET")) return;
        const session = requireAnyRole(req, res, ["asisten", "praktikan"]);
        if (!session) return;
        return handleSkemaBawaan(req, res, session);
    }

    // The two viewer lists either role reads, before the asisten-only guard;
    // each filters to the modules the caller may see.
    if (aksi === "slides" || aksi === "schematics") {
        if (!requireMethod(req, res, "GET")) return;
        const session = requireAnyRole(req, res, ["asisten", "praktikan"]);
        if (!session) return;
        return aksi === "slides" ? handleSlides(req, res, session) : handleSchematics(req, res, session);
    }

    const session = requireRole(req, res, "asisten");
    if (!session) return;
    // Phase 9: a written report's photo or file (Reports › Written report ›
    // Photo or file); any Asisten may attach one, images and PDFs up to
    // 10 MB. The report row itself is written by /api/session/dokumen.
    if (aksi === "lampiran-unggah") {
        if (!requireMethod(req, res, "POST")) return;
        return terimaBerkas(req, res, session, LAMPIRAN_TIPE, LAMPIRAN_MAKS, "lampiran-unggah");
    }

    if (aksi === "slides-list" || aksi === "schematic-list") {
        if (!requireMethod(req, res, "GET")) return;
        return aksi === "slides-list" ? handleSlidesList(req, res) : handleSchematicList(req, res);
    }

    const post = typeof aksi === "string" ? POST[aksi] : undefined;
    if (post) {
        if (!requireMethod(req, res, "POST")) return;
        // Phase 9: changing slides and schematics needs the Jadwal right.
        if (!(await cekHak(res, session.nim, "jadwal"))) return;
        return post(req, res, session);
    }

    res.status(404).json({ ok: false, kode: "tidak_ditemukan" });
}

// A successful write tells every open page what changed (_lib/siaran.ts).
export default denganSiaran("presentasi", handler);
