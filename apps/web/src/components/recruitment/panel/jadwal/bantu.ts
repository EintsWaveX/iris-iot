/** What the tabs of Plotting share. */
import type { Lang } from "../../../../lib/language";
import { tanggalWib } from "../../../../lib/recruitment/gates";
import type { PlotBoardResponse, StageKey } from "../../../../lib/recruitment/types";

export type Slot = PlotBoardResponse["slots"][number];
export interface TabProps {
    lang: Lang;
    stage: StageKey;
    data: PlotBoardResponse;
    refresh(): void;
}

export const wib = (iso: string) => tanggalWib(new Date(iso));
export const depan = (nama: string) => nama.split(" ")[0] || nama;
/** "Selasa, 17 Nov" */
export const hariSingkat = (iso: string, lang: Lang) =>
    new Intl.DateTimeFormat(lang === "id" ? "id-ID" : "en-GB", {
        timeZone: "Asia/Jakarta",
        weekday: "long",
        day: "numeric",
        month: "short",
    }).format(new Date(iso));
/** The rooms by evening, in order. */
export function perHari(slots: readonly Slot[]): [string, Slot[]][] {
    const m = new Map<string, Slot[]>();
    for (const s of slots) m.set(wib(s.startsAt).tanggal, [...(m.get(wib(s.startsAt).tanggal) ?? []), s]);
    return [...m].sort(([a], [b]) => a.localeCompare(b));
}
export const bilang = (teks: string, nada: "ok" | "warn" | "danger" = "ok", undo?: () => void) =>
    window.Toast?.show(teks, nada, undo && { undo });
