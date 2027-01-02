/** Who holds the room's buttons: one line in the clock card, and a banner when somebody asks, nobody holds it, or its console went silent. */
import { useState } from "react";
import { SlidersHorizontalIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import type { ConsoleView } from "../../../../../lib/recruitment/exam/room-api";
import Confirm from "../../../../ui/Confirm";
import { RG } from "../ruang/ruangStrings";
import AturanKonsol from "./AturanKonsol";
import { kirim } from "./bantu";
import { KO } from "./konsolStrings";

type P = { lang: Lang; v: ConsoleView; refresh(): void };

function useMaster({ lang, v, refresh }: P) {
    return async (act: string, sukses: string, to?: string) => {
        await kirim(lang, "room-master", { id: v.room.id, act, ...(to && { to }) }, sukses);
        refresh();
    };
}

export function BarisMaster(p: P) {
    const { v } = p,
        t = RG[p.lang].con,
        m = v.master,
        aku = v.me.isMaster,
        master = useMaster(p);
    const tanya = v.ask?.nim === v.me.nim,
        k = KO[p.lang].atur;
    const [atur, setAtur] = useState(false);
    return (
        <div className="pan-master">
            <span>
                {t.masterK}: <b>{m?.nama ?? t.none}</b>
                {aku && ` (${t.you})`}
                {m?.stale && ` (${t.stale})`}
            </span>
            <span className="acts">
                {aku ? (
                    <button type="button" className="btn btn--small" onClick={() => void master("release", t.released)}>
                        {t.release}
                    </button>
                ) : v.me.canBeMaster ? (
                    m &&
                    !m.stale && (
                        <button
                            type="button"
                            className="btn btn--small"
                            disabled={tanya}
                            onClick={() => void master("ask", t.asked)}
                        >
                            {tanya ? t.asked : t.askBtn}
                        </button>
                    )
                ) : (
                    <span className="small">{v.me.isPengawas ? t.roleLine : t.noRole}</span>
                )}
                {v.me.canAtur && (
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-label={k.judul}
                        title={k.judul}
                        onClick={() => setAtur(true)}
                    >
                        <SlidersHorizontalIcon aria-hidden="true" />
                    </button>
                )}
            </span>
            {atur && <AturanKonsol lang={p.lang} value={v.atur} onClose={() => setAtur(false)} onSaved={p.refresh} />}
        </div>
    );
}

export function KabarMaster(p: P) {
    const { lang, v } = p,
        t = RG[lang].con,
        h = t.hand,
        m = v.master,
        master = useMaster(p);
    const [ambil, setAmbil] = useState(false);
    if (v.me.isMaster && v.ask)
        return (
            <div className="gbanner gbanner--warn" role="status">
                <p>
                    <b>{h.askTitle(v.ask.nama)}</b> <span>{h.askBody}</span>
                </p>
                <button type="button" className="btn btn--small" onClick={() => void master("decline", h.declined)}>
                    {h.decline}
                </button>
                <button
                    type="button"
                    className="btn btn--small btn--primary"
                    onClick={() => void master("give", h.given, v.ask!.nim)}
                >
                    {h.give}
                </button>
            </div>
        );
    if (v.me.isMaster || !v.me.canBeMaster || (m && !m.stale)) return null;
    return (
        <div className="gbanner gbanner--warn" role="status">
            <p>
                <b>{m ? h.staleTitle : h.noneTitle}</b>{" "}
                <span>{m ? h.staleBody(m.nama) : v.room.rehearsal ? h.noneBodyPractice : h.noneBody}</span>
            </p>
            <button
                type="button"
                className="btn btn--small btn--primary"
                onClick={() => (m ? setAmbil(true) : void master("claim", h.now))}
            >
                {m ? h.takeOver : h.claim}
            </button>
            {ambil && m && (
                <Confirm
                    lang={lang}
                    title={h.takeTitle}
                    body={h.takeBody(m.nama)}
                    no={t.cancel}
                    yes={h.takeYes}
                    onNo={() => setAmbil(false)}
                    onYes={() => {
                        setAmbil(false);
                        void master("claim", h.now);
                    }}
                />
            )}
        </div>
    );
}
