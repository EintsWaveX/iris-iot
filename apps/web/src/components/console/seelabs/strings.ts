/** SeeLabs' words (Phase 9 Stage 3g, mockup c-seelabs). No dashes in copy.
 *  SeeLabs' own labels (Input Nilai, Simpan Penilaian, Input Jaga, Daftar
 *  Kelompok Jaga Hari Ini) stay as SeeLabs writes them, in every language. */
import { dict } from "../../../lib/app";

export const SL = dict({
  id: {
    title: "Kirim ke SeeLabs",
    back: "Kembali ke sesi",
    backHome: "Kembali ke Konsol",
    groups: "Kelompok Sesi Ini",
    status: {
      terkirim: "Terkirim",
      berubah: "Berubah",
      siap: "Siap",
      butuh_akun: "Butuh Akun",
      kosong: "Belum Ada Nilai",
    } as Record<string, string>,
    nim: "NIM",
    name: "Nama",
    copyFail: "Browser menolak menyalin. Pilih teksnya lalu salin sendiri.",
    saved: "Sudah Disimpan di SeeLabs",
    savedAt: (jam: string) => `Ditandai tersimpan ${jam}`,
    howItWorks: "Cara Kerjanya",
    close: "Tutup",
    openSeelabs: "Kirim ke SeeLabs",
    viewOnly: "Hanya lihat",
    // borrowed account, in the inspector
    holdTitle: (n: number) => `Kamu memegang ${n} kelompok di sesi ini`,
    holdBody: (g: string) =>
      `SeeLabs hanya membayar satu akun per sesi. Nilai ${g} dikirim lewat akun SeeLabs asisten lain yang tidak mengajar di slot ini. Bayarannya tetap untukmu: Bendahara mentransfer kotornya ke kamu, lalu kamu transfer balik uang kasnya. Semua tercatat di Laporan.`,
    accountFor: (g: string) => `Akun SeeLabs untuk ${g}`,
    pickLender: "Pilih asisten yang tidak mengajar",
    capTitle: "Sesi ketigamu hari ini: pinjam akun SeeLabs Asisten lain",
    capBody:
      "Satu akun SeeLabs hanya bisa dipakai di dua sesi sehari. Pilih akun sebelum Kirim Nilai; unitnya tetap milikmu dan Bendahara mencatat transfernya.",
    lenderWhyHold: "Memegang kelompok di sesi ini",
    lenderWhyCap: "Sudah 2 sesi hari ini",
    lenderWhyLent: (g: string) => `Sudah dipakai untuk ${g} di sesi ini`,
    lenderLogged: (me: string, who: string, g: string) =>
      `Dicatat: ${me} memakai akun SeeLabs ${who} untuk ${g}.`,
    lenderCleared: (g: string) => `Akun pinjaman untuk ${g} dilepas.`,
    manualTitle: "Sudah Kamu Input Sendiri di SeeLabs?",
    manualBody:
      "Kalau nilai kelompok ini sudah kamu ketik langsung di SeeLabs, tandai di sini. IRIS berhenti mengingatkan dan tidak mencatat Lupa Input Nilai. Tandanya belum terverifikasi sampai IRIS melihat nilainya di SeeLabs lewat akun yang terhubung, dan Bendahara melihatnya sebagai input manual.",
    manualBtn: "Tandai Sudah Kuinput",
    manualUndo: "Batalkan Tanda",
    manualNeedsLender: "Pilih akun pinjaman dulu.",
    manualOn: (jam: string) => `Ditandai sudah diinput sendiri pukul ${jam}, belum terverifikasi.`,
    manualConfirmTitle: (g: string) => `Tandai ${g} sudah diinput di SeeLabs?`,
    manualConfirmBody: (akun: string) =>
      akun
        ? `Nilainya kamu ketik lewat akun ${akun}. IRIS tidak akan mengirimnya lagi.`
        : "Nilainya kamu ketik lewat akunmu sendiri. IRIS tidak akan mengirimnya lagi.",
    manualConfirm: "Ya, Sudah Kuinput",
    manualMarked: (g: string) => `${g} ditandai sudah diinput di SeeLabs.`,
    manualUnmarked: (g: string) => `Tanda untuk ${g} dibatalkan.`,
    lenderSuggested: "Disarankan: yang kamu gantikan",
    panelBody:
      "Pilih akun SeeLabs untuk tiap kelompok di bawah sebelum Kirim Nilai. Kalau kamu menggantikan seseorang, akunnya disarankan lebih dulu; selain itu pilih siapa saja yang bisa meminjamkan. Unitnya tetap milikmu dan Bendahara mencatat transfernya.",
    // install
    // the form sketch
    // held for a lender
    open: "Buka",
    // after the session
    and: "dan",
    // account
    acctTitle: "SeeLabs",
    acctName: "Nama akun SeeLabs",
    acctNamePh: "nama pengguna SeeLabs",
    howTo: "Cara Pakai",
    acctNever:
      "Hanya nama akun yang disimpan di sini, tanpa kata sandi. Robot memakai kata sandi yang kamu masukkan di kartu Robot SeeLabs.",
    acctSaved: "Akun SeeLabs disimpan.",
    save: "Simpan",
    // KLP match in Preparation
    matchBtn: "Cocokkan KLP",
    matchTitle: "Cocokkan KLP SeeLabs",
    matchSub:
      "Tarik daftar kelompok SeeLabs lewat robot. Tiap kelompok mengambil KLP yang paling banyak NIM-nya sama.",
    matchNone: "Belum ada pasangan KLP dan NIM yang terbaca.",
    matchRead: (n: number) => `${n} KLP terbaca.`,
    matchRow: (cocok: number, total: number) => `${cocok} dari ${total} NIM cocok`,
    matchNoKlp: "Tidak ada NIM yang cocok",
    matchCek: "Cek NIM",
    matchHanyaIris: (klp: string) => `Di kelompok ini, tidak di KLP ${klp}`,
    matchHanyaSeelabs: (klp: string) => `Di KLP ${klp}, tidak di kelompok ini`,
    matchDiKlp: (klp: string) => `di KLP ${klp} SeeLabs`,
    matchTanpaKlp: "tidak ada di SeeLabs",
    matchDiKelompok: (label: string) => `di ${label}`,
    matchTanpaKelompok: "belum di kelompok mana pun",
    matchApply: "Pakai KLP Ini",
    matchApplied: "KLP dipasang. Simpan rosternya supaya tetap.",
    klpChip: (klp: string) => `KLP ${klp}`,
    codes: {
      format_salah: "Permintaannya tidak lengkap.",
      sesi_tidak_ada: "Sesi ini tidak ditemukan.",
      kelompok_tidak_ada: "Kelompok ini tidak ada di sesi itu.",
      bukan_penilai:
        "Hanya asisten penilai kelompok ini, atau pemilik akun pinjamannya, yang bisa.",
      tidak_perlu_pinjam: "Kelompok ini memakai akun asistennya sendiri.",
      butuh_pemberi: "Pilih akun SeeLabs pinjaman dulu, lalu tandai.",
      tanda_manual_aktif:
        "Kelompok ini ditandai sudah diinput sendiri. Batalkan tandanya dulu sebelum melepas akun pinjaman.",
      sudah_tersimpan: "SeeLabs sudah memegang kelompok ini.",
      pemberi_salah:
        "Asisten itu sedang mengajar di slot ini, sudah dua sesi hari ini, sudah dipakai kelompok lain, atau tidak aktif.",
      butuh_akun: "Pilih akun SeeLabs pinjaman dulu.",
      sesi_tot: "Ini sesi TOT. Nilai latihan tidak dikirim ke SeeLabs dan tidak masuk pendapatan.",
    } as Record<string, string>,
    codeFallback: "Ada yang salah. Coba lagi.",
  },
  en: {
    title: "Send to SeeLabs",
    back: "Back to the session",
    backHome: "Back to the Console",
    groups: "This Session's Groups",
    status: {
      terkirim: "Sent",
      berubah: "Changed",
      siap: "Ready",
      butuh_akun: "Needs an Account",
      kosong: "No Scores Yet",
    } as Record<string, string>,
    nim: "NIM",
    name: "Name",
    copyFail: "The browser refused to copy. Select the text and copy it yourself.",
    saved: "Saved in SeeLabs",
    savedAt: (jam: string) => `Marked saved at ${jam}`,
    howItWorks: "How It Works",
    close: "Close",
    openSeelabs: "Send to SeeLabs",
    viewOnly: "View only",
    holdTitle: (n: number) => `You hold ${n} groups in this session`,
    holdBody: (g: string) =>
      `SeeLabs pays one account only once per session. ${g}'s scores go through the SeeLabs account of an assistant who isn't teaching this slot. The pay is still yours: the Treasurer transfers the gross to you, then you transfer back the cash fund. All of it is logged in Reports.`,
    accountFor: (g: string) => `SeeLabs account for ${g}`,
    pickLender: "Pick an assistant who isn't teaching",
    capTitle: "Your third session today: borrow another Asisten's SeeLabs account",
    capBody:
      "One SeeLabs account can only be used in two sessions a day. Pick an account before Kirim Nilai; the unit stays yours and the Treasurer records the transfer.",
    lenderWhyHold: "Holds a group in this session",
    lenderWhyCap: "Already 2 sessions today",
    lenderWhyLent: (g: string) => `Already used for ${g} in this session`,
    lenderLogged: (me: string, who: string, g: string) =>
      `Logged: ${me} uses ${who}'s SeeLabs account for ${g}.`,
    lenderCleared: (g: string) => `The borrowed account for ${g} was let go.`,
    manualTitle: "Did You Enter It in SeeLabs Yourself?",
    manualBody:
      "If you already typed this group's scores straight into SeeLabs, mark it here. IRIS stops reminding you and records no Lupa Input Nilai. The mark stays unverified until IRIS sees the scores in SeeLabs through a connected account, and the Treasurer sees it as a manual input.",
    manualBtn: "Mark as Entered",
    manualUndo: "Undo Mark",
    manualNeedsLender: "Pick the borrowed account first.",
    manualOn: (jam: string) => `Marked as entered by you at ${jam}, not yet verified.`,
    manualConfirmTitle: (g: string) => `Mark ${g} as entered in SeeLabs?`,
    manualConfirmBody: (akun: string) =>
      akun
        ? `You typed the scores through ${akun}'s account. IRIS will not send them again.`
        : "You typed the scores through your own account. IRIS will not send them again.",
    manualConfirm: "Yes, I Entered It",
    manualMarked: (g: string) => `${g} marked as entered in SeeLabs.`,
    manualUnmarked: (g: string) => `The mark for ${g} was taken back.`,
    lenderSuggested: "Suggested: the one you cover",
    panelBody:
      "Pick a SeeLabs account for each group below before Kirim Nilai. If you cover someone, their account is suggested first; otherwise pick anyone who can lend. The unit stays yours and the Treasurer records the transfer.",
    open: "Open",
    and: "and",
    acctTitle: "SeeLabs",
    acctName: "SeeLabs account name",
    acctNamePh: "SeeLabs username",
    howTo: "How to Use It",
    acctNever:
      "Only the account name is kept here, never a password. The robot uses the password you enter on the SeeLabs Robot card.",
    acctSaved: "SeeLabs account saved.",
    save: "Save",
    matchBtn: "Match KLP",
    matchTitle: "Match SeeLabs KLP",
    matchSub:
      "Pull the SeeLabs group list through the robot. Each group takes the KLP sharing the most NIMs with it.",
    matchNone: "No KLP and NIM pairs read yet.",
    matchRead: (n: number) => (n === 1 ? "1 KLP read." : `${n} KLPs read.`),
    matchRow: (cocok: number, total: number) => `${cocok} of ${total} NIMs match`,
    matchNoKlp: "No NIM matches",
    matchCek: "Check NIMs",
    matchHanyaIris: (klp: string) => `In this group, not in KLP ${klp}`,
    matchHanyaSeelabs: (klp: string) => `In KLP ${klp}, not in this group`,
    matchDiKlp: (klp: string) => `in SeeLabs KLP ${klp}`,
    matchTanpaKlp: "not in SeeLabs",
    matchDiKelompok: (label: string) => `in ${label}`,
    matchTanpaKelompok: "in no group yet",
    matchApply: "Use These KLPs",
    matchApplied: "KLPs set. Save the roster to keep them.",
    klpChip: (klp: string) => `KLP ${klp}`,
    codes: {
      format_salah: "The request was incomplete.",
      sesi_tidak_ada: "This session wasn't found.",
      kelompok_tidak_ada: "That group isn't in this session.",
      bukan_penilai:
        "Only the group's scoring assistant, or the owner of the borrowed account, can do this.",
      tidak_perlu_pinjam: "This group uses its own assistant's account.",
      butuh_pemberi: "Pick the borrowed SeeLabs account first, then mark it.",
      tanda_manual_aktif:
        "This group is marked as entered by hand. Take the mark back before letting the borrowed account go.",
      sudah_tersimpan: "SeeLabs already holds this group.",
      pemberi_salah:
        "That assistant is teaching this slot, already has two sessions today, is lent to another group, or isn't active.",
      butuh_akun: "Pick a borrowed SeeLabs account first.",
      sesi_tot: "This is a TOT session. Practice scores never go to SeeLabs or count toward pay.",
    } as Record<string, string>,
    codeFallback: "Something went wrong. Try again.",
  },
  zh: {
    title: "发送到 SeeLabs",
    back: "回到这节课",
    backHome: "回到控制台",
    groups: "这节课的组",
    status: {
      terkirim: "已发送",
      berubah: "有改动",
      siap: "就绪",
      butuh_akun: "需要账号",
      kosong: "还没有分数",
    } as Record<string, string>,
    nim: "NIM",
    name: "姓名",
    copyFail: "浏览器不让复制。选中文字，自己复制。",
    saved: "已在 SeeLabs 保存",
    savedAt: (jam: string) => `${jam} 标为已保存`,
    howItWorks: "怎么用",
    close: "关闭",
    openSeelabs: "发送到 SeeLabs",
    viewOnly: "只能查看",
    holdTitle: (n: number) => `你这节课带 ${n} 个组`,
    holdBody: (g: string) =>
      `SeeLabs 每节课只给一个账号付一次钱。${g}的分数通过一位这个时段不上课的助教的 SeeLabs 账号提交。报酬还是你的：财务把总额转给你，你再把公共经费转回。这些都记在报告里。`,
    accountFor: (g: string) => `${g}用的 SeeLabs 账号`,
    pickLender: "选一位这个时段不上课的助教",
    capTitle: "今天你的第三节课：借用另一位助教的 SeeLabs 账号",
    capBody:
      "一个 SeeLabs 账号一天只能用于两节课。发送成绩前先选好账号；这个单位仍然是你的，财务会记录转账。",
    lenderWhyHold: "这节课带了小组",
    lenderWhyCap: "今天已经两节课了",
    lenderWhyLent: (g: string) => `这节课已借给${g}用`,
    lenderLogged: (me: string, who: string, g: string) =>
      `已记录：${me} 用 ${who} 的 SeeLabs 账号提交${g}。`,
    lenderCleared: (g: string) => `${g}借用的账号已取消。`,
    manualTitle: "你已经自己录入 SeeLabs 了吗？",
    manualBody:
      "如果这个组的分数你已直接在 SeeLabs 里录好，请在这里标记。IRIS 就不再提醒你，也不会记录漏录成绩。在 IRIS 通过已连接的账号看到分数之前，这个标记都是未验证的，财务会把它当作手动录入。",
    manualBtn: "标记为已录入",
    manualUndo: "撤销标记",
    manualNeedsLender: "请先选好借用的账号。",
    manualOn: (jam: string) => `已于 ${jam} 标记为你自己录入，尚未验证。`,
    manualConfirmTitle: (g: string) => `把${g}标记为已在 SeeLabs 录入？`,
    manualConfirmBody: (akun: string) =>
      akun
        ? `你是用${akun}的账号录入分数的。IRIS 不会再次发送。`
        : "你是用自己的账号录入分数的。IRIS 不会再次发送。",
    manualConfirm: "是的，我已录入",
    manualMarked: (g: string) => `${g}已标记为已在 SeeLabs 录入。`,
    manualUnmarked: (g: string) => `${g}的标记已撤销。`,
    lenderSuggested: "建议：你代课的那位",
    panelBody:
      "提交成绩前，请为下面每个小组选好 SeeLabs 账号。如果你是代课，会优先建议你代课对象的账号；其他情况可选任何能出借的助教。课时费仍然归你，财务会记录转账。",
    open: "打开",
    and: "和",
    acctTitle: "SeeLabs",
    acctName: "SeeLabs 账号名",
    acctNamePh: "SeeLabs 用户名",
    howTo: "使用方法",
    acctNever: "这里只保存账号名，不保存密码。机器人用的是你在 SeeLabs 机器人卡片里输入的密码。",
    acctSaved: "SeeLabs 账号已保存。",
    save: "保存",
    matchBtn: "匹配 KLP",
    matchTitle: "匹配 SeeLabs 的 KLP",
    matchSub: "通过机器人拉取 SeeLabs 的小组列表。每个小组取 NIM 重合最多的那个 KLP。",
    matchNone: "还没读到 KLP 和 NIM 的对应关系。",
    matchRead: (n: number) => `读到 ${n} 个 KLP。`,
    matchRow: (cocok: number, total: number) => `${total} 个 NIM 里对上 ${cocok} 个`,
    matchNoKlp: "没有对上的 NIM",
    matchCek: "检查 NIM",
    matchHanyaIris: (klp: string) => `在本组，不在 KLP ${klp}`,
    matchHanyaSeelabs: (klp: string) => `在 KLP ${klp}，不在本组`,
    matchDiKlp: (klp: string) => `在 SeeLabs 的 KLP ${klp}`,
    matchTanpaKlp: "不在 SeeLabs",
    matchDiKelompok: (label: string) => `在${label}`,
    matchTanpaKelompok: "还没有小组",
    matchApply: "用这些 KLP",
    matchApplied: "KLP 已设好。保存名单才会留下。",
    klpChip: (klp: string) => `KLP ${klp}`,
    codes: {
      format_salah: "请求不完整。",
      sesi_tidak_ada: "找不到这节课。",
      kelompok_tidak_ada: "这节课里没有这个组。",
      bukan_penilai: "只有给这个组打分的助教，或者借出账号的人，才能这样做。",
      tidak_perlu_pinjam: "这个组用的是自己助教的账号。",
      butuh_pemberi: "请先选好借用的 SeeLabs 账号，再标记。",
      tanda_manual_aktif: "这个组已标记为手动录入。放弃借用的账号之前，请先撤销标记。",
      sudah_tersimpan: "SeeLabs 已经有这个组的分数了。",
      pemberi_salah: "那位助教在这个时段上课、今天已有两节课、已借给别的组，或者不是在职状态。",
      butuh_akun: "先选一个借来的 SeeLabs 账号。",
      sesi_tot: "这是 TOT 培训课。练习分数不会发送到 SeeLabs，也不计入报酬。",
    } as Record<string, string>,
    codeFallback: "出了点问题。再试一次。",
  },
});

export type SeelabsStrings = (typeof SL)["id"];

export function pesanSl(t: SeelabsStrings, kode: string | undefined): string {
  return t.codes[kode ?? ""] ?? t.codeFallback;
}
