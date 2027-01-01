/**
 * A picture for a question to R2 (prompt 09), the way upload.ts sends an
 * application PDF: ticket (POST media-ticket) then PUT the bytes. The ticket
 * answers `sama` when the same bytes are already stored. The key it returns
 * goes into the question's `images` list; the page shows the picture through
 * GET media, which only a bank editor or a seat that was dealt it may call.
 */
import { sha256Hex } from "../tp-r2";
import { putFile } from "../put-file";
import { isFail, recPost } from "./client";

export const GAMBAR_MAKS = 2 * 1024 * 1024;
export const GAMBAR_MIME = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"] as const;

type GambarGagal = "jenis" | "terlalu_besar" | "kosong" | "belum_diatur" | "jaringan" | "lain";
type GambarHasil = { ok: true; key: string; w: number; h: number } | { ok: false; kode: GambarGagal };

/** The quick local check; null when the file may go. */
function periksaGambar(file: Pick<File, "type" | "size">): GambarGagal | null {
    if (!(GAMBAR_MIME as readonly string[]).includes(file.type)) return "jenis";
    if (file.size < 8) return "kosong";
    if (file.size > GAMBAR_MAKS) return "terlalu_besar";
    return null;
}

async function ukuran(file: File): Promise<{ w: number; h: number }> {
    try {
        const bmp = await createImageBitmap(file);
        const out = { w: bmp.width, h: bmp.height };
        bmp.close();
        if (out.w > 0 && out.h > 0) return out;
    } catch {
        /* an SVG some browsers will not decode to a bitmap: read it as an image */
    }
    const url = URL.createObjectURL(file);
    try {
        const img = new Image();
        img.src = url;
        await img.decode();
        return { w: img.naturalWidth || 600, h: img.naturalHeight || 400 };
    } catch {
        return { w: 600, h: 400 };
    } finally {
        URL.revokeObjectURL(url);
    }
}

export async function kirimGambar(file: File): Promise<GambarHasil> {
    const salah = periksaGambar(file);
    if (salah) return { ok: false, kode: salah };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const sha256 = await sha256Hex(bytes);
    const tk = await recPost<{ ok: true; key: string; sama: boolean; url?: string }>("media-ticket", {
        mime: file.type,
        size: bytes.length,
        sha256,
    });
    if (isFail(tk)) {
        if (tk.kode === "offline") return { ok: false, kode: "jaringan" };
        if (tk.kode === "belum_diatur") return { ok: false, kode: "belum_diatur" };
        if (tk.kode === "terlalu_besar") return { ok: false, kode: "terlalu_besar" };
        return { ok: false, kode: "lain" };
    }
    if (!tk.sama) {
        const status = await putFile(tk.url!, bytes, file.type);
        if (status === 413) return { ok: false, kode: "terlalu_besar" };
        if (status === 0) return { ok: false, kode: "jaringan" };
        if (status < 200 || status >= 300) return { ok: false, kode: "lain" };
    }
    const { w, h } = await ukuran(file);
    return { ok: true, key: tk.key, w, h };
}
