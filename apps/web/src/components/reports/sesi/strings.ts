/** One session's report: the words page 11 adds to `reports/strings.ts`. */
import { dict } from "../../../lib/app";

const id = {
  tabs: {
    kejadian: "Kejadian",
    nilai: "Nilai",
    asisten: "Asisten",
    tulis: "Laporan Tertulis",
    umpan: "Umpan Balik",
  },
  running: "Sesi masih berjalan. Angka di sini ikut berubah sampai sesi diakhiri.",
  export: "Ekspor",
  gone: "Mungkin sudah lewat semester. Buka Daftar Sesi untuk yang masih tersimpan.",
  fig: { hadir: "Hadir", nilai: "Nilai lengkap", blank: "Blank benar", delay: "Rata-rata delay" },
  byGroup: "Per Kelompok",
  delay: "Delay",
  copyTitle: "Teks Laporan",
  // the shared note
  newer: (who: string, jam: string) =>
    `${who} menyimpan tulisan lain pukul ${jam} saat kamu menulis. Punyamu belum tersimpan.`,
  newerMine: (jam: string) =>
    `Kamu menyimpan tulisan lain pukul ${jam} dari tab atau perangkat lain. Yang di sini belum tersimpan.`,
  theirs: "Yang tersimpan",
  mine: "Tulisanmu di sini",
  both: "Gabungkan Keduanya",
  useMine: "Pakai Punyaku",
  useTheirs: "Pakai yang Tersimpan",
  tertinggal:
    "Tulisanmu di laporan sesi ini belum tersimpan. Buka lagi Laporan Tertulis sesi ini untuk menyimpannya.",
  retry: "Coba Lagi",
};
type Strings = typeof id;

const en: Strings = {
  tabs: {
    kejadian: "Incidents",
    nilai: "Scores",
    asisten: "Assistants",
    tulis: "Written Report",
    umpan: "Feedback",
  },
  running: "This session is still running. The figures here keep changing until it ends.",
  export: "Export",
  gone: "It may be from a past semester. Open the session list for the ones still kept.",
  fig: {
    hadir: "Present",
    nilai: "Scores complete",
    blank: "Blanks correct",
    delay: "Average delay",
  },
  byGroup: "By Group",
  delay: "Delay",
  copyTitle: "Report Text",
  newer: (who, jam) =>
    `${who} saved a different text at ${jam} while you were writing. Yours is not saved yet.`,
  newerMine: (jam) =>
    `You saved a different text at ${jam} from another tab or device. The one here is not saved yet.`,
  theirs: "The saved text",
  mine: "Your text here",
  both: "Keep Both",
  useMine: "Use Mine",
  useTheirs: "Use the Saved One",
  tertinggal:
    "Your text in this session's report is not saved yet. Open its Written Report again to save it.",
  retry: "Try Again",
};

const zh: Strings = {
  tabs: { kejadian: "事件", nilai: "成绩", asisten: "助教", tulis: "书面报告", umpan: "反馈" },
  running: "本节课仍在进行，结束前这里的数字会继续变化。",
  export: "导出",
  gone: "可能属于以前的学期。请打开课次列表查看仍保存的课次。",
  fig: { hadir: "出勤", nilai: "成绩完整", blank: "填空正确", delay: "平均延迟" },
  byGroup: "按小组",
  delay: "延迟",
  copyTitle: "报告文本",
  newer: (who, jam) => `你编写时，${who} 在 ${jam} 保存了另一份内容。你的内容尚未保存。`,
  newerMine: (jam) => `你在 ${jam} 从其他标签页或设备保存了另一份内容。这里的内容尚未保存。`,
  theirs: "已保存的内容",
  mine: "你在这里写的内容",
  both: "两份都保留",
  useMine: "使用我的",
  useTheirs: "使用已保存的",
  tertinggal: "你在本节课报告里写的内容尚未保存。请重新打开该课次的书面报告进行保存。",
  retry: "重试",
};

export const SS = dict({ id, en, zh });
