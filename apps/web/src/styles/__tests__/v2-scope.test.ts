/**
 * v2 and v1 CSS share every page until Phases 2 to 4 rebuild the bodies (DECISIONS 42), and v1 already uses .btn, .seg,
 * .tabs, .card, .menu and more. So every v2 rule lives under `.v2` (a shell wrapper, or <body> of a rebuilt page); only the
 * document-level rules listed here may stand outside it.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dir = new URL("../v2/", import.meta.url);

const DOCUMENT_LEVEL = [
    // the theme's holo colours are custom properties on the root (holo.css)
    // scroll lock under a v2 dialog (html:has(dialog.dlg:modal)) and room above the phone tab bar (html:has(.tabbar)) as well
    /^(:root|html)(\[[^\]]+\]|:(is|has)\([^)]*\))*( body(:has\([^)]*\))?(::before|::after)?)?$/,
    // the background is the page's, v2 or not (backdrop.css)
    /^(html(\[[^\]]+\]|:is\([^)]*\))* )?\.backdrop(::before|::after)?$/,
    /^body\.has-drawer$/,
    // printing the Tubes recap leaves nothing else on the paper, the page frame outside .v2 included (panitia.css)
    /^body:has\(\.pan-tbrekap\) :not\(:has\(\.pan-tbrekap\), \.pan-tbrekap, \.pan-tbrekap \*\)$/,
    // printing a file leaves only its pages, which stand on <body> (pdf.css)
    /^(html\.pdfv-printing body > :not\(\.pdfv-print\)|(html\.pdfv-printing )?\.pdfv-print( img(:last-child)?)?)$/,
    // ZSH's Inspeksi marks an element of any page, v2 or not (zsh.css)
    /^\.zsh-(hover|picked)$/,
    /^body\.zsh-picking > :not\(:has\(\.zsh\)\) \*$/,
    /^::view-transition-group\([a-z-]+\)$/,
];

/** Every style rule's selector with the selectors of the rules it is nested in. */
function rules(css: string): { selector: string; outer: string[] }[] {
    const text = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""');
    const stack: string[] = [];
    const out: { selector: string; outer: string[] }[] = [];
    let buf = "";
    for (const c of text) {
        if (c === "{") {
            const head = buf.trim().replace(/\s+/g, " ");
            const inKeyframes = stack.some((s) => s.startsWith("@keyframes"));
            if (!head.startsWith("@") && !inKeyframes) out.push({ selector: head, outer: [...stack] });
            stack.push(head);
            buf = "";
        } else if (c === "}") {
            stack.pop();
            buf = "";
        } else if (c === ";") buf = "";
        else buf += c;
    }
    return out;
}

const files = () => readdirSync(dir).filter((f) => f.endsWith(".css"));

describe("v2 stylesheets", () => {
    it("exist", () => {
        expect(existsSync(new URL("index.css", dir))).toBe(true);
        expect(files().length).toBeGreaterThan(1);
    });

    it("style nothing outside .v2 except the document-level rules", () => {
        const loose = files().flatMap((f) =>
            rules(readFileSync(new URL(f, dir), "utf8"))
                .filter((r) => r.selector !== ".v2" && !r.outer.includes(".v2"))
                .flatMap((r) => r.selector.split(/,(?![^(]*\))/).map((s) => s.trim()))
                .filter((s) => !DOCUMENT_LEVEL.some((ok) => ok.test(s)))
                .map((s) => `${f}: ${s}`),
        );
        expect(loose).toEqual([]);
    });

    it("put their rules in no cascade layer, so v1's unlayered CSS cannot outrank them", () => {
        const layered = files()
            .filter((f) => f !== "index.css")
            .filter((f) => /@layer\b/.test(readFileSync(new URL(f, dir), "utf8")));
        expect(layered).toEqual([]);
    });

    it("use theme colours through utilities, never var(--color-*), which is only emitted when a utility uses it", () => {
        const raw = files().filter((f) => /var\(--color-/.test(readFileSync(new URL(f, dir), "utf8")));
        expect(raw).toEqual([]);
    });

    it("keep Preflight off", () => {
        const index = readFileSync(new URL("index.css", dir), "utf8");
        // either import would bring Tailwind's reset in
        expect(index).not.toMatch(/@import\s+"tailwindcss(\/preflight\.css)?"/);
    });
});
