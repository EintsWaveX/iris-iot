/** Every part of the panel (mockup 14): the overview parts, the stages in the order of the Oprec with where each stands, and what is managed. On a phone it is a strip. */
import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";
import {
    CalendarBlankIcon,
    CheckIcon,
    ExamIcon,
    KeyIcon,
    SquaresFourIcon,
    StarIcon,
    UsersThreeIcon,
} from "@phosphor-icons/react";
import { localeOf } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { bukaBagian, type PanelTab } from "../../../lib/recruitment/panel-tab";
import type { Catatan, RelRow } from "../../../lib/recruitment/rel";
import { REC } from "../recruitmentStrings";
import { PN } from "./panelStrings";

const ATAS = [
    ["ringkasan", SquaresFourIcon],
    ["kalender", CalendarBlankIcon],
    ["kandidat", UsersThreeIcon],
] as const;
const KELOLA = [
    ["bank", ExamIcon],
    ["panitia", KeyIcon],
] as const;

/** "9 Des" */
const pendek = (iso: string, lang: Lang) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString(localeOf(lang), {
        day: "numeric",
        month: "short",
        timeZone: "UTC",
    });

export function kataCatatan(c: Catatan, lang: Lang): string {
    const t = PN[lang].rel;
    if (c.jenis === "lolos") return t.lolos(c.n);
    if (c.jenis === "hadir") return t.hadir(c.n);
    if (c.jenis === "minta") return t.minta(c.n);
    if (c.jenis === "terkunci") return t.terkunci;
    if (c.jenis === "belumDikunci") return t.belumDikunci;
    if (c.jenis === "mulai") return t.mulai(pendek(c.tanggal, lang));
    const k = REC[lang].kind[c.kind];
    return c.jenis === "hariIni" ? t.hariIni(k) : `${k} ${pendek(c.tanggal, lang)}`;
}

export default function Rel({
    lang,
    tabs,
    tahap,
    tab,
    n,
}: {
    lang: Lang;
    tabs: readonly PanelTab[];
    tahap: readonly RelRow[];
    tab: PanelTab;
    n: number | undefined;
}) {
    const t = PN[lang].rel,
        nama = REC[lang].nav;
    const nav = useRef<HTMLElement>(null);
    // A phone's strip scrolls sideways and a low screen's rail down: the open part must not stay out of sight.
    useEffect(() => {
        const el = nav.current,
            kini = el?.querySelector<HTMLElement>("[aria-current]");
        if (!el || !kini) return;
        const a = el.getBoundingClientRect(),
            b = kini.getBoundingClientRect();
        el.scrollBy(b.left - a.left - (el.clientWidth - b.width) / 2, b.top - a.top - (el.clientHeight - b.height) / 2);
    }, [tab, tabs.length]);
    const buka = (e: MouseEvent, k: PanelTab) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        bukaBagian(k);
    };
    const baris = (k: PanelTab, tanda: ReactNode, ekor?: ReactNode) =>
        tabs.includes(k) && (
            <a key={k} href={`?bagian=${k}`} aria-current={k === tab ? "page" : undefined} onClick={(e) => buka(e, k)}>
                {tanda}
                <span>{nama[k]}</span>
                {ekor}
            </a>
        );
    const kelola = KELOLA.filter(([k]) => tabs.includes(k));
    return (
        <nav className="pan-rel" aria-label={t.label} ref={nav}>
            <div className="pan-rel__g">
                {ATAS.map(([k, I]) =>
                    baris(
                        k,
                        <I aria-hidden="true" />,
                        k === "kandidat" && n !== undefined && <span className="n">{n}</span>,
                    ),
                )}
            </div>
            <p className="t-label text-muted mt-4 mb-1 px-3 max-desktop:hidden">{nama.tahapan}</p>
            <div className="pan-rel__g">
                {tahap.map((r) =>
                    baris(
                        r.id,
                        <span className="pan-tanda" data-st={r.tanda} role="img" aria-label={t[r.tanda]}>
                            {r.tanda === "sudah" ? (
                                <CheckIcon aria-hidden="true" />
                            ) : r.tanda === "kini" ? (
                                <StarIcon aria-hidden="true" />
                            ) : (
                                <i />
                            )}
                        </span>,
                        r.catatan && <span className="small">{kataCatatan(r.catatan, lang)}</span>,
                    ),
                )}
            </div>
            {kelola.length > 0 && <p className="t-label text-muted mt-4 mb-1 px-3 max-desktop:hidden">{nama.kelola}</p>}
            {kelola.length > 0 && (
                <div className="pan-rel__g">{kelola.map(([k, I]) => baris(k, <I aria-hidden="true" />))}</div>
            )}
        </nav>
    );
}
