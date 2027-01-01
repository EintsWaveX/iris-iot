/**
 * Sign-in is its own page, /login (Phase 9 mockup p-login). Every "Masuk"
 * button comes here: it goes to the page with ?next= set to where the
 * person was, or, already on the page, puts the cursor in the first field.
 */
import { langOfPath, pathForLang, type Lang } from "./kelas";

/** Fired when a request is refused because the sign-in is gone (401 belum_masuk); IdentityWatch looks at once. */
export const SESI_HABIS = "iris:sesi-habis";

export function isSignInPath(pathname = location.pathname): boolean {
    return /^(\/(en))?\/login\/?$/.test(pathname);
}

/** Where to go after signing in: `next` in the person's language, or the role's own page. The finished address is checked,
 *  not `next` itself: taking "/en" off "/en//evil.example" leaves an address on another site. */
const RUMAH = { asisten: "/session", praktikan: "/dashboard", caas: "/recruitment" };
export function tujuanMasuk(next: string | null, role: keyof typeof RUMAH, lang: Lang): string {
    const sendiri = pathForLang(RUMAH[role], lang);
    if (!next?.startsWith("/") || isSignInPath(next.split(/[?#]/)[0])) return sendiri;
    // A CaAs is nobody on the practicum side: only a page of the recruitment side brings them back.
    if (role === "caas" && !/^(\/(en))?\/recruitment(?![^/?#])/.test(next)) return sendiri;
    const ke = pathForLang(next, lang);
    const situs = "http://situs.invalid";
    return URL.canParse(ke, situs) && new URL(ke, situs).origin === situs ? ke : sendiri;
}

export function signInHref(next?: string): string {
    const here = next ?? location.pathname + location.search;
    const base = pathForLang("/login", langOfPath(location.pathname));
    if (isSignInPath(here.split("?")[0]) || /^\/((en)\/?)?$/.test(here)) return base;
    return `${base}?next=${encodeURIComponent(here)}`;
}

/** `ikut`: the Praktikan is signing in to join the running session (a
 *  "join" button), so the page skips asking why and goes to the code. `tab`: in a new tab, for a page with unsaved edits. */
export function openSignIn(next?: string, opts: { ikut?: boolean; tab?: boolean } = {}): void {
    if (isSignInPath()) {
        // The NIM field, or the Asisten code's first box (2026-10-09).
        const nim = (document.getElementById("login-nim") ??
            document.getElementById("login-kode-0")) as HTMLInputElement | null;
        nim?.focus();
        nim?.select();
        return;
    }
    // ulang=1: the app asked for a fresh sign-in, so /login shows its form even
    // to someone still signed in (2026-10-07: a Praktikan moved to another
    // group, or on an earlier session's sign-in, bounced straight back).
    const to = signInHref(next);
    const ke = to + (to.includes("?") ? "&" : "?") + "ulang=1" + (opts.ikut ? "&ikut=1" : "");
    if (opts.tab) window.open(ke, "_blank");
    else location.assign(ke);
}
