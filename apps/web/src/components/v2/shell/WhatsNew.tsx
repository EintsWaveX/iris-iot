/**
 * The footer's version line and its "Yang baru" notes (mockup 01-shell, shell.js d-ver): a small dialog of what this
 * version changed, ending with the credits the old footer carried.
 */
import { useState } from "react";
import { dict } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import Dialog from "../Dialog";

/** The site's version, shown in the footer; raise it with each release */
export const VERSION = "2.0.0-alpha.1";

const T = dict({
  id: {
    open: "Yang baru",
    title: `Yang baru di v${VERSION}`,
    notes: [
      "Tampilan baru di semua halaman, dari layar lebar sampai ponsel.",
      "Rekrutmen punya sisi sendiri, dengan menu dan berandanya sendiri.",
      "Beberapa sesi bisa berjalan bersamaan, termasuk Praktikum Susulan.",
      "Mode TOT dipisah menjadi Sesi, Peserta, dan Riwayat.",
    ],
    credits:
      "Ikon Phosphor (MIT). Huruf Inter, Plus Jakarta Sans, JetBrains Mono dan Noto Sans SC (SIL Open Font License).",
  },
  en: {
    open: "What's new",
    title: `What's new in v${VERSION}`,
    notes: [
      "A new look on every page, from wide screens down to phones.",
      "Recruitment has a side of its own, with its own menu and home.",
      "Several sessions can run at once, Praktikum Susulan included.",
      "TOT mode is split into Sessions, Participants and History.",
    ],
    credits:
      "Phosphor icons (MIT). Inter, Plus Jakarta Sans, JetBrains Mono and Noto Sans SC typefaces (SIL Open Font License).",
  },
  zh: {
    open: "新内容",
    title: `v${VERSION} 的新内容`,
    notes: [
      "所有页面都有新外观，从宽屏到手机。",
      "招募有了独立的一侧，有自己的菜单和首页。",
      "多个课程可以同时进行，包括补课。",
      "TOT 模式分为课程、参与者和记录。",
    ],
    credits:
      "Phosphor 图标（MIT）。Inter、Plus Jakarta Sans、JetBrains Mono 与 Noto Sans SC 字体（SIL Open Font License）。",
  },
});

export default function WhatsNew({ lang }: { lang: Lang }) {
  const t = T[lang];
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="ver" onClick={() => setOpen(true)}>
        {`v${VERSION}`}
        <span className="hide-phone"> · {t.open}</span>
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t.title} lang={lang}>
        <ul className="small">
          {t.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
        <p className="small">{t.credits}</p>
      </Dialog>
    </>
  );
}
