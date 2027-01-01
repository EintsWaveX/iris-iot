/**
 * One application PDF to R2 (prompt 03), the way lib/tp-unggah.ts sends a TP:
 * ticket (POST ticket) → PUT the bytes with progress → hand the ticket to
 * apply (a new candidate) or document (a re-upload). This file does the first
 * two; the caller keeps the returned ticket. With `untuk` (a candidate id)
 * it is the Panitia uploading for that candidate (Tambah CaAs, 2026-10-25):
 * the ticket comes from candidate-ticket and goes to candidate-document.
 *
 * The browser checks what it can before sending (PDF magic bytes, 5 MB), so
 * a wrong file says so inside its own slot without a round trip; the server
 * and the relay check it all again.
 */
import { sha256Hex } from "../tp-r2";
import { putFile } from "../put-file";
import { recPost, isFail } from "./client";
import { DOC_MAX_BYTES, type DocKind, type TicketResponse } from "./types";

type UploadFail =
    | "bukan_pdf"
    | "terlalu_besar"
    | "kosong"
    | "jendela_tutup"
    | "status_salah"
    | "tiket_salah"
    | "penyimpanan_mati"
    | "jaringan"
    | "batal"
    | "lain";

type UploadResult =
    { ok: true; sama: true } | { ok: true; sama: false; tiket: string } | { ok: false; kode: UploadFail };

const PDF_AWAL = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

/** The quick local check; null when the file may go. */
async function periksaLokal(file: File, batas: number = DOC_MAX_BYTES): Promise<UploadFail | null> {
    if (file.size < 8) return "kosong";
    if (file.size > batas) return "terlalu_besar";
    const awal = new Uint8Array(await file.slice(0, PDF_AWAL.length).arrayBuffer());
    return PDF_AWAL.every((c, i) => awal[i] === c) ? null : "bukan_pdf";
}

export async function kirimBerkas(
    kind: DocKind,
    file: File,
    onPersen: (p: number) => void,
    signal?: AbortSignal,
    untuk?: number,
    batas?: number,
): Promise<UploadResult> {
    try {
        const salah = await periksaLokal(file, batas);
        if (salah) return { ok: false, kode: salah };
        const bytes = new Uint8Array(await file.arrayBuffer());
        const sha256 = await sha256Hex(bytes);
        const tk = await recPost<TicketResponse>(untuk === undefined ? "ticket" : "candidate-ticket", {
            kind,
            ukuran: bytes.length,
            sha256,
            ...(untuk === undefined ? {} : { id: untuk }),
        });
        if (isFail(tk)) {
            if (tk.kode === "offline") return { ok: false, kode: "jaringan" };
            const known: UploadFail[] = ["terlalu_besar", "jendela_tutup", "status_salah", "penyimpanan_mati"];
            return { ok: false, kode: known.find((k) => k === tk.kode) ?? "lain" };
        }
        if (tk.sama) return { ok: true, sama: true };
        const status = await putFile(tk.url, bytes, "application/pdf", { tries: 4, signal, onPercent: onPersen });
        if (status === 413) return { ok: false, kode: "terlalu_besar" };
        if (status === 415) return { ok: false, kode: "bukan_pdf" };
        if (status === 403) return { ok: false, kode: "tiket_salah" };
        if (status === 0) return { ok: false, kode: "jaringan" };
        if (status < 200 || status >= 300) return { ok: false, kode: "penyimpanan_mati" };
        onPersen(100);
        return { ok: true, sama: false, tiket: tk.tiket };
    } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return { ok: false, kode: "batal" };
        return { ok: false, kode: "jaringan" };
    }
}
