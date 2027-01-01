/** Uploading, replacing and taking off a CaAs's PDFs, for the Panitia: the drawer and Tambah CaAs draw their own rows around it. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTahanPergi } from "../../../../lib/belum-simpan";
import type { Lang } from "../../../../lib/kelas";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import type { DocRules } from "../../../../lib/recruitment/doc-rules";
import type { DocKind, DocumentResponse } from "../../../../lib/recruitment/types";
import { kirimBerkas } from "../../../../lib/recruitment/upload";
import Confirm from "../../../v2/Confirm";
import { CP } from "../../candidate/candidateStrings";
import { LACI } from "./laciStrings";

export interface Unggah {
    /** The one on its way, and how far. */
    kirim: { kind: DocKind; persen: number } | null;
    galat: { kind: DocKind; msg: string } | null;
    /** Opens the file picker for this document. */
    pilih(kind: DocKind): void;
    hapus(kind: DocKind): void;
    nama(kind: DocKind): string;
    /** The hidden picker and the question; render it once. */
    alat: ReactNode;
}

export function useUnggah({
    lang,
    id,
    rules,
    terkunci,
    onUbah,
}: {
    lang: Lang;
    id: number;
    rules: DocRules;
    terkunci?: boolean;
    onUbah(): void;
}): Unggah {
    const t = LACI[lang].unggah;
    const [kirim, setKirim] = useState<Unggah["kirim"]>(null);
    const [galat, setGalat] = useState<Unggah["galat"]>(null);
    const [tanya, setTanya] = useState<DocKind | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const input = useRef<HTMLInputElement>(null);
    const untuk = useRef<DocKind | null>(null);
    useTahanPergi(kirim !== null);
    useEffect(() => setGalat(null), [id]);
    /** The short name Atur Berkas keeps. */
    const nama = (k: DocKind) =>
        rules.docs.find((x) => x.kind === k)?.label[lang] || rules.label(k, lang, CP[lang].docs.kind[k] ?? k);

    async function unggah(kind: DocKind, f: File) {
        const mb = rules.maxBytes(kind) / 1048576;
        setGalat(null);
        setKirim({ kind, persen: 0 });
        const r = await kirimBerkas(
            kind,
            f,
            (persen) => setKirim({ kind, persen }),
            undefined,
            id,
            rules.maxBytes(kind),
        );
        const s =
            r.ok && !r.sama
                ? await recPost<DocumentResponse>("candidate-document", { id, kind, tiket: r.tiket })
                : null;
        setKirim(null);
        const kode = !r.ok ? r.kode : s && isFail(s) ? s.kode : null;
        if (kode)
            return setGalat({
                kind,
                msg: `${f.name}: ${kode === "bukan_pdf" ? t.bukanPdf(mb) : kode === "terlalu_besar" ? t.besar(mb) : kode === "kosong" ? t.kosong : kode === "penyimpanan_mati" ? t.mati : kode === "jaringan" || kode === "offline" ? t.putus : t.gagal}`,
            });
        window.Toast?.show(r.ok && r.sama ? t.sama : t.tersimpan(nama(kind)), "ok");
        onUbah();
    }
    async function hapus(kind: DocKind) {
        setSibuk(true);
        const r = await recPost<{ ok: true }>("candidate-document-delete", { id, kind });
        setSibuk(false);
        setTanya(null);
        window.Toast?.show(isFail(r) ? t.hapusGagal : t.dihapus(nama(kind)), isFail(r) ? "danger" : "ok");
        onUbah();
    }
    return {
        kirim,
        galat,
        nama,
        pilih: (kind) => {
            untuk.current = kind;
            input.current?.click();
        },
        hapus: setTanya,
        alat: (
            <>
                <input
                    ref={input}
                    type="file"
                    accept="application/pdf,.pdf"
                    hidden
                    onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (f && untuk.current) void unggah(untuk.current, f);
                    }}
                />
                {tanya && (
                    <Confirm
                        lang={lang}
                        danger
                        title={t.hapusJudul(nama(tanya))}
                        body={
                            terkunci || !rules.required.includes(tanya) ? t.hapusIsi : `${t.hapusIsi} ${t.hapusKembali}`
                        }
                        no={LACI[lang].batal}
                        yes={t.hapus}
                        busy={sibuk}
                        onNo={() => setTanya(null)}
                        onYes={() => void hapus(tanya)}
                    />
                )}
            </>
        ),
    };
}
