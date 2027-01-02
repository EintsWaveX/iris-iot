/**
 * What the owner says from ZSH, in the rail under the header: the announcement, maintenance that is coming, and that this
 * page was closed meanwhile. A closed page goes to the calm page the server shows now (server/perawatan.ts), but not from
 * under somebody who is still writing. GET /api/site, answered from memory; any refusal because of a closing asks again.
 */

// ===== Imports =====
import { useEffect, useState } from "react";
import { MegaphoneIcon, WrenchIcon, XIcon } from "@phosphor-icons/react";
import { dict, getJson } from "../../lib/app";
import { jamServer } from "../../lib/clock";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/language";
import { whenWords, type SiteNotice as Notice } from "../../lib/site-state";
import { adaBelumSimpan } from "../../lib/unsaved";
import RailRow from "./RailRow";

// ===== Constants =====
const T = dict({
    id: {
        planned: (at: string) => `Perawatan IRIS mulai ${at}`,
        plannedText: (until: string | null) =>
            `Semua halaman ditutup${until ? ` sampai ${until}` : " sementara"}. Simpan pekerjaanmu sebelum itu.`,
        shut: "Halaman ini baru saja ditutup",
        shutText:
            "Halaman berganti sendiri, kecuali kalau kamu sedang mengisi: biarkan terbuka, lalu simpan begitu IRIS dibuka lagi.",
        away: "Singkirkan",
    },
    en: {
        planned: (at: string) => `IRIS maintenance starts ${at}`,
        plannedText: (until: string | null) =>
            `Every page is closed${until ? ` until ${until}` : " for a while"}. Save your work before then.`,
        shut: "This page has just been closed",
        shutText:
            "The page changes by itself, unless you are writing: keep it open then, and save once IRIS is open again.",
        away: "Put away",
    },
});
const EVERY_MS = 60_000;
/** Every worker of the server knows of a closing within five seconds: going earlier could open the old page again. */
const LEAVE_MS = 6_000;
/** So close to its start, the coming maintenance cannot be put away. */
const SOON_MS = 15 * 60_000;
const AWAY = "iris-kabar-singkir";
/** The button that puts a row away stays beside its text, on a phone too. */
const ROW = "flex-nowrap [&>p]:min-w-0";

// ===== Helpers =====
const readAway = (): string => {
    try {
        return localStorage.getItem(AWAY) ?? "";
    } catch {
        return "";
    }
};
/** Edits an editor knows of, or words in the field the reader is in. */
const isWriting = () => {
    const el = document.activeElement;
    return (
        adaBelumSimpan() ||
        ((el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type === "text")) &&
            el.value !== "")
    );
};

// ===== Component =====
export default function SiteNotice({ lang, path }: { lang: Lang; path: string }) {
    // --- State ---
    const t = T[lang];
    const [away, setAway] = useState("");
    useEffect(() => setAway(readAway()), []);

    // --- Data ---
    const poll = usePoll(
        () => getJson<Notice>(`/api/site?path=${encodeURIComponent(path)}`),
        EVERY_MS,
        true,
        [],
        0,
        path,
    );
    const refresh = poll.refresh;
    useEffect(() => {
        window.addEventListener("iris-tutup", refresh);
        return () => window.removeEventListener("iris-tutup", refresh);
    }, [refresh]);
    const shut = poll.data?.shut === true;
    useEffect(() => {
        if (!shut) return;
        const timer = setInterval(() => isWriting() || location.reload(), LEAVE_MS);
        return () => clearInterval(timer);
    }, [shut]);

    // --- Actions ---
    function putAway(id: string) {
        const all = [...away.split(" "), id].slice(-10).join(" ");
        setAway(all);
        try {
            localStorage.setItem(AWAY, all);
        } catch {
            /* it comes back on the next page */
        }
    }

    // --- View ---
    if (!poll.data) return null;
    const { planned, announcement: a } = poll.data;
    const now = jamServer();
    const shown = (id: string) => !away.split(" ").includes(id);
    const close = (id: string) => (
        <button type="button" className="icon-btn icon-btn--sm" aria-label={t.away} onClick={() => putAway(id)}>
            <XIcon aria-hidden="true" />
        </button>
    );
    const soon = !!planned && planned.from - now < SOON_MS;
    return (
        <>
            {shut && <RailRow icon={<WrenchIcon aria-hidden="true" />} title={t.shut} text={t.shutText} role="alert" />}
            {planned && (soon || shown(`m${planned.from}`)) && (
                <RailRow
                    className={ROW}
                    icon={<WrenchIcon aria-hidden="true" />}
                    title={t.planned(whenWords(planned.from, now, lang))}
                    text={t.plannedText(planned.until === null ? null : whenWords(planned.until, now, lang))}
                >
                    {!soon && close(`m${planned.from}`)}
                </RailRow>
            )}
            {a && shown(`a${a.id}`) && (
                <RailRow
                    className={ROW}
                    icon={<MegaphoneIcon aria-hidden="true" />}
                    title={(lang === "en" && a.text.en) || a.text.id}
                    tone={a.tone}
                >
                    {close(`a${a.id}`)}
                </RailRow>
            )}
        </>
    );
}
