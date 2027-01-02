/** The drawer's Rincian: who the CaAs is, what the Panitia wrote about them, how they sign in, and, folded away, what is hard to take back. */
import { useState } from "react";
import { WarningIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import type { CandidateDetailResponse, RecRights } from "../../../../lib/recruitment/types";
import Confirm from "../../../ui/Confirm";
import Field from "../../../ui/Field";
import { PN } from "../panelStrings";
import Bentrok from "./Bentrok";
import FormCaas from "./FormCaas";
import KembaliTahap from "./KembaliTahap";
import KodeCaas from "./KodeCaas";
import { LACI } from "./laciStrings";
import type { Simpan } from "./useSimpan";
import Switch from "../../../ui/Switch";

export default function LaciRincian({
    lang,
    d,
    rights,
    canAdd,
    ipk,
    catatan,
    onUbah,
    onHilang,
}: {
    lang: Lang;
    d: CandidateDetailResponse;
    rights: RecRights;
    canAdd: boolean;
    ipk: Simpan;
    catatan: Simpan;
    onUbah(): void;
    /** The CaAs was deleted. */ onHilang(): void;
}) {
    const t = LACI[lang].rincian,
        c = d.candidate,
        b = d.biodata;
    const [buka, setBuka] = useState<"ubah" | "hapus" | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const ya = (v: boolean | null | undefined) => (v === true ? t.ya : v === false ? t.tidak : null);
    const baris: [string, string | null | undefined][] = [
        [t.prodi, b?.prodi && (PN[lang].tambah.prodiNama[b.prodi] ?? b.prodi.toUpperCase())],
        [t.wa, b?.phone],
        [t.line, b?.lineId],
        [t.mkIot, ya(b?.mkIot)],
        [t.praktikumIot, ya(b?.praktikumIot)],
        [t.alamat, b?.address],
        [t.motivasi, b?.motivation],
    ];

    async function potensi(potensiCut: boolean) {
        setSibuk(true);
        const r = await recPost<{ ok: true }>("candidate-meta", { id: c.id, potensiCut });
        setSibuk(false);
        if (isFail(r)) window.Toast?.show(LACI[lang].gagal, "danger");
        onUbah();
    }
    async function hapus() {
        setSibuk(true);
        const r = await recPost<{ ok: true }>("candidate-delete", { id: c.id });
        setSibuk(false);
        if (isFail(r)) {
            setBuka(null);
            return void window.Toast?.show(
                r.kode === "sudah_ada_hasil" || r.kode === "sudah_jadi_asisten"
                    ? t.hapusDitolak
                    : r.kode === "pimpin_kelompok"
                      ? t.hapusPemimpin
                      : t.hapusGagal,
                "danger",
            );
        }
        window.Toast?.show(t.dihapus(c.nama), "ok");
        onHilang();
    }

    return (
        <div className="pan-rinci">
            {c.status === "revision" && c.reviewNote && (
                <div className="pan-catat">
                    <WarningIcon aria-hidden="true" />
                    <span>
                        <b>{LACI[lang].berkas.diminta}</b> {c.reviewNote}
                    </span>
                </div>
            )}
            <section className="card">
                <div className="card__head">
                    <h3>{t.biodata}</h3>
                    {canAdd && (
                        <button type="button" className="btn btn--small" onClick={() => setBuka("ubah")}>
                            {t.ubah}
                        </button>
                    )}
                </div>
                {b ? (
                    <dl className="pan-dl">
                        {baris.map(
                            ([k, v]) =>
                                v && (
                                    <div key={k}>
                                        <dt>{k}</dt>
                                        <dd>{v}</dd>
                                    </div>
                                ),
                        )}
                    </dl>
                ) : (
                    <p className="small">{rights.documents ? t.tanpaBiodata : t.tanpaHak}</p>
                )}
            </section>
            <section className="card">
                <h3>{t.panitia}</h3>
                <div className="grid grid-cols-2 gap-3 items-start">
                    <Field label={t.ipk} error={ipk.salah ? t.ipkSalah : undefined}>
                        <input
                            inputMode="decimal"
                            maxLength={4}
                            placeholder={t.ipkContoh}
                            value={ipk.teks}
                            onChange={(e) => ipk.set(e.target.value)}
                            onBlur={() => void ipk.simpan()}
                        />
                    </Field>
                    <div className="pan-grup">
                        <span className="lbl">{t.potensi}</span>
                        <Switch checked={c.potensiCut} disabled={sibuk} onChange={(on) => void potensi(on)}>
                            <span>
                                {t.tandai}
                                <span className="small">{t.potensiBantu}</span>
                            </span>
                        </Switch>
                    </div>
                </div>
                <Field label={t.catatan} hint={t.catatanBantu}>
                    <textarea
                        rows={5}
                        maxLength={2000}
                        value={catatan.teks}
                        onChange={(e) => catatan.set(e.target.value)}
                        onBlur={() => void catatan.simpan()}
                    />
                </Field>
                <Bentrok lang={lang} s={catatan} />
            </section>
            {rights.approve && (
                <section className="card">
                    <KodeCaas lang={lang} nim={c.nim} kode={c.kode} onGanti={onUbah} />
                </section>
            )}
            {(rights.cuttingLock || canAdd) && (
                <details className="pan-lipat pan-bahaya">
                    <summary>{t.lain}</summary>
                    {rights.cuttingLock && (
                        <KembaliTahap
                            lang={lang}
                            id={c.id}
                            nim={c.nim}
                            nama={c.nama}
                            status={c.status}
                            onChanged={onUbah}
                        />
                    )}
                    {canAdd && (
                        <div className="ed__row">
                            <span className="small">{t.hapusBantu}</span>
                            <button type="button" className="btn btn--text-danger" onClick={() => setBuka("hapus")}>
                                {t.hapus}
                            </button>
                        </div>
                    )}
                </details>
            )}
            {buka === "ubah" && (
                <FormCaas
                    lang={lang}
                    edit={{ id: c.id, nim: c.nim, nama: c.nama, biodata: b }}
                    onClose={() => setBuka(null)}
                    onSaved={onUbah}
                />
            )}
            {buka === "hapus" && (
                <Confirm
                    lang={lang}
                    danger
                    title={t.hapusJudul(c.nama)}
                    body={t.hapusIsi}
                    no={LACI[lang].batal}
                    yes={t.hapus}
                    busy={sibuk}
                    onNo={() => setBuka(null)}
                    onYes={() => void hapus()}
                />
            )}
        </div>
    );
}
