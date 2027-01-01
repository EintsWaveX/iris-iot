/** SeeLabs while a session runs (mockup 04 d-seelabs): my groups with the account and status of each, and how the robot works. */
import { useState, type CSSProperties } from "react";
import { href } from "../../lib/app";
import type { Lang } from "../../lib/kelas";
import { kelompokLabel } from "../../lib/labels";
import { tampil } from "../../lib/nomor-tampil";
import Badge from "../ui/Badge";
import Dialog from "../ui/Dialog";
import { TONE } from "../grading/nilai/GroupHead";
import { kelompokBisaDitandai, keperluanAkun, useTandaManual } from "./seelabs/AkunPicker";
import type { SeelabsData } from "./seelabs/data";
import { RB } from "./seelabs/robotStrings";
import { SL } from "./seelabs/strings";
import { SIDE } from "./sideStrings";
import type { AsistenRef } from "./types";

interface Props {
    lang: Lang;
    seelabs: SeelabsData | null;
    /** Its answer is still on its way; without a session, or in a TOT one, none comes and only "how it works" is shown. */
    menunggu: boolean;
    meNim: string;
    asisten: Map<string, AsistenRef>;
    /** Opens this group (its number) on Nilai, where its account is picked. */
    onOpen: (nomor: number) => void;
    onChanged: () => void;
    onClose: () => void;
}

export default function SeelabsSheet({ lang, seelabs, menunggu, meNim, asisten, onOpen, onChanged, onClose }: Props) {
    const t = SIDE[lang];
    const sl = SL[lang];
    const punyaku = (seelabs?.kelompok ?? []).filter((k) => k.penilai === meNim);
    const bisa = kelompokBisaDitandai(seelabs, meNim);
    return (
        <Dialog open onClose={onClose} title={t.see} sub={t.seeSub} size="side" lang={lang}>
            {menunggu && <span className="skeleton" style={{ height: 120 }} aria-busy="true" />}
            {seelabs && punyaku.length === 0 && <p>{t.seeNone}</p>}
            <ul className="rows sl">
                {punyaku.map((k) => {
                    const { perlu } = keperluanAkun(seelabs, meNim, k.nomor);
                    const kode = k.akun ? (asisten.get(k.akun)?.kode ?? k.akun) : null;
                    const nama = kelompokLabel(k.nomor, lang);
                    return (
                        <li key={k.nomor}>
                            <span className="grp" style={{ "--g": `var(--group-${tampil(k.nomor)})` } as CSSProperties}>
                                <i />
                                <span>
                                    <b>{nama}</b>
                                    <span className="small">
                                        {perlu ? t.borrowed : t.account} <span className="mono">{kode ?? "–"}</span>
                                    </span>
                                </span>
                            </span>
                            <Badge tone={TONE[k.status]}>{sl.status[k.status]}</Badge>
                            {perlu && (
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    aria-label={t.seeAct(nama)}
                                    onClick={() => onOpen(k.nomor)}
                                >
                                    {t.pickIn}
                                </button>
                            )}
                        </li>
                    );
                })}
            </ul>
            {seelabs && bisa.length > 0 && (
                <>
                    <h3 className="h3">{sl.manualTitle}</h3>
                    <p className="small">{sl.manualBody}</p>
                    <ul className="rows">
                        {bisa.map((n) => (
                            <Tanda
                                key={n}
                                lang={lang}
                                seelabs={seelabs}
                                nomor={n}
                                meNim={meNim}
                                onChanged={onChanged}
                            />
                        ))}
                    </ul>
                </>
            )}
            <h3 className="h3">{sl.howItWorks}</h3>
            <ol className="steps">
                <li>{RB[lang].guideSteps[0].join(". ")}</li>
                {t.seeSteps.map((x) => (
                    <li key={x}>{x}</li>
                ))}
            </ol>
            <a className="btn" href={href(lang, "/account?tab=seelabs")}>
                {RB[lang].guideOpen}
            </a>
        </Dialog>
    );
}

function Tanda(p: Parameters<typeof useTandaManual>[0]) {
    const t = SL[p.lang];
    const m = useTandaManual(p);
    const [tanya, setTanya] = useState(false);
    if (!m) return null;
    return (
        <li>
            <span>
                <b>{m.label}</b> {m.ket && <span className="small">{m.ket}</span>}
            </span>
            <button
                type="button"
                className="btn btn--small"
                disabled={m.tanpaPemberi && !m.ada}
                onClick={() => (m.ada ? void m.kirim(false) : setTanya(true))}
            >
                {m.ada ? t.manualUndo : t.manualBtn}
            </button>
            {tanya && (
                <Dialog
                    open
                    onClose={() => setTanya(false)}
                    title={t.manualConfirmTitle(m.label)}
                    lang={p.lang}
                    actions={
                        <>
                            <button type="button" className="btn" onClick={() => setTanya(false)}>
                                {SIDE[p.lang].cancel}
                            </button>
                            <button
                                type="button"
                                className="btn btn--primary"
                                onClick={() => void m.kirim(true).then((ok) => ok && setTanya(false))}
                            >
                                {t.manualConfirm}
                            </button>
                        </>
                    }
                >
                    <p>{m.tanya}</p>
                </Dialog>
            )}
        </li>
    );
}
