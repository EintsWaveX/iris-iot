/**
 * The reader's display choices (the Tampilan menu), kept in
 * localStorage so they work signed out and apply before the first paint
 * (public/theme-init.js reads the same keys):
 *
 *   iris-theme      dark | light | system | matahari   (dark by default; matahari: light while the sun is up over the lab)
 *   iris-bg         current | circuit | grid | dots | mist | plain   the background (current)
 *   iris-bg-motion  live | still            whether the background moves (live)
 *   iris-clock      auto | on | off         the clock in the navigation
 *   iris-keys       on | off                keyboard shortcuts (the "?" sheet)
 *   iris-keyhints   on | off                shortcut keys shown on buttons (off)
 *   iris-sound      on | off                sound, for now the envelope's chime (on)
 *
 * A change fires "iris-prefs" on window so open islands follow along.
 */
import { useEffect, useState } from "react";

export type ThemePref = "dark" | "light" | "system" | "matahari";
export type ClockPref = "auto" | "on" | "off";
export type BackgroundPref = "current" | "circuit" | "grid" | "dots" | "mist" | "plain";
export type BackgroundMotionPref = "live" | "still";

function read(key: string): string | null {
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

function write(key: string, value: string) {
    try {
        window.localStorage.setItem(key, value);
    } catch {
        /* storage blocked: the choice still applies to this page */
    }
    window.IrisPrefs?.apply();
    window.dispatchEvent(new Event("iris-prefs"));
}

interface Prefs {
    theme: ThemePref;
    background: BackgroundPref;
    backgroundMotion: BackgroundMotionPref;
    clock: ClockPref;
    sound: boolean;
}

function readPrefs(): Prefs {
    const theme = read("iris-theme");
    const clock = read("iris-clock");
    return {
        theme: theme === "light" || theme === "system" || theme === "matahari" ? theme : "dark",
        background: (read("iris-bg") as BackgroundPref | null) ?? "current",
        backgroundMotion: read("iris-bg-motion") === "still" ? "still" : "live",
        clock: clock === "on" || clock === "off" ? clock : "auto",
        sound: read("iris-sound") !== "off",
    };
}

export const setTheme = (v: ThemePref) => write("iris-theme", v);
export const setBackground = (v: BackgroundPref) => write("iris-bg", v);
export const setBackgroundMotion = (v: BackgroundMotionPref) => write("iris-bg-motion", v);
export const setShortcuts = (on: boolean) => write("iris-keys", on ? "on" : "off");

/** Keyboard shortcuts are on unless the reader turned them off. */
export function shortcutsOn(): boolean {
    return read("iris-keys") !== "off";
}
export const setKeyHints = (on: boolean) => write("iris-keyhints", on ? "on" : "off");

/** Shortcut keys on buttons (`data-key`) are hidden unless asked for. */
export function keyHintsOn(): boolean {
    return read("iris-keyhints") === "on";
}
export const setSound = (on: boolean) => write("iris-sound", on ? "on" : "off");

/** Sound is on unless the reader turned it off (the envelope's speaker button writes the same key). */
export function soundOn(): boolean {
    return read("iris-sound") !== "off";
}
export const setClock = (v: ClockPref) => write("iris-clock", v);
/** The current choices, re-read whenever any of them changes. */
export function usePrefs(): Prefs {
    const [p, setP] = useState<Prefs>({
        theme: "dark",
        background: "current",
        backgroundMotion: "live",
        clock: "auto",
        sound: true,
    });
    useEffect(() => {
        const on = () => setP(readPrefs());
        on();
        window.addEventListener("iris-prefs", on);
        window.addEventListener("storage", on);
        return () => {
            window.removeEventListener("iris-prefs", on);
            window.removeEventListener("storage", on);
        };
    }, []);
    return p;
}
