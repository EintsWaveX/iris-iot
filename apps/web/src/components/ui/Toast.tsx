/**
 * The toast host. Phase 8: mounted once, globally, from Base.astro (it used
 * to be on four pages only, so a toast raised on a module page or the
 * landing page silently went nowhere), and toasts can now carry one action,
 * normally "Urungkan" / "Undo" for a change that already applied.
 *
 * Anything on the page, including plain scripts that know nothing about
 * React, raises one with:
 *
 *   window.Toast?.show("Modul 3 dibuka.", "ok", {
 *     action: { label: "Urungkan", onClick: () => undo() },
 *   });
 *
 * or, for the usual case, `{ undo: () => undo() }`, which labels the button
 * Urungkan / Undo. A toast with an action stays up longer (7 s) and
 * pauses while hovered or focused, so there is time to reach the button.
 * v2 look (styles/v2/controls.css): the host carries its own .v2 wrapper, so it
 * is styled wherever it is mounted, a full-screen element included.
 */
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useFullscreenEl } from "./fullscreen";
import { CheckCircleIcon, InfoIcon, WarningIcon, XCircleIcon, XIcon } from "@phosphor-icons/react";
import { dict, pageLang } from "../../lib/app";
import { pasangLaporGalat } from "../../scripts/lapor-galat";

type Tone = "info" | "ok" | "warn" | "danger";

interface ToastAction {
    label: string;
    onClick: () => void;
}

interface ToastItem {
    id: number;
    message: string;
    tone: Tone;
    shown: boolean;
    action?: ToastAction;
    ms: number;
}

const UNDO = dict({ id: "Urungkan", en: "Undo" });

let nextId = 0;
/** A toast that waited longer than this for the island is dropped, not shown late. */
const ANTRE_MAKS_MS = 6000;

const ICON = {
    info: InfoIcon,
    ok: CheckCircleIcon,
    warn: WarningIcon,
    danger: XCircleIcon,
};

export default function Toast() {
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

    function hide(id: number) {
        const t = timers.current.get(id);
        if (t) clearTimeout(t);
        timers.current.delete(id);
        setToasts((prev) => prev.map((x) => (x.id === id ? { ...x, shown: false } : x)));
        setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 400);
    }

    function arm(id: number, ms: number) {
        const old = timers.current.get(id);
        if (old) clearTimeout(old);
        timers.current.set(
            id,
            setTimeout(() => hide(id), ms),
        );
    }

    // This island is on every page, so the page's error reporter starts here.
    useEffect(pasangLaporGalat, []);

    useEffect(() => {
        function show(
            message: string,
            tone: Tone = "info",
            opts?: { action?: ToastAction; duration?: number; undo?: () => void },
        ) {
            const id = nextId++;
            const action = opts?.undo ? { label: UNDO[pageLang()], onClick: opts.undo } : opts?.action;
            const ms = opts?.duration ?? (action ? 7000 : 4000);
            setToasts((prev) => [...prev.slice(-3), { id, message, tone, shown: false, action, ms }]);
            requestAnimationFrame(() =>
                requestAnimationFrame(() =>
                    // hide() drops the timer: a toast closed within these two frames stays closed.
                    setToasts((prev) =>
                        prev.map((t) => (t.id === id && timers.current.has(id) ? { ...t, shown: true } : t)),
                    ),
                ),
            );
            arm(id, ms);
        }
        window.Toast = { show };
        // What was raised while this island was still waiting for idle (public/theme-init.js).
        const antre = window.__toastAntre ?? [];
        window.__toastAntre = [];
        for (const m of antre) if (Date.now() - m.t < ANTRE_MAKS_MS) show(...m.a);
        const map = timers.current;
        return () => {
            // Between this island leaving (a navigation) and the next page's idle hydration, toasts queue again.
            window.__toastAntre ??= [];
            const q = window.__toastAntre;
            window.Toast = { show: (...a) => void q.push({ t: Date.now(), a }) };
            map.forEach((t) => clearTimeout(t));
        };
    }, []);

    // While something is full screen (Konsol PC) or a modal dialog is open, toasts show inside it: the browser makes
    // everything outside a modal <dialog> inert and paints it under the dialog's backdrop.
    const fs = useFullscreenEl();
    const modal = useOpenModal();
    const host = (
        <div className="v2">
            <div className="toast-host" id="toast-host" aria-live="polite" aria-atomic="false">
                {toasts.map((t) => {
                    const Icon = ICON[t.tone];
                    return (
                        <div
                            key={t.id}
                            className="toast"
                            data-tone={t.tone}
                            data-shown={t.shown ? "yes" : undefined}
                            // A toast floats over whatever dialog, drawer or popover is open.
                            // Radix closes those on any pointer-down or focus that lands
                            // outside them, so stop both here: pressing a toast (or its X)
                            // must never reach the layer underneath and dismiss it.
                            onPointerDown={(e) => e.nativeEvent.stopPropagation()}
                            onMouseEnter={() => {
                                const x = timers.current.get(t.id);
                                if (x) clearTimeout(x);
                            }}
                            onMouseLeave={() => timers.current.has(t.id) && arm(t.id, 2500)}
                            onFocus={(e) => {
                                e.nativeEvent.stopPropagation();
                                const x = timers.current.get(t.id);
                                if (x) clearTimeout(x);
                            }}
                        >
                            <Icon className="toast__icon" size={18} aria-hidden="true" />
                            <p className="toast__msg">{t.message}</p>
                            {t.action && (
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    onClick={() => {
                                        // Once: the button stays under the pointer while the toast leaves, and a second Urungkan could make a second event.
                                        const terbuka = timers.current.has(t.id);
                                        hide(t.id);
                                        if (terbuka) t.action?.onClick();
                                    }}
                                >
                                    {t.action.label}
                                </button>
                            )}
                            <button
                                type="button"
                                className="icon-btn icon-btn--sm"
                                aria-label={{ id: "Tutup", en: "Close" }[pageLang()]}
                                onClick={() => hide(t.id)}
                            >
                                <XIcon size={16} aria-hidden="true" />
                            </button>
                        </div>
                    );
                })}
            </div>
        </div>
    );
    // A dialog taken off the page while still open changes no attribute, so the hook still names it: ask again, one may be open under it.
    const layer = (modal && (modal.isConnected ? modal : topModal())) ?? fs;
    return layer ? createPortal(host, layer) : host;
}

const topModal = () => [...document.querySelectorAll<HTMLDialogElement>("dialog:modal")].at(-1) ?? null;

/** The topmost open modal <dialog>, if any; showModal() and close() flip its open attribute. */
function useOpenModal(): HTMLDialogElement | null {
    const [el, setEl] = useState<HTMLDialogElement | null>(null);
    useEffect(() => {
        const on = () => setEl(topModal());
        const watch = new MutationObserver(on);
        watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });
        on();
        return () => watch.disconnect();
    }, []);
    return el;
}
