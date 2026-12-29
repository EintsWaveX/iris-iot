/**
 * The words of Mode Latihan: the bar under the nav, the Ringkasan card and the
 * Account menu entry. Everyday wording, "CaAs" always (plain-english-copy).
 */
import { dict } from "../../lib/app";

export const LAT = dict({
  id: {
    title: "Mode Latihan",
    bar: "Data contoh. Tidak ada batas waktu, tidak ada skor yang dikirim.",
    menu: "Latihan",
    actAs: "Lihat sebagai",
    asAsisten: "Panitia",
    asCaas: "CaAs",
    ulang: "Mulai Ulang",
    samakan: "Samakan dengan Oprec Asli",
    jump: "Lompat ke Tahap",
    jumpTitle: "Lompat ke Tahap Mana?",
    jumpBody:
      "Lompat memindahkan semua CaAs contoh ke tahap pilihanmu dan menyiapkan amplop yang sudah terbuka untuk tahap-tahap sebelumnya, jadi ada yang bisa dibaca. Kalender tidak berubah. Maju ke tahap berikutnya menjaga semua yang sudah kamu kerjakan. Mundur ke tahap sebelumnya mengulang latihan, sama seperti Mulai Ulang.",
    jumpHint: "Berlaku untuk semua Asisten yang sedang berlatih.",
    jumpPick: "Tahap",
    jumpYes: "Lompat",
    ulangTitle: "Mulai Ulang Latihan?",
    ulangBody:
      "Semua yang sudah dikerjakan di latihan dihapus: kemajuan CaAs, pilihan jadwal, kehadiran, berkas, ruang tes, jawaban, skor, tim Tubes, dan nilai wawancara. CaAs contoh kembali ke tahap hari ini. Yang kamu atur di latihan tetap ada: kalender, slot, rubrik, pengaturan, dan bank soal.",
    ulangYes: "Mulai Ulang",
    samakanTitle: "Samakan dengan Oprec Asli?",
    samakanBody:
      "Kalender, slot jadwal, rubrik, sesi dan topik Tubes, pengaturan tes, referensi, dan susunan Panitia disalin lagi dari Oprec sungguhan. Kalender kembali ke tanggal asli. CaAs contoh tetap ada, lengkap dengan berkas dan hasilnya. Yang menempel di jadwal lama ikut hilang: kehadiran, pilihan slot, ruang tes, dan nilai wawancara. Bank soal tidak berubah.",
    samakanYes: "Samakan",
    resetHint:
      "Berlaku untuk semua Asisten yang sedang berlatih. Data kandidat sungguhan tidak pernah disalin.",
    cancel: "Batal",
    enterMenu: "Masuk Mode Latihan",
    leaveMenu: "Keluar Mode Latihan",
    prepare: "Siapkan dari Daftar Asisten",
    prepared: (n: number) => `${n} Asisten dari database disiapkan sebagai CaAs contoh.`,
    noEdition: "Belum ada edisi sungguhan, jadi belum ada yang bisa dilatih.",
    failed: "Gagal membuka Mode Latihan. Coba lagi.",
    hidden: "Tombol ini tidak berlaku di Mode Latihan.",
  },
  en: {
    title: "Practice Mode",
    bar: "Sample data. No time limits, and no score is sent.",
    menu: "Practice",
    actAs: "View as",
    asAsisten: "Committee",
    asCaas: "CaAs",
    ulang: "Start Over",
    samakan: "Match the Real Oprec",
    jump: "Jump to a Stage",
    jumpTitle: "Jump to Which Stage?",
    jumpBody:
      "Jumping moves every sample CaAs to the stage you pick and sets up already-opened envelopes for the stages before it, so there is something to read. The calendar does not change. Going forward keeps everything you have done. Going back restarts practice, the same as Start Over.",
    jumpHint: "This applies to every Asisten who is practicing.",
    jumpPick: "Stage",
    jumpYes: "Jump",
    ulangTitle: "Start Practice Over?",
    ulangBody:
      "Everything done in practice is wiped: CaAs progress, schedule picks, attendance, files, exam rooms, answers, scores, Tubes teams and interview scores. The sample CaAs go back to today's stage. What you set up in practice stays: calendar, slots, rubrics, settings and the question bank.",
    ulangYes: "Start Over",
    samakanTitle: "Match the Real Oprec?",
    samakanBody:
      "The calendar, schedule slots, rubrics, Tubes sessions and topics, exam settings, references and the Panitia roster are copied from the real Oprec again. The calendar goes back to the real dates. The sample CaAs stay, with their files and results. Whatever hangs on the old schedule goes too: attendance, slot picks, exam rooms and interview scores. The question bank is unchanged.",
    samakanYes: "Match",
    resetHint:
      "This applies to every Asisten who is practicing. Real candidate data is never copied.",
    cancel: "Cancel",
    enterMenu: "Enter Practice Mode",
    leaveMenu: "Leave Practice Mode",
    prepare: "Prepare From the Asisten List",
    prepared: (n: number) => `${n} Asisten from the database were prepared as sample CaAs.`,
    noEdition: "There is no live edition yet, so there is nothing to practice on.",
    failed: "Couldn't open Practice Mode. Try again.",
    hidden: "This switch does not apply in Practice Mode.",
  },
  zh: {
    title: "练习模式",
    bar: "示例数据。没有时间限制，也不会发送成绩。",
    menu: "练习",
    actAs: "查看身份",
    asAsisten: "委员会",
    asCaas: "CaAs",
    ulang: "重新开始",
    samakan: "与正式招募同步",
    jump: "跳到阶段",
    jumpTitle: "跳到哪个阶段？",
    jumpBody:
      "跳转会把所有示例 CaAs 放到你选的阶段，并为之前的阶段准备好已开启的信封，这样就有内容可读。日历不会改变。向前跳会保留你做过的一切；往回跳会重新开始练习，与“重新开始”相同。",
    jumpHint: "对所有正在练习的助教都有效。",
    jumpPick: "阶段",
    jumpYes: "跳转",
    ulangTitle: "重新开始练习？",
    ulangBody:
      "练习中做过的一切都会清除：候选人进度、时间选择、出勤、文件、考场、答案、成绩、Tubes 小组和面试评分。示例候选人回到今天所在的阶段。你在练习中设置的内容会保留：日历、时段、评分标准、设置和题库。",
    ulangYes: "重新开始",
    samakanTitle: "与正式招募同步？",
    samakanBody:
      "日历、时间段、评分标准、Tubes 场次与题目、考试设置、参考资料和委员会名单会再次从正式招募复制过来，日历回到真实日期。示例候选人保留，文件和结果也在。挂在旧日程上的内容会一起消失：出勤、时段选择、考场和面试评分。题库不变。",
    samakanYes: "同步",
    resetHint: "对所有正在练习的助教都有效。真实候选人的数据绝不会被复制。",
    cancel: "取消",
    enterMenu: "进入练习模式",
    leaveMenu: "退出练习模式",
    prepare: "用助教名单准备",
    prepared: (n: number) => `已用数据库中的 ${n} 位助教准备为示例 CaAs。`,
    noEdition: "目前没有正式一届，所以没有可练习的内容。",
    failed: "无法打开练习模式，请重试。",
    hidden: "此开关在练习模式中不适用。",
  },
});
