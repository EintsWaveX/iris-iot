/** The pictures of a question: uploaded once, placed in the statement as ![alt](img:id). */
import { useState } from "react";
import type { Lang } from "../../../../../lib/language";
import { freshId, imageUse, type Draft } from "../../../../../lib/recruitment/exam/bank-draft";
import type { Image } from "../../../../../lib/recruitment/exam/types";
import FileDrop from "../../../../ui/FileDrop";
import { BK } from "../../tes/bank/bankStrings";
import { Hapus } from "./bagian";
import { sha256Hex } from "../../../../../lib/tp/r2";
import { putFile } from "../../../../../lib/put-file";
import { isFail, recPost } from "../../../../../lib/recruitment/client";

/**
 * A picture for a question to R2 (prompt 09), the way upload.ts sends an
 * application PDF: ticket (POST media-ticket) then PUT the bytes. The ticket
 * answers `sama` when the same bytes are already stored. The key it returns
 * goes into the question's `images` list; the page shows the picture through
 * GET media, which only a bank editor or a seat that was dealt it may call.
 */
const GAMBAR_MAKS = 2 * 1024 * 1024;
const GAMBAR_MIME = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"] as const;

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

async function kirimGambar(file: File): Promise<GambarHasil> {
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

export default function Gambar({
    d,
    ubah,
    lang,
}: {
    d: Draft;
    /** Changes the newest draft: an upload ends after more was typed */ ubah(f: (d: Draft) => Draft): void;
    lang: Lang;
}) {
    const t = BK[lang],
        daftar = d.body.images ?? [],
        pakai = imageUse(d.body.prompt, daftar);
    const [sibuk, setSibuk] = useState(false);
    const jadi = (f: (xs: Image[]) => Image[]) =>
        ubah((x) => {
            const images = f(x.body.images ?? []);
            return { ...x, body: { ...x.body, images: images.length ? images : undefined } } as Draft;
        });
    async function kirim(f: File) {
        setSibuk(true);
        const r = await kirimGambar(f);
        setSibuk(false);
        if (!r.ok)
            return window.Toast?.show(
                { belum_diatur: t.imageNotReady, terlalu_besar: t.imageBig, jenis: t.imageType }[r.kode as string] ??
                    t.imageFail,
                "danger",
            );
        jadi((xs) => [
            ...xs,
            {
                id: freshId(xs.map((x) => x.id)),
                key: r.key,
                alt: f.name.replace(/\.[^.]+$/, "").slice(0, 80),
                w: r.w,
                h: r.h,
            },
        ]);
    }
    return (
        <div className="grid gap-3 mt-2">
            <h4>{t.images}</h4>
            {pakai.missing.map((id) => (
                <p className="m-0 text-warn font-medium" key={id}>
                    {t.imageMissing(id)}
                </p>
            ))}
            {daftar.map((g) => (
                <div className="pan-tulis__satu" key={g.id}>
                    <img src={`/api/recruitment/media?key=${encodeURIComponent(g.key)}`} alt="" loading="lazy" />
                    <span className="fld">
                        <input
                            aria-label={t.imageAlt}
                            placeholder={t.imageAlt}
                            value={g.alt}
                            maxLength={200}
                            onChange={(e) =>
                                jadi((xs) => xs.map((x) => (x.id === g.id ? { ...x, alt: e.target.value } : x)))
                            }
                        />
                    </span>
                    {pakai.unused.includes(g.id) && (
                        <button
                            type="button"
                            className="btn btn--small"
                            onClick={() =>
                                ubah(
                                    (x) =>
                                        ({
                                            ...x,
                                            body: {
                                                ...x.body,
                                                prompt: `${x.body.prompt.trimEnd()}\n\n![${g.alt}](img:${g.id})`,
                                            },
                                        }) as Draft,
                                )
                            }
                        >
                            {t.imageInsert}
                        </button>
                    )}
                    <Hapus
                        label={`${t.imageRemove}: ${g.alt}`}
                        onHapus={() => jadi((xs) => xs.filter((x) => x.id !== g.id))}
                    />
                </div>
            ))}
            <FileDrop
                compact
                accept={[...GAMBAR_MIME]}
                maxBytes={GAMBAR_MAKS}
                kinds={t.imageKinds}
                busy={sibuk}
                lang={lang}
                onFile={(f) => void kirim(f)}
                dropLabel={t.imageAdd}
            />
        </div>
    );
}
