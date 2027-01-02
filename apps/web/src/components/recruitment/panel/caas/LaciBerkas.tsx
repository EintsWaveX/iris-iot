/** The drawer's Berkas: the open PDF on the left; on the right every document with Sesuai or Perbaiki, each mark saved as it is made. */
import { useEffect, useRef, useState } from "react";
import { CheckIcon, FileTextIcon, TrashIcon, UploadSimpleIcon, WarningIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import type { DocRules } from "../../../../lib/recruitment/doc-rules";
import type { BerkasFile, CandidateDetailResponse, DocKind, DocVerdict } from "../../../../lib/recruitment/types";
import PdfViewer from "../../../ui/PdfViewer";
import Badge from "../../../ui/Badge";
import Field from "../../../ui/Field";
import StateView from "../../../ui/StateView";
import { saat } from "../../waktu";
import { LACI } from "./laciStrings";
import type { Unggah } from "./UnggahBerkas";
import type { Simpan } from "./useSimpan";

export default function LaciBerkas({
    lang,
    d,
    rules,
    vonis,
    tandai,
    unggah,
    canAdd,
    skor,
}: {
    lang: Lang;
    d: CandidateDetailResponse;
    rules: DocRules;
    vonis(f: BerkasFile): DocVerdict | null;
    /** Without it the marks are only shown. */ tandai?: (f: BerkasFile, v: DocVerdict | null) => void;
    unggah: Unggah;
    canAdd: boolean;
    skor: Simpan;
}) {
    const t = LACI[lang].berkas,
        c = d.candidate,
        files = d.documents ?? [];
    const punya = (k: DocKind) => files.find((x) => x.kind === k);
    // An optional document only when it was sent, or when someone here can send it.
    const daftar = [...rules.required, ...rules.optional.filter((k) => canAdd || punya(k))];
    const [dibuka, setDibuka] = useState<DocKind | null>(null);
    const [lama, setLama] = useState(false);
    const layar = useRef<HTMLDivElement>(null);
    useEffect(() => setLama(false), [dibuka, c.id]);
    const kind = dibuka && daftar.includes(dibuka) ? dibuka : daftar[0];
    const f = kind && punya(kind),
        v1 = lama && !!f?.hasPrev;
    const baru = files.filter((x) => x.hasPrev && x.prevUploadedAt);
    const { kirim, galat } = unggah;

    return (
        <div className="grid gap-6 items-start desktop:grid-cols-[minmax(0,1fr)_23rem]">
            <div className="pan-periksa__pdf" ref={layar}>
                {kind && (
                    <div className="pan-periksa__bar">
                        <div>
                            <h3>{unggah.nama(kind)}</h3>
                            <p className="small" role={kirim?.kind === kind ? "status" : undefined}>
                                {kirim?.kind === kind
                                    ? t.mengunggah(kirim.persen)
                                    : f
                                      ? t.diunggah(saat(v1 ? f.prevUploadedAt! : f.uploadedAt, lang))
                                      : t.belum}
                            </p>
                        </div>
                        <span className="acts">
                            {f?.hasPrev && (
                                <span className="seg" role="group" aria-label={t.versi}>
                                    {[true, false].map((x) => (
                                        <button
                                            key={String(x)}
                                            type="button"
                                            aria-pressed={lama === x}
                                            onClick={() => setLama(x)}
                                        >
                                            {x ? "V1" : "V2"}
                                        </button>
                                    ))}
                                </span>
                            )}
                            {canAdd && (
                                <button
                                    type="button"
                                    className={`btn btn--small${f ? "" : " btn--primary"}`}
                                    disabled={kirim !== null}
                                    onClick={() => unggah.pilih(kind)}
                                >
                                    <UploadSimpleIcon aria-hidden="true" />
                                    {f ? t.ganti : t.upload}
                                </button>
                            )}
                            {canAdd && f && (
                                <button
                                    type="button"
                                    className="icon-btn icon-btn--sm"
                                    aria-label={t.hapus(unggah.nama(kind))}
                                    disabled={kirim !== null}
                                    onClick={() => unggah.hapus(kind)}
                                >
                                    <TrashIcon aria-hidden="true" />
                                </button>
                            )}
                        </span>
                    </div>
                )}
                {galat && (
                    <p className="fld__error" role="alert">
                        {galat.msg}
                    </p>
                )}
                {f ? (
                    // A replaced file keeps its id: the time it came in tells them apart.
                    <PdfViewer
                        key={`${f.id}-${f.uploadedAt}-${v1}`}
                        url={`/api/recruitment/berkas?id=${f.id}${v1 ? "&v=1" : ""}`}
                        name={`${kind}_${c.nim}.pdf`}
                        title={unggah.nama(kind!)}
                        lang={lang}
                        shape="page"
                    />
                ) : (
                    <StateView kind="empty" title={t.kosong} body={canAdd ? t.kosongUpload : t.kosongIsi} />
                )}
            </div>
            <div className="grid gap-4 content-start desktop:sticky desktop:top-0">
                {c.namaRoster !== null && !samaNama(c.namaRoster, c.nama) && (
                    <p className="pan-catat">
                        <WarningIcon aria-hidden="true" />
                        <span>{t.beda(c.namaRoster)}</span>
                    </p>
                )}
                {c.status === "revision" && c.reviewNote && (
                    <div className="pan-catat">
                        <WarningIcon aria-hidden="true" />
                        <span>
                            <b>{t.diminta}</b> {c.reviewNote}
                        </span>
                    </div>
                )}
                {c.status === "applied" && baru.length > 0 && (
                    <p className="pan-catat" data-nada="baru">
                        <UploadSimpleIcon aria-hidden="true" />
                        <span>
                            <b>{t.masuk}</b> {t.masukIsi(baru.map((x) => unggah.nama(x.kind)).join(", "))}
                        </span>
                    </p>
                )}
                <ul className="pan-cek">
                    {daftar.map((k) => {
                        const x = punya(k),
                            v = x ? vonis(x) : null;
                        return (
                            <li key={k} data-buka={k === kind ? "" : undefined}>
                                <button
                                    type="button"
                                    className="pan-cek__n"
                                    aria-current={k === kind ? "true" : undefined}
                                    onClick={() => {
                                        setDibuka(k);
                                        // On a phone the file stands under the list.
                                        if (
                                            layar.current &&
                                            layar.current.getBoundingClientRect().top > window.innerHeight * 0.6
                                        )
                                            layar.current.scrollIntoView({ block: "start" });
                                    }}
                                >
                                    <FileTextIcon aria-hidden="true" />
                                    <span>
                                        {unggah.nama(k)}
                                        {rules.optional.includes(k) && <small> {t.opsional}</small>}
                                    </span>
                                </button>
                                {!x ? (
                                    <Badge tone="muted">{t.belum}</Badge>
                                ) : tandai ? (
                                    <span className="seg pan-vonis" role="group" aria-label={unggah.nama(k)}>
                                        <button
                                            type="button"
                                            data-v="ok"
                                            aria-pressed={v === "ok"}
                                            onClick={() => tandai(x, v === "ok" ? null : "ok")}
                                        >
                                            {t.sesuai}
                                        </button>
                                        <button
                                            type="button"
                                            data-v="fix"
                                            aria-pressed={v === "fix"}
                                            onClick={() => tandai(x, v === "fix" ? null : "fix")}
                                        >
                                            {t.perbaiki}
                                        </button>
                                    </span>
                                ) : v ? (
                                    <Badge tone={v === "ok" ? "ok" : "warn"}>
                                        {v === "ok" && <CheckIcon aria-hidden="true" />}
                                        {v === "ok" ? t.sesuai : t.perbaiki}
                                    </Badge>
                                ) : null}
                            </li>
                        );
                    })}
                </ul>
                {tandai && (
                    <details className="pan-lipat" open={skor.salah || undefined}>
                        <summary>
                            {t.nilai} <span className="small">{skor.teks || t.nilaiKosong}</span>
                        </summary>
                        <Field label={t.nilai} hint={t.nilaiBantu} error={skor.salah ? t.nilaiSalah : undefined}>
                            <input
                                inputMode="numeric"
                                maxLength={3}
                                value={skor.teks}
                                onChange={(e) => skor.set(e.target.value)}
                                onBlur={() => void skor.simpan()}
                            />
                        </Field>
                    </details>
                )}
            </div>
        </div>
    );
}

const samaNama = (a: string, b: string) => {
    const rapi = (x: string) => x.toLocaleLowerCase().replace(/\s+/g, " ").trim();
    return rapi(a) === rapi(b);
};
