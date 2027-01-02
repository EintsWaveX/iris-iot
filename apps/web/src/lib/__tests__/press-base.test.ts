import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postcss, { type AtRule } from "postcss";

/**
 * The press feedback base layer (styles/base.css): every selector is wrapped in :where() so a component's own
 * rule always wins, it uses the compositor's `scale`, and it sits behind the reduced-motion query.
 */
const read = (rel: string) => readFileSync(fileURLToPath(new URL(`../../${rel}`, import.meta.url)), "utf8");
const base = postcss.parse(read("styles/base.css"));
/** The block that holds the press feedback, among the document's own rules */
const press = base.nodes.find((n): n is AtRule => n.type === "atrule" && n.params.includes("no-preference"))!;

describe("press feedback (base.css)", () => {
    it("is zero specificity: every selector is made of :where(...)", () => {
        let n = 0;
        press.walkRules((r) => {
            n++;
            expect(r.selector).toMatch(/^(:where\(.*\))+$/);
        });
        expect(n).toBe(2);
    });
    it("only animates scale, and leaves .btn its own", () => {
        press.walkDecls((d) => {
            if (d.prop === "transition") expect(d.value).toMatch(/^scale /);
            expect(["transition", "scale"]).toContain(d.prop);
        });
        expect(press.toString()).toMatch(/:not\([^)]*\.btn\)/);
    });
});
