/**
 * After the session (mockup 04 selesai): the four things that are left, in the order they have to happen.
 * Pure: Console gathers the facts, SelesaiBar draws the steps.
 */
import { dict, localeOf } from "./app";
import { durasiSesi, SESI_CAP_MENIT } from "./jadwal";
import type { Lang } from "./kelas";
import { hariTanggal } from "./konsol-band";
import { kelompokLabel } from "./labels";
import type { StatusSeelabs } from "./seelabs";

export interface SelesaiFacts {
  tot: boolean;
  hadir: number;
  /** Marked Tidak Hadir. */
  absen: string[];
  /** Neither signed in nor marked, with their group; `bisa`: I may score it. */
  belumTercatat: { nama: string; g: number; nomor: number; bisa: boolean }[];
  groups: {
    id: number;
    nomor: number;
    /** Who scores it: me, nobody yet, or another Asisten. */
    milik: "saya" | "kosong" | "lain";
    terkirim: boolean;
    /** Null until SeeLabs has answered; a group marked as typed in by hand counts as "terkirim". */
    seelabs: StatusSeelabs | null;
    /** The code of the Asisten whose account it borrows. */
    pinjam: string | null;
  }[];
  /** The session's day (its 23:59 is the limit) and whether that has passed. */
  tanggal: string;
  lewat: boolean;
  umpan: { masuk: number; dari: number } | null;
  /** The tools were counted (Siapkan Sesi Berikutnya). */
  alat: boolean;
}

export type AksiSelesai =
  { k: "nilai"; g: number; nomor: number } | { k: "akun"; nomor: number } | { k: "lanjut" };

export interface Langkah {
  id: "rekap" | "nilai" | "seelabs" | "selesai";
  st: "done" | "now" | "";
  text: string;
  aksi?: AksiSelesai;
}

/** More groups than this are counted, not named: the room below shows which. */
const SEBUT_MAKS = 3;

const T = dict({
  id: {
    all: (n: number, x: string) => `Semua tercatat: ${n} hadir${x && `, ${x} tidak hadir`}.`,
    unmarked: (n: number, x: string) => `${n} hadir. ${x} belum ditandai Tidak Hadir.`,
    people: (n: number) => `${n} praktikan`,
    groups: (n: number) => `${n} kelompok`,
    unsent: (x: string, _n: number) => `${x} belum dikirim.`,
    due: "Batas 23:59.",
    past: (d: string) => `Batas ${d} 23:59 sudah lewat: tercatat Lupa Input Nilai.`,
    sent: "Semua kelompok sudah dikirim.",
    tot: "Sesi TOT tidak masuk SeeLabs.",
    loan: (k: string, x: string) => `Akun pinjaman ${k} masih di ${x}.`,
    need: (x: string, _n: number) => `${x} butuh akun SeeLabs pinjaman.`,
    unsaved: (x: string, _n: number) => `${x} belum tersimpan di SeeLabs.`,
    saved: "Semua tersimpan di SeeLabs.",
    feedback: (a: number, b: number) => `Umpan balik praktikan ${a} dari ${b}.`,
  },
  en: {
    all: (n: number, x: string) => `Everyone recorded: ${n} present${x && `, ${x} absent`}.`,
    unmarked: (n: number, x: string) => `${n} present. ${x} not marked absent yet.`,
    people: (n: number) => `${n} students`,
    groups: (n: number) => `${n} groups`,
    unsent: (x: string, _n: number) => `${x} not sent yet.`,
    due: "Due 23:59.",
    past: (d: string) => `The limit, ${d} 23:59, has passed: recorded as Lupa Input Nilai.`,
    sent: "Every group is sent.",
    tot: "TOT sessions do not go to SeeLabs.",
    loan: (k: string, x: string) => `${k}'s borrowed account is still on ${x}.`,
    need: (x: string, n: number) => `${x} ${n > 1 ? "need" : "needs"} a borrowed SeeLabs account.`,
    unsaved: (x: string, _n: number) => `${x} not saved in SeeLabs yet.`,
    saved: "Everything is saved in SeeLabs.",
    feedback: (a: number, b: number) => `Student feedback ${a} of ${b}.`,
  },
  zh: {
    all: (n: number, x: string) => `全部已记录：${n} 人出席${x && `，${x}缺席`}。`,
    unmarked: (n: number, x: string) => `${n} 人出席。${x}尚未标记缺席。`,
    people: (n: number) => `${n} 名学生`,
    groups: (n: number) => `${n} 个小组`,
    unsent: (x: string, _n: number) => `${x}尚未发送。`,
    due: "截止 23:59。",
    past: (d: string) => `截止时间 ${d} 23:59 已过：记为 Lupa Input Nilai。`,
    sent: "所有小组均已发送。",
    tot: "TOT 课次不进入 SeeLabs。",
    loan: (k: string, x: string) => `${k} 的借用账号仍在${x}。`,
    need: (x: string, _n: number) => `${x}需要借用 SeeLabs 账号。`,
    unsaved: (x: string, _n: number) => `${x}尚未保存到 SeeLabs。`,
    saved: "已全部保存到 SeeLabs。",
    feedback: (a: number, b: number) => `学生反馈 ${a}/${b}。`,
  },
});

type Grup = SelesaiFacts["groups"][number];

/** Names joined by "dan"; past SEBUT_MAKS they are counted by `banyak`. */
const sebut = (xs: string[], lang: Lang, banyak: (n: number) => string) =>
  xs.length > SEBUT_MAKS
    ? banyak(xs.length)
    : new Intl.ListFormat(localeOf(lang), { type: "conjunction" }).format(xs);
export const sebutKelompok = (nomor: number[], lang: Lang) =>
  sebut(
    nomor.map((n) => kelompokLabel(n, lang)),
    lang,
    T[lang].groups,
  );

/** The groups not sent yet (Kirim Nilai), by stored number. */
export const belumDikirim = (f: Pick<SelesaiFacts, "groups">): number[] =>
  f.groups.filter((g) => !g.terkirim).map((g) => g.nomor);

export function langkahSelesai(f: SelesaiFacts, lang: Lang): Langkah[] {
  const t = T[lang];
  const nama = (nomor: number[]) => sebutKelompok(nomor, lang);
  const orang = (xs: string[]) => sebut(xs, lang, t.people);
  const buka = (g?: { id: number; nomor: number }): AksiSelesai | undefined =>
    g && { k: "nilai", g: g.id, nomor: g.nomor };
  const milikku = (gs: Grup[]) => gs.find((g) => g.milik === "saya");

  const lolos = f.belumTercatat.find((x) => x.bisa);
  const rekap = f.belumTercatat.length
    ? {
        ok: false,
        text: t.unmarked(f.hadir, orang(f.belumTercatat.map((x) => x.nama))),
        aksi: buka(lolos && { id: lolos.g, nomor: lolos.nomor }),
      }
    : { ok: true, text: t.all(f.hadir, f.absen.length ? orang(f.absen) : "") };

  const unsent = f.groups.filter((g) => !g.terkirim);
  const batas = f.tot ? "" : ` ${f.lewat ? t.past(hariTanggal(f.tanggal, lang)) : t.due}`;
  const nilai = unsent.length
    ? {
        ok: false,
        text: t.unsent(nama(belumDikirim(f)), unsent.length) + batas,
        aksi: buka(milikku(unsent) ?? unsent.find((g) => g.milik === "kosong")),
      }
    : { ok: true, text: t.sent };

  const langkah = [
    rekap,
    nilai,
    seelabs(),
    {
      ok: f.alat,
      text: f.umpan ? t.feedback(f.umpan.masuk, f.umpan.dari) : "",
      aksi: { k: "lanjut" } as const,
    },
  ];
  const kini = langkah.findIndex((x) => !x.ok);
  return (["rekap", "nilai", "seelabs", "selesai"] as const).map((id, i) => ({
    id,
    st: langkah[i].ok ? "done" : i === kini ? "now" : "",
    text: langkah[i].text,
    aksi: langkah[i].aksi,
  }));

  function seelabs(): { ok: boolean; text: string; aksi?: AksiSelesai } {
    if (f.tot) return { ok: true, text: t.tot };
    if (f.groups.some((g) => g.seelabs === null)) return { ok: false, text: "" };
    const belum = f.groups.filter((g) => g.seelabs !== "terkirim");
    if (!belum.length) return { ok: true, text: t.saved };
    // A loan goes back only before Kirim Nilai: after it the robot sends through that account, and a changed account drops the job
    // for good. Once saved it is the Treasurer's record.
    const pinjaman = belum.filter((g) => g.pinjam && !g.terkirim);
    const pinjam = pinjaman.find((g) => g.milik === "saya") ?? pinjaman[0];
    if (pinjam)
      return {
        ok: false,
        text: t.loan(pinjam.pinjam!, kelompokLabel(pinjam.nomor, lang)),
        aksi: pinjam.milik === "saya" ? { k: "akun", nomor: pinjam.nomor } : undefined,
      };
    const butuh = belum.filter((g) => g.seelabs === "butuh_akun");
    if (butuh.length)
      return {
        ok: false,
        text: t.need(nama(butuh.map((g) => g.nomor)), butuh.length),
        aksi: buka(milikku(butuh)),
      };
    return { ok: false, text: t.unsaved(nama(belum.map((g) => g.nomor)), belum.length) };
  }
}

/** Until when a resumed session runs (the server's rule): its own end, or minute 150 once that has passed. Null: too late. */
export function lanjutSampai(
  s: { mulaiPada: string | null; durasiMenit?: number },
  now: number,
): { pada: number; menit: number } | null {
  if (!s.mulaiPada) return null;
  const mulai = Date.parse(s.mulaiPada);
  const lalu = (now - mulai) / 60_000;
  if (lalu >= SESI_CAP_MENIT) return null;
  const menit = lalu < durasiSesi(s) ? durasiSesi(s) : SESI_CAP_MENIT;
  return { pada: mulai + menit * 60_000, menit };
}
