/**
 * The v2 site header (mockup 01-shell): brand, the role's links, the Asisten's Lab menu, a centred way in for a visitor,
 * and the util area (TOT pill, timer, account or Tampilan menu). HeaderFrame only draws; the practicum and recruitment
 * headers (PracticumHeader, RecruitmentHeader) bring the data. Menus: one open at a time; Esc, an outside click, a link
 * inside, or a page change closes them; a control marked data-keep (Keluar's first press) leaves its menu open.
 */
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import {
    CaretDownIcon,
    SlidersHorizontalIcon,
    BookOpenIcon,
    BroadcastIcon,
    CalendarBlankIcon,
    ClipboardTextIcon,
    ExamIcon,
    FlaskIcon,
    HouseIcon,
    ListNumbersIcon,
    SquaresFourIcon,
} from "@phosphor-icons/react";
import type { Lang } from "../../lib/kelas";
import { isActive, type LabRow, type NavLink } from "./nav";
import { SHELL } from "./shellStrings";
import { OPEN_DISPLAY } from "./DisplayRows";
import type { ComponentType } from "react";
import type { IconProps } from "@phosphor-icons/react";

/**
 * The phone's bottom bar (mockup 01-shell .tabbar): below 700px the header's links move here, each with an icon, and Lab
 * opens the Lab menu as a sheet above it. HeaderFrame renders it, so it shares the header's links and open menu.
 */
const ICON: Record<string, ComponentType<IconProps>> = {
    "/": HouseIcon,
    "/session": BroadcastIcon,
    "/preparation": ClipboardTextIcon,
    "/grading": ExamIcon,
    "/schedule": CalendarBlankIcon,
    "/dashboard": SquaresFourIcon,
    "/modules": BookOpenIcon,
    "/recruitment": HouseIcon,
    "/recruitment/panel": SlidersHorizontalIcon,
    "/recruitment?tab=jadwal": CalendarBlankIcon,
    "/recruitment#tahapan": ListNumbersIcon,
};

function TabBar({
    label,
    nav,
    current,
    mark,
    lab,
}: {
    label: string;
    nav: HeaderLink[];
    current: string;
    /** The link's badge or dot, as the header draws it */
    mark: (link: NavLink) => ReactNode;
    /** The Lab button: its label, current when a Lab page is on screen, its menu props and its dot */
    lab?: { label: string; here: boolean; button: object; dot?: ReactNode };
}) {
    return (
        <nav className="tabbar" aria-label={label}>
            {nav.map((l) => {
                const Icon = ICON[l.path] ?? BookOpenIcon;
                return (
                    <a
                        key={l.path}
                        href={l.href}
                        aria-current={isActive(l.path, current) ? "page" : undefined}
                        onClick={l.onClick}
                    >
                        <Icon aria-hidden="true" />
                        {l.label}
                        {mark(l)}
                    </a>
                );
            })}
            {lab && (
                <button type="button" aria-current={lab.here ? "page" : undefined} {...lab.button}>
                    <FlaskIcon aria-hidden="true" />
                    {lab.label}
                    {lab.dot}
                </button>
            )}
        </nav>
    );
}

export interface HeaderLink extends NavLink {
    onClick?: (e: MouseEvent<HTMLAnchorElement>) => void;
}

/** The path of the page on screen: the header persists across ClientRouter navigations, so its props go stale. */
export function usePath(initial: string): string {
    const [path, setPath] = useState(initial);
    useEffect(() => {
        const on = () => setPath(location.pathname);
        document.addEventListener("astro:page-load", on);
        return () => document.removeEventListener("astro:page-load", on);
    }, []);
    return path;
}

// A disclosure, not an ARIA menu (its rows are links, segmented choices and rules): focus goes to the first control
// inside when it opens, and back to the button that opened it on Esc.
const FOCUSABLE = "a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex='-1'])";

function usePop(displayMenu: string) {
    const [open, setOpen] = useState<string | null>(null);
    const opener = useRef<HTMLElement | null>(null);
    const isOpen = useRef(false);
    isOpen.current = open !== null;
    useEffect(() => {
        const close = () => setOpen(null);
        // after the click that asked has finished bubbling, or the outside-click rule would close it again
        const openDisplay = () => setTimeout(() => setOpen(displayMenu));
        const onClick = (e: Event) => {
            const el = e.target as Element | null;
            if (el?.closest?.("[data-pop], [data-keep]")) return;
            if (el?.closest?.(".menu") && !el.closest("a, .menu__link")) return; // a choice inside stays; a link goes
            close();
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "Escape" || !isOpen.current) return;
            close();
            opener.current?.focus();
        };
        document.addEventListener("click", onClick);
        document.addEventListener("keydown", onKey);
        document.addEventListener("astro:before-swap", close);
        window.addEventListener(OPEN_DISPLAY, openDisplay);
        return () => {
            window.removeEventListener(OPEN_DISPLAY, openDisplay);
            document.removeEventListener("click", onClick);
            document.removeEventListener("keydown", onKey);
            document.removeEventListener("astro:before-swap", close);
        };
    }, [displayMenu]);
    useEffect(() => {
        if (open) document.getElementById(open)?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    }, [open]);
    const button = (id: string) => ({
        "data-pop": id,
        "aria-controls": id,
        "aria-expanded": open === id,
        onClick: (e: MouseEvent<HTMLElement>) => {
            opener.current = e.currentTarget;
            setOpen((o) => (o === id ? null : id));
        },
    });
    const menu = (id: string, extra = "") => ({
        id,
        className: `menu${extra}${open === id ? " open" : ""}`,
    });
    return { open, button, menu };
}

function Mark({ link, t }: { link: NavLink; t: (typeof SHELL)["id"] }) {
    if (link.badge)
        return (
            <span className="nav__n" aria-label={link.note ?? t.tpWaiting(link.badge)}>
                {link.badge}
            </span>
        );
    if (link.dot)
        return (
            <i
                className={link.dot === "warn" ? "nav__dot bg-warn" : "nav__dot"}
                role="img"
                aria-label={link.note ?? t.sessionRunning}
            />
        );
    return null;
}

export function HeaderFrame({
    lang,
    brandHref,
    current,
    nav,
    lab,
    labDot,
    center,
    util,
    account,
    display,
}: {
    lang: Lang;
    brandHref: string;
    /** The bare path of the page on screen (barePath) */
    current: string;
    nav: HeaderLink[];
    lab?: LabRow[];
    /** Why the Lab menu has a warning dot (a Konsol request waiting) */
    labDot?: string;
    center?: ReactNode;
    util?: ReactNode;
    /** Signed in: the avatar and its menu */
    account?: { face: string; label: string; body: ReactNode };
    /** Signed out: the Tampilan menu's rows */
    display?: ReactNode;
}) {
    const t = SHELL[lang];
    const pop = usePop(account ? "m-account" : "m-display");
    const labBtn = useRef<HTMLButtonElement>(null);
    const [labLeft, setLabLeft] = useState(0);
    useEffect(() => {
        if (pop.open !== "m-lab" || !labBtn.current) return;
        setLabLeft(Math.min(labBtn.current.getBoundingClientRect().left, innerWidth - 348));
    }, [pop.open]);
    const labHere = lab?.some((r) =>
        isActive(new URL(r.href, "http://x").pathname.replace(/^\/(en)(?=\/)/, ""), current),
    );

    return (
        <header className="hdr">
            <div className="wrap h-16 flex items-center gap-[clamp(16px,2vw,40px)] max-desktop:gap-3">
                <a className="brand" href={brandHref}>
                    <img src="/brand/iris-logo-mark.webp" alt="IRIS Laboratory" width="198" height="90" />
                    <span>IRIS Laboratory</span>
                </a>
                <nav className="nav" aria-label={t.main}>
                    {nav.map((l) => (
                        <a
                            key={l.path}
                            href={l.href}
                            aria-current={isActive(l.path, current) ? "page" : undefined}
                            onClick={l.onClick}
                        >
                            {l.label}
                            <Mark link={l} t={t} />
                        </a>
                    ))}
                    {lab && lab.length > 0 && (
                        <button
                            type="button"
                            className="nav__more"
                            ref={labBtn}
                            aria-current={labHere ? "page" : undefined}
                            {...pop.button("m-lab")}
                        >
                            {t.lab}
                            <CaretDownIcon className="caret" aria-hidden="true" />
                            {labDot && <i className="nav__dot bg-warn" role="img" aria-label={labDot} />}
                        </button>
                    )}
                </nav>
                <div className="hdr__center">{center}</div>
                <div className="util">
                    {util}
                    {account && (
                        <div className="relative">
                            <button
                                type="button"
                                className="avatar"
                                aria-label={account.label}
                                {...pop.button("m-account")}
                            >
                                {account.face}
                            </button>
                            <div {...pop.menu("m-account")}>{account.body}</div>
                        </div>
                    )}
                    {!account && display && (
                        <div className="relative">
                            <button
                                type="button"
                                className="icon-btn"
                                aria-label={t.display}
                                {...pop.button("m-display")}
                            >
                                <SlidersHorizontalIcon aria-hidden="true" />
                            </button>
                            <div {...pop.menu("m-display")}>{display}</div>
                        </div>
                    )}
                </div>
            </div>
            {lab && lab.length > 0 && (
                <div {...pop.menu("m-lab", " menu--lab")} aria-label={t.lab} style={{ left: labLeft }}>
                    {lab.map((r, i) => (
                        <span key={r.href} style={{ display: "contents" }}>
                            {i > 0 && r.on !== undefined && <hr />}
                            <a className={r.on ? "labrow labrow--on" : "labrow"} href={r.href}>
                                <b>
                                    {r.label}
                                    {r.dot && <i className="nav__dot bg-warn" role="img" aria-label={r.dot} />}
                                </b>
                                <span>{r.desc}</span>
                            </a>
                        </span>
                    ))}
                </div>
            )}
            <TabBar
                label={t.main}
                nav={nav}
                current={current}
                mark={(l) => <Mark link={l} t={t} />}
                lab={
                    lab && lab.length > 0
                        ? {
                              label: t.lab,
                              here: !!labHere,
                              button: pop.button("m-lab"),
                              dot: labDot && <i className="nav__dot bg-warn" role="img" aria-label={labDot} />,
                          }
                        : undefined
                }
            />
        </header>
    );
}
