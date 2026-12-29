/** The module list's texts. */
import { dict } from "../../lib/app";

export const MK = dict({
  id: {
    eyebrow: "Modul",
    title: "Empat Modul Praktikum",
    today: "Modulmu Hari Ini",
    ledeA:
      "Atur akses langsung dari kartu. Modul yang terkunci juga tidak bisa dipilih saat memulai sesi.",
    lede: "Setiap modul bisa dibaca siapa saja. Jurnal praktikum terbuka setelah kamu mengikuti sesinya.",
    running: "Sesimu sedang berjalan",
    todayLede:
      "Selama sesimu berjalan, Modul langsung membawamu ke modul sesi ini. Modul lain bisa kamu buka lagi setelah sesi selesai.",
    cont: "Lanjutkan ke Praktikum",
    run: "Sedang Berjalan",
    open: "Terbuka",
    locked: "Terkunci",
    done: "Selesai",
    fact: (s: number, b: number) => `${s} sketch, ${b} blank kode`,
    go: (n: number) => `Buka Modul ${n}`,
    access: "Akses",
    milikmu: "kelompokmu",
    accessOf: (n: number) => `Akses Modul ${n}`,
    tagline: null as string[] | null,
    fakta: null as Record<string, string> | null,
  },
  en: {
    eyebrow: "Modules",
    title: "Four Practicum Modules",
    today: "Your Module Today",
    ledeA:
      "Set access straight from each card. A locked module also can't be picked when starting a session.",
    lede: "Anyone can read every module. The practicum journal opens after you have attended its session.",
    running: "Your session is running",
    todayLede:
      "While your session runs, Modules takes you straight to this session's module. You can open the other modules again after the session.",
    cont: "Continue to the Practicum",
    run: "Running",
    open: "Open",
    locked: "Locked",
    done: "Done",
    fact: (s: number, b: number) =>
      `${s} ${s === 1 ? "sketch" : "sketches"}, ${b} code ${b === 1 ? "blank" : "blanks"}`,
    go: (n: number) => `Open Module ${n}`,
    access: "Access",
    milikmu: "your group",
    accessOf: (n: number) => `Module ${n} access`,
    tagline: null as string[] | null,
    fakta: null as Record<string, string> | null,
  },
  zh: {
    eyebrow: "模块",
    title: "四个实验模块",
    today: "你今天的模块",
    ledeA: "直接在每张卡片上设置权限。锁住的模块在开始上课时也选不了。",
    lede: "每个人都能读所有模块。上过那节课之后，实验报告才会打开。",
    running: "你的课正在进行",
    todayLede: "上课时，模块会直接带你到这节课的模块。下课后可以再打开其他模块。",
    cont: "继续去实验",
    run: "进行中",
    open: "开放",
    locked: "已锁定",
    done: "完成",
    fact: (s: number, b: number) => `${s} 个 sketch，${b} 个代码填空`,
    go: (n: number) => `打开模块 ${n}`,
    access: "权限",
    milikmu: "你的小组",
    accessOf: (n: number) => `模块 ${n} 权限`,
    // The handbook has no Mandarin, so the cards carry their own line.
    tagline: [
      "",
      "一个 Central 和一个 Peripheral 通过 GATT 交换信号，不用 IP 网络。",
      "ESP32 通过本地 Wi-Fi 把传感器数据发给 Python 服务器。",
      "两块板子通过 Eclipse Mosquitto broker 交换数据。",
      "ESP32 板子之间的 LoRa P2P 信号寻踪。",
    ] as string[] | null,
    fakta: { "No IP network": "不用 IP 网络", "PC hotspot": "PC 服务器热点" } as Record<
      string,
      string
    > | null,
  },
});
