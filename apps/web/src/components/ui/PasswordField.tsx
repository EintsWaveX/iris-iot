import { useState } from "react";
import { EyeIcon, EyeSlashIcon } from "@phosphor-icons/react";
import type { Lang } from "../../lib/language";
import { dict } from "../../lib/app";
import Field from "./Field";

export const SANDI_T = dict({
    id: {
        show: "Tampilkan kata sandi",
        hide: "Sembunyikan kata sandi",
        levels: ["Terlalu pendek", "Lemah", "Cukup", "Kuat", "Sangat kuat"],
    },
    en: {
        show: "Show password",
        hide: "Hide password",
        levels: ["Too short", "Weak", "Fair", "Strong", "Very strong"],
    },
});

/** 0 (under 8 characters) to 4. */
export function kekuatanSandi(pw: string): number {
    if (pw.length < 8) return 0;
    let s = 1;
    if (pw.length >= 12) s++;
    if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
    if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
    else if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) s += 0.5;
    return Math.min(4, Math.floor(s));
}

type Isian = {
    value: string;
    onChange(v: string): void;
    autoComplete: "current-password" | "new-password";
    /** How strong a new password is. */ meter?: boolean;
    autoFocus?: boolean;
    lang?: Lang;
};

/** The control itself: Field hands it the id and the aria attributes. */
function Sandi({ value, onChange, meter, lang = "id", ...input }: Isian) {
    const [tampak, setTampak] = useState(false);
    const t = SANDI_T[lang];
    const kuat = kekuatanSandi(value);
    return (
        <>
            <span className="sandi">
                <input
                    {...input}
                    type={tampak ? "text" : "password"}
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                />
                <button
                    type="button"
                    className="sandi__mata"
                    aria-label={tampak ? t.hide : t.show}
                    aria-pressed={tampak}
                    onClick={() => setTampak(!tampak)}
                >
                    {tampak ? <EyeSlashIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />}
                </button>
            </span>
            {meter && value && (
                <span className="sandi__kuat" data-level={kuat} aria-live="polite">
                    <span aria-hidden="true">
                        {[1, 2, 3, 4].map((i) => (
                            <i key={i} data-on={kuat >= i ? "yes" : undefined} />
                        ))}
                    </span>
                    <span className="small">{t.levels[kuat]}</span>
                </span>
            )}
        </>
    );
}

/** A password with a show button and, for a new one, how strong it is. */
export default function PasswordField({
    label,
    hint,
    error,
    ...isian
}: Isian & { label: string; hint?: string; error?: string }) {
    return (
        <Field label={label} hint={error ? undefined : hint} error={error}>
            <Sandi {...isian} />
        </Field>
    );
}
