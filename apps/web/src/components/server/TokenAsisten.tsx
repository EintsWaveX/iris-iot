/**
 * The Asisten token for the scoreboard's Mission Control, so nobody digs it out of the
 * PC's module log. Two homes like JaringanHunt: a chip in the Konsol's session bar while the hunt
 * runs, and a row on the Server page's Pengaturan. Only an Asisten can read it (/api/session/tokenpapan).
 */
import { CopyIcon } from "@phosphor-icons/react";
import { dict, getJson } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/language";

const T = dict({
    id: {
        title: "Token Asisten",
        sub: "Untuk membuka Ruang Kendali Asisten di papan skor perburuan.",
        k: "Token Asisten",
        copy: "Salin",
        copied: "Token disalin",
        none: "Token muncul setelah Perburuan Modul 4 dimulai.",
        warn: "Jangan dibagikan ke Praktikan.",
    },
    en: {
        title: "Assistant Token",
        sub: "Opens Assistant Mission Control on the hunt scoreboard.",
        k: "Assistant Token",
        copy: "Copy",
        copied: "Token copied",
        none: "The token shows once the Module 4 hunt has started.",
        warn: "Don't share it with Praktikan.",
    },
});

export default function TokenAsisten({ lang, kartu = false }: { lang: Lang; kartu?: boolean }) {
    const t = T[lang];
    const baca = usePoll(
        () => getJson<{ ok: boolean; token: string | null }>("/api/session/tokenpapan"),
        60_000,
        true,
        ["sesi", "buru", "server"],
        0,
        "token-papan",
    );
    const token = baca.data?.token ?? null;
    if (!kartu && !token) return null;

    const chip = token ? (
        <span className="flex flex-none flex-col items-start gap-1.5 whitespace-nowrap">
            <span className="font-semibold text-muted text-[0.75rem] tracking-[0.12em] uppercase">{t.k}</span>
            <b className="flex gap-1.5" aria-label={token.split("").join(" ")}>
                {[...token].map((c, i) => (
                    <span
                        key={i}
                        className="grid place-items-center w-[1.3em] h-[1.75em] rounded-ctl border border-[color-mix(in_srgb,var(--mod-hue,var(--accent))_55%,var(--hairline-strong))] bg-sunken
                            shadow-[inset_0_-2px_0_color-mix(in_srgb,var(--mod-hue,var(--accent))_35%,transparent)] font-mono font-bold text-[clamp(1.7rem,1.2rem_+_1.2vw,2.3rem)]/none"
                        aria-hidden="true"
                    >
                        {c}
                    </span>
                ))}
            </b>
        </span>
    ) : null;
    const salin = token ? (
        <button
            type="button"
            className="btn btn--small btn--ghost"
            onClick={() => {
                void navigator.clipboard?.writeText(token).then(
                    () => window.Toast?.show(t.copied, "ok"),
                    () => window.Toast?.show(token, "warn"),
                );
            }}
        >
            <CopyIcon aria-hidden="true" />
            {t.copy}
        </button>
    ) : null;

    if (!kartu)
        return (
            <div className="flex flex-none flex-col items-start self-stretch justify-center gap-1 px-4.5 border-l border-hairline max-[640px]:basis-full max-[640px]:px-0 max-[640px]:border-l-0">
                {chip}
                {salin}
            </div>
        );
    return (
        <div className="opt10">
            <span>
                <b>{t.title}</b>
                <span className="small">{token ? `${t.sub} ${t.warn}` : t.none}</span>
            </span>
            {token && (
                <span className="opt10__token">
                    <b className="mono" aria-label={token.split("").join(" ")}>
                        {token}
                    </b>
                    {salin}
                </span>
            )}
        </div>
    );
}
