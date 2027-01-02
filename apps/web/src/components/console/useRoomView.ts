/**
 * What is open in the Konsol's room: the lens, a group and its tab, one blank compared across the groups, the score table.
 * The address follows (#k3, #matrix, #table), so a reload and a shared link open the same; the keys 1 to 9, 0 and Esc work
 * here, and on a narrow screen the side is a sheet that the browser's Back closes.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { href } from "../../lib/app";
import type { Lens } from "../../lib/console/room";
import type { Part } from "../../lib/console/tasks";
import { useMinWidth } from "../../lib/hooks";
import type { Lang } from "../../lib/language";
import { shortcutsOn } from "../../lib/prefs";
import { tampil } from "../../lib/session/group-number";
import { prepHref, type PrepTab } from "../../lib/session/preparation";
import type { GoTo, Kolom } from "./RunBoard";
import type { GroupRow, View } from "./types";

// ===== Helpers =====

function readHash(): {
    view?: View;
    group?: number;
    cmd?: string;
    seelabs?: boolean;
    tot?: boolean;
    prep?: PrepTab;
} {
    const h = location.hash.replace(/^#/, "");
    // #persiapan (or #persiapan=akses) and #tot: older links to Preparation
    // and Mode TOT, which have their own pages.
    const pr = /^persiapan(?:=(roster|akses|brief|kode|slides|skema|server))?$/.exec(h);
    if (pr) return { prep: (pr[1] as PrepTab | undefined) ?? "roster" };
    if (h === "tot") return { tot: true };
    if (h === "prep") return { prep: "roster" };
    if (h === "board" || h === "table" || h === "matrix") return { view: h };
    // #seelabs (the Account page's "Cara Pakai"; older links name a tab).
    if (/^seelabs(=\w+)?$/.test(h)) return { seelabs: true };
    const g = /^k([1-9]|10)$/.exec(h);
    if (g) return { view: "board", group: Number(g[1]) };
    const c = /^cmd=(\w+)$/.exec(h);
    if (c) return { cmd: c[1] };
    return {};
}

function isTypingTarget(t: EventTarget | null): boolean {
    const el = t as HTMLElement | null;
    if (!el) return false;
    return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

// ===== Hook =====

/** `onCommand`: what an address asks for outside the room (#cmd=announce, #seelabs). It is read once, so it may only set state. */
export function useRoomView({
    lang,
    ended,
    running,
    groups,
    kolom,
    onCommand,
}: {
    lang: Lang;
    /** An ended session was asked for when the page opened: it starts on its scores. */
    ended: boolean;
    /** A session is in view, so the keys work. */
    running: boolean;
    groups: GroupRow[] | null;
    kolom: Kolom[];
    onCommand(cmd: string): void;
}) {
    // The room's lens, and one blank compared across every group (its question code)
    const [lens, setLens] = useState<Lens>(ended ? "nilai" : "semua");
    const [blank, setBlank] = useState<string | null>(null);
    const [table, setTable] = useState(
        () => typeof location !== "undefined" && new URLSearchParams(location.search).has("tabel"),
    );
    // The open group, its tab, and the blank to bring into view there
    const [sel, setSel] = useState<number | null>(null);
    const [tab, setTab] = useState<Part>(ended ? "nilai" : "blank");
    const [fokus, setFokus] = useState<string | null>(null);
    // The group number a link asked for (#k3), until the groups are here.
    const [mau, setMau] = useState<number | null>(null);
    const wide = useMinWidth(1100);

    // The four v1 views as places: the matrix is the Blank lens, the table a sheet over the room.
    const go = useCallback((v: View) => {
        setTable(v === "table");
        if (v === "matrix") setLens("blank");
        if (v === "board") {
            setSel(null);
            setBlank(null);
        }
        history.replaceState(history.state, "", `#${v}`);
    }, []);

    const pick = useCallback(
        (id: number | null, part?: Part) => {
            setSel(id);
            setBlank(null);
            setFokus(null);
            if (part) setTab(part);
            const nomor = groups?.find((g) => g.id === id)?.nomor;
            history.replaceState(history.state, "", nomor ? `#k${tampil(nomor)}` : "#board");
        },
        [groups],
    );
    useEffect(() => {
        if (mau === null || !groups) return;
        const g = groups.find((k) => tampil(k.nomor) === mau);
        if (g) pick(g.id);
        setMau(null);
    }, [mau, groups, pick]);

    // Where the feed, a drawer or the comparison leads: a view, a group, its tab and one blank.
    const goTo = useCallback(
        (o: GoTo) => {
            if (o.g === undefined) return go(o.view ?? "board");
            pick(o.g, o.tab);
            setFokus(o.b ?? null);
            requestAnimationFrame(() =>
                document.querySelector(".side")?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
            );
        },
        [go, pick],
    );

    const pickLens = useCallback((l: Lens) => {
        setLens(l);
        if (l !== "blank") setBlank(null);
        if (l !== "semua") setTab(l);
    }, []);

    // What the side shows: a blank or a group that is no longer in the session shows nothing.
    const kolomBlank = kolom.find((k) => k.soal === blank) ?? null;
    const selGroup = groups?.find((g) => g.id === sel) ?? null;
    // Closes what is on top at the right: the comparison first, then the group, and what opened it takes the focus back.
    const closeSide = useCallback(() => {
        const asal = kolomBlank ? `.bh[data-soal="${kolomBlank.soal}"]` : `.desk__open[data-g="${sel}"]`;
        if (kolomBlank) setBlank(null);
        else pick(null);
        requestAnimationFrame(() => document.querySelector<HTMLElement>(asal)?.focus({ preventScroll: true }));
    }, [kolomBlank, sel, pick]);
    const sideOpen = !!(kolomBlank || selGroup);
    // As a sheet it covers the room, so the focus goes into it.
    useEffect(() => {
        if (sideOpen && !wide) document.querySelector<HTMLElement>(".side__close")?.focus();
    }, [sideOpen, wide, sel, blank]);
    // As a sheet it is a step of its own in the history, so Back closes it and stays in the Konsol.
    const tutup = useRef(closeSide);
    tutup.current = closeSide;
    useEffect(() => {
        if (!sideOpen || wide) return;
        const kini = location.href;
        history.replaceState(history.state, "", "#board");
        history.pushState({ lembar: true }, "", kini);
        const mundur = () => tutup.current();
        window.addEventListener("popstate", mundur);
        return () => {
            window.removeEventListener("popstate", mundur);
            if (history.state?.lembar) history.back();
        };
    }, [sideOpen, wide]);
    // Each group and each part starts at its top.
    useEffect(() => {
        document.querySelector(".side")?.scrollTo(0, 0);
    }, [sel, blank, tab]);

    // Hash routing (views, #k3, #cmd=announce from the palette elsewhere).
    useEffect(() => {
        const apply = () => {
            const h = readHash();
            if (h.group) setMau(h.group);
            else if (h.view) go(h.view);
            if (h.cmd) onCommand(h.cmd);
            if (h.seelabs) onCommand("seelabs");
            if (h.prep) location.replace(prepHref(lang, null, h.prep));
            if (h.tot) location.replace(href(lang, "/tot"));
        };
        apply();
        // A link to this page's own #... (the Mode TOT banner, the readiness
        // chips) did nothing here: the site router moves the address with
        // pushState, which fires no hashchange. Apply it directly.
        const onClick = (e: MouseEvent) => {
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const a = (e.target as Element | null)?.closest?.("a[href]");
            if (!(a instanceof HTMLAnchorElement) || a.target || !a.hash) return;
            const u = new URL(a.href);
            if (u.origin !== location.origin || u.pathname !== location.pathname) return;
            e.preventDefault();
            history.pushState(null, "", u.pathname + u.search + u.hash);
            apply();
        };
        document.addEventListener("click", onClick, true);
        window.addEventListener("hashchange", apply);
        return () => {
            document.removeEventListener("click", onClick, true);
            window.removeEventListener("hashchange", apply);
        };
    }, []);

    // Keys 1-9, 0 for Group 10, and Esc.
    useEffect(() => {
        const on = (e: KeyboardEvent) => {
            if (!running || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
            if (document.querySelector("[role=dialog], dialog[open]")) return;
            const el = e.target as HTMLElement | null;
            if (isTypingTarget(el) && (el as HTMLInputElement).type !== "checkbox") return;
            if (e.key === "Escape" && sideOpen) {
                e.preventDefault();
                return closeSide();
            }
            if (/^[0-9]$/.test(e.key) && shortcutsOn()) {
                const nomor = e.key === "0" ? 10 : Number(e.key);
                const g = groups?.find((k) => tampil(k.nomor) === nomor);
                if (g) {
                    e.preventDefault();
                    pick(g.id);
                }
            }
        };
        window.addEventListener("keydown", on);
        return () => window.removeEventListener("keydown", on);
    }, [running, groups, pick, sideOpen, closeSide]);

    /** As a sheet the side covers the room, so Tab goes round inside it. */
    function jagaTab(e: ReactKeyboardEvent<HTMLElement>) {
        if (e.key !== "Tab" || wide || !sideOpen || (e.target as Element).closest("dialog")) return;
        const f = [...e.currentTarget.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea")].filter(
            (x) => x.tabIndex >= 0 && !x.matches(":disabled") && x.getClientRects().length > 0,
        );
        if (document.activeElement !== (e.shiftKey ? f[0] : f.at(-1))) return;
        e.preventDefault();
        (e.shiftKey ? f.at(-1) : f[0])?.focus();
    }

    /** An ended session opens on its scores, nothing else open. */
    const showEnded = useCallback((withTable: boolean) => {
        setSel(null);
        setBlank(null);
        setLens("nilai");
        setTab("nilai");
        setTable(withTable);
    }, []);

    return {
        ...{ lens, pickLens, blank, setBlank, kolomBlank, table, setTable },
        ...{ sel, selGroup, pick, goTo, go, tab, setTab, fokus, setFokus },
        ...{ wide, sideOpen, closeSide, jagaTab, showEnded },
    };
}
