/** /schedule: the teaching schedule (v2/Jadwal.tsx). For asisten only. */
import { useMe } from "../../lib/app";
import type { Lang } from "../../lib/kelas";
import ErrorView from "../ui/ErrorView";
import Jadwal from "./v2/Jadwal";
import { JS } from "./v2/jadwalStrings";

export default function SchedulePage({ lang }: { lang: Lang }) {
    const me = useMe();
    return (
        <div className="v2">
            {me?.role === "asisten" ? (
                <Jadwal lang={lang} me={me} />
            ) : (
                <div className="wrap jad">
                    {me === undefined ? (
                        <div className="h-96 rounded-card bg-surface-1 motion-safe:animate-pulse" aria-busy="true">
                            <span className="sr">{JS[lang].loading}</span>
                        </div>
                    ) : (
                        <ErrorView code={me ? 403 : 401} lang={lang} role={me?.role ?? null} />
                    )}
                </div>
            )}
        </div>
    );
}
