/**
 * Every host the web answers on or points at (DECISIONS 15). A host change is
 * an edit in this file and nowhere else: the CSP (server/rules.ts), the
 * canonical links and sitemap (lab.ts), the live-update socket (siaran.ts,
 * penyiar.ts), the quiz and the hunt links all read it.
 */

/** The site answers on each of these; the first is canonical (links, sitemap,
 *  previews). shortcut: the campus host does not resolve yet (2026-12-20); move
 *  it to the front the day it answers, 2027. */
export const SITE_HOSTS = ["irisiotlab.com", "irisiotlab.telkomuniversity.ac.id"] as const;

/** Lab services on the Cloudflare zone. Their names are flashed into boards and
 *  printed in handouts, so they stay put when the site moves. */
export const HOST_QUIZ = "games.irisiotlab.com";
export const HOST_HUNT = "hunt.irisiotlab.com";
export const HOST_RELAY = "konsol.irisiotlab.com";
/** The relay Worker's own address, the fallback when the custom domain is down. */
const HOST_RELAY_FALLBACK = "iris-konsol.iris-iot-relay.workers.dev";

/** SeeLabs itself. The name resolves on the campus network only. */
export const HOST_SEELABS = "seelabs.telkomuniversity.ac.id";
/** IRIS's own gate to it (server/gerbang, DECISIONS 54). A name under the first site host, so its cookies can be Strict. */
export const HOST_GERBANG = "seelabs.irisiotlab.com";
/** A colleague's gate, until IRIS's own is proven on the real SeeLabs; then it goes. */
export const HOST_ATHENA = "athena.ptrkr.moe";

/** True for one of the site's hosts or a name under it (www., pc.). A port is ignored. */
export function isSiteHost(host: string): boolean {
    const h = host.toLowerCase().replace(/:\d+$/, "");
    return SITE_HOSTS.some((s) => h === s || h.endsWith(`.${s}`));
}

/** The CSP `connect-src` list. 'self' is spelled out per host for browsers
 *  that do not let 'self' cover wss://. */
export function cspConnectSrc(): string {
    return [
        "'self'",
        ...[...SITE_HOSTS, HOST_QUIZ, HOST_RELAY, HOST_RELAY_FALLBACK].map((h) => `wss://${h}`),
        ...[HOST_RELAY, HOST_RELAY_FALLBACK].map((h) => `https://${h}`),
    ].join(" ");
}
