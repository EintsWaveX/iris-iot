/** Which links the header (and the phone tab bar) shows, per role and side of the site (mockup 01-shell, 14-panel). Pure. */
import { href } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { SHELL, type ShellStrings } from "./shellStrings";

type SessionRole = "asisten" | "praktikan";
type Side = "practicum" | "recruitment";
export interface NavLink {
    /** The bare path, for isActive */
    path: string;
    href: string;
    label: string;
    badge?: number;
    dot?: "ok" | "warn";
    /** Why the badge or dot is there, for screen readers */
    note?: string;
}
export interface LabRow {
    href: string;
    label: string;
    desc: string;
    dot?: string;
    on?: boolean;
}

/** On the recruitment side a "praktikan" is a CaAs; `panitia` says the Asisten may open the Panel. */
export function navFor(role: SessionRole | "guest", side: Side, lang: Lang = "id", panitia = false): NavLink[] {
    const t = SHELL[lang];
    const link = (path: string, label: string): NavLink => ({ path, href: href(lang, path), label });
    if (side === "recruitment")
        return [
            link("/recruitment", t.home),
            panitia
                ? link("/recruitment/panel", t.panel)
                : role === "praktikan"
                  ? link("/recruitment?tab=jadwal", t.mySchedule)
                  : link("/recruitment#tahapan", t.stages),
        ];
    if (role === "asisten")
        return [
            link("/", t.home),
            link("/session", t.console),
            link("/preparation", t.prep),
            link("/grading", t.grading),
            link("/schedule", t.schedule),
        ];
    if (role === "praktikan") return [link("/", t.home), link("/dashboard", t.dashboard), link("/modules", t.modules)];
    return [link("/", t.home), link("/modules", t.modules)];
}

/** The Asisten's Lab menu: the pages used now and then, each row saying what it is for. Lab Profile needs the "profil" right. */
export function labFor(t: ShellStrings, lang: Lang, profile: boolean): LabRow[] {
    return [
        { href: href(lang, "/servers"), label: t.server, desc: t.serverDesc },
        { href: href(lang, "/reports"), label: t.reports, desc: t.reportsDesc },
        { href: href(lang, "/team"), label: t.team, desc: t.teamDesc },
        { href: href(lang, "/modules"), label: t.modules, desc: t.modulesDesc },
        ...(profile ? [{ href: href(lang, "/lab-profile"), label: t.profile, desc: t.profileDesc }] : []),
    ];
}

/** "/en/modules/2/live" -> "/modules/2/live" */
export function barePath(p: string): string {
    if (/^\/(en)\/?$/.test(p)) return "/";
    const s = /^\/(en)\//.test(p) ? p.slice(3) : p;
    return s.length > 1 && s.endsWith("/") ? s.slice(0, -1) : s;
}

export function isActive(link: string, current: string): boolean {
    if (link === "/" || link === "/recruitment") return current === link;
    if (link === "/modules") return current.startsWith("/modules");
    // Kelola TP (/tp) is Penilaian's own page.
    if (link === "/grading" && (current === "/tp" || current.startsWith("/tp/"))) return true;
    return current === link || current.startsWith(link + "/");
}

/** The avatar's letters: an Asisten's code, a Praktikan's two initials. */
export function faceOf(me: { role: SessionRole; nama: string; kode?: string }): string {
    if (me.role === "asisten") return (me.kode || me.nama).slice(0, 3).toUpperCase();
    const w = me.nama.trim().split(/\s+/).filter(Boolean);
    return ((w[0]?.[0] ?? "") + (w.length > 1 ? (w[w.length - 1]?.[0] ?? "") : (w[0]?.[1] ?? ""))).toUpperCase();
}
