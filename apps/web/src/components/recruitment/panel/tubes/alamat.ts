/** A page inside Tubes that belongs to one group (its description, a sheet), kept in the panel's address so Back closes it. */
import { useEffect, useState } from "react";
import { PANEL_TAB_EVENT } from "../../../../lib/recruitment/panel-tab";

/** The state is null on purpose: Astro's router then leaves Back to us. */
export function useGrupTerbuka(
    kunci: "grup" | "lembar",
): [number | null, (id: number | null, oleh?: string) => void, string | null] {
    const q = (k: string) => (typeof location === "undefined" ? null : new URLSearchParams(location.search).get(k));
    const baca = () => {
        const n = Number(q(kunci));
        return Number.isInteger(n) && n > 0 ? n : null;
    };
    const [kini, setKini] = useState(baca);
    useEffect(() => {
        const on = () => setKini(baca());
        window.addEventListener(PANEL_TAB_EVENT, on);
        window.addEventListener("popstate", on);
        return () => {
            window.removeEventListener(PANEL_TAB_EVENT, on);
            window.removeEventListener("popstate", on);
        };
    }, []);
    const buka = (id: number | null, oleh?: string) => {
        const u = new URL(location.href);
        if (id) u.searchParams.set(kunci, String(id));
        else u.searchParams.delete(kunci);
        // Whose sheet, when it is not the reader's own.
        if (kunci === "lembar" && oleh) u.searchParams.set("oleh", oleh);
        else if (kunci === "lembar") u.searchParams.delete("oleh");
        if (u.href !== location.href) history.pushState(null, "", u);
        window.dispatchEvent(new Event(PANEL_TAB_EVENT));
    };
    return [kini, buka, q("oleh")];
}
