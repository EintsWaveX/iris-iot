/**
 * The praktikan's session mini-bar (Phase 8), under the nav on every page
 * while a session runs: which module, time left, the announcement bell and
 * the way into the session for someone who has not joined it.
 *
 * - Announcements used to be a toast on the dashboard only, so a student on
 *   a module page missed them. The bell keeps this session's announcements
 *   (the API holds only the latest; earlier ones are remembered in
 *   localStorage per session) with an unread dot, and a new one also raises
 *   a toast and pulses the bell on whatever page the student is on.
 * - Time warnings at 30 and 10 minutes left, once each per session.
 */
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { BellIcon, PresentationChartIcon, SignInIcon } from "@phosphor-icons/react";
import * as RadixPopover from "@radix-ui/react-popover";
import type { PollState } from "../../lib/hooks";
import { MODUL_SINGKAT, dict, href, jamMenit, menitBerjalan, useTick, type SesiNow } from "../../lib/app";
import { durasiSesi } from "../../lib/jadwal";
import type { Lang } from "../../lib/kelas";
import { kelompokLabel, modulLabel } from "../../lib/labels";
import KodeMasuk from "./KodeMasuk";
import { useSlides } from "./slidesData";
import { openSignIn } from "../../lib/signin";
import { Paged } from "../ui/Pager";

const loadSlides = () => import("./SlidesDialog");
const SlidesDialog = lazy(loadSlides);

const T = dict({
    id: {
        region: "Sesi berjalan",
        left: (m: number) => `sisa ${m} menit`,
        bell: "Pengumuman",
        slides: "Presentasi",
        none: "Belum ada pengumuman di sesi ini.",
        ikut: "Ikut Praktikum",
        ikutS: "Ikut",
        newAnn: "Pengumuman baru",
        warn30: "Sisa 30 menit. Mulai rapikan pekerjaanmu.",
        warn10: "Sisa 10 menit. Unduh berkas dan simpan pekerjaanmu sekarang.",
        open: "Buka modul",
        warnLine: "Unduh berkas dan simpan pekerjaanmu",
        kelas: "Internasional",
    },
    en: {
        region: "Running session",
        left: (m: number) => `${m} minutes left`,
        bell: "Announcements",
        slides: "Slides",
        none: "No announcements in this session yet.",
        ikut: "Join the Practicum",
        ikutS: "Join",
        newAnn: "New announcement",
        warn30: "30 minutes left. Start wrapping up.",
        warn10: "10 minutes left. Download your file and save your work now.",
        open: "Open module",
        warnLine: "Download your file and save your work",
        kelas: "International",
    },
});

interface Ann {
    pada: string;
    pesan: string;
}

function keyFor(s: SesiNow) {
    return `iris-ann-${s.tanggal}-${s.slot ?? s.mulai}`;
}

function readList(k: string): { list: Ann[]; seen: string | null } {
    try {
        const v = JSON.parse(localStorage.getItem(k) || "{}");
        return { list: Array.isArray(v.list) ? v.list : [], seen: v.seen ?? null };
    } catch {
        return { list: [], seen: null };
    }
}

function writeList(k: string, list: Ann[], seen: string | null) {
    try {
        localStorage.setItem(k, JSON.stringify({ list, seen }));
    } catch {
        /* storage blocked: the bell still shows the latest one */
    }
}

export default function SessionMiniBar({
    lang,
    now,
    proyektor = false,
    kelompok = null,
}: {
    lang: Lang;
    now: PollState<SesiNow | null>;
    /** The Praktikan's own group; a move this session (dipindahKe) wins. */
    kelompok?: number | null;
    /** Projector mode: an Asisten shows the Praktikan view; the join button stays out. */
    proyektor?: boolean;
}) {
    const t = T[lang];
    const s = now.data;
    const tick = useTick(30_000);
    const [anns, setAnns] = useState<Ann[]>([]);
    const [seen, setSeen] = useState<string | null>(null);
    const [pulse, setPulse] = useState(false);
    const first = useRef(true);
    // The slides, reachable from every page during a session (2026-10-06).
    const slides = useSlides(s?.modul, s !== null);
    const [slidesOpen, setSlidesOpen] = useState(false);
    // The dialog (and the PDF viewer inside it) is fetched at the first look
    // at the button, and kept once opened so closing it still animates.
    const [slidesSeen, setSlidesSeen] = useState(false);
    useEffect(() => {
        if (slidesOpen) setSlidesSeen(true);
    }, [slidesOpen]);

    // Sticky things below (the module stepper) sit under this bar.
    const barRef = useRef<HTMLDivElement | null>(null);
    useEffect(() => {
        const el = barRef.current;
        const root = document.documentElement;
        if (!el || typeof ResizeObserver === "undefined") {
            root.style.setProperty("--minibar-h", "0px");
            return;
        }
        const ro = new ResizeObserver(() => root.style.setProperty("--minibar-h", `${el.offsetHeight}px`));
        ro.observe(el);
        return () => {
            ro.disconnect();
            root.style.setProperty("--minibar-h", "0px");
        };
    }, [s !== null]);

    // Announcement history + new-announcement toast.
    useEffect(() => {
        if (!s) return;
        const k = keyFor(s);
        const stored = readList(k);
        let list = stored.list;
        if (s.pengumuman && s.pengumumanPada && !list.some((a) => a.pada === s.pengumumanPada)) {
            list = [{ pada: s.pengumumanPada, pesan: s.pengumuman }, ...list].slice(0, 20);
            writeList(k, list, stored.seen);
            if (!first.current || !stored.seen) {
                window.Toast?.show(`${t.newAnn}: ${s.pengumuman}`, "info", { duration: 8000 });
                setPulse(true);
                setTimeout(() => setPulse(false), 2400);
            }
        }
        first.current = false;
        setAnns(list);
        setSeen(stored.seen);
    }, [s, t.newAnn]);

    // Time warnings, once each per session.
    const durasi = s ? durasiSesi(s) : 0;
    const left = s ? Math.max(0, durasi - menitBerjalan(s.mulaiPada, tick)) : null;
    useEffect(() => {
        if (!s || left === null) return;
        for (const [mark, msg] of [
            [10, t.warn10],
            [30, t.warn30],
        ] as const) {
            if (left <= mark && left > 0) {
                const k = `iris-warn-${s.tanggal}-${s.slot}-${mark}`;
                try {
                    if (localStorage.getItem(k)) continue;
                    localStorage.setItem(k, "1");
                } catch {
                    /* ignore */
                }
                window.Toast?.show(msg, "warn", { duration: 9000 });
                break;
            }
        }
    }, [left, s, t.warn10, t.warn30]);

    if (!s) return null;
    // Not signed in to this session (2026-10-07): another slot's is none of
    // their business; their own offers to join it.
    const belumIkut = s.milikSaya === false;
    if (belumIkut && s.bisaIkut === false) return null;

    const unread = anns.length > 0 && anns[0].pada !== seen;
    const urgent = left !== null && left <= 10;
    const warn = left !== null && left <= 30;

    const group = s.dipindahKe ?? kelompok;
    return (
        <div
            ref={barRef}
            className="minibar"
            role="region"
            aria-label={t.region}
            data-urgent={urgent ? "yes" : undefined}
        >
            <div className="wrap minibar__in">
                <a className="minibar__mod" href={href(lang, `/modules/${s.modul}`)} aria-label={t.open}>
                    <b>
                        {modulLabel(s.modul, lang)}
                        {group ? ` · ${kelompokLabel(group, lang)}` : ` · ${MODUL_SINGKAT[s.modul]}`}
                    </b>
                </a>
                <span>
                    {warn ? <b className="text-warn">{t.warnLine}</b> : left !== null && t.left(left)}
                    {s.kelas === "internasional" && ` · ${t.kelas}`}
                </span>
                <span className="minibar__acts">
                    {proyektor && s.kodeMasuk && <KodeMasuk kode={s.kodeMasuk} lang={lang} besar />}
                    {!proyektor && belumIkut && (
                        <button
                            type="button"
                            className="btn btn--small btn--primary"
                            onClick={() => openSignIn(undefined, { ikut: true })}
                        >
                            <SignInIcon size={18} aria-hidden="true" />
                            {t.ikut}
                        </button>
                    )}
                    {slides.list.length > 0 && (
                        <button
                            type="button"
                            className="icon-btn"
                            aria-label={t.slides}
                            title={t.slides}
                            onClick={() => setSlidesOpen(true)}
                            onPointerEnter={() => void loadSlides()}
                            onFocus={() => void loadSlides()}
                        >
                            <PresentationChartIcon size={20} aria-hidden="true" />
                        </button>
                    )}
                    <RadixPopover.Root
                        onOpenChange={(o) => {
                            if (o && anns[0]) {
                                setSeen(anns[0].pada);
                                writeList(keyFor(s), anns, anns[0].pada);
                            }
                        }}
                    >
                        <RadixPopover.Trigger asChild>
                            <button
                                type="button"
                                className="icon-btn minibar__bell"
                                data-pulse={pulse ? "yes" : undefined}
                                aria-label={`${t.bell}${unread ? " (1)" : ""}`}
                            >
                                <BellIcon size={20} aria-hidden="true" />
                                {unread && <i className="nav__dot bg-warn" aria-hidden="true" />}
                            </button>
                        </RadixPopover.Trigger>
                        {/* No portal: the panel stays inside .v2, where its rules live */}
                        <RadixPopover.Content
                            className="minibar__pop"
                            align="end"
                            sideOffset={10}
                            collisionPadding={12}
                        >
                            <b>{t.bell}</b>
                            {anns.length === 0 ? (
                                <p className="small">{t.none}</p>
                            ) : (
                                <Paged items={anns} id="pengumuman" size={5} lang={lang}>
                                    {(hal) => (
                                        <ol className="minibar__list">
                                            {hal.map((a) => (
                                                <li key={a.pada} data-new={a === anns[0] && unread ? "yes" : undefined}>
                                                    <span className="num">{jamMenit(a.pada, lang)}</span>
                                                    <span>{a.pesan}</span>
                                                </li>
                                            ))}
                                        </ol>
                                    )}
                                </Paged>
                            )}
                        </RadixPopover.Content>
                    </RadixPopover.Root>
                </span>
            </div>
            {(slidesOpen || slidesSeen) && (
                <Suspense fallback={null}>
                    <SlidesDialog
                        open={slidesOpen}
                        onOpenChange={setSlidesOpen}
                        list={slides.list}
                        modul={s.modul}
                        lang={lang}
                    />
                </Suspense>
            )}
        </div>
    );
}
