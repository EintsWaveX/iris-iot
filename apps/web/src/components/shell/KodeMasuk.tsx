/** The running session's sign-in code, which Praktikan type with their NIM: a chip in the header, large on the projector. */
import { KeyIcon } from "@phosphor-icons/react";
import { dict } from "../../lib/app";
import type { Lang } from "../../lib/language";

const T = dict({
    id: { k: "Kode Masuk", tip: "Praktikan mengetik kode ini bersama NIM saat masuk." },
    en: { k: "Sign-in Code", tip: "Praktikan type this code with their NIM to sign in." },
});

export default function KodeMasuk({ kode, lang, besar = false }: { kode: string; lang: Lang; besar?: boolean }) {
    const t = T[lang];
    return (
        <span
            className={`inline-flex flex-none items-center rounded-pill border border-hairline bg-surface-2 text-text whitespace-nowrap ${
                besar ? "gap-2.5 min-h-12 py-1.5 px-4.5" : "gap-1.5 min-h-9 py-1 px-3"
            }`}
            data-tip={t.tip}
            tabIndex={0}
        >
            <KeyIcon size={besar ? 22 : 16} aria-hidden="true" />
            <span className={`text-muted max-[520px]:hidden ${besar ? "text-[1rem]" : "text-[0.875rem]"}`}>{t.k}</span>
            <b className={`font-mono tracking-[0.12em] tabular-nums ${besar ? "text-[1.75rem]" : "text-[1.05rem]"}`}>
                {kode}
            </b>
        </span>
    );
}
