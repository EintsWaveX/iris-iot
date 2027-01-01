/** An accepted CaAs who opened the last envelope: their code, choosing it, and the way in once their account exists. */
import { CheckCircleIcon } from "@phosphor-icons/react";
import { useState } from "react";
import type { Lang } from "../../../lib/kelas";
import { href } from "../../../lib/app";
import { isFail, recPost } from "../../../lib/recruitment/client";
import { tanggalWib } from "../../../lib/recruitment/gates";
import type { PnAkhir } from "../../../lib/recruitment/terima-api";
import Dialog from "../../v2/Dialog";
import Field from "../../v2/Field";
import { tgl } from "../waktu";
import { CAAS } from "./caasStrings";

/** Takes a code; says what is wrong, or null when it is theirs. */
function useChoose(lang: Lang, onChanged: () => void) {
    const t = CAAS[lang].terima;
    const [busy, setBusy] = useState(false);
    async function choose(kode: string): Promise<string | null> {
        setBusy(true);
        const r = await recPost<{ ok: true }>("code-choose", { kode });
        setBusy(false);
        onChanged(); // Also after a refusal: somebody else may just have taken it.
        if (!isFail(r)) return (window.Toast?.show(t.terpilih(kode), "ok"), null);
        if (r.kode === "kode_bermasalah") return t.salah[r.masalah as keyof typeof t.salah];
        return r.kode === "usul_ditutup" ? t.ditutup : t.gagal;
    }
    return { busy, choose };
}

interface Props {
    lang: Lang;
    nama: string;
    akhir: PnAkhir;
    onBerubah(): void;
}

export default function Diterima({ lang, nama, akhir, onBerubah }: Props) {
    const t = CAAS[lang].terima,
        { busy, choose } = useChoose(lang, onBerubah),
        [typing, setTyping] = useState(false);
    const s = akhir.sampai && tanggalWib(new Date(akhir.sampai));
    const others = akhir.wanted.filter((w) => w.kode !== akhir.kode);
    const take = async (kode: string) => {
        const wrong = await choose(kode);
        if (wrong) window.Toast?.show(wrong, "danger");
    };
    return (
        <section className="card rk-kini rk-terima" aria-labelledby="kini-h" aria-live="polite">
            <span className="rk-kini__ik" aria-hidden="true">
                <CheckCircleIcon />
            </span>
            <div>
                <h2 id="kini-h">{t.judul(nama.split(" ")[0])}</h2>
                <p>{t.isi}</p>
                <p className="small">{akhir.aktif ? t.aktif : t.nanti}</p>
            </div>
            <dl className="rk-terima__kode">
                <dt>{t.kode}</dt>
                <dd>{akhir.kode}</dd>
            </dl>
            {s && others.length > 0 && (
                <div className="grid gap-3 pt-5 border-t border-hairline-faint tablet:col-span-full">
                    <h3>{t.minta}</h3>
                    <ul className="flex flex-wrap gap-3 m-0 p-0 list-none">
                        {others.map((w) => (
                            <li key={w.kode} className="grid gap-1 justify-items-start">
                                <button
                                    type="button"
                                    className="btn font-mono tracking-[0.12em]"
                                    disabled={busy || w.state === "taken"}
                                    onClick={() => void take(w.kode)}
                                >
                                    {w.kode}
                                </button>
                                <span className="small">{t.keadaan[w.state]}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            <div className="rk-terima__kaki">
                <p className="small">
                    {!s
                        ? t.guna
                        : (akhir.chosen ? t.dipilih : t.bisa)(akhir.kode, `${tgl(s.tanggal, lang)}, ${s.jam} WIB`)}
                </p>
                {s && (
                    <button type="button" className="btn" onClick={() => setTyping(true)}>
                        {t.lain}
                    </button>
                )}
                {s && !akhir.chosen && (
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={busy}
                        onClick={() => void take(akhir.kode)}
                    >
                        {t.pakai(akhir.kode)}
                    </button>
                )}
                {akhir.aktif && (
                    <a className="btn btn--primary" href={href(lang, "/login?ulang=1")}>
                        {t.masuk}
                    </a>
                )}
            </div>
            {typing && <OtherCode lang={lang} busy={busy} choose={choose} onClose={() => setTyping(false)} />}
        </section>
    );
}

function OtherCode(props: {
    lang: Lang;
    busy: boolean;
    choose(kode: string): Promise<string | null>;
    onClose(): void;
}) {
    const { lang, busy, onClose } = props,
        t = CAAS[lang].terima;
    const [kode, setKode] = useState(""),
        [galat, setGalat] = useState("");
    async function kirim() {
        const wrong = await props.choose(kode);
        if (wrong) setGalat(wrong);
        else onClose();
    }
    return (
        <Dialog
            open
            onClose={onClose}
            title={t.lain}
            sub={t.sub}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onClose}>
                        {t.batal}
                    </button>
                    <button
                        type="submit"
                        form="kode-lain"
                        className="btn btn--primary"
                        disabled={busy}
                        aria-busy={busy || undefined}
                    >
                        {t.kirim}
                    </button>
                </>
            }
        >
            <form
                id="kode-lain"
                className="rk-terima__form"
                noValidate
                onSubmit={(e) => {
                    e.preventDefault();
                    void kirim();
                }}
            >
                <Field label={t.label} error={galat}>
                    <input
                        maxLength={3}
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        value={kode}
                        onChange={(e) => {
                            setKode(e.target.value.toUpperCase());
                            setGalat("");
                        }}
                    />
                </Field>
            </form>
        </Dialog>
    );
}
