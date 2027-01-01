/** Berkasku (mockup 13): the CaAs's own files, what Admin said about each, and a way to replace one while that is allowed (the server's gate, or a revision). */
import { useRef, useState } from "react";
import { FileTextIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { useTahanPergi } from "../../../lib/belum-simpan";
import type { Lang } from "../../../lib/kelas";
import { isFail, recPost } from "../../../lib/recruitment/client";
import type { DocRules } from "../../../lib/recruitment/doc-rules";
import { tanggalWib } from "../../../lib/recruitment/gates";
import type { DocKind, DocumentResponse, MeResponse } from "../../../lib/recruitment/types";
import { kirimBerkas } from "../../../lib/recruitment/upload";
import Badge from "../../v2/Badge";
import { CP, DF } from "../candidate/candidateStrings";
import { tgl } from "../waktu";
import { CAAS } from "./caasStrings";

/** What an upload can be refused with, and the line that says it. */
const GALAT = {
    bukan_pdf: "notPdfHint",
    terlalu_besar: "tooBigHint",
    jaringan: "offline",
    offline: "offline",
    jendela_tutup: "closed",
    status_salah: "status",
    penyimpanan_mati: "storage",
    kosong: "empty",
} as const;

export default function Berkasku({
    lang,
    rec,
    rules,
    tutup,
    onBerubah,
}: {
    lang: Lang;
    rec: MeResponse;
    rules: DocRules;
    tutup: string | null;
    onBerubah(): void;
}) {
    const t = CAAS[lang].berkas;
    const d = DF[lang].slot;
    const [kirim, setKirim] = useState<{ kind: DocKind; persen: number } | null>(null);
    const [galat, setGalat] = useState<{ kind: DocKind; msg: string } | null>(null);
    const input = useRef<HTMLInputElement>(null);
    const untuk = useRef<DocKind | null>(null);
    useTahanPergi(kirim !== null);

    const revisi = rec.candidate?.status === "revision";
    const punya = (k: DocKind) => rec.documents.find((x) => x.kind === k);
    const daftar = [...rules.required, ...rules.optional.filter(punya)];
    const adaTanda = rec.documents.some((x) => x.verdict === "fix");
    const sesuai = daftar.filter((k) => punya(k)?.verdict === "ok").length;

    async function ganti(kind: DocKind, f: File) {
        setGalat(null);
        setKirim({ kind, persen: 0 });
        const r = await kirimBerkas(
            kind,
            f,
            (persen) => setKirim({ kind, persen }),
            undefined,
            undefined,
            rules.maxBytes(kind),
        );
        const s = r.ok && !r.sama ? await recPost<DocumentResponse>("document", { kind, tiket: r.tiket }) : null;
        setKirim(null);
        onBerubah();
        const kode = !r.ok ? r.kode : s && isFail(s) ? s.kode : null;
        if (kode)
            return setGalat({
                kind,
                msg: `${f.name}: ${d[GALAT[kode as keyof typeof GALAT] ?? "other"]}`,
            });
        window.Toast?.show(t.diganti, "ok");
    }
    return (
        <section className="card" aria-labelledby="bk-h">
            <div className="card__head">
                <div>
                    <h2 id="bk-h">{CAAS[lang].tab.berkas}</h2>
                    <p className="small">
                        {rec.daftarOpen && tutup ? t.buka(tgl(tutup, lang)) : revisi ? t.revisi : t.kunci}
                    </p>
                </div>
                {sesuai > 0 && (
                    <Badge tone={sesuai === daftar.length ? "ok" : "muted"}>{t.sesuai(sesuai, daftar.length)}</Badge>
                )}
            </div>
            {revisi && (
                <p className="rk-catat" data-nada="warn">
                    <b>{t.catatan}</b> <span>{rec.candidate?.reviewNote ?? CAAS[lang].kini.revisiIsi}</span>
                </p>
            )}
            <input
                ref={input}
                type="file"
                accept="application/pdf,.pdf"
                hidden
                onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (f && untuk.current) void ganti(untuk.current, f);
                }}
            />
            <ul className="rk-baris">
                {daftar.map((k) => {
                    const x = punya(k);
                    const nama = rules.label(k, lang, CP[lang].docs.kind[k]);
                    const mb = rules.maxBytes(k) / 1024 / 1024;
                    // In a revision only what Admin did not call right: a file already checked is not theirs to swap.
                    const boleh = rec.daftarOpen || (revisi && (x?.verdict !== "ok" || !adaTanda));
                    return (
                        <li key={k}>
                            <span className="rk-baris__k" aria-hidden="true">
                                <FileTextIcon />
                            </span>
                            <div className="grid gap-0.5 min-w-0">
                                <b>{nama}</b>
                                <span className="small" role={kirim?.kind === k ? "status" : undefined}>
                                    {kirim?.kind === k
                                        ? t.kirim(kirim.persen)
                                        : [
                                              x
                                                  ? t.diunggah(tgl(tanggalWib(new Date(x.uploadedAt)).tanggal, lang))
                                                  : t.belum,
                                              boleh && t.maks(mb),
                                          ]
                                              .filter(Boolean)
                                              .join(" · ")}
                                </span>
                                {galat?.kind === k && (
                                    <span className="fld__error" role="alert">
                                        {galat.msg}
                                    </span>
                                )}
                            </div>
                            <span className="rk-baris__a">
                                {x && (x.verdict || revisi) && (
                                    <Badge tone={x.verdict === "ok" ? "ok" : x.verdict === "fix" ? "warn" : "muted"}>
                                        {x.verdict === "ok" ? t.ok : x.verdict === "fix" ? t.fix : t.cek}
                                    </Badge>
                                )}
                                {x && (
                                    <a
                                        className="btn btn--ghost btn--small"
                                        href={`/api/recruitment/berkas?id=${x.id}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        aria-label={`${t.lihat} ${nama}`}
                                    >
                                        {t.lihat}
                                    </a>
                                )}
                                {boleh && (
                                    <button
                                        type="button"
                                        className="btn btn--small"
                                        disabled={kirim !== null}
                                        aria-label={`${x ? t.ganti : t.pilih}: ${nama}`}
                                        onClick={() => {
                                            untuk.current = k;
                                            input.current?.click();
                                        }}
                                    >
                                        <UploadSimpleIcon aria-hidden="true" />
                                        {x ? t.ganti : t.pilih}
                                    </button>
                                )}
                            </span>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
