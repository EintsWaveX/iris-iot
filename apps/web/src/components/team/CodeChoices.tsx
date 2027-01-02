/** The codes somebody asks for: each as a button that says whether it can be had, and the dialog they are written down in. */
import { useState } from "react";
import { dict } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { KODE_RE, WANTED_MAX } from "../../lib/recruitment/admission/admission";
import type { CodeWish } from "../../lib/recruitment/admission/api";
import Dialog from "../ui/Dialog";
import Field from "../ui/Field";

const T = dict({
    id: {
        state: {
            free: "bisa dipakai",
            graduate: "bekas alumni, bisa dipakai",
            taken: "sudah dipakai",
            refused: "ditolak Panitia",
        },
        label: "Kode, pisahkan dengan koma",
        wrong: `Isi paling banyak ${WANTED_MAX} kode, masing-masing tiga huruf.`,
        cancel: "Batal",
    },
    en: {
        state: {
            free: "available",
            graduate: "from an alumnus, available",
            taken: "already taken",
            refused: "refused by the committee",
        },
        label: "Codes, separated by commas",
        wrong: `At most ${WANTED_MAX} codes, three letters each.`,
        cancel: "Cancel",
    },
});

export default function CodeChoices(props: {
    lang: Lang;
    wishes: CodeWish[];
    disabled: boolean;
    /** What pressing one does, for a screen reader; the code itself when left out */
    label?(kode: string): string;
    onPick(kode: string): void;
}) {
    return (
        <ul className="flex flex-wrap gap-3 m-0 p-0 list-none">
            {props.wishes.map((w) => (
                <li key={w.kode} className="grid gap-1 justify-items-start">
                    <button
                        type="button"
                        className="btn font-mono tracking-[0.12em]"
                        aria-label={props.label?.(w.kode)}
                        disabled={props.disabled || w.state === "taken" || w.state === "refused"}
                        onClick={() => props.onPick(w.kode)}
                    >
                        {w.kode}
                    </button>
                    <span className="small">{T[props.lang].state[w.state]}</span>
                </li>
            ))}
        </ul>
    );
}

export function CodeWishesDialog(props: {
    lang: Lang;
    title: string;
    sub: string;
    /** What the button says */
    save: string;
    wanted: string[];
    busy: boolean;
    /** true: saved. A text says why not; false when that was said already. */
    onSave(wanted: string[]): Promise<boolean | string>;
    onClose(): void;
}) {
    const t = T[props.lang];
    const [text, setText] = useState(props.wanted.join(", "));
    const [error, setError] = useState("");
    async function save() {
        const wanted = text.split(/[^A-Z]+/).filter(Boolean);
        if (wanted.length > WANTED_MAX || !wanted.every((k) => KODE_RE.test(k))) return setError(t.wrong);
        const r = await props.onSave(wanted);
        if (r === true) props.onClose();
        else setError(r || "");
    }
    return (
        <Dialog
            open
            lang={props.lang}
            title={props.title}
            sub={props.sub}
            onClose={props.onClose}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={props.onClose}>
                        {t.cancel}
                    </button>
                    <button
                        type="submit"
                        form="code-wishes"
                        className="btn btn--primary"
                        disabled={props.busy}
                        aria-busy={props.busy || undefined}
                    >
                        {props.save}
                    </button>
                </>
            }
        >
            <form
                id="code-wishes"
                noValidate
                onSubmit={(e) => {
                    e.preventDefault();
                    void save();
                }}
            >
                <Field label={t.label} error={error}>
                    <input
                        className="mono"
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        value={text}
                        onChange={(e) => {
                            setText(e.target.value.toUpperCase());
                            setError("");
                        }}
                    />
                </Field>
            </form>
        </Dialog>
    );
}
