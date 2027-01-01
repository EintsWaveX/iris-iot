/** "Oprec tampil" in the panel's head: whether visitors, praktikan and candidates see recruitment at all, whatever the calendar says. Everyone of the Panitia sees the state; the Ketua and full rights change it. POST visibility. */
import { useState } from "react";
import { CaretDownIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../lib/kelas";
import { isFail, recPost } from "../../../lib/recruitment/client";
import Dialog from "../../v2/Dialog";
import { PN } from "./panelStrings";

export default function TampilOprec({
    lang,
    hidden,
    canHide,
    onChanged,
}: {
    lang: Lang;
    hidden: boolean;
    canHide: boolean;
    onChanged(): void;
}) {
    const t = PN[lang].tampil;
    const [buka, setBuka] = useState(false);
    const [sibuk, setSibuk] = useState(false);
    async function ubah() {
        setSibuk(true);
        const r = await recPost<{ ok: true; hidden: boolean }>("visibility", { hidden: !hidden });
        setSibuk(false);
        if (isFail(r)) return window.Toast?.show(r.kode === "latihan_tidak_bisa" ? t.latihan : t.gagal, "danger");
        setBuka(false);
        window.Toast?.show(hidden ? t.sudahTampil : t.sudahSembunyi, "ok");
        onChanged();
    }
    return (
        <>
            <button
                type="button"
                className="pan-tampil"
                data-tampil={hidden ? "off" : "on"}
                aria-haspopup="dialog"
                onClick={() => setBuka(true)}
            >
                <i aria-hidden="true" />
                {hidden ? t.off : t.on}
                <CaretDownIcon aria-hidden="true" />
            </button>
            <Dialog
                open={buka}
                onClose={() => setBuka(false)}
                title={hidden ? t.judulOff : t.judulOn}
                lang={lang}
                actions={
                    <>
                        <button type="button" className="btn dlg__left" onClick={() => setBuka(false)}>
                            {t.tutup}
                        </button>
                        {canHide && (
                            <button
                                type="button"
                                className={`btn ${hidden ? "btn--primary" : "btn--danger"}`}
                                disabled={sibuk}
                                aria-busy={sibuk || undefined}
                                onClick={() => void ubah()}
                            >
                                {hidden ? t.tampilkan : t.sembunyikan}
                            </button>
                        )}
                    </>
                }
            >
                <p>{hidden ? t.isiOff : t.isiOn}</p>
                <p className="small">{canHide ? (hidden ? t.akibatTampil : t.akibatSembunyi) : t.siapa}</p>
            </Dialog>
        </>
    );
}
