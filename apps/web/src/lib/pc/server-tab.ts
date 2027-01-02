/** The address of the Server page: /servers?id=<PC>&dari=<where from>&tab=<tab>. */
export const TAB_SERVER = ["ring", "siap", "pemb", "atur", "kon"] as const;
export type TabServer = (typeof TAB_SERVER)[number];

/** v1 kept the tab in the hash; links in the Konsol, in Persiapan and in chats still do. */
const HASH = new Map<string, TabServer>([
    ["#siap", "siap"],
    ["#pengaturan", "atur"],
    ["#konsol", "kon"],
]);

export function bacaTab(search: string, hash: string): TabServer {
    const q = new URLSearchParams(search).get("tab");
    return TAB_SERVER.find((t) => t === q) ?? HASH.get(hash) ?? "ring";
}

export function alamatServer(id: number | null, tab: TabServer, dari: string | null): string {
    const q = new URLSearchParams();
    if (id) q.set("id", String(id));
    if (dari) q.set("dari", dari);
    if (id && tab !== "ring") q.set("tab", tab);
    const s = q.toString();
    return s && `?${s}`;
}
