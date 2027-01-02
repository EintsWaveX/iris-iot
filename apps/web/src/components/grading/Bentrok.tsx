/** Somebody saved the same bank first: load theirs, or save mine over it. */
import type { Lang } from "../../lib/language";
import { TPS } from "../tp/tpStrings";
import Dialog from "../ui/Dialog";

export default function Bentrok({
    lang,
    oleh,
    onBatal,
    onMuat,
    onTimpa,
}: {
    lang: Lang;
    oleh: string;
    onBatal: () => void;
    onMuat: () => void;
    /** Left out when there is nothing of mine to save. */ onTimpa?: () => void;
}) {
    const t = TPS[lang];
    return (
        <Dialog
            open
            onClose={onBatal}
            title={t.bentrokH}
            sub={onTimpa ? t.bentrokBody(oleh) : t.adaBaru(oleh)}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onBatal}>
                        {t.batal}
                    </button>
                    <button type="button" className={`btn ${onTimpa ? "" : "btn--primary"}`} onClick={onMuat}>
                        {t.muatTerbaru}
                    </button>
                    {onTimpa && (
                        <button type="button" className="btn btn--primary" onClick={onTimpa}>
                            {t.timpa}
                        </button>
                    )}
                </>
            }
        >
            {null}
        </Dialog>
    );
}
