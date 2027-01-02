/** Answering a request for the PC console or for joining one: what is asked, by whom and why, with Setujui and Tolak. */
import { useState } from "react";
import Badge from "../../ui/Badge";
import Field from "../../ui/Field";
import type { Lang } from "../../../lib/language";
import { type KonsolTarget } from "../../../lib/pc/pc-console";
import { nil } from "../../../lib/labels";
import { aksiKonsol, type KonsolRow, type PesertaRow } from "./data";
import { pesanK, type KStrings } from "./strings";
import { waktu } from "./parts";
import { Req } from "./AskConsole";

/** Decline and Approve, for a console and for joining one. */
function Jawab({ t, onJawab }: { t: KStrings; onJawab: (setuju: boolean) => Promise<void> }) {
    const [busy, setBusy] = useState(false);
    const jawab = (setuju: boolean) => {
        setBusy(true);
        void onJawab(setuju).finally(() => setBusy(false));
    };
    return (
        <div className="acts">
            <button type="button" className="btn" disabled={busy} onClick={() => jawab(false)}>
                {t.decline}
            </button>
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => jawab(true)}>
                {t.approve}
            </button>
        </div>
    );
}

/** A request to join a console I own (or, for the Pencipta, the Inti and DEV, any console). */
export function JoinApprove({
    t,
    lang,
    p,
    refresh,
}: {
    t: KStrings;
    lang: Lang;
    p: PesertaRow & { target: KonsolTarget; pemilikNama: string };
    refresh: () => void;
}) {
    return (
        <Req
            title={t.joinReqTitle}
            badge={<Badge tone="warn">{t.needsYou}</Badge>}
            sub={t.joinReqBody(p.nama)}
            rows={[
                [t.what, `${t.pick[p.target][0]} · ${p.pemilikNama}`],
                [t.reason, p.alasan ?? nil(lang)],
                [t.asked, waktu(p.dimintaPada, lang)],
            ]}
        >
            <Jawab
                t={t}
                onJawab={async (setuju) => {
                    const r = await aksiKonsol("konsol_gabung_jawab", { pesertaId: p.id, setuju });
                    if (!r.ok) window.Toast?.show(pesanK(t, r.kode), "danger");
                    else window.Toast?.show(setuju ? t.joinOk(p.nama) : t.joinNo(p.nama), "ok");
                    refresh();
                }}
            />
        </Req>
    );
}

export function Approve({
    t,
    lang,
    row,
    serverNama,
    refresh,
}: {
    t: KStrings;
    lang: Lang;
    row: KonsolRow;
    serverNama: string;
    refresh: () => void;
}) {
    const [catatan, setCatatan] = useState("");
    return (
        <Req
            title={t.reqTitle}
            badge={<Badge tone="warn">{t.needsYou}</Badge>}
            rows={[
                [t.who, row.olehNama],
                [t.what, `${t.pick[row.target][0]} · ${serverNama}`],
                [t.reason, row.alasan],
                [t.asked, waktu(row.dimintaPada, lang)],
                ...(row.paksa ? ([[t.forcedTag, row.paksa.alasan ?? ""]] as [string, string][]) : []),
            ]}
        >
            <Field label={t.note}>
                <input value={catatan} maxLength={500} onChange={(e) => setCatatan(e.target.value)} />
            </Field>
            <Jawab
                t={t}
                onJawab={async (setuju) => {
                    const r = await aksiKonsol(setuju ? "konsol_setujui" : "konsol_tolak", {
                        id: row.id,
                        catatan: catatan.trim(),
                    });
                    if (!r.ok) window.Toast?.show(pesanK(t, r.kode), "danger");
                    else window.Toast?.show(setuju ? t.approved(row.olehNama) : t.declined(row.olehNama), "ok");
                    refresh();
                }}
            />
        </Req>
    );
}
