/** The pictures of a question: uploaded once, placed in the statement as ![alt](img:id). */
import { useState } from "react";
import type { Lang } from "../../../../../lib/kelas";
import { freshId, imageUse, type Draft } from "../../../../../lib/recruitment/bank-draft";
import { GAMBAR_MAKS, GAMBAR_MIME, kirimGambar } from "../../../../../lib/recruitment/bank-upload";
import type { Image } from "../../../../../lib/recruitment/exam-types";
import { FileDrop } from "../../../../ui/Controls";
import { BK } from "../../tes/bank/bankStrings";
import { Hapus } from "./bagian";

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
