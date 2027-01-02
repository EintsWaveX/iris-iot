/**
 * What the candidate sees of their violations: a warning that wants an answer (their own rising level, or a message a
 * pengawas sent), and their points in the part, which explain themselves when pressed. The numbers come from the server;
 * nothing here counts. The words say what was recorded and what the rule is, and that the committee decides any cut.
 */
import { useState } from "react";
import { WarningIcon } from "@phosphor-icons/react";
import Dialog from "../../ui/Dialog";
import type { Lang } from "../../../lib/language";
import type { PartKey } from "../../../lib/recruitment/exam/types";
import type { PendingWarning, SeatViolationView } from "../../../lib/recruitment/exam/seat-types";
import { TS } from "./testStrings";

function Isi({
    lang,
    part,
    level,
    points,
    cut,
    rule,
}: {
    lang: Lang;
    part: PartKey | null;
    level: number;
    points: number;
    cut: number;
    rule?: SeatViolationView["rule"];
}) {
    const t = TS[lang].viol;
    return (
        <>
            <p>{t.body(level, points, part ? TS[lang].part[part].l : "")}</p>
            {rule && rule.step > 0 && <p className="small">{t.rule(rule, cut)}</p>}
        </>
    );
}

export function ViolationWarning({
    lang,
    warning: w,
    rule,
    onAck,
}: {
    lang: Lang;
    warning: PendingWarning | null;
    rule?: SeatViolationView["rule"];
    onAck: (id: number) => void;
}) {
    const t = TS[lang].viol;
    const staff = w?.source === "staff";
    return (
        <Dialog
            open={!!w}
            wajib
            onClose={() => undefined}
            title={staff ? t.staffTitle : t.title}
            sub={w && !staff ? t.level(w.level) : undefined}
            lang={lang}
            actions={
                <button type="button" className="btn btn--primary" onClick={() => w && onAck(w.id)}>
                    {t.ok}
                </button>
            }
        >
            {w && (staff ? <p>{w.text}</p> : <Isi lang={lang} rule={rule} {...w} />)}
        </Dialog>
    );
}

/** Points so far in the part being worked, for the header; nothing at zero */
export function ViolationChip({ lang, v }: { lang: Lang; v: SeatViolationView | null }) {
    const t = TS[lang].viol;
    const [buka, setBuka] = useState(false);
    if (!v || v.points <= 0) return null;
    return (
        <>
            <button type="button" className="tes-langgar" data-level={v.level} onClick={() => setBuka(true)}>
                <WarningIcon weight="fill" aria-hidden="true" />
                {t.chip(v.points)}
            </button>
            <Dialog
                open={buka}
                onClose={() => setBuka(false)}
                title={t.title}
                sub={v.level > 0 ? t.level(v.level) : undefined}
                lang={lang}
            >
                <Isi lang={lang} {...v} />
            </Dialog>
        </>
    );
}
