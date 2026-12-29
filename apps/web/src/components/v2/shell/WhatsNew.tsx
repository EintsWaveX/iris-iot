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
      "Notifikasi selalu terlihat, di atas asap.",
      "Layar PC Server tidak lagi macet karena tombol yang tertahan saat halaman dimuat ulang.",
      "Halaman perawatan punya tampilan baru, dan terbuka lagi sendiri.",
    ],
    credits:
      "Ikon Phosphor (MIT). Huruf Inter, Plus Jakarta Sans, JetBrains Mono dan Noto Sans SC (SIL Open Font License).",
  },
  en: {
    open: "What's new",
    title: `What's new in v${VERSION}`,
    notes: [
      "Notifications are always visible, above the smoke.",
      "The PC Server's screen no longer gets stuck on a key held while the page was refreshed.",
      "The maintenance page has a new look, and opens again by itself.",
    ],
    credits:
      "Phosphor icons (MIT). Inter, Plus Jakarta Sans, JetBrains Mono and Noto Sans SC typefaces (SIL Open Font License).",
  },
  zh: {
    open: "新内容",
    title: `v${VERSION} 的新内容`,
    notes: [
      "通知始终显示在烟雾之上。",
      "刷新页面时按住的键不再让 PC Server 的屏幕卡住。",
      "维护页面有了新外观，并会自动重新打开。",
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
