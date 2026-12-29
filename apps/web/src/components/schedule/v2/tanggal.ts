/** Dates as the schedule says them. */
import { localeOf } from "../../../lib/app";
import { hariIniWib } from "../../../lib/jadwal";
import { hariDariTanggal } from "../../../lib/jadwal-parser";
import { jamServer } from "../../../lib/jam";
import type { Lang } from "../../../lib/kelas";
import { tri } from "../../../lib/labels";
import { seninDari } from "../../../lib/penugasan-modul";
import { tambahHari } from "../../../lib/tp";

const tulis = (lang: Lang, d: string, opt: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(localeOf(lang), { timeZone: "UTC", ...opt }).format(
    new Date(`${d}T00:00:00Z`),
  );

/** Today by the server's clock. */
export const hariIni = (): string => hariIniWib(jamServer());

/** This week's Monday; on a Sunday the one ahead, as the module rule reads it. */
export function seninKini(): string {
  const senin = seninDari(hariIni());
  return hariDariTanggal(hariIni()) === 0 ? tambahHari(senin, 7) : senin;
}

/** "7 sampai 12 Desember", and with both months "30 November sampai 5 Desember". */
export function rentang(lang: Lang, a: string, b: string): string {
  const satu = a.slice(0, 7) === b.slice(0, 7);
  return `${tulis(lang, a, satu ? { day: "numeric" } : { day: "numeric", month: "long" })} ${tri(lang, "sampai", "to", "至")} ${tulis(lang, b, { day: "numeric", month: "long" })}`;
}

/** "Senin, 14 Desember" */
export const hariTanggal = (lang: Lang, d: string): string =>
  tulis(lang, d, { weekday: "long", day: "numeric", month: "long" });
