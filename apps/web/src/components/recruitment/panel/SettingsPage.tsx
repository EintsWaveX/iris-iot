/** What the rules pages of the panel share: rows that open a dialog, lines that move, and the way back to the built-in rules. */
import { useRef, useState, type ReactNode } from "react";
import { WarningIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../lib/language";
import { isFail, recPost } from "../../../lib/recruitment/client";
import Confirm from "../../ui/Confirm";
import OrderButtons from "../../ui/OrderButtons";
import type { Hasil } from "./iv/wawancara/form";
import { FK } from "./iv/wawancara/formKata";
import { bilang } from "./jadwal/bantu";

// ===== Hooks =====

/** Runs changes one after another, so quick presses wait for each other. A refused one says why. */
export function useQueue(lang: Lang, refresh: () => void) {
    const t = FK[lang];
    const last = useRef(Promise.resolve());
    return (change: () => Promise<Hasil>) => {
        last.current = last.current.then(async () => {
            const result = await change();
            if (result !== "ok") bilang(result === "basi" ? t.basi : t.gagal, "danger");
            refresh();
        });
    };
}

// ===== Rows =====

/** One rule: its name, what holds now, and Ubah for who may change it (`onEdit`). */
export function SettingRow({
    lang,
    name,
    value,
    onEdit,
}: {
    lang: Lang;
    name: string;
    value: string;
    onEdit?(): void;
}) {
    const edit = FK[lang].ubah;
    return (
        <li>
            <span>
                <b>{name}</b>
                <small className="small">{value}</small>
            </span>
            {onEdit && (
                <button type="button" className="btn btn--small" aria-label={`${edit}: ${name}`} onClick={onEdit}>
                    {edit}
                </button>
            )}
        </li>
    );
}

/** One line of a list that can be put in another order; without `onMove` it only reads. */
export function OrderedRow(props: {
    lang: Lang;
    name: string;
    hint?: string;
    index: number;
    count: number;
    onMove?(step: -1 | 1): void;
    onEdit(): void;
}) {
    const { name, hint, onMove, onEdit, ...order } = props;
    const edit = FK[props.lang].ubah;
    return (
        <li>
            <span>
                <b>{name}</b>
                {hint && <small className="small">{hint}</small>}
            </span>
            {onMove && (
                <span className="acts">
                    <OrderButtons {...order} name={name} onMove={onMove} />
                    <button type="button" className="btn btn--small" aria-label={`${edit}: ${name}`} onClick={onEdit}>
                        {edit}
                    </button>
                </span>
            )}
        </li>
    );
}

/** A card of rules with its title, and what stands beside the title. */
export function RuleCard(props: { title: string; intro?: string; actions?: ReactNode; children: ReactNode }) {
    return (
        <section className="card">
            <div className="card__head">
                <h3>{props.title}</h3>
                {props.actions}
            </div>
            {props.intro && <p className="small">{props.intro}</p>}
            {props.children}
        </section>
    );
}

// ===== Page =====

export default function SettingsPage(props: {
    lang: Lang;
    /** The setting that the way back resets */
    settingKey: string;
    /** Somebody changed it, and this person may put it back */
    canReset: boolean;
    /** What is lost by going back */
    resetBody: string;
    /** The built-in rules are newer than these */
    outdated?: boolean;
    refresh(): void;
    children: ReactNode;
}) {
    const { lang, settingKey, canReset, resetBody, outdated, refresh, children } = props;
    const t = FK[lang];
    const [asking, setAsking] = useState(false);
    const [busy, setBusy] = useState(false);

    async function reset() {
        setBusy(true);
        const answer = await recPost<{ ok: true }>("setting-reset", { key: settingKey });
        setBusy(false);
        if (isFail(answer)) return bilang(t.gagal, "danger");
        setAsking(false);
        refresh();
        bilang(t.atur.bawaanJadi);
    }

    return (
        <div className="pan-atr">
            {outdated && (
                <div className="pan-catat">
                    <WarningIcon aria-hidden="true" />
                    <span>{t.atur.lama}</span>
                </div>
            )}
            {children}
            {canReset && (
                <button type="button" className="btn justify-self-start" onClick={() => setAsking(true)}>
                    {t.atur.bawaan}
                </button>
            )}
            {asking && (
                <Confirm
                    lang={lang}
                    danger
                    busy={busy}
                    title={t.atur.bawaanTanya}
                    body={resetBody}
                    no={t.batal}
                    yes={t.atur.bawaanYa}
                    onNo={() => setAsking(false)}
                    onYes={() => void reset()}
                />
            )}
        </div>
    );
}
