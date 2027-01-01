/** Publishing a draft, with what still blocks it, and the versions there have been. */
import { useState } from "react";
import type { Lang } from "../../../../lib/kelas";
import type { KodeBerkas } from "../../../../lib/kode-jurnal";
import Badge from "../../../ui/Badge";
import Dialog from "../../../ui/Dialog";
import Field from "../../../ui/Field";
import { kapan } from "../kapan";
import { K } from "../kodeStrings";
import { PS } from "../persiapanStrings";
import type { EditData, MasalahBerkas, Ringkas } from "./useKode";

export function TerbitDialog({
    lang,
    nama,
    masalah,
    kerja,
    sibuk,
    onLompat,
    onTerbit,
    onClose,
}: {
    lang: Lang;
    nama: string;
    masalah: MasalahBerkas[];
    kerja: KodeBerkas[];
    sibuk: boolean;
    onLompat: (m: MasalahBerkas) => void;
    onTerbit: (catatan: string) => void;
    onClose: () => void;
}) {
    const t = K[lang];
    const [catatan, setCatatan] = useState("");
    const berat = masalah.filter((m) => m.berat);
    const ringan = masalah.filter((m) => !m.berat);
    const baris = (m: MasalahBerkas) => {
        const b = kerja.find((x) => x.slug === m.berkas);
        const c = b?.celah.find((x) => x.id === m.celah);
        const di = [b?.path ?? m.berkas, m.bahasa?.toUpperCase(), c && `(${c.nomor})`].filter(Boolean).join(" ");
        return (
            <li key={`${m.kode}-${m.berkas}-${m.celah ?? ""}-${m.bahasa ?? ""}`}>
                {c ? (
                    <button type="button" className="linkbtn mono" onClick={() => onLompat(m)}>
                        {di}
                    </button>
                ) : (
                    <span className="mono">{di}</span>
                )}{" "}
                {t.masalah[m.kode]}
            </li>
        );
    };
    return (
        <Dialog
            open
            onClose={onClose}
            title={t.terbitTitle(nama)}
            sub={t.terbitBody}
            size={masalah.length ? "wide" : "default"}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onClose}>
                        {PS[lang].cancel}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={berat.length > 0 || sibuk}
                        aria-busy={sibuk || undefined}
                        onClick={() => onTerbit(catatan)}
                    >
                        {t.terbitkan}
                    </button>
                </>
            }
        >
            {berat.length > 0 && (
                <div className="gbanner gbanner--warn">
                    <div>
                        <b>{t.masalahJudul}</b>
                        <ul className="masalah">{berat.map(baris)}</ul>
                    </div>
                </div>
            )}
            {ringan.length > 0 && (
                <div>
                    <b>{t.peringatan}</b>
                    <ul className="masalah small">{ringan.map(baris)}</ul>
                </div>
            )}
            <Field label={t.catatan}>
                <input
                    maxLength={200}
                    placeholder={t.catatanPh}
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                />
            </Field>
        </Dialog>
    );
}

export function RiwayatDialog({
    lang,
    data,
    dirty,
    sibuk,
    onPulihkan,
    onClose,
}: {
    lang: Lang;
    data: EditData;
    dirty: boolean;
    sibuk: boolean;
    onPulihkan: (v: Ringkas | null) => void;
    onClose: () => void;
}) {
    const t = K[lang];
    const tombol = (v: Ringkas | null) => (
        <button
            type="button"
            className="btn btn--small"
            disabled={dirty || sibuk}
            aria-label={`${t.pulihkan}: ${v ? t.versi(v.nomor) : t.bawaan}`}
            onClick={() => onPulihkan(v)}
        >
            {t.pulihkan}
        </button>
    );
    return (
        <Dialog
            open
            onClose={onClose}
            title={t.riwayatTitle}
            sub={dirty ? t.simpanDulu : data.draf ? t.gantiDraf : undefined}
            size="wide"
            lang={lang}
        >
            <ul className="versi">
                <li>
                    <span>
                        <b>{t.bawaan}</b>
                        <span className="small">{t.bawaanHint}</span>
                    </span>
                    {tombol(null)}
                </li>
                {data.riwayat.map((v) => (
                    <li key={v.id}>
                        <span>
                            <span className="flex items-center gap-2">
                                <b>{t.versi(v.nomor)}</b>
                                {v.status === "terbit" && <Badge tone="ok">{t.aktif}</Badge>}
                            </span>
                            {v.terbitPada && (
                                <span className="small">
                                    {t.olehPada(v.terbitOleh ?? "", kapan(v.terbitPada, lang))}
                                </span>
                            )}
                            {v.catatan && <span>{v.catatan}</span>}
                        </span>
                        {tombol(v)}
                    </li>
                ))}
            </ul>
        </Dialog>
    );
}
