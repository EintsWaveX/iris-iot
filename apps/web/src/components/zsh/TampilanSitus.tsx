/** The site's own display settings and account, from the bar of the panel: also when it covers the page, or nobody is signed in to IRIS. */
import { useState } from "react";
import { FadersHorizontalIcon } from "@phosphor-icons/react";
import { saveLangPref } from "../../lib/hooks";
import { langOfPath, pathForLang, type Lang } from "../../lib/language";
import Dialog from "../ui/Dialog";
import DisplayRows from "../shell/DisplayRows";
import { BUKA_LAGI } from "./zsh";

export default function TampilanSitus({
    onSitus,
}: {
    /** The page is wanted: the panel makes room. */ onSitus(): void;
}) {
    const [buka, setBuka] = useState(false);
    // /zsh has one language.
    const jalur = () =>
        /^\/zsh\/?$/.test(location.pathname) ? "/" : location.pathname + location.search + location.hash;
    const ke = (alamat: string) => {
        sessionStorage.setItem(BUKA_LAGI, "1");
        location.assign(alamat);
    };
    const lang: Lang = langOfPath(location.pathname);
    return (
        <>
            <button
                type="button"
                className="icon-btn icon-btn--sm"
                aria-label="Tampilan dan akun"
                onClick={() => setBuka(true)}
            >
                <FadersHorizontalIcon aria-hidden="true" />
            </button>
            <Dialog
                open={buka}
                onClose={() => setBuka(false)}
                title="Tampilan dan akun"
                sub="Untuk seluruh situs di peramban ini. Panel ZSH sendiri tetap berbahasa Indonesia."
                lang="id"
            >
                <div className="grid grid-cols-[minmax(0,1fr)] pb-4">
                    <DisplayRows
                        lang={lang}
                        onLang={(l) => {
                            if (l === lang) return;
                            saveLangPref(l);
                            ke(pathForLang(jalur(), l));
                        }}
                    />
                </div>
                <div className="acts">
                    {[
                        ["Akun Saya", "/account"],
                        ["Dasbor", "/dashboard"],
                        ["Beranda", "/"],
                    ].map(([nama, alamat]) => (
                        <button
                            key={alamat}
                            type="button"
                            className="btn"
                            onClick={() => {
                                onSitus();
                                ke(pathForLang(alamat, lang));
                            }}
                        >
                            {nama}
                        </button>
                    ))}
                </div>
            </Dialog>
        </>
    );
}
