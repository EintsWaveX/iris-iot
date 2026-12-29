/**
 * The privacy notice and terms of use, in the three site languages. Plain
 * words, one idea per paragraph; the view renders sections in order.
 */
import type { Lang } from "./kelas.js";
import { BACKUP_DAYS, LAB_CONTACT, RETENTION_MONTHS } from "./lab.js";
import { ACCEPT_DEFAULT } from "./recruitment/settings.js";

export type LegalSection = { title: string; body: string[]; list?: string[] };
export type LegalDoc = { title: string; lede: string; since: string; sections: LegalSection[] };

// ---------- Shared Facts ----------
// ---------- Shared Facts ----------
// ---------- Shared Facts ----------

/** Months that recruitment data is kept. The setting may be shorter; Panitia is warned before a longer one (Tutup.tsx). */
const REC_MONTHS = ACCEPT_DEFAULT.keep;

const SINCE: Record<"privacy" | "terms", Record<Lang, string>> = {
  privacy: {
    id: "Berlaku sejak Selasa, 29 Desember 2026.",
    en: "In effect since Tuesday, 29 December 2026.",
    zh: "自 2026 年 12 月 29 日（星期二）起生效。",
  },
  terms: {
    id: "Berlaku sejak Sabtu, 10 Oktober 2026.",
    en: "In effect since Saturday, 10 October 2026.",
    zh: "自 2026 年 10 月 10 日（星期六）起生效。",
  },
};

function reach(lang: Lang): string {
  const mail = LAB_CONTACT.email;
  const insta = LAB_CONTACT.instagram;
  const extra = [mail, insta && `Instagram @${insta}`].filter(Boolean).join(", ");
  if (lang === "en")
    return `Tell the Assistant Coordinator at the Assistant Room, P303, Building P (Deli), or any assistant during your session${extra ? `, or write to ${extra}` : ""}.`;
  if (lang === "zh")
    return `请到 P 楼（Deli）P303 助教室告诉助教协调员，或在实验课上告诉任何一位助教${extra ? `，也可以联系 ${extra}` : ""}。`;
  return `Sampaikan ke Koordinator Asisten di Ruang Asisten P303, Gedung P (Deli), atau ke asisten mana pun saat sesimu${extra ? `, atau lewat ${extra}` : ""}.`;
}

// ---------- Shared Facts ----------
// ---------- Shared Facts ----------
// ---------- Shared Facts ----------

// ---------- Privacy Notice ----------
// ---------- Privacy Notice ----------
// ---------- Privacy Notice ----------

export function privacy(lang: Lang): LegalDoc {
  if (lang === "en")
    return {
      title: "Privacy Notice",
      lede: "This site runs the IRIS Laboratory IoT practicum. This page explains what we keep, why, who can see it, how long it stays, and how to ask for a copy or a deletion. We follow Indonesia's Personal Data Protection Law (Law No. 27 of 2022).",
      since: SINCE.privacy.en,
      sections: [
        {
          title: "Who Runs It",
          body: [
            "IRIS Laboratory, ASIC Division, Electrical Engineering, School of Electrical Engineering, Telkom University, Practicum Room P313 and Assistant Room P303, Building P (Deli). The Assistant Coordinator answers for the practicum data.",
          ],
        },
        {
          title: "What We Keep",
          body: ["Only what the practicum needs:"],
          list: [
            "Who you are: NIM, name, class and group, taken from SeeLabs and the lab schedule.",
            "Attendance: when you signed in to a session, the session code used, and the IP address of each sign in attempt. The attempts stop code guessing and are the proof that you attended.",
            "Your work: blank answers and how many tries they took, hint requests, data captured from your board, and your preparation checklist.",
            "Scores and the assistant's notes on your group.",
            "Your prelab assignment (TP): the PDF you upload, when you uploaded it, every earlier version, and its scores per question. IRIS keeps the files in Cloudflare R2 storage and opens them only for you and the assistants.",
            "Feedback: stored with your NIM so each session gets one feedback per person. Assistants see it without your name or NIM.",
            "For assistants: name, NIM, assistant code, teaching slots, SeeLabs user name and pay records. A SeeLabs password is kept only when an assistant connects the SeeLabs robot, sealed so that only the robot's PC can open it. When an assistant uses SeeLabs through the lab, IRIS records who and from when to when, never the password or what they did there.",
            "If you apply to be an assistant: your recruitment account, the documents you upload, your test answers, your interview recordings and the committee's scores. Only the recruitment committee and the assistants it gives access use them.",
          ],
        },
        {
          title: "Why",
          body: [
            "To run sessions, score your work, count attendance, pay assistants and improve the modules. Nothing is sold or used for advertising.",
          ],
        },
        {
          title: "Who Sees It",
          body: [
            "You see your own records. Every assistant can open the scores and reports of a session, and lab admins see everything they need to run the semester. Assistants enter your final scores into Telkom University's SeeLabs.",
          ],
        },
        {
          title: "Cookies and Browser Storage",
          body: [
            "The site sets at most four cookies, all only to make it work: your sign in session, your language, your recruitment account if you apply to be an assistant, and the recruitment practice mode for assistants. Your display choices (theme, detail, clock) stay in your browser's local storage. There are no advertising cookies, no trackers and no third party analytics, so there is no cookie banner.",
          ],
        },
        {
          title: "Services We Use",
          body: [
            "The site and its database run on the lab's own PC Server. Cloudflare connects that PC to the internet, carries the live console, and stores the TP files, the recruitment files and the encrypted nightly backups. Pages that show a presentation or a circuit simulation embed Canva, Wokwi or Tinkercad, which may set their own cookies when you open them.",
          ],
        },
        {
          title: "How Long",
          body: [
            `Practicum records are kept for one semester, ${RETENTION_MONTHS} months. Odd semesters run August to January and even ones February to July. On the first day of each new semester, the practicum records of the previous one are deleted automatically: sessions, attendance, sign in records, answers, captures, scores, TP files, feedback, pay records, written reports, the schedule and the logs. A lab admin may delete a finished semester earlier.`,
            "Assistant accounts and connected SeeLabs accounts are not tied to a semester. They stay until the lab deletes them, and you can ask for that at any time.",
            `Recruitment data (your account, documents, answers, recordings and scores) is kept for up to ${REC_MONTHS} months after that recruitment closes, then the committee deletes it. You can ask for yours to be deleted sooner. If you were accepted, your assistant account stays.`,
            `The nightly backups, on the lab's PC and encrypted in Cloudflare, keep a copy for at most ${BACKUP_DAYS} more days, then they expire on their own. Scores already entered into SeeLabs follow Telkom University's own rules.`,
          ],
        },
        {
          title: "Your Rights",
          body: [
            "You can ask for a copy of your data, ask us to correct it, ask us to delete it (except what must stay to keep a score valid), and withdraw consent for anything optional.",
            `${reach("en")} We answer within 3 × 24 hours of your request, as the Personal Data Protection Law requires.`,
          ],
        },
        {
          title: "Changes",
          body: [
            "When this notice changes, the date at the top changes too, and a real change is announced in the practicum.",
          ],
        },
      ],
    };

  if (lang === "zh")
    return {
      title: "隐私声明",
      lede: "本站用于 IRIS 实验室的物联网实验课。本页说明我们保存哪些数据、用途、谁能看到、保存多久，以及如何申请副本或删除。我们遵守印度尼西亚《个人数据保护法》（2022 年第 27 号法律）。",
      since: SINCE.privacy.zh,
      sections: [
        {
          title: "管理方",
          body: [
            "Telkom University 电气工程学院 电气工程专业 ASIC 部门 IRIS 实验室，P 楼（Deli）P313 实验室与 P303 助教室。助教协调员负责实验数据。",
          ],
        },
        {
          title: "我们保存的数据",
          body: ["只保存实验课需要的数据："],
          list: [
            "身份：学号、姓名、班级和小组，来自 SeeLabs 和实验室课表。",
            "出勤：你登录实验课的时间、使用的课堂代码，以及每次登录尝试的 IP 地址。登录记录用来防止猜测代码，也是你出勤的证明。",
            "你的作业：代码填空的答案和尝试次数、提示请求、从开发板采集的数据，以及准备清单。",
            "成绩和助教对你小组的备注。",
            "预习作业（TP）：你上传的 PDF、上传时间、之前的每个版本，以及每题的成绩。IRIS 把文件存放在 Cloudflare R2 存储中，只对你和助教打开。",
            "反馈：与学号一起保存，确保每人每节课只提交一次。助教看到的反馈不显示姓名和学号。",
            "助教：姓名、学号、助教代码、授课时段、SeeLabs 用户名和报酬记录。只有助教连接 SeeLabs 机器人时才保存 SeeLabs 密码，并且加密封存，只有机器人的电脑能打开。助教通过实验室使用 SeeLabs 时，IRIS 只记录使用者和起止时间，不记录密码和操作内容。",
            "如果你报名成为助教：招募账号、你上传的材料、笔试答案、面试录音和委员会的评分。只供招募委员会和获得授权的助教使用。",
          ],
        },
        {
          title: "用途",
          body: [
            "用于进行实验课、评分、统计出勤、支付助教报酬和改进模块。数据不会出售，也不会用于广告。",
          ],
        },
        {
          title: "谁能看到",
          body: [
            "你可以看到自己的记录。所有助教都可以打开课堂的成绩和报告，实验室管理员可以看到运行本学期所需的数据。助教会把最终成绩录入 Telkom University 的 SeeLabs。",
          ],
        },
        {
          title: "Cookie 与浏览器存储",
          body: [
            "本站最多设置四个 cookie，都只为让网站正常运行：登录会话、语言、报名助教时的招募账号，以及助教使用的招募练习模式。显示设置（主题、细节、时钟）保存在浏览器的本地存储中。没有广告 cookie、没有追踪器，也没有第三方统计，所以没有 cookie 提示横幅。",
          ],
        },
        {
          title: "使用的服务",
          body: [
            "网站和数据库运行在实验室自己的 PC 服务器上。Cloudflare 把这台电脑接入互联网，传输实时控制台，并存放预习作业文件、招募文件和加密的每晚备份。显示演示文稿或电路仿真的页面会嵌入 Canva、Wokwi 或 Tinkercad，打开时它们可能设置自己的 cookie。",
          ],
        },
        {
          title: "保存多久",
          body: [
            `实验课记录只保存一个学期，即 ${RETENTION_MONTHS} 个月。第一学期为 8 月至次年 1 月，第二学期为 2 月至 7 月。每个新学期的第一天，上一学期的实验课记录都会自动删除：课堂、出勤、登录记录、答案、采集数据、成绩、预习作业文件、反馈、报酬记录、书面报告、课表和日志。实验室管理员也可以提前删除已结束的学期。`,
            "助教账号和已连接的 SeeLabs 账号不随学期删除，会保留到实验室删除为止，你可以随时要求删除。",
            `招募数据（账号、材料、答案、录音和评分）最多在该次招募结束后保存 ${REC_MONTHS} 个月，之后由委员会删除。你可以要求提前删除自己的数据。如果你被录取，助教账号会保留。`,
            `每晚的备份（在实验室电脑上，以及加密存放在 Cloudflare）最多再保留 ${BACKUP_DAYS} 天，之后自动过期。已录入 SeeLabs 的成绩遵循 Telkom University 自己的规定。`,
          ],
        },
        {
          title: "你的权利",
          body: [
            "你可以申请数据副本、要求更正、要求删除（为保证成绩有效而必须保留的除外），也可以撤回对可选项目的同意。",
            `${reach("zh")}按照《个人数据保护法》的要求，我们会在收到请求后 3 × 24 小时内答复。`,
          ],
        },
        { title: "变更", body: ["本声明变更时，顶部的日期会随之更新，重要变更会在实验课上通知。"] },
      ],
    };

  return {
    title: "Kebijakan Privasi",
    lede: "Situs ini dipakai untuk praktikum IoT Laboratorium IRIS. Halaman ini menjelaskan data apa yang kami simpan, untuk apa, siapa yang bisa melihatnya, berapa lama disimpan, dan cara meminta salinan atau penghapusan. Kami mengikuti Undang Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi.",
    since: SINCE.privacy.id,
    sections: [
      {
        title: "Siapa Pengelolanya",
        body: [
          "Laboratorium IRIS, Divisi ASIC, S1 Teknik Elektro, Fakultas Teknik Elektro, Telkom University, Ruang Praktikum P313 dan Ruang Asisten P303, Gedung P (Deli). Koordinator Asisten bertanggung jawab atas data praktikum.",
        ],
      },
      {
        title: "Data yang Kami Simpan",
        body: ["Hanya yang dibutuhkan praktikum:"],
        list: [
          "Identitas: NIM, nama, kelas dan kelompok, diambil dari SeeLabs dan jadwal lab.",
          "Kehadiran: waktu kamu masuk ke sesi, kode sesi yang dipakai, dan alamat IP tiap percobaan masuk. Catatan ini mencegah tebak kode dan menjadi bukti kehadiranmu.",
          "Pekerjaanmu: jawaban blank kode beserta jumlah percobaannya, permintaan petunjuk, data tangkapan dari papanmu, dan daftar persiapan.",
          "Nilai dan catatan asisten untuk kelompokmu.",
          "Tugas Pendahuluan (TP): PDF yang kamu unggah, kapan kamu mengunggahnya, setiap versi sebelumnya, dan nilai tiap soalnya. IRIS menyimpan berkasnya di penyimpanan Cloudflare R2 dan hanya membukanya untukmu dan asisten.",
          "Umpan balik: disimpan bersama NIM supaya satu orang hanya memberi satu umpan balik per sesi. Asisten melihatnya tanpa nama dan NIM.",
          "Untuk asisten: nama, NIM, kode asisten, slot mengajar, nama akun SeeLabs dan catatan honor. Kata sandi SeeLabs hanya tersimpan kalau asisten menyambungkan robot SeeLabs, dalam bentuk terkunci yang cuma bisa dibuka PC robotnya. Kalau asisten memakai SeeLabs lewat lab, IRIS mencatat siapa dan dari kapan sampai kapan, bukan kata sandi atau yang dilakukan di sana.",
          "Kalau kamu mendaftar jadi asisten: akun rekrutmenmu, berkas yang kamu unggah, jawaban tesmu, rekaman wawancaramu dan nilai dari Panitia. Hanya dipakai Panitia rekrutmen dan asisten yang diberi akses.",
        ],
      },
      {
        title: "Untuk Apa",
        body: [
          "Untuk menjalankan sesi, menilai pekerjaanmu, menghitung kehadiran, membayar asisten dan memperbaiki modul. Data tidak dijual dan tidak dipakai untuk iklan.",
        ],
      },
      {
        title: "Siapa yang Bisa Melihat",
        body: [
          "Kamu melihat catatanmu sendiri. Semua asisten bisa membuka nilai dan laporan sesi, dan admin lab melihat yang dibutuhkan untuk menjalankan semester. Asisten memasukkan nilai akhirmu ke SeeLabs Telkom University.",
        ],
      },
      {
        title: "Cookie dan Penyimpanan di Peramban",
        body: [
          "Situs ini memakai paling banyak empat cookie, semuanya hanya supaya situs berjalan: sesi masukmu, bahasamu, akun rekrutmenmu kalau kamu mendaftar jadi asisten, dan mode latihan rekrutmen untuk asisten. Pilihan tampilan (tema, detail latar, jam) disimpan di penyimpanan lokal peramban. Tidak ada cookie iklan, pelacak atau analitik pihak ketiga, jadi tidak ada spanduk cookie.",
        ],
      },
      {
        title: "Layanan yang Kami Pakai",
        body: [
          "Situs dan basis datanya berjalan di PC Server lab sendiri. Cloudflare menghubungkan PC itu ke internet, meneruskan konsol langsung, dan menyimpan berkas TP, berkas rekrutmen serta cadangan malam yang terenkripsi. Halaman yang menampilkan presentasi atau simulasi rangkaian memuat Canva, Wokwi atau Tinkercad, yang bisa memasang cookie sendiri saat kamu membukanya.",
        ],
      },
      {
        title: "Berapa Lama Disimpan",
        body: [
          `Catatan praktikum disimpan satu semester, yaitu ${RETENTION_MONTHS} bulan. Semester ganjil berjalan Agustus sampai Januari dan semester genap Februari sampai Juli. Pada hari pertama semester baru, catatan praktikum semester sebelumnya terhapus otomatis: sesi, kehadiran, catatan masuk, jawaban, data tangkapan, nilai, berkas TP, umpan balik, catatan honor, laporan tertulis, jadwal dan log. Admin lab boleh menghapus semester yang sudah selesai lebih awal.`,
          "Akun asisten dan akun SeeLabs yang tersambung tidak ikut semester. Semuanya tersimpan sampai lab menghapusnya, dan kamu boleh memintanya kapan saja.",
          `Data rekrutmen (akun, berkas, jawaban, rekaman dan nilaimu) disimpan paling lama ${REC_MONTHS} bulan sesudah rekrutmennya ditutup, lalu Panitia menghapusnya. Kamu boleh meminta datamu dihapus lebih awal. Kalau kamu diterima, akun asistenmu tetap ada.`,
          `Cadangan malam, di PC lab dan terenkripsi di Cloudflare, menyimpan salinan paling lama ${BACKUP_DAYS} hari lagi, lalu kedaluwarsa sendiri. Nilai yang sudah masuk SeeLabs mengikuti aturan Telkom University.`,
        ],
      },
      {
        title: "Hakmu",
        body: [
          "Kamu boleh meminta salinan datamu, meminta perbaikan, meminta penghapusan (kecuali yang wajib disimpan supaya nilaimu tetap sah), dan menarik persetujuan untuk hal yang tidak wajib.",
          `${reach("id")} Kami jawab paling lambat 3 × 24 jam sejak permintaanmu diterima, sesuai UU Pelindungan Data Pribadi.`,
        ],
      },
      {
        title: "Perubahan",
        body: [
          "Kalau kebijakan ini berubah, tanggal di atas ikut berubah, dan perubahan penting diumumkan saat praktikum.",
        ],
      },
    ],
  };
}

// ---------- Privacy Notice ----------
// ---------- Privacy Notice ----------
// ---------- Privacy Notice ----------

// ---------- Terms of Use ----------
// ---------- Terms of Use ----------
// ---------- Terms of Use ----------

export function terms(lang: Lang): LegalDoc {
  if (lang === "en")
    return {
      title: "Terms of Use",
      lede: "These terms cover everyone who uses this site: practicum students, assistants and visitors reading the modules.",
      since: SINCE.terms.en,
      sections: [
        {
          title: "What the Site Is For",
          body: [
            "This site runs the IRIS Laboratory IoT practicum at Telkom University: the modules, the session journal, live board data and scoring. The modules and the handbook are open to everyone; the journal is for students who attend the practicum.",
          ],
        },
        {
          title: "Your Account",
          body: [
            "Sign in only with your own NIM. Don't sign in as someone else and don't pass a session code to anyone who isn't in the room. Assistants keep their password to themselves.",
          ],
        },
        {
          title: "Academic Integrity",
          body: [
            "Blank answers and captured data must come from your own group's work. Copying answers, faking board data or signing in for an absent friend is reported to the Assistant Coordinator and handled under the lab's practicum rules in the handbook.",
          ],
        },
        {
          title: "Lab Equipment",
          body: [
            "Use the PC Server, the routers and the boards as the assistants direct. Report damage or a fault to the assistant on duty right away.",
          ],
        },
        {
          title: "For Assistants",
          body: [
            "Use students' data only for the practicum. Don't share scores, NIMs or feedback outside the lab team, and send scores through the steps the site provides.",
          ],
        },
        {
          title: "When Something Goes Wrong",
          body: [
            "If the site or a lab service stops during a session, follow the assistant's instructions. Each blank answer is saved when you check it; an assistant can extend the session or mark you present by hand.",
          ],
        },
        {
          title: "Content",
          body: [
            "The modules, journals, slides and schematics belong to IRIS Laboratory. Use them for learning; ask the lab before publishing them elsewhere. Typefaces and icons keep their own open licences, listed behind the version number at the bottom of the page.",
          ],
        },
        { title: "Questions", body: [reach("en")] },
      ],
    };

  if (lang === "zh")
    return {
      title: "使用条款",
      lede: "本条款适用于所有使用本站的人：实验课学生、助教以及阅读模块的访客。",
      since: SINCE.terms.zh,
      sections: [
        {
          title: "本站用途",
          body: [
            "本站用于 Telkom University IRIS 实验室的物联网实验课：模块、课堂实验报告、开发板实时数据和评分。模块和手册对所有人开放；实验报告只供参加实验课的学生使用。",
          ],
        },
        {
          title: "你的账号",
          body: [
            "只能用你自己的学号登录。不要冒充他人登录，也不要把课堂代码告诉不在教室里的人。助教要保管好自己的密码。",
          ],
        },
        {
          title: "学术诚信",
          body: [
            "代码填空的答案和采集的数据必须来自你们小组自己的工作。抄答案、伪造开发板数据或替缺席的同学登录，会报告给助教协调员，并按手册中的实验室规则处理。",
          ],
        },
        {
          title: "实验室设备",
          body: [
            "按照助教的指示使用 PC 服务器、路由器和开发板。设备损坏或故障请立即告诉值班助教。",
          ],
        },
        {
          title: "给助教",
          body: [
            "学生数据只能用于实验课。不要在实验室团队之外分享成绩、学号或反馈，并通过本站提供的步骤提交成绩。",
          ],
        },
        {
          title: "出现问题时",
          body: [
            "如果本站或实验室服务在课上中断，请听从助教的安排。每次检查填空时答案都会保存；助教可以延长课时或手动标记出勤。",
          ],
        },
        {
          title: "内容",
          body: [
            "模块、实验报告、幻灯片和电路图归 IRIS 实验室所有。可用于学习；在其他地方发布前请先询问实验室。字体和图标遵循各自的开源许可，点击页脚的版本号即可查看。",
          ],
        },
        { title: "问题", body: [reach("zh")] },
      ],
    };

  return {
    title: "Ketentuan Penggunaan",
    lede: "Ketentuan ini berlaku untuk semua yang memakai situs ini: praktikan, asisten, dan pengunjung yang membaca modul.",
    since: SINCE.terms.id,
    sections: [
      {
        title: "Situs Ini untuk Apa",
        body: [
          "Situs ini menjalankan praktikum IoT Laboratorium IRIS, Telkom University: modul, jurnal sesi, data papan secara langsung dan penilaian. Modul dan handbook terbuka untuk semua; jurnal untuk praktikan yang mengikuti praktikum.",
        ],
      },
      {
        title: "Akunmu",
        body: [
          "Masuk hanya dengan NIM milikmu sendiri. Jangan masuk sebagai orang lain dan jangan memberikan kode sesi ke orang yang tidak ada di ruangan. Asisten menjaga kata sandinya sendiri.",
        ],
      },
      {
        title: "Integritas Akademik",
        body: [
          "Jawaban blank dan data tangkapan harus hasil kerja kelompokmu sendiri. Menyalin jawaban, memalsukan data papan, atau masuk untuk teman yang tidak hadir dilaporkan ke Koordinator Asisten dan ditangani menurut aturan praktikum lab di handbook.",
        ],
      },
      {
        title: "Perangkat Lab",
        body: [
          "Pakai PC Server, router dan papan sesuai arahan asisten. Laporkan kerusakan atau gangguan ke asisten yang bertugas saat itu juga.",
        ],
      },
      {
        title: "Untuk Asisten",
        body: [
          "Pakai data praktikan hanya untuk praktikum. Jangan menyebarkan nilai, NIM atau umpan balik di luar tim lab, dan kirim nilai lewat langkah yang disediakan situs.",
        ],
      },
      {
        title: "Kalau Ada Gangguan",
        body: [
          "Kalau situs atau layanan lab berhenti saat sesi, ikuti arahan asisten. Jawabanmu tersimpan setiap kali dicek; asisten bisa memperpanjang sesi atau menandai hadir secara manual.",
        ],
      },
      {
        title: "Konten",
        body: [
          "Modul, jurnal, slide dan skema milik Laboratorium IRIS. Silakan dipakai untuk belajar; minta izin lab sebelum menerbitkannya di tempat lain. Huruf dan ikon mengikuti lisensi terbukanya masing masing, tercantum di balik nomor versi di bagian bawah halaman.",
        ],
      },
      { title: "Pertanyaan", body: [reach("id")] },
    ],
  };
}

// ---------- Terms of Use ----------
// ---------- Terms of Use ----------
// ---------- Terms of Use ----------
