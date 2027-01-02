/**
 * Which part of /recruitment/panel is open, and which tab of a stage: `?bagian=tes&tab=cutting` or `tab=nilai`. This is the only
 * place that knows the names. Switching parts never reloads the page, and Back walks through them. v1 had one
 * Cutting part for every stage (`?bagian=cutting&cut=tes_tulis`); those addresses open that stage's Cutting tab.
 */
import { useEffect, useRef, useState } from "react";
import { adaBelumSimpan } from "../unsaved.js";
import { CUT_STAGES, type CutStage } from "./types.js";
import { alamatTerakhir, catatAlamat } from "./url-state.js";

export const PANEL_TABS = [
    "ringkasan",
    "kalender",
    "kandidat",
    "berkas",
    "firstmeet",
    "plotting",
    "wawancara",
    "mengajar",
    "tubes",
    "penerimaan",
    "tes",
    "bank",
    "panitia",
] as const;
export type PanelTab = (typeof PANEL_TABS)[number];

const PANEL_TAB_EVENT = "rec:bagian";

function isPanelTab(v: unknown): v is PanelTab {
    return typeof v === "string" && (PANEL_TABS as readonly string[]).includes(v);
}

/** A place in the panel: the part, and for a stage its Cutting tab, or the scores of Tes Tulis. */
export interface Alamat<T = PanelTab> {
    tab: T;
    sub: "cutting" | "nilai" | null;
}

/** Where a stage's Cutting is; Berkas is nothing but its Cutting. */
export const alamatCutting = (stage: CutStage): Alamat =>
    stage === "berkas" ? { tab: "berkas", sub: null } : { tab: stage === "tes_tulis" ? "tes" : stage, sub: "cutting" };

/** The place named in the address; `tab` is null when it names none. */
export function bacaAlamat(
    search: string = typeof location === "undefined" ? "" : location.search,
): Alamat<PanelTab | null> {
    const q = new URLSearchParams(search);
    const v = q.get("bagian");
    if (v === "cutting") {
        const c = q.get("cut");
        return alamatCutting((CUT_STAGES as readonly unknown[]).includes(c) ? (c as CutStage) : "berkas");
    }
    if (!isPanelTab(v)) return { tab: null, sub: null };
    const sub = q.get("tab");
    return { tab: v, sub: sub === "cutting" || (sub === "nilai" && v === "tes") ? sub : null };
}

type Tanya = (ke: () => void) => void;
let tanya: Tanya | null = null;
/** Runs `ke` now, or after the page asked whether what is typed here may go. */
export const pergi = (ke: () => void): void => (tanya && adaBelumSimpan() ? tanya(ke) : ke());

/** Opens a place without leaving the page; `lain` sets more of the address (null removes). */
export function bukaBagian(tab: PanelTab, sub: Alamat["sub"] = null, lain: Record<string, string | null> = {}): void {
    const kini = bacaAlamat();
    const ke = () => pindah(tab, sub, lain);
    if (kini.tab === tab && kini.sub === sub) ke();
    else pergi(ke);
}

function pindah(tab: PanelTab, sub: Alamat["sub"], lain: Record<string, string | null>): void {
    const u = new URL(location.href);
    // What another part kept in the address (its filter, its open room) means nothing here.
    if (bacaAlamat(u.search).tab !== tab) u.search = "";
    u.searchParams.set("bagian", tab);
    u.searchParams.delete("cut");
    if (sub) u.searchParams.set("tab", sub);
    else u.searchParams.delete("tab");
    for (const [k, v] of Object.entries(lain))
        if (v === null) u.searchParams.delete(k);
        else u.searchParams.set(k, v);
    keAlamat(u);
}

/** Writes the panel's address, as a step for Back or in place, and tells the parts. The state is null on purpose: Astro's router then leaves Back to us. */
export function keAlamat(u: URL, ganti = false): void {
    if (u.href !== location.href) history[ganti ? "replaceState" : "pushState"](null, "", u);
    window.dispatchEvent(new Event(PANEL_TAB_EVENT));
}

/** What `baca` finds in the address, kept in step with it. */
export function useDariAlamat<T>(baca: () => T): T {
    const [kini, setKini] = useState(baca);
    useEffect(() => {
        const on = () => setKini(baca);
        window.addEventListener(PANEL_TAB_EVENT, on);
        window.addEventListener("popstate", on);
        return () => {
            window.removeEventListener(PANEL_TAB_EVENT, on);
            window.removeEventListener("popstate", on);
        };
    }, []);
    return kini;
}

/**
 * The open place, kept in step with the address; null until the page has read it. Back with something unsaved stays where
 * it is and calls `tertahan`: another part would take the typed text with it. A press on another part asks first (`bertanya`).
 */
export function useAlamat(tertahan: () => void, bertanya: Tanya): Alamat<PanelTab | null> | null {
    const bilang = useRef(tertahan);
    bilang.current = tertahan;
    const soal = useRef(bertanya);
    soal.current = bertanya;
    const [tab, setTab] = useState<Alamat<PanelTab | null> | null>(null);
    useEffect(() => {
        const on = () => {
            catatAlamat();
            setTab(bacaAlamat());
        };
        const kembali = (e: Event) => {
            if (!adaBelumSimpan()) return on();
            // Before Astro's router and the parts hear of it.
            e.stopImmediatePropagation();
            history.pushState(null, "", alamatTerakhir());
            bilang.current();
        };
        // The first entry carries the router's own state: Back to it went through the router, which hears it before `kembali`.
        history.replaceState(null, "", location.href);
        on();
        tanya = (ke) => soal.current(ke);
        window.addEventListener(PANEL_TAB_EVENT, on);
        window.addEventListener("popstate", kembali, true);
        return () => {
            tanya = null;
            window.removeEventListener(PANEL_TAB_EVENT, on);
            window.removeEventListener("popstate", kembali, true);
        };
    }, []);
    return tab;
}

/** The address of a part, for a link. `prefix` is "" or "/en". */
export const alamatBagian = (prefix: string, tab: PanelTab) => `${prefix}/recruitment/panel?bagian=${tab}`;
