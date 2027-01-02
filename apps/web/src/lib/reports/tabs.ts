/** The tabs of Laporan (/reports), in order, and the address they live at: ?tab=ring. */
export const TAB_LAPORAN = ["sesi", "ring", "as", "kej", "bayar", "audit"] as const;
export type TabLaporan = (typeof TAB_LAPORAN)[number];

/** v1 kept the tab in the hash; links on other pages and in chats still do. */
const HASH = new Map<string, TabLaporan>([
    ["#ringkasan", "ring"],
    ["#lab", "ring"],
    ["#beban", "as"],
    ["#kejadian", "kej"],
    ["#bayar", "bayar"],
    ["#audit", "audit"],
]);

export function bacaTabLaporan(search: string, hash: string): TabLaporan {
    const q = new URLSearchParams(search).get("tab");
    return TAB_LAPORAN.find((t) => t === q) ?? HASH.get(hash) ?? "sesi";
}

export const alamatTab = (tab: TabLaporan): string => (tab === "sesi" ? "" : `?tab=${tab}`);
