/**
 * Tampilan (mockup 01-shell's menu rows): language, theme, the background, the nav clock, sound. Every choice applies in place, so the
 * menu stays open while the reader tries things.
 */
import { dict } from "../../lib/app";
import { type Lang } from "../../lib/kelas";
import {
    setBackground,
    setBackgroundMotion,
    setClock,
    setSound,
    setTheme,
    usePrefs,
    type BackgroundMotionPref,
    type BackgroundPref,
    type ClockPref,
    type ThemePref,
} from "../../lib/prefs";

/** Fired to open the header's Tampilan from anywhere (the Akun pages link to it instead of keeping a copy) */
export const OPEN_DISPLAY = "iris:display";

const T = dict({
    id: {
        language: "Bahasa",
        theme: "Tema",
        themes: { dark: "Gelap", light: "Terang", system: "Otomatis", matahari: "Matahari" },
        bg: "Latar",
        bgs: {
            current: "Arus",
            circuit: "Sirkuit",
            grid: "Grid",
            dots: "Titik",
            mist: "Kabut",
            plain: "Polos",
        },
        motion: "Gerak latar",
        motions: { live: "Hidup", still: "Diam" },
        clock: "Jam di navigasi",
        clocks: { auto: "Otomatis", on: "Selalu", off: "Sembunyikan" },
        sound: "Suara",
        sounds: { on: "Nyala", off: "Mati" },
    },
    en: {
        language: "Language",
        theme: "Theme",
        themes: { dark: "Dark", light: "Light", system: "Automatic", matahari: "Sun" },
        bg: "Background",
        bgs: {
            current: "Current",
            circuit: "Circuit",
            grid: "Grid",
            dots: "Dots",
            mist: "Mist",
            plain: "Plain",
        },
        motion: "Background motion",
        motions: { live: "Live", still: "Still" },
        clock: "Clock in the navigation",
        clocks: { auto: "Automatic", on: "Always", off: "Hide" },
        sound: "Sound",
        sounds: { on: "On", off: "Off" },
    },
});

export const LANGS: [Lang, string][] = [
    ["id", "ID"],
    ["en", "EN"],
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
            <Row<BackgroundPref> label={t.bg} value={p.background} options={pairs(t.bgs)} onPick={setBackground} />
            <Row<BackgroundMotionPref>
                label={t.motion}
                value={p.backgroundMotion}
                options={pairs(t.motions)}
                onPick={setBackgroundMotion}
            />
            {!ringkas && (
                <>
                    <Row<ClockPref> label={t.clock} value={p.clock} options={pairs(t.clocks)} onPick={setClock} />
                    <Row
                        label={t.sound}
                        value={p.sound ? "on" : "off"}
                        options={pairs(t.sounds)}
                        onPick={(v) => setSound(v === "on")}
                    />
                </>
            )}
        </>
    );
}
