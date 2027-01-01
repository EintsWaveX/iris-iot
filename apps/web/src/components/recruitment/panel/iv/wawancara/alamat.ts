/** The open interview sheet in the panel's address: whose, which step, to read only, and from which Cutting. */
import { useEffect, useState } from "react";
import { CUT_STAGES, type CutStage } from "../../../../../lib/recruitment/types";
import { PANEL_TAB_EVENT } from "../../../../../lib/recruitment/panel-tab";

export interface BukaLembar {
    id: number;
    /** A question group's key, "simpul" or "putus"; empty: the start */
    langkah: string;
    lihat: boolean;
    dari: CutStage | null;
}

function baca(): BukaLembar | null {
    if (typeof location === "undefined") return null;
    const q = new URLSearchParams(location.search),
        id = Number(q.get("lembar"));
    return Number.isInteger(id) && id > 0
        ? {
              id,
              langkah: q.get("langkah") ?? "",
              lihat: q.get("lihat") === "1",
              dari: CUT_STAGES.find((s) => s === q.get("dari")) ?? null,
          }
        : null;
}

/** The state is null on purpose: Astro's router then leaves Back to us. */
export function useLembarTerbuka(): [BukaLembar | null, (x: Partial<BukaLembar> | null) => void] {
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
    /** Another sheet (or none) is a new entry for Back; a step of the same sheet is not. */
    const buka = (x: Partial<BukaLembar> | null) => {
        const u = new URL(location.href),
            nu = x && { langkah: "", ...(x.id === undefined || x.id === kini?.id ? kini : null), ...x };
        for (const [k, v] of Object.entries({
            lembar: nu?.id,
            langkah: nu?.langkah,
            lihat: nu?.lihat ? 1 : "",
            dari: nu?.dari,
        }))
            if (v) u.searchParams.set(k, String(v));
            else u.searchParams.delete(k);
        if (u.href !== location.href) history[nu?.id === kini?.id ? "replaceState" : "pushState"](null, "", u);
        window.dispatchEvent(new Event(PANEL_TAB_EVENT));
    };
    return [kini, buka];
}
