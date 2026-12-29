/** The boards' card and the upload sheet (page 05, mockup 05-live). What an upload can fail with is in uploadStrings.ts. */
import { dict } from "../../lib/app";
import type { UploadProgress } from "../../lib/upload-flow";

export const PP = dict({
  id: {
    allOn: "Semua tersambung",
    uploading: (nama: string) => `Mengunggah ke ${nama}`,
    failed: "Unggah gagal",
    noBrowser: "Tidak bisa di peramban ini",
    howSub: "Sekali per papan, di laptop yang tercolok.",
    gotIt: "Mengerti",
    on: "Tersambung · 115200 baud",
    synced: "waktu PC tersinkron",
    waitTime: "menunggu waktu PC",
    busy: (m: number) =>
      m === 3
        ? "Port sedang dipakai aplikasi lain. Tutup Thonny atau VS Code dulu (Thonny: Run › Disconnect), lalu tekan Hubungkan."
        : "Port sedang dipakai aplikasi lain. Tutup Serial Monitor di Arduino IDE dulu, lalu tekan Hubungkan.",
    run: (s: UploadProgress) =>
      `Mengunggah · ${s.stage === "building" ? (s.pos ? `antre, giliran ke-${s.pos}` : "membangun kode") : s.stage === "downloading" ? "mengunduh hasil bangunan" : s.phase === "erase" ? "menghapus isi papan" : `menulis ke papan ${s.percent ?? 0}%`}`,
    failRow: "Gagal mengunggah.",
    seeRun: "Lihat Proses",
    seeFail: "Lihat dan Coba Lagi",
    sendTime: "Kirim Waktu PC",
    restart: "Mulai Ulang Papan",
    restarted: (m: number, jam: string) =>
      `Dimulai ulang ${jam}.${m === 3 ? " main.py berjalan lagi." : ""}`,
    disconnect: "Putuskan",
    mine: "Hubungkan ke Laptopku",
    mineHow:
      "Colok papan ke laptopmu dengan kabel USB data dan tutup Thonny, VS Code atau Arduino IDE. Unggah menulis kode jurnal yang benar; tercatat atas namamu.",
    title: (nama: string) => `Unggah ke ${nama}`,
    sub: "Kode jurnal yang sudah benar dibangun di PC Server dan ditulis ke papan lewat kabel USB sebagai pemasangan baru: isi lama papan dihapus lebih dulu. Tidak ada yang perlu dipasang di laptopmu.",
    subPico:
      "Kode jurnal yang sudah benar ditulis ke papan lewat kabel USB sebagai main.py: isi lama papan dihapus lebih dulu, pustakanya tetap. Tidak ada yang perlu dipasang di laptopmu.",
    forGroup: (k: string) => `Kode ini untuk ${k}.`,
    show: "Tampilkan kata sandi",
    hide: "Sembunyikan kata sandi",
    writePico: (n: number) => `Menghapus isi lama, lalu menulis main.py ${n}%`,
    logged: "Tercatat atas namamu.",
    goesOn: "Boleh ditutup: penulisan jalan terus. Jangan cabut kabelnya.",
    doneNote: (nama: string) => `${nama} menjalankan kode jurnal.`,
    change: "Ubah Pengaturan",
    practice: "Latihan: tidak ada yang disimpan ke sesi mana pun.",
    noteOwn: "Langsung dari papan di laptopmu, 115200 baud.",
    noteLost: (nama: string) => `${nama} terputus. Hubungkan lagi di Sambungkan Papan.`,
    noteNone: "Belum ada papan tersambung.",
    noteNoBrowser: "Baris papan butuh Chrome atau Edge.",
    noteSim: "Angka contoh, sampai data asli kelompok ini masuk.",
    noteView: "Cermin dari laptop kelompok.",
    sim: "Simulasi",
    none: "Papan belum tersambung",
    noneHow: "Tekan Hubungkan di Sambungkan Papan. Baris muncul di sini begitu papan mengirim.",
    noBrowserTitle: "Peramban ini tidak bisa membaca papan",
    noBrowserHow:
      "Buka halaman ini di Chrome atau Edge di laptop yang tercolok papan. Nilai dan jurnalmu tidak terpengaruh.",
    layers: "Lapisan",
    layersSub: "Pesan yang sama, dibuka lapis demi lapis.",
  },
  en: {
    allOn: "All connected",
    uploading: (nama: string) => `Uploading to ${nama}`,
    failed: "Upload failed",
    noBrowser: "Not in this browser",
    howSub: "Once per board, on the laptop it is plugged into.",
    gotIt: "Got it",
    on: "Connected · 115200 baud",
    synced: "PC time synced",
    waitTime: "waiting for the PC's time",
    busy: (m: number) =>
      m === 3
        ? "Another app is using the port. Close Thonny or VS Code first (Thonny: Run › Disconnect), then press Connect."
        : "Another app is using the port. Close the Serial Monitor in Arduino IDE first, then press Connect.",
    run: (s: UploadProgress) =>
      `Uploading · ${s.stage === "building" ? (s.pos ? `number ${s.pos} in line` : "building the code") : s.stage === "downloading" ? "downloading the build" : s.phase === "erase" ? "erasing the board" : `writing to the board ${s.percent ?? 0}%`}`,
    failRow: "The upload failed.",
    seeRun: "Show Progress",
    seeFail: "See Why and Try Again",
    sendTime: "Send PC Time",
    restart: "Restart Board",
    restarted: (m: number, jam: string) =>
      `Restarted ${jam}.${m === 3 ? " main.py is running again." : ""}`,
    disconnect: "Disconnect",
    mine: "Connect to My Laptop",
    mineHow:
      "Plug the board into your laptop with a USB data cable and close Thonny, VS Code or Arduino IDE. Upload writes the correct journal code; it is logged under your name.",
    title: (nama: string) => `Upload to ${nama}`,
    sub: "The journal's correct code is built on the PC Server and written to the board over USB as a fresh install: whatever was on the board is erased first. Nothing to install on your laptop.",
    subPico:
      "The journal's correct code is written to the board over USB as main.py: whatever was on the board is erased first, its libraries stay. Nothing to install on your laptop.",
    forGroup: (k: string) => `This code is for ${k}.`,
    show: "Show the password",
    hide: "Hide the password",
    writePico: (n: number) => `Erasing the old files, then writing main.py ${n}%`,
    logged: "Logged under your name.",
    goesOn: "You can close this: the write goes on. Keep the cable in.",
    doneNote: (nama: string) => `${nama} runs the journal's code.`,
    change: "Change Settings",
    practice: "Practice: nothing is saved to any session.",
    noteOwn: "Straight from the boards on your laptop, 115200 baud.",
    noteLost: (nama: string) =>
      `${nama} was disconnected. Connect it again under Connect Your Boards.`,
    noteNone: "No board connected yet.",
    noteNoBrowser: "Board lines need Chrome or Edge.",
    noteSim: "Example numbers, until this group's real data arrives.",
    noteView: "Mirrored from the group's laptop.",
    sim: "Simulation",
    none: "No board connected yet",
    noneHow:
      "Press Connect under Connect Your Boards. Lines show up here as soon as a board sends.",
    noBrowserTitle: "This browser cannot read boards",
    noBrowserHow:
      "Open this page in Chrome or Edge on the laptop the boards are plugged into. Your scores and journal are not affected.",
    layers: "Layers",
    layersSub: "The same messages, opened layer by layer.",
  },
  zh: {
    allOn: "全部已连接",
    uploading: (nama: string) => `正在上传到${nama}`,
    failed: "上传失败",
    noBrowser: "此浏览器不支持",
    howSub: "每块板子只需一次，在插着板子的笔记本上操作。",
    gotIt: "知道了",
    on: "已连接 · 115200 baud",
    synced: "PC 时间已同步",
    waitTime: "等待 PC 时间",
    busy: (m: number) =>
      m === 3
        ? "端口正被其他应用占用。请先关闭 Thonny 或 VS Code（Thonny：Run › Disconnect），再按“连接”。"
        : "端口正被其他应用占用。请先关闭 Arduino IDE 的 Serial Monitor，再按“连接”。",
    run: (s: UploadProgress) =>
      `正在上传 · ${s.stage === "building" ? (s.pos ? `排队第 ${s.pos} 位` : "正在编译代码") : s.stage === "downloading" ? "正在下载编译结果" : s.phase === "erase" ? "正在清除板子" : `正在写入 ${s.percent ?? 0}%`}`,
    failRow: "上传失败。",
    seeRun: "查看进度",
    seeFail: "查看原因并重试",
    sendTime: "发送 PC 时间",
    restart: "重启板子",
    restarted: (m: number, jam: string) =>
      `已于 ${jam} 重启。${m === 3 ? "main.py 已重新运行。" : ""}`,
    disconnect: "断开",
    mine: "连接到我的笔记本",
    mineHow:
      "用 USB 数据线把板子插到你的笔记本上，并关闭 Thonny、VS Code 或 Arduino IDE。上传会写入正确的实验代码，并记在你名下。",
    title: (nama: string) => `上传到${nama}`,
    sub: "正确的实验代码在 PC 服务器上编译，经 USB 线以全新安装的方式写入板子：板上原有内容先全部清除。笔记本上无需安装任何东西。",
    subPico:
      "正确的实验代码经 USB 线写入板子的 main.py：板上原有内容先清除，库会保留。笔记本上无需安装任何东西。",
    forGroup: (k: string) => `这份代码用于${k}。`,
    show: "显示密码",
    hide: "隐藏密码",
    writePico: (n: number) => `清除旧内容，然后写入 main.py ${n}%`,
    logged: "已记在你名下。",
    goesOn: "可以关闭：写入会继续。请不要拔线。",
    doneNote: (nama: string) => `${nama} 正在运行实验代码。`,
    change: "修改设置",
    practice: "练习：不会保存到任何场次。",
    noteOwn: "直接来自你笔记本上的板子，115200 baud。",
    noteLost: (nama: string) => `${nama} 已断开。请在“连接板子”中重新连接。`,
    noteNone: "还没有连接板子。",
    noteNoBrowser: "读取板子需要 Chrome 或 Edge。",
    noteSim: "示例数字，直到这个小组的真实数据到达。",
    noteView: "来自小组笔记本的镜像。",
    sim: "模拟",
    none: "还没有连接板子",
    noneHow: "请在“连接板子”中按“连接”。板子一发送，内容就会出现在这里。",
    noBrowserTitle: "此浏览器无法读取板子",
    noBrowserHow: "请在插着板子的笔记本上用 Chrome 或 Edge 打开本页。你的成绩和报告不受影响。",
    layers: "分层",
    layersSub: "同样的消息，逐层打开。",
  },
});
