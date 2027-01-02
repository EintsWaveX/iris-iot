/** The editor's writes: POST /api/profil/<aksi>, with a word on how it went. */
import { postJson } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { E } from "./editorStrings";

/** A write's answer: { ok } or { ok: false, kode }. */
export interface Hasil {
    ok: boolean;
    kode?: string;
    id?: number;
}

/** `pesan`: what to say when it is in. A code in `diam` is for the caller to explain. */
export async function tulis(
    lang: Lang,
    aksi: string,
    body: Record<string, unknown>,
    pesan: string = E[lang].tersimpan,
    diam?: string,
): Promise<Hasil> {
    const r = await postJson<Hasil>(`/api/profil/${aksi}`, body).catch((): Hasil => ({
        ok: false,
        kode: "jaringan",
    }));
    if (r.ok) window.Toast?.show(pesan, "ok");
    else if (r.kode !== diam) window.Toast?.show(E[lang].gagal, "danger");
    return r;
}
