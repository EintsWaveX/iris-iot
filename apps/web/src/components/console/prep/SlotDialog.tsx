/** "Roster untuk": my slots first, then the week's others, then the makeups; and a new makeup for who may make one. */
import { useState } from "react";
import { CalendarPlusIcon } from "@phosphor-icons/react";
import { useSusulanBaru } from "../SusulanBaru";
import type { Lang } from "../../../lib/language";
import Dialog from "../../ui/Dialog";
import { batalSusulan, BS } from "../batalSusulan";
import { HV } from "../home/homeV2Strings";
import { P } from "../prepStrings";
import { PS } from "./persiapanStrings";

export interface Pilihan {
    id: string;
    label: string;
    tag?: string;
    /** A makeup's date and time, for cancelling it. */
    kapan?: string;
}

interface Baru {
    hariIni: string;
    terbuka: number[];
    modulKini: number | null;
}

export default function SlotDialog({
    lang,
    pilihan,
    sel,
    penuh,
    baru,
    onPilih,
    onDraf,
    onBatal,
    onTutup,
}: {
    lang: Lang;
    pilihan: Pilihan[];
    sel: string | null;
    penuh: boolean;
    baru: Baru | null;
    onPilih: (id: string) => void;
    onDraf: () => void;
    onBatal: (id: string) => void;
    onTutup: () => void;
}) {
    const p = P[lang];
    const v = PS[lang];
    const [bikin, setBikin] = useState(false);
    if (bikin && baru)
        return (
            <BaruDialog
                lang={lang}
                {...baru}
                onDibuat={(id) => (onDraf(), onPilih(`d${id}`))}
                onTutup={() => setBikin(false)}
            />
        );
    return (
        <Dialog
            open
            onClose={onTutup}
            title={p.rosterFor}
            sub={v.slotSub}
            lang={lang}
            actions={
                penuh &&
                baru && (
                    <button type="button" className="btn" onClick={() => setBikin(true)}>
                        <CalendarPlusIcon aria-hidden="true" />
                        {p.newDraft}
                    </button>
                )
            }
        >
            {pilihan.length === 0 && <p className="small">{p.noSlots}</p>}
            <ul className="slotlist">
                {pilihan.map((x) => (
                    <li key={x.id}>
                        <button
                            type="button"
                            className="slotrow"
                            aria-pressed={x.id === sel}
                            onClick={() => onPilih(x.id)}
                        >
                            <b>{x.label}</b>
                            {x.tag && <span className="badge badge--muted">{x.tag}</span>}
                        </button>
                        {x.kapan && penuh && (
                            <button
                                type="button"
                                className="linkbtn"
                                onClick={() =>
                                    void batalSusulan(
                                        Number(x.id.slice(1)),
                                        x.kapan!,
                                        lang,
                                        (pulih) => (pulih || onBatal(x.id), onDraf()),
                                    )
                                }
                            >
                                {BS[lang].cancel}
                            </button>
                        )}
                    </li>
                ))}
            </ul>
        </Dialog>
    );
}

function BaruDialog({
    lang,
    onTutup,
    ...b
}: Baru & { lang: Lang; onDibuat: (id: number) => void; onTutup: () => void }) {
    const baru = useSusulanBaru({ lang, ...b });
    return (
        <Dialog
            open
            onClose={onTutup}
            title={P[lang].newDraft}
            sub={PS[lang].makeupSub}
            size="wide"
            lang={lang}
            actions={
                <button
                    type="button"
                    className="btn btn--primary"
                    disabled={!baru.siap}
                    onClick={() => void baru.buat()}
                >
                    {HV[lang].susCreate}
                </button>
            }
        >
            {baru.isian}
        </Dialog>
    );
}
