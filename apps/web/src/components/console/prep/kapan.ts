import { jamMenit, tanggalPanjang } from "../../../lib/app";
import { jamServer } from "../../../lib/clock";
import type { Lang } from "../../../lib/language";

const hari = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });

/** "22:23" today, else with its day: a bare time from last week would read as today's. */
export function kapan(iso: string, lang: Lang): string {
    const tgl = hari(Date.parse(iso));
    return tgl === hari(jamServer()) ? jamMenit(iso, lang) : `${tanggalPanjang(tgl, lang)}, ${jamMenit(iso, lang)}`;
}
