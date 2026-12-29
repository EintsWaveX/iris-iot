/** Reports data in the browser (Phase 9 Stage 6b): the session rows every
 *  tab reads, the incident log lines as sentences, and exports. */
import { useCallback, useEffect, useState } from "react";
import { getJson, postJson, tanggalPanjang } from "../../lib/app";
import { unduhCsv } from "../../lib/csv";
import { slotToMulai } from "../../lib/jadwal";
import { kelasLabel, kelompokLabel, menitLabel, modulLabel } from "../../lib/labels";
import type { Kejadian, SesiLaporan } from "../../lib/laporan";
import { isKelas, type Lang } from "../../lib/kelas";
import { unduhPdf, type BagianPdf } from "../../lib/pdf";
import { unduhXlsx } from "../../lib/xlsx";
import { useSiaran } from "../../lib/siaran";

/** `tot`: Mode TOT's practice sessions instead of the real ones; the API
 *  never mixes the two. */
export function useRiwayat(enabled = true, tot = false) {
  const [data, setData] = useState<{ tot: boolean; rows: SesiLaporan[] } | null>(null);
  const [fail, setFail] = useState(false);
  const load = useCallback(async () => {
    try {
      const d = await getJson<{ ok: boolean; sesi?: SesiLaporan[] }>(
        tot ? "/api/session/riwayat?tot=1" : "/api/session/riwayat",
      );
      if (!d.ok) throw new Error("riwayat");
      setData({ tot, rows: d.sesi ?? [] });
      setFail(false);
    } catch {
      setFail(true);
    }
  }, [tot]);
  useEffect(() => {
    if (enabled) void load();
  }, [enabled, load]);
  // Not "laporan": no row holds a note or a report, and every pause in writing one announces it.
  useSiaran(["sesi", "nilai", "umpan"], () => void load(), enabled, 3_000);
  return { rows: data?.tot === tot ? data.rows : null, fail, load };
}

export type Riwayat = ReturnType<typeof useRiwayat>;

export function kirim<T = { ok: boolean; kode?: string }>(url: string, body: unknown) {
  return postJson<T & { ok: boolean; kode?: string }>(url, body).catch(
    () => ({ ok: false, kode: "jaringan" }) as T & { ok: boolean; kode?: string },
  );
}

/** "Kamis, 1 Oktober 2026 · Slot 3" (or the start time for a makeup). */
export function labelSesi(s: Pick<SesiLaporan, "tanggal" | "slot" | "mulai">, lang: Lang): string {
  const tgl = tanggalPanjang(s.tanggal, lang);
  if (!s.slot) return `${tgl} · ${s.mulai}`;
  return `${tgl} · ${lang === "zh" ? "时段" : "Slot"} ${s.slot}`;
}

export function jamSlot(slot: number | null, mulai?: string): string {
  return (slot ? slotToMulai(slot) : null) ?? mulai ?? "";
}

/* -------------------------------------------------------- incident lines */

export type TagKejadian = "sistem" | "asisten" | "pasangan" | "seelabs" | "tangan";

const KJ = {
  id: {
    mulai: (who: string) => `Sesi dimulai oleh ${who}.`,
    mulaiOtomatis: "Sesi dimulai otomatis oleh IRIS.",
    jamGeser: (who: string, dari: string, ke: string, al: string) =>
      `${who} menggeser jam sesi dari ${dari} ke ${ke}.${al ? ` Alasan: ${al}` : ""}`,
    hadirStatus: (who: string, nama: string, st: string, al: string) =>
      `${who} mengubah status hadir ${nama} jadi ${st}.${al ? ` Alasan: ${al}` : ""}`,
    hadirIzin: (who: string, nama: string) => `${who} menandai ${nama} Izin.`,
    hadirTandai: (who: string, nama: string) => `${who} menandai ${nama} hadir.`,
    stHadir: {
      ikut: "mengikuti jam",
      tepat: "Tepat Waktu",
      telat: "Telat",
      mm: "Mangkir Mengajar",
      mangkir: "Mangkir",
      izin: "Izin",
    } as Record<string, string>,
    menit: (m: unknown) => ` ${m} Menit`,
    akhiri: (who: string) => `Sesi diakhiri oleh ${who}.`,
    batal: (who: string) => `Sesi dibatalkan oleh ${who}.`,
    lanjutkan: (who: string) => `Sesi dilanjutkan oleh ${who}.`,
    durasi: (who: string, a: string, b: string) => `${who} mengubah lama sesi dari ${a} jadi ${b}.`,
    modul: (who: string, a: string, b: string) => `${who} mengganti modul sesi dari ${a} ke ${b}.`,
    kelas: (who: string, a: string, b: string) => `${who} mengubah jenis kelas dari ${a} ke ${b}.`,
    siarkan: (who: string, p: string) => `Pengumuman dikirim oleh ${who}: "${p}"`,
    pasangan: (ke: string, g: string, awal: string, al: string) =>
      `${ke} melakukan penilaian ke ${g}${awal ? ` (berubah dari pemasangan awal: ${awal} dengan ${g})` : ""}.${al ? ` Alasan: ${al}` : ""}`,
    lepas: (g: string, al: string) => `${g} dilepas dari asistennya.${al ? ` Alasan: ${al}` : ""}`,
    akun: (who: string, g: string, akun: string) =>
      akun
        ? `${who} memakai akun SeeLabs ${akun} untuk ${g}. Transfernya tercatat di Tim, Pembayaran.`
        : `${who} melepas akun SeeLabs pinjaman untuk ${g}.`,
    akunManual: (who: string, g: string, akun: string, on: boolean) =>
      on
        ? `${who} menandai ${g} sudah diinput sendiri di SeeLabs${akun ? ` lewat akun ${akun}` : ""}. Belum terverifikasi sampai IRIS melihatnya di SeeLabs.`
        : `${who} membatalkan tanda input sendiri untuk ${g}.`,
    tangan: (g: string) => `${g} angkat tangan.`,
    kodeLain: (siapa: string, sendiri: string) =>
      `${siapa} memasukkan Kode Sesi yang benar, padahal ini bukan sesinya. IRIS menolaknya.${sendiri ? ` Sesinya sendiri: ${sendiri}.` : ""}`,
    jawab: (g: string, who: string, m: string) =>
      `Angkat tangan ${g} dijawab ${who}${m ? ` ${m} kemudian` : ""}.`,
    pindah: (who: string, nim: string, a: string, b: string, al: string) =>
      `${who} memindah ${nim} sementara dari ${a} ke ${b}, untuk sesi ini saja. Roster asli tidak berubah.${al ? ` Alasan: ${al}` : ""}`,
  },
  en: {
    mulai: (who: string) => `Session started by ${who}.`,
    mulaiOtomatis: "Session started by IRIS itself.",
    jamGeser: (who: string, dari: string, ke: string, al: string) =>
      `${who} moved the session clock from ${dari} to ${ke}.${al ? ` Reason: ${al}` : ""}`,
    hadirStatus: (who: string, nama: string, st: string, al: string) =>
      `${who} changed ${nama}'s attendance to ${st}.${al ? ` Reason: ${al}` : ""}`,
    hadirIzin: (who: string, nama: string) => `${who} marked ${nama} as Izin.`,
    hadirTandai: (who: string, nama: string) => `${who} checked ${nama} in.`,
    stHadir: {
      ikut: "following the clock",
      tepat: "On Time",
      telat: "Late",
      mm: "Mangkir Mengajar",
      mangkir: "Mangkir",
      izin: "Izin",
    } as Record<string, string>,
    menit: (m: unknown) => ` ${m} Minutes`,
    akhiri: (who: string) => `Session ended by ${who}.`,
    batal: (who: string) => `Session cancelled by ${who}.`,
    lanjutkan: (who: string) => `Session resumed by ${who}.`,
    durasi: (who: string, a: string, b: string) =>
      `${who} changed the session length from ${a} to ${b}.`,
    modul: (who: string, a: string, b: string) =>
      `${who} changed the session's module from ${a} to ${b}.`,
    kelas: (who: string, a: string, b: string) =>
      `${who} changed the class type from ${a} to ${b}.`,
    siarkan: (who: string, p: string) => `Announcement sent by ${who}: "${p}"`,
    pasangan: (ke: string, g: string, awal: string, al: string) =>
      `${ke} scores ${g}${awal ? ` (changed from the original pairing: ${awal} with ${g})` : ""}.${al ? ` Reason: ${al}` : ""}`,
    lepas: (g: string, al: string) => `${g} lost its assistant.${al ? ` Reason: ${al}` : ""}`,
    akun: (who: string, g: string, akun: string) =>
      akun
        ? `${who} uses ${akun}'s SeeLabs account for ${g}. The transfer is listed on Team, Payments.`
        : `${who} stopped borrowing a SeeLabs account for ${g}.`,
    akunManual: (who: string, g: string, akun: string, on: boolean) =>
      on
        ? `${who} marked ${g} as entered in SeeLabs by hand${akun ? ` through ${akun}'s account` : ""}. Unverified until IRIS sees it in SeeLabs.`
        : `${who} took back the entered-by-hand mark for ${g}.`,
    tangan: (g: string) => `${g} raised a hand.`,
    kodeLain: (siapa: string, sendiri: string) =>
      `${siapa} typed the right session code, but this is not their session. IRIS turned them away.${sendiri ? ` Their own session: ${sendiri}.` : ""}`,
    jawab: (g: string, who: string, m: string) =>
      `${g}'s raised hand answered by ${who}${m ? ` ${m} later` : ""}.`,
    pindah: (who: string, nim: string, a: string, b: string, al: string) =>
      `${who} moved ${nim} from ${a} to ${b} for this session only. The roster itself is unchanged.${al ? ` Reason: ${al}` : ""}`,
  },
  zh: {
    mulai: (who: string) => `${who} 开始了这节课。`,
    mulaiOtomatis: "IRIS 自动开始了这节课。",
    jamGeser: (who: string, dari: string, ke: string, al: string) =>
      `${who} 把上课时间从 ${dari} 调到 ${ke}。${al ? `原因：${al}` : ""}`,
    hadirStatus: (who: string, nama: string, st: string, al: string) =>
      `${who} 把 ${nama} 的出勤改为${st}。${al ? `原因：${al}` : ""}`,
    hadirIzin: (who: string, nama: string) => `${who} 把 ${nama} 标为 Izin。`,
    hadirTandai: (who: string, nama: string) => `${who} 为 ${nama} 标记到场。`,
    stHadir: {
      ikut: "按时间自动判定",
      tepat: "准时",
      telat: "迟到",
      mm: "Mangkir Mengajar",
      mangkir: "Mangkir",
      izin: "Izin",
    } as Record<string, string>,
    menit: (m: unknown) => ` ${m} 分钟`,
    akhiri: (who: string) => `${who} 结束了这节课。`,
    batal: (who: string) => `${who} 取消了这节课。`,
    lanjutkan: (who: string) => `${who} 继续了这节课。`,
    durasi: (who: string, a: string, b: string) => `${who} 把课时从 ${a} 改成 ${b}。`,
    modul: (who: string, a: string, b: string) => `${who} 把这节课的模块从${a}改成${b}。`,
    kelas: (who: string, a: string, b: string) => `${who} 把班级类型从${a}改成${b}。`,
    siarkan: (who: string, p: string) => `${who} 发了公告：“${p}”`,
    pasangan: (ke: string, g: string, awal: string, al: string) =>
      `${ke} 给${g}打分${awal ? `（原来的配对：${awal} 带${g}）` : ""}。${al ? `原因：${al}` : ""}`,
    lepas: (g: string, al: string) => `${g}没有助教了。${al ? `原因：${al}` : ""}`,
    akun: (who: string, g: string, akun: string) =>
      akun
        ? `${who} 用 ${akun} 的 SeeLabs 账号提交${g}。转账记在团队的付款里。`
        : `${who} 不再为${g}借用 SeeLabs 账号。`,
    akunManual: (who: string, g: string, akun: string, on: boolean) =>
      on
        ? `${who} 把${g}标为已在 SeeLabs 手动录入${akun ? `，用的是 ${akun} 的账号` : ""}。在 IRIS 于 SeeLabs 看到之前未验证。`
        : `${who} 撤销了${g}的手动录入标记。`,
    tangan: (g: string) => `${g}举手了。`,
    kodeLain: (siapa: string, sendiri: string) =>
      `${siapa}输入了正确的签到码，但这不是他们的课，IRIS 已拒绝。${sendiri ? `他们自己的课：${sendiri}。` : ""}`,
    jawab: (g: string, who: string, m: string) => `${who}${m ? ` ${m}后` : ""}回应了${g}的举手。`,
    pindah: (who: string, nim: string, a: string, b: string, al: string) =>
      `${who} 把 ${nim} 从${a}临时移到${b}，只限本节课。原名单不变。${al ? `原因：${al}` : ""}`,
  },
};

/** One incident line as its tag and sentence. `kelompokDari`: its own session's. */
export function kalimatKejadian(
  k: Kejadian,
  lang: Lang,
  who: (nim: string | null | undefined) => string,
  kelompokDari: number,
): { tag: TagKejadian; teks: string } {
  const w = KJ[lang];
  const d = k.detail as Record<string, unknown>;
  const g = Number.isInteger(d.nomor)
    ? kelompokLabel(d.nomor as number, lang, kelompokDari)
    : lang === "en"
      ? "A group"
      : lang === "zh"
        ? "一个组"
        : "Sebuah kelompok";
  // The lab clock writes as "otomatis": the system, not a person.
  const by = k.aktorNim === "otomatis" ? "IRIS" : who(k.aktorNim);
  switch (k.jenis) {
    case "catatan":
      return { tag: "asisten", teks: String(d.teks ?? "") };
    case "mulai":
      return { tag: "sistem", teks: d.otomatis ? w.mulaiOtomatis : w.mulai(by) };
    case "akhiri":
      return { tag: "sistem", teks: w.akhiri(by) };
    case "batal":
      return { tag: "sistem", teks: w.batal(by) };
    case "lanjutkan":
      return { tag: "sistem", teks: w.lanjutkan(by) };
    case "durasi":
      return {
        tag: "sistem",
        teks: w.durasi(by, menitLabel(Number(d.dari), lang), menitLabel(Number(d.ke), lang)),
      };
    case "siarkan":
      return { tag: "sistem", teks: w.siarkan(by, String(d.pesan ?? "")) };
    case "modul":
      return {
        tag: "sistem",
        teks: w.modul(by, modulLabel(Number(d.dari), lang), modulLabel(Number(d.ke), lang)),
      };
    case "kelas":
      return {
        tag: "sistem",
        teks: w.kelas(
          by,
          isKelas(d.dari) ? kelasLabel(d.dari, lang) : String(d.dari ?? ""),
          isKelas(d.ke) ? kelasLabel(d.ke, lang) : String(d.ke ?? ""),
        ),
      };
    case "pasangan": {
      const al = typeof d.alasan === "string" ? d.alasan : "";
      if (!d.ke) return { tag: "pasangan", teks: w.lepas(g, al) };
      const awal = d.awal && d.awal !== d.ke ? who(d.awal as string) : "";
      return { tag: "pasangan", teks: w.pasangan(who(d.ke as string), g, awal, al) };
    }
    case "akun_seelabs":
      return {
        tag: "seelabs",
        teks:
          typeof d.manual === "boolean"
            ? w.akunManual(by, g, d.akun ? who(d.akun as string) : "", d.manual)
            : w.akun(by, g, d.akun ? who(d.akun as string) : ""),
      };
    case "pindah":
      return {
        tag: "asisten",
        teks: w.pindah(
          by,
          String(d.nim ?? ""),
          kelompokLabel(Number(d.dari), lang, kelompokDari),
          kelompokLabel(Number(d.ke), lang, kelompokDari),
          typeof d.alasan === "string" ? d.alasan : "",
        ),
      };
    case "jam_geser":
      return {
        tag: "asisten",
        teks: w.jamGeser(by, String(d.dari ?? "?"), String(d.ke ?? "?"), String(d.alasan ?? "")),
      };
    case "hadir_status": {
      const st = String(d.status ?? "");
      const nama = (w.stHadir[st] ?? st) + (st === "telat" && d.menit ? w.menit(d.menit) : "");
      return {
        tag: "asisten",
        teks: w.hadirStatus(by, who(d.nim as string), nama, String(d.alasan ?? "")),
      };
    }
    case "hadir_izin":
      return { tag: "asisten", teks: w.hadirIzin(by, who(d.nim as string)) };
    case "hadir_tandai":
      return { tag: "asisten", teks: w.hadirTandai(by, who(d.nim as string)) };
    case "tangan":
      return { tag: "tangan", teks: w.tangan(g) };
    case "kode_sesi_lain": {
      const siapa = `${String(d.nama ?? d.nim ?? "?")} (${String(d.nim ?? "?")}, ${
        Number.isInteger(d.kelompok) ? kelompokLabel(d.kelompok as number, lang, kelompokDari) : g
      })`;
      const sendiri =
        typeof d.tanggal === "string"
          ? `${tanggalPanjang(d.tanggal, lang)} · ${lang === "zh" ? "时段" : "Slot"} ${String(d.slot ?? "?")}`
          : "";
      return { tag: "sistem", teks: w.kodeLain(siapa, sendiri) };
    }
    case "tangan_jawab": {
      const det = Number(d.detik);
      const m = Number.isFinite(det) ? menitLabel(Math.max(1, Math.round(det / 60)), lang) : "";
      return { tag: "tangan", teks: w.jawab(g, by, m) };
    }
    default:
      return { tag: "sistem", teks: k.jenis.replace(/_/g, " ") };
  }
}

/** "13:04" (or "13:04:02") in lab time, the mockup's clock format in
 *  every language. */
export function jamWib(iso: string | Date, detik = false): string {
  return new Date(iso).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    ...(detik ? { second: "2-digit" } : {}),
    hour12: false,
    timeZone: "Asia/Jakarta",
  });
}

/** The lab-time calendar date of an instant, "2026-10-01". */
export function tanggalWib(iso: string | Date): string {
  return new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString().slice(0, 10);
}

export function jamKejadian(k: Pick<Kejadian, "pada">, _lang?: Lang): string {
  return jamWib(k.pada);
}

/* ---------------------------------------------------------------- export */

export type Format = "xlsx" | "csv" | "pdf";

export async function ekspor(
  format: Format,
  nama: string,
  judul: string,
  meta: string,
  kepala: string[],
  baris: (string | number | null)[][],
  lang: Lang,
): Promise<void> {
  if (format === "xlsx") return unduhXlsx(nama, kepala, baris, judul.slice(0, 31));
  if (format === "csv") {
    unduhCsv(
      `${nama}.csv`,
      kepala,
      baris.map((r) => r.map((c) => c ?? "")),
    );
    return;
  }
  const bagian: BagianPdf[] = [
    { k: "judul", teks: judul },
    { k: "meta", teks: meta },
    { k: "tabel", kepala, baris },
  ];
  return unduhPdf(nama, bagian, lang);
}
