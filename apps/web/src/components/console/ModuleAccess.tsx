/** What a session's More menu holds about the modules: which are open, and the slides' address. */
import { useEffect, useState, type ReactNode } from "react";
import { CaretRightIcon, LockSimpleIcon } from "@phosphor-icons/react";
import { getJson, jamMenit } from "../../lib/app";
import { setModuleAccess } from "../../lib/module/open-close";
import type { Lang } from "../../lib/language";
import { useDirektori } from "../../lib/team/people";
import { modulLabel } from "../../lib/labels";
import type { Strings } from "./strings";
import { dengar } from "../../lib/live/broadcast";
import TanpaHak, { useBolehJadwal } from "./prep/TanpaHak";
import { useSlides } from "../shell/SlidesDialog";
import { BAND } from "./bandStrings";
import Switch from "../ui/Switch";

export function useAkses() {
    const [terbuka, setTerbuka] = useState<number[]>([]);
    // Until the first answer the switches can't say anything true (they used
    // to show every module closed, then flip on).
    const [dimuat, setDimuat] = useState(false);
    /** Nothing loaded yet, and the last try failed. */
    const [gagal, setGagal] = useState(false);
    const [lagi, setLagi] = useState(0);
    const [meta, setMeta] = useState<{ diubahOleh: string | null; diubahPada: string | null }>({
        diubahOleh: null,
        diubahPada: null,
    });
    useEffect(() => {
        const load = () =>
            getJson<{ ok: boolean; terbuka: number[]; diubahOleh?: string; diubahPada?: string }>(
                "/api/session/akses?meta=1",
            )
                .then((d) => {
                    if (d.ok) {
                        setDimuat(true);
                        setGagal(false);
                        setTerbuka(d.terbuka);
                        setMeta({ diubahOleh: d.diubahOleh ?? null, diubahPada: d.diubahPada ?? null });
                    } else setGagal(true);
                })
                .catch(() => setGagal(true));
        load();
        window.addEventListener("iris:akses-berubah", load);
        // Another Asisten opening or closing a module (live updates).
        const lepas = dengar(["akses"], load);
        return () => {
            window.removeEventListener("iris:akses-berubah", load);
            lepas();
        };
    }, [lagi]);
    const [busy, setBusy] = useState<number | null>(null);
    async function flip(n: number, lang: Lang) {
        const open = !terbuka.includes(n);
        setBusy(n);
        setTerbuka((l) => (open ? [...l, n].sort() : l.filter((m) => m !== n)));
        await setModuleAccess(n, open, lang);
        setBusy(null);
    }
    return {
        terbuka,
        meta,
        dimuat,
        gagal: gagal && !dimuat,
        muat: () => setLagi((n) => n + 1),
        busy,
        flip,
    };
}

/* ------------------------------------------------------------------ slides */

/** The running module's slides: what the
 *  Praktikan see, with Open, and Manage for Preparation › Slides. */
export function DeckForm({
    t,
    lang,
    modul,
    slides: { list, loaded },
    onOpen,
    onManage,
}: {
    t: Strings;
    lang: Lang;
    modul: number;
    slides: ReturnType<typeof useSlides>;
    onOpen: () => void;
    onManage: () => void;
}) {
    return (
        <>
            <b className="px-1 font-display text-[1.05rem]">{BAND[lang].deckTitle(modulLabel(modul, lang))}</b>
            {!loaded ? null : list.length === 0 ? (
                <p className="small">{t.slidesNone}</p>
            ) : (
                <>
                    <ul className="rows">
                        {list.map((d) => (
                            <li key={d.url}>
                                <span>{d.namaBerkas}</span>
                                <span className="badge">{d.jenis === "tautan" ? "Canva" : "PDF"}</span>
                            </li>
                        ))}
                    </ul>
                    <button type="button" className="btn btn--small" onClick={onOpen}>
                        {t.slidesOpen}
                    </button>
                </>
            )}
            <button type="button" className="btn btn--ghost btn--small" onClick={onManage}>
                {t.slidesManage}
            </button>
        </>
    );
}

/* -------------------------------------------------------------- Lainnya */

/** One row of Lainnya: an icon tile, a line, a count and a caret; a locked row says why instead. */
export function MoreRow(p: {
    icon: ReactNode;
    title: string;
    sub?: string;
    n?: string;
    /** The count asks for something. */
    warn?: boolean;
    locked?: string;
    danger?: boolean;
    href?: string;
    onClick(): void;
}) {
    const body = (
        <>
            <span className="mrow__ic" aria-hidden="true">
                {p.icon}
            </span>
            <span className="mrow__b">
                <b>{p.title}</b>
                {p.locked ? (
                    <span className="mrow__why">
                        <LockSimpleIcon aria-hidden="true" />
                        {p.locked}
                    </span>
                ) : (
                    p.sub && <span>{p.sub}</span>
                )}
            </span>
            {p.n !== undefined && (
                <span className="n" data-tone={p.warn ? "warn" : undefined}>
                    {p.n}
                </span>
            )}
            {!p.locked && <CaretRightIcon aria-hidden="true" />}
        </>
    );
    const cls = p.danger ? "mrow mrow--danger" : "mrow";
    if (p.href)
        return (
            <a className={cls} href={p.href} target="_blank" rel="noopener noreferrer" onClick={p.onClick}>
                {body}
            </a>
        );
    return (
        <button
            type="button"
            className={cls}
            aria-disabled={p.locked ? true : undefined}
            onClick={p.locked ? undefined : p.onClick}
        >
            {body}
        </button>
    );
}

/** Akses Modul inside Lainnya: one switch per module, for the whole class at once. */
export function AccessPanel({ t, lang, akses }: { t: Strings; lang: Lang; akses: ReturnType<typeof useAkses> }) {
    const dir = useDirektori();
    const boleh = useBolehJadwal();
    const { terbuka, meta, dimuat, busy, flip } = akses;
    return (
        <>
            <b className="px-1 font-display text-[1.05rem]">{BAND[lang].akses}</b>
            {!boleh && <TanpaHak lang={lang} />}
            <ul className="access" aria-busy={!dimuat || undefined}>
                {[1, 2, 3, 4].map((n) => (
                    <li key={n}>
                        <span className="mod">{modulLabel(n, lang)}</span>
                        <span>{t.modulNama(n)}</span>
                        <Switch
                            checked={terbuka.includes(n)}
                            disabled={!boleh || !dimuat || busy === n}
                            aria-label={`${modulLabel(n, lang)} ${t.modulNama(n)}`}
                            onChange={() => void flip(n, lang)}
                        />
                    </li>
                ))}
            </ul>
            <p className="small">
                {t.accHint}
                {meta.diubahPada &&
                    meta.diubahOleh &&
                    ` ${t.accBy(dir.nama(meta.diubahOleh), jamMenit(meta.diubahPada, lang))}`}
            </p>
        </>
    );
}
