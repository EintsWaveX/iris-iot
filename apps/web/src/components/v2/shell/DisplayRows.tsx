/**
 * Tampilan (mockup 01-shell's menu rows): language, theme, background detail, the backdrop and its motion, the nav clock,
 * sound and, while 中文, the Mandarin heading weight. Every choice applies in place, so the menu stays open while the reader
 * tries things. The Langit and Blur latar rows of v1 tuned the painted sky, which v2 replaced with the backdrop.
 */
import { dict } from "../../../lib/app";
import { ZH_ENABLED, type Lang } from "../../../lib/kelas";
import {
  setBackground,
  setBackgroundMotion,
  setClock,
  setDetail,
  setSound,
  setTheme,
  setZhWeight,
  usePrefs,
  type BackgroundMotionPref,
  type BackgroundPref,
  type ClockPref,
  type DetailPref,
  type ThemePref,
  type ZhWeight,
} from "../../../lib/prefs";

/** Fired to open the header's Tampilan from anywhere (the Akun pages link to it instead of keeping a copy) */
export const OPEN_DISPLAY = "iris:display";

const T = dict({
  id: {
    language: "Bahasa",
    theme: "Tema",
    themes: { dark: "Gelap", light: "Terang", system: "Otomatis", matahari: "Matahari" },
    detail: "Detail latar",
    details: { auto: "Otomatis", ldm: "Rendah", normal: "Normal", hd: "HD" },
    bg: "Latar",
    bgs: {
      plain: "Polos",
      current: "Arus",
      grid: "Grid",
      dots: "Titik",
      circuit: "Sirkuit",
      mist: "Kabut",
    },
    motion: "Gerak latar",
    motions: { still: "Diam", live: "Hidup" },
    clock: "Jam di navigasi",
    clocks: { auto: "Otomatis", on: "Selalu", off: "Sembunyikan" },
    sound: "Suara",
    sounds: { on: "Nyala", off: "Mati" },
    zhWeight: "Tebal judul Mandarin",
  },
  en: {
    language: "Language",
    theme: "Theme",
    themes: { dark: "Dark", light: "Light", system: "Automatic", matahari: "Sun" },
    detail: "Background detail",
    details: { auto: "Automatic", ldm: "Low", normal: "Normal", hd: "HD" },
    bg: "Background",
    bgs: {
      plain: "Plain",
      current: "Current",
      grid: "Grid",
      dots: "Dots",
      circuit: "Circuit",
      mist: "Mist",
    },
    motion: "Background motion",
    motions: { still: "Still", live: "Live" },
    clock: "Clock in the navigation",
    clocks: { auto: "Automatic", on: "Always", off: "Hide" },
    sound: "Sound",
    sounds: { on: "On", off: "Off" },
    zhWeight: "Mandarin heading weight",
  },
  zh: {
    language: "语言",
    theme: "主题",
    themes: { dark: "深色", light: "浅色", system: "自动", matahari: "太阳" },
    detail: "背景细节",
    details: { auto: "自动", ldm: "低", normal: "普通", hd: "高清" },
    bg: "背景",
    bgs: {
      plain: "纯色",
      current: "电流",
      grid: "网格",
      dots: "圆点",
      circuit: "电路",
      mist: "薄雾",
    },
    motion: "背景动态",
    motions: { still: "静止", live: "流动" },
    clock: "导航栏时钟",
    clocks: { auto: "自动", on: "总是显示", off: "隐藏" },
    sound: "声音",
    sounds: { on: "开", off: "关" },
    zhWeight: "标题粗细",
  },
});

export const LANGS: [Lang, string][] = [
  ["id", "ID"],
  ["en", "EN"],
  ...(ZH_ENABLED ? [["zh", "中文"] as [Lang, string]] : []),
];

function Row<V extends string>({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: V;
  options: [V, string][];
  onPick: (v: V) => void;
}) {
  return (
    <div className="menu__row">
      <span>{label}</span>
      <span className="seg" role="group" aria-label={label}>
        {options.map(([v, l]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onPick(v)}>
            {l}
          </button>
        ))}
      </span>
    </div>
  );
}

const pairs = <V extends string>(o: Record<V, string>) => Object.entries(o) as [V, string][];

/** `ringkas`: a full-screen page whose bar already has the language and the sound, and has no navigation clock. */
export default function DisplayRows({
  lang,
  onLang,
  ringkas,
}: {
  lang: Lang;
  onLang: (to: Lang) => void;
  ringkas?: boolean;
}) {
  const t = T[lang];
  const p = usePrefs();
  return (
    <>
      {!ringkas && <Row label={t.language} value={lang} options={LANGS} onPick={onLang} />}
      <Row<ThemePref> label={t.theme} value={p.theme} options={pairs(t.themes)} onPick={setTheme} />
      <Row<DetailPref>
        label={t.detail}
        value={p.detail}
        options={pairs(t.details)}
        onPick={setDetail}
      />
      <Row<BackgroundPref>
        label={t.bg}
        value={p.background}
        options={pairs(t.bgs)}
        onPick={setBackground}
      />
      <Row<BackgroundMotionPref>
        label={t.motion}
        value={p.backgroundMotion}
        options={pairs(t.motions)}
        onPick={setBackgroundMotion}
      />
      {!ringkas && (
        <>
          <Row<ClockPref>
            label={t.clock}
            value={p.clock}
            options={pairs(t.clocks)}
            onPick={setClock}
          />
          <Row
            label={t.sound}
            value={p.sound ? "on" : "off"}
            options={pairs(t.sounds)}
            onPick={(v) => setSound(v === "on")}
          />
        </>
      )}
      {lang === "zh" && (
        <Row<ZhWeight>
          label={t.zhWeight}
          value={p.zhWeight}
          options={[
            ["500", "细 500"],
            ["700", "粗 700"],
          ]}
          onPick={setZhWeight}
        />
      )}
    </>
  );
}

/** The current Tampilan choices as a short list, for the Akun pages: what is set now sits beside the button that opens it. */
export function DisplaySummary({ lang, wide = false }: { lang: Lang; wide?: boolean }) {
  const t = T[lang];
  const p = usePrefs();
  const rows: [string, string][] = [
    [t.theme, t.themes[p.theme]],
    [
      t.detail,
      p.detail === "auto" ? `${t.details.auto} (${t.details[p.level]})` : t.details[p.detail],
    ],
    [t.bg, `${t.bgs[p.background]} · ${t.motions[p.backgroundMotion]}`],
    [t.language, LANGS.find(([v]) => v === lang)?.[1] ?? lang],
    [t.clock, t.clocks[p.clock]],
    [t.sound, p.sound ? t.sounds.on : t.sounds.off],
  ];
  return (
    <div className="v2">
      <dl className={wide ? "dispsum dispsum--wide" : "dispsum"}>
        {rows.map(([k, v]) => (
          <div key={k} className="dispsum__row">
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
