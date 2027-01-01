/**
 * The only changes the SeeLabs gate makes to what passes: SeeLabs' name becomes the gate's on the way out and back
 * again on the way in, byte for byte, because Livewire signs what it sends and must get exactly that back.
 */
import { HOST_GERBANG, HOST_SEELABS } from "../../src/lib/hosts.js";

// latin1 maps every byte to one character and back, so any encoding survives.
const tukar = (b: Buffer, dari: string, ke: string) => Buffer.from(b.toString("latin1").replaceAll(dari, ke), "latin1");

export const untukPeramban = (b: Buffer) => tukar(b, HOST_SEELABS, HOST_GERBANG);
export const untukSeelabs = (b: Buffer) => tukar(b, HOST_GERBANG, HOST_SEELABS);

/** SeeLabs' own sign-in form, which the gate replaces with its own. */
export function halamanMasukSeelabs(b: Buffer): boolean {
    const t = b.toString("latin1");
    return /\bname\s*=\s*["']?username\b/i.test(t) && /\bname\s*=\s*["']?password\b/i.test(t);
}

/** An input to the end of its tag: a ">" inside a value belongs to the value. The quotes may be escaped, as in
 *  Livewire's JSON. Each character is read once, so a page cannot be made that is slow to read. */
const INPUT = /<input\b(?:[^>=]+|=\s*(?:\\?"[^"]*"|'[^']*'|[^\s>]*))*/gi;
/** Cloudflare can read what is typed into a SeeLabs page, so a password field there is switched off. */
export const tanpaSandi = (b: Buffer) =>
    Buffer.from(
        b
            .toString("latin1")
            .replace(INPUT, (t) => (/password/i.test(t) ? t.replace(/<input\b/gi, "<input disabled") : t)),
        "latin1",
    );

/** The form key on SeeLabs' own sign-in page. */
export const tokenMasuk = (b: Buffer) =>
    /name="_token"[^>]{0,200}?value="([^"]{1,200})"/.exec(b.toString("latin1"))?.[1];
