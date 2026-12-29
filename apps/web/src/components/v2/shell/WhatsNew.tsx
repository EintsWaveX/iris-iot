/**
 * The footer's version line and its "Yang baru" notes (mockup 01-shell, shell.js d-ver): a small dialog of what this
 * version changed, ending with the credits the old footer carried.
 */
import { useState } from "react";
import { dict } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { VERSION } from "../../../lib/versi";
import Dialog from "../Dialog";

const T = dict({
  id: {
    open: "Yang baru",
    title: `Yang baru di v${VERSION}`,
    notes: [
      "Yang menunggumu bisa diabaikan, dan bisa dikembalikan kapan saja.",
      "Semua daftar panjang sekarang per halaman.",
      "Semua latar belakang bergerak kalau Gerak Latar disetel Hidup, dan ikut tema terang.",
      "Menu akun lebih lebar, dan versi situs punya nama.",
    ],
    credits:
      "Ikon Phosphor (MIT). Huruf Inter, Plus Jakarta Sans, JetBrains Mono dan Noto Sans SC (SIL Open Font License).",
  },
  en: {
    open: "What's new",
    title: `What's new in v${VERSION}`,
    notes: [
      "What waits for you can be ignored, and brought back at any time.",
      "Every long list now comes in pages.",
      "Every background moves when Background Motion is Live, and follows the light theme.",
      "The account menu is wider, and site versions have names.",
    ],
    credits:
      "Phosphor icons (MIT). Inter, Plus Jakarta Sans, JetBrains Mono and Noto Sans SC typefaces (SIL Open Font License).",
  },
  zh: {
    open: "新内容",
    title: `v${VERSION} 的新内容`,
    notes: [
      "等你处理的事项可以忽略，也可以随时恢复。",
      "所有长列表都分页显示。",
      "背景动效开启时，所有背景都会动，并跟随浅色主题。",
      "账户菜单更宽，网站版本也有了名字。",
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
