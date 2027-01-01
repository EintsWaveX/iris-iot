/** /preparation: Persiapan as its own page, one nav link away from anywhere. For asisten only. */
import { useMe } from "../../lib/app";
import type { Lang } from "../../lib/kelas";
import ErrorView from "../ui/ErrorView";
import Persiapan from "./prep/Persiapan";
import { S } from "./strings";
import "./console.css";

export default function PreparationPage({ lang }: { lang: Lang }) {
    const t = S[lang];
    const me = useMe();
    return (
        <div className="v2">
            {me?.role === "asisten" ? (
                <Persiapan lang={lang} me={me} />
            ) : (
                <div className="wrap prep">
                    {me === undefined ? (
                        <div className="h-96 rounded-card bg-surface-1 motion-safe:animate-pulse" aria-busy="true">
                            <span className="sr">{t.loading}</span>
                        </div>
                    ) : (
                        <ErrorView code={me ? 403 : 401} lang={lang} role={me?.role ?? null} />
                    )}
                </div>
            )}
        </div>
    );
}
