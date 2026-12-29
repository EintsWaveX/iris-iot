/**
 * What each desk of the Konsol's room says (mockup 04): one sentence per lens and its tone, the part the desk opens, and
 * the lens counts. Pure: Room draws it, Console gathers the facts. The tone is the group's state, never its colour.
 */
import { dict, jamMenit } from "./app";
import type { Lang } from "./kelas";

export type Lens = "semua" | "blank" | "data" | "nilai" | "anggota";
export type Tone = "" | "ok" | "warn";
export interface Say {
  text: string;
  tone: Tone;
}
/** One blank of one group: right, wrong (with its wrong tries) or empty. */
export interface Cell {
  label: string;
  state: "b" | "w" | "e";
  tries: number;
}
/** What is known about a group. A null part has not loaded: the desk says less rather than something false. */
export interface DeskFacts {
  /** Takes part in this session. */
  aktif: boolean;
  cells: Cell[] | null;
  benar: number;
  total: number;
  members: { nama: string; hadir: boolean }[];
  data: { count: number; delayMs: number | null; terakhir: string | null } | null;
  /** The assistant's code; null when nobody holds the group. */
  owner: string | null;
  mine: boolean;
  /** Its assistant is expected and has not come. */
  ownerAbsent: boolean;
  scores: { terisi: number; total: number; terkirim: string | null } | null;
  /** Its SeeLabs account still has to be picked. */
  butuhAkun: boolean;
  /** The class has ended. */
  berakhir?: boolean;
}

/** Minutes of silence after which a board that was sending counts as stopped. */
// shortcut: fixed at 3 minutes, move it to the Konsol's settings when a page for them exists (DECISIONS 31)
export const BERHENTI_MENIT = 3;
/** Wrong tries that make a blank worth walking over for. */
const MACET = 3;

const T = dict({
  id: {
    off: "Tidak ikut sesi ini",
    stopped: (j: string) => `Papan berhenti sejak ${j}`,
    allRight: "Semua blank benar",
    stuck: (b: string, n: number) => `Salah di Blank ${b}, ${n} kali`,
    behindAlone: "Tertinggal, asisten belum hadir",
    behind: (a: number, b: number) => `Tertinggal, ${a}/${b} blank benar`,
    noOwner: "Belum ada asisten",
    ownerAbsent: "Asisten belum hadir",
    never: "Papan belum pernah mengirim",
    right: (a: number, b: number) => `${a}/${b} blank benar`,
    blank: (a: number, b: number) => `${a}/${b} benar`,
    wrong: (b: string, n: number) => `, ${b} salah ${n} kali`,
    sends: "Mengirim",
    toEnd: "Mengirim sampai sesi selesai",
    delay: (n: number) => `, delay ${n} ms`,
    since: (j: string) => `Berhenti sejak ${j}`,
    neverSent: "Belum pernah mengirim",
    loadData: "Memuat data…",
    loadScores: "Memuat nilai…",
    filled: (a: number, b: number) => `${a}/${b} terisi`,
    unsent: ", belum dikirim",
    account: ", pilih akun SeeLabs",
    by: (k: string) => `, diisi ${k}`,
    free: ", belum dipegang",
    sent: (j: string) => `Terkirim ${j}`,
    here: (a: number, b: number) => `${a}/${b} masuk`,
    notYet: (n: string) => `, ${n} belum`,
  },
  en: {
    off: "Not in this session",
    stopped: (j: string) => `Board stopped at ${j}`,
    allRight: "Every blank right",
    stuck: (b: string, n: number) => `Blank ${b} wrong ${n} times`,
    behindAlone: "Behind, assistant not here yet",
    behind: (a: number, b: number) => `Behind, ${a}/${b} blanks right`,
    noOwner: "No assistant yet",
    ownerAbsent: "Assistant not here yet",
    never: "Board has never sent",
    right: (a: number, b: number) => `${a}/${b} blanks right`,
    blank: (a: number, b: number) => `${a}/${b} right`,
    wrong: (b: string, n: number) => `, ${b} wrong ${n === 1 ? "once" : `${n} times`}`,
    sends: "Sending",
    toEnd: "Sent until the session ended",
    delay: (n: number) => `, delay ${n} ms`,
    since: (j: string) => `Stopped at ${j}`,
    neverSent: "Has never sent",
    loadData: "Loading data…",
    loadScores: "Loading scores…",
    filled: (a: number, b: number) => `${a}/${b} filled`,
    unsent: ", not sent yet",
    account: ", pick a SeeLabs account",
    by: (k: string) => `, scored by ${k}`,
    free: ", nobody holds it",
    sent: (j: string) => `Sent ${j}`,
    here: (a: number, b: number) => `${a}/${b} signed in`,
    notYet: (n: string) => `, not yet: ${n}`,
  },
  zh: {
    off: "不参加这节课",
    stopped: (j: string) => `开发板从 ${j} 起停止发送`,
    allRight: "填空全部正确",
    stuck: (b: string, n: number) => `填空 ${b} 错了 ${n} 次`,
    behindAlone: "进度落后，助教还没到",
    behind: (a: number, b: number) => `进度落后，填空 ${a}/${b} 正确`,
    noOwner: "还没有助教",
    ownerAbsent: "助教还没到",
    never: "开发板还没有发送过",
    right: (a: number, b: number) => `填空 ${a}/${b} 正确`,
    blank: (a: number, b: number) => `${a}/${b} 正确`,
    wrong: (b: string, n: number) => `，${b} 错 ${n} 次`,
    sends: "正在发送",
    toEnd: "一直发送到课程结束",
    delay: (n: number) => `，延迟 ${n} ms`,
    since: (j: string) => `从 ${j} 起停止`,
    neverSent: "还没有发送过",
    loadData: "正在加载数据…",
    loadScores: "正在加载分数…",
    filled: (a: number, b: number) => `已填 ${a}/${b}`,
    unsent: "，还没发送",
    account: "，请选择 SeeLabs 账号",
    by: (k: string) => `，由 ${k} 评分`,
    free: "，还没有人负责",
    sent: (j: string) => `已发送 ${j}`,
    here: (a: number, b: number) => `${a}/${b} 已登录`,
    notYet: (n: string) => `，${n} 还没到`,
  },
});

const has = (d: DeskFacts) => (d.data?.count ?? 0) > 0;
/** A board last heard from at `terakhir` has stopped sending. */
export const berhenti = (terakhir: string | null | undefined, now: number) =>
  !!terakhir && now - Date.parse(terakhir) >= BERHENTI_MENIT * 60_000;
const stopped = (d: DeskFacts, now: number) => has(d) && berhenti(d.data!.terakhir, now);
const allRight = (d: DeskFacts) => d.total > 0 && d.benar >= d.total;
const here = (d: DeskFacts) => d.members.filter((m) => m.hadir).length;
/** The most tried wrong blank; the later one on a tie. */
const worst = (d: DeskFacts) =>
  (d.cells ?? [])
    .filter((c) => c.state === "w")
    .reduce<Cell | null>((a, c) => (a && a.tries > c.tries ? a : c), null);

/** What a desk is judged against: the room's median of right blanks, whether any board has sent at all, and whether half
 *  of its students are in (before that, an empty seat is normal). */
export function roomOf(desks: DeskFacts[]): { median: number; anySent: boolean; halfIn: boolean } {
  const on = desks.filter((d) => d.aktif);
  const xs = on.map((d) => d.benar).sort((a, b) => a - b);
  const mid = xs.length >> 1;
  return {
    median: !xs.length ? 0 : xs.length % 2 ? xs[mid] : (xs[mid - 1] + xs[mid]) / 2,
    anySent: on.some(has),
    halfIn: on.reduce((n, d) => n + 2 * here(d) - d.members.length, 0) >= 0,
  };
}

/** The room has to be at least two blanks in before anyone is behind. */
const behind = (d: DeskFacts, median: number) => median >= 2 && d.benar < median / 2;

export function deskSays(
  d: DeskFacts,
  room: ReturnType<typeof roomOf>,
  now: number,
  lang: Lang,
): Record<Lens, Say> & { part: Exclude<Lens, "semua"> } {
  const t = T[lang];
  const say = (text: string, tone: Tone = ""): Say => ({ text, tone });
  if (!d.aktif) {
    const off = say(t.off);
    return { semua: off, blank: off, data: off, nilai: off, anggota: off, part: "anggota" };
  }
  const w = worst(d);
  const stuck = !!w && w.tries >= MACET;
  const late = behind(d, room.median);
  const stop = stopped(d, now);

  const [semua, part]: [Say, Exclude<Lens, "semua">] = allRight(d)
    ? [say(t.allRight, "ok"), "nilai"]
    : stop
      ? [say(t.stopped(jamMenit(d.data!.terakhir!)), "warn"), "data"]
      : stuck
        ? [say(t.stuck(w.label, w.tries), "warn"), "blank"]
        : late
          ? [say(d.ownerAbsent ? t.behindAlone : t.behind(d.benar, d.total), "warn"), "blank"]
          : !d.owner
            ? [say(t.noOwner, "warn"), "blank"]
            : d.ownerAbsent
              ? [say(t.ownerAbsent, "warn"), "blank"]
              : d.data && !has(d) && room.anySent
                ? [say(t.never), "data"]
                : [say(t.right(d.benar, d.total)), "blank"];

  const data = !d.data
    ? say(t.loadData)
    : !has(d)
      ? say(t.neverSent)
      : stop
        ? say(t.since(jamMenit(d.data.terakhir!)), "warn")
        : d.berakhir
          ? say(t.toEnd, "ok")
          : say(t.sends + (d.data.delayMs === null ? "" : t.delay(d.data.delayMs)), "ok");

  const s = d.scores;
  const nilai = !s
    ? say(t.loadScores)
    : s.terkirim
      ? say(t.sent(jamMenit(s.terkirim)), "ok")
      : say(
          t.filled(s.terisi, s.total) +
            (d.butuhAkun ? t.account : d.mine ? t.unsent : d.owner ? t.by(d.owner) : t.free),
          d.butuhAkun ? "warn" : s.total > 0 && s.terisi >= s.total ? "ok" : "",
        );

  const absent = d.members.filter((m) => !m.hadir).map((m) => m.nama.split(" ")[0]);
  return {
    semua,
    part,
    blank: say(
      t.blank(d.benar, d.total) + (w ? t.wrong(w.label, w.tries) : ""),
      allRight(d) ? "ok" : stuck || late ? "warn" : "",
    ),
    data,
    nilai,
    anggota: say(
      t.here(here(d), d.members.length) +
        (absent.length && absent.length < d.members.length ? t.notYet(absent.join(", ")) : ""),
      absent.length && room.halfIn ? "warn" : "",
    ),
  };
}

/** The number each lens wears. Nilai counts the groups I hold (all of them when I hold none); null while it loads. */
export function lensCounts(
  desks: DeskFacts[],
  now: number,
): Record<Exclude<Lens, "semua">, { n: string; warn: boolean } | null> {
  const on = desks.filter((d) => d.aktif);
  const room = roomOf(on);
  const sum = (f: (d: DeskFacts) => number) => on.reduce((a, d) => a + f(d), 0);
  const warn = (lens: Lens) => on.some((d) => deskSays(d, room, now, "id")[lens].tone === "warn");
  const mine = on.some((d) => d.mine) ? on.filter((d) => d.mine) : on;
  return {
    blank: { n: `${sum((d) => d.benar)}/${sum((d) => d.total)}`, warn: warn("blank") },
    data: on.some((d) => !d.data)
      ? null
      : {
          n: `${on.filter((d) => has(d) && !stopped(d, now)).length}/${on.length}`,
          warn: warn("data"),
        },
    nilai: mine.some((d) => !d.scores)
      ? null
      : { n: `${mine.filter((d) => d.scores!.terkirim).length}/${mine.length}`, warn: false },
    anggota: { n: `${sum(here)}/${sum((d) => d.members.length)}`, warn: warn("anggota") },
  };
}

/** A line that says something went wrong. */
export const GALAT = /Error\b|Exception\b|Traceback|gagal|failed|terputus|disconnect/i;
/** Why a board went quiet, from the lines its laptop mirrors (`t` is ms since midnight): the newest one that is an error. */
export function sebabSerial(
  baris: { t: number; teks: string }[],
): { jam: string; teks: string } | null {
  const b = baris.findLast((x) => GALAT.test(x.teks));
  if (!b) return null;
  const m = Math.floor(b.t / 60_000);
  return {
    jam: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`,
    teks: b.teks.trim(),
  };
}
