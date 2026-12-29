/**
 * The Konsol band's decisions (mockup 04): what the time left reads, where the timeline puts things, the Perpanjang
 * bounds, the Ada Masalah? summary and the Akhiri Sesi count. Pure, so the band only draws them.
 */
import { jamMenit, localeOf } from "./app";
import type { Lang } from "./kelas";
import { SESI_CAP_MENIT } from "./jadwal";
import { durasiPalingPendek } from "./sesi-mulai";

/** Seconds left of a session that started at `mulaiPada` and lasts `durasiMenit`; never below 0. */
export function sisaDetik(mulaiPada: string | null, durasiMenit: number, now: number): number {
  const mulai = mulaiPada ? Date.parse(mulaiPada) : now;
  return Math.max(0, Math.round((mulai + durasiMenit * 60_000 - now) / 1000));
}

/** "01:12:40". */
export function jamSisa(detik: number): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(detik / 3600))}:${p(Math.floor(detik / 60) % 60)}:${p(detik % 60)}`;
}

const hariFormat = new Map<string, Intl.DateTimeFormat>();
/** "Selasa, 1 Des" from an ISO date ("2026-12-01"). */
export function hariTanggal(iso: string, lang: Lang): string {
  const locale = localeOf(lang);
  let f = hariFormat.get(locale);
  if (!f)
    hariFormat.set(
      locale,
      (f = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "short" })),
    );
  return f.format(new Date(`${iso.slice(0, 10)}T00:00:00`));
}

export interface Mark {
  t: number;
  label: string;
  warn?: boolean;
}

/** Where the timeline puts things, in percent of the start to the 150-minute cap (what Perpanjang can reach). */
export function timeline(mulai: number, durasiMenit: number, marks: Mark[], now: number) {
  const span = Math.max(durasiMenit, SESI_CAP_MENIT) * 60_000;
  const pct = (t: number) =>
    Math.round(Math.min(100, Math.max(0, ((t - mulai) / span) * 100)) * 10) / 10;
  return {
    end: pct(mulai + durasiMenit * 60_000),
    nowPct: pct(now),
    marks: [...marks]
      .sort((a, b) => a.t - b.t)
      .map((m) => ({ t: m.t, label: m.label, warn: !!m.warn, pct: pct(m.t) })),
  };
}

/** "A, B dan C" (en "A, B and C", zh "A、B 和 C"). */
function gabung(xs: string[], lang: Lang): string {
  if (xs.length < 2) return xs.join("");
  const [head, last] = [xs.slice(0, -1), xs[xs.length - 1]];
  return lang === "zh"
    ? `${head.join("、")} 和 ${last}`
    : `${head.join(", ")} ${lang === "en" ? "and" : "dan"} ${last}`;
}

/** Ada Masalah?'s checks ([ok, label, text]): the ones that need a look, then one line naming everything normal. */
export function ringkasCek(sys: [boolean, string, string][], lang: Lang) {
  const ok = sys.filter(([v]) => v).map(([, l]) => l);
  return {
    warn: sys.filter(([v]) => !v).map(([, l, t]) => [l, t] as [string, string]),
    ok: ok.length ? `${gabung(ok, lang)} ${lang === "zh" ? "正常" : "normal"}` : null,
  };
}

const PJG = {
  id: {
    antara: (a: number, b: number) => `Antara ${a} dan ${b} menit.`,
    sama: "sesuai jadwal",
    lama: (n: number) => `${n} menit lebih lama`,
    awal: (n: number) => `${n} menit lebih awal`,
  },
  en: {
    antara: (a: number, b: number) => `Between ${a} and ${b} minutes.`,
    sama: "as scheduled",
    lama: (n: number) => `${n} minutes longer`,
    awal: (n: number) => `${n} minutes earlier`,
  },
  zh: {
    antara: (a: number, b: number) => `${a} 到 ${b} 分钟之间。`,
    sama: "按计划",
    lama: (n: number) => `延长 ${n} 分钟`,
    awal: (n: number) => `提前 ${n} 分钟`,
  },
};

/** Perpanjang (mockup 04 d-perpanjang): a typed or stepped length checked against 15 minutes past now and the
 *  150-minute cap (the API's bacaDurasiBaru), with the end time and how it differs from the session's length now. */
export function perpanjang(
  len: number,
  berjalan: number,
  mulaiPada: string,
  durasi: number,
  lang: Lang,
) {
  const p = PJG[lang];
  const min = durasiPalingPendek(berjalan);
  const ok = Number.isInteger(len) && len >= min && len <= SESI_CAP_MENIT;
  const end = jamMenit(new Date(Date.parse(mulaiPada) + len * 60_000));
  const d = len - durasi;
  return {
    ok,
    note: ok ? null : p.antara(min, SESI_CAP_MENIT),
    end,
    diff: d === 0 ? p.sama : d > 0 ? p.lama(d) : p.awal(-d),
  };
}
