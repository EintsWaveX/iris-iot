import { useEffect } from "react";
import type { Slot } from "./Minggu";

/** Arriving at one slot (the Konsol's link, Buka Per Modul): brought into view, lit for a moment and focused. */
export function useFokusSlot(fokus: Slot | null, di: string) {
    useEffect(() => {
        const el = fokus && document.querySelector<HTMLElement>(`${di}[data-slot="${fokus.hari}-${fokus.slot}"]`);
        if (!el) return;
        el.scrollIntoView({ block: "center" });
        el.focus({ preventScroll: true });
        el.dataset.fokus = "";
        const id = setTimeout(() => delete el.dataset.fokus, 3200);
        return () => clearTimeout(id);
    }, [fokus, di]);
}

/** What a tab with unsaved edits leaves for the page: it asks before another tab, semester or slot opens. */
export interface Jaga {
    body: string;
    simpan: () => Promise<boolean>;
    /** Drops the edits, for a tab that stays open underneath. */
    buang?: () => void;
}
export function useJaga(jaga: React.RefObject<Jaga | null>, isi: Jaga | null) {
    useEffect(() => {
        jaga.current = isi;
        return () => {
            jaga.current = null;
        };
    });
}
