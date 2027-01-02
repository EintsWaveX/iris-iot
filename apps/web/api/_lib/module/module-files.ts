/**
 * What slides and schematics share. Per module, one uploaded file (berkas) and one link (tautan) may be active, and a new one
 * of a kind replaces the old one, its stored file included. Both are for signed-in users only, and a Praktikan sees a module's
 * only once they did its practicum (module/access.ts modulDiikuti); an Asisten sees all four.
 *
 * Files are kept in the database (shared/files.ts) and served at /f/<id>/<name>. The upload actions take the file's bytes as
 * the request body (a binary content type, up to 21 MB, see server/app.ts), check who may and the type, size and first bytes,
 * and answer with the file's address. The save actions then record that address.
 */
// ===== Imports =====

import type { SessionPayload } from "../../../src/lib/auth.js";
import { modulDiikuti } from "../../../src/lib/module/access.js";
import { bacaTautan, type HasilTautan, type JenisTautan } from "../../../src/lib/module/links.js";
import { hapusBerkas, terimaUnggah } from "../shared/files.js";
import type { ApiRequest, ApiResponse } from "../shared/http.js";

// ===== Types =====

export type Jenis = "berkas" | "tautan";

export type Bahasa = "id" | "en";

// ===== Constants =====

export const MAX_NAMA_LEN = 200;

// ===== Functions =====

/** Best effort: a file that is already gone must not strand its row. */
export async function hapusBlob(list: { url: string; jenis: Jenis }[], asal: string) {
    await hapusBerkas(
        list.filter((o) => o.jenis === "berkas").map((o) => o.url),
        `api/presentasi/${asal}`,
    );
}

/** The modules whose slides and schematics this caller may see: all four
 *  for an Asisten, the ones a Praktikan did a practicum of. */
export async function modulBoleh(session: SessionPayload): Promise<Set<number>> {
    return new Set(session.role === "asisten" ? [1, 2, 3, 4] : await modulDiikuti(session.nim));
}

/** Active rows per module, the file first, then `pilihan` with every active
 *  one (a file and a link at most, a link per class language for slides)
 *  for the viewer's switch. `bingkai`: show it in a frame, not as an image
 *  or a PDF. */
export function perModul(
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

/** An upload: the file's bytes in the request body (see _lib/shared/files.ts). */
export async function terimaBerkas(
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
 * stands for, so it is saved and framed like a design link.
 * Only Canva's own hosts are followed, at most four hops, 8 s each.
 */
export async function bukaTautanPendek(t: HasilTautan, boleh: readonly JenisTautan[]): Promise<HasilTautan> {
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
