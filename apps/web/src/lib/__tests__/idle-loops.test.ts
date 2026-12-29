import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type Root, type Rule } from "postcss";

/**
 * No new idle loops (performance work, Nov 2026).
 *
 * A CSS animation that loops forever on a property the compositor cannot animate (background-position,
 * mask-position, box-shadow, stroke-dashoffset, a registered @property, ...) makes the main thread produce a
 * frame on every screen refresh, even for an element nobody can see. Measured on Dashboard at Low Detail with
 * a 6x slower CPU: two or three such loops took the page from 143 to 81-90 fps idle and from 88-97 to ~50 fps
 * scrolling (perf/render-2026-11-19-praktikan-ldm-phone-cpu6.json).
 *
 * So a rule may loop such an animation only while the pointer or keyboard is on the element (:hover, :focus,
 * :focus-visible, :focus-within, :active), or it must be on the list below. The list is a ratchet: it can only
 * shrink. Adding to it needs a reason in the commit; a stale entry (fixed but still listed) fails too.
 */

const SRC = fileURLToPath(new URL("../../", import.meta.url));
const KOSMIK = fileURLToPath(new URL("../../../../../packages/kosmik/style/", import.meta.url));

/** Properties the compositor can animate without the main thread */
const COMPOSITOR = new Set([
  "transform",
  "opacity",
  "translate",
  "scale",
  "rotate",
  "offset-distance",
  "filter",
  "backdrop-filter",
]);
// filter and backdrop-filter are compositor-capable in Chrome but costly; they are policed by the
// backdrop-filter and filter budgets (phase 1.5 and 1.7), not by this idle-loop rule.

const KEYWORDS = new Set([
  "linear",
  "ease",
  "ease-in",
  "ease-out",
  "ease-in-out",
  "infinite",
  "alternate",
  "alternate-reverse",
  "reverse",
  "normal",
  "forwards",
  "backwards",
  "both",
  "none",
  "running",
  "paused",
  "step-start",
  "step-end",
]);

const STATE = /:(hover|focus|focus-visible|focus-within|active)\b/;

function files(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files(path, out);
    else if (/\.(css|astro)$/.test(name)) out.push(path);
  }
  return out;
}

function cssOf(path: string): string {
  const text = readFileSync(path, "utf8");
  if (path.endsWith(".css")) return text;
  return [...text.matchAll(/^\s*<style[^>]*>([\s\S]*?)<\/style>/gm)].map((m) => m[1]).join("\n");
}

const sources: [string, Root][] = [...files(SRC), ...files(KOSMIK)]
  .map((p) => [p, cssOf(p)] as const)
  .filter(([, css]) => css.trim() !== "")
  .map(([p, css]) => {
    const rel = p.startsWith(SRC) ? p.slice(SRC.length) : `kosmik/${p.slice(KOSMIK.length)}`;
    // Forward slashes, so the same key reads the same on Windows and on CI
    return [rel.replace(/\\/g, "/"), postcss.parse(css)];
  });

/** Every property each @keyframes animates, merged across files */
const keyframes = new Map<string, Set<string>>();
for (const [, root] of sources) {
  root.walkAtRules("keyframes", (at) => {
    const props = keyframes.get(at.params) ?? new Set<string>();
    at.walkDecls((d) => {
      props.add(d.prop.replace(/^-webkit-/, ""));
    });
    keyframes.set(at.params, props);
  });
}

function nameOf(segment: string): string | null {
  for (const word of segment.trim().split(/\s+/)) {
    if (/^[a-zA-Z_][\w-]*$/.test(word) && !KEYWORDS.has(word)) return word;
  }
  return null;
}

const norm = (s: string) => s.replace(/\s+/g, " ").trim();

/** Rules that loop an animation on a non-compositor property while idle: "file | selector | keyframes" */
function offenders(): string[] {
  const out = new Set<string>();
  for (const [file, root] of sources) {
    const check = (rule: Rule, names: string[]) => {
      if (rule.selectors.every((s) => STATE.test(s))) return;
      for (const name of names) {
        const props = keyframes.get(name);
        if (!props) continue; // keyframes not found anywhere: nothing runs
        const heavy = [...props].some((p) => !COMPOSITOR.has(p));
        if (heavy) out.add(`${file} | ${norm(rule.selector)} | ${name}`);
      }
    };
    root.walkRules((rule) => {
      let iteration = false;
      let longhandName: string | null = null;
      rule.each((d) => {
        if (d.type !== "decl") return;
        if (d.prop === "animation") {
          const names = d.value
            .split(",")
            .filter((seg) => /\binfinite\b/.test(seg))
            .map(nameOf)
            .filter((n): n is string => n !== null);
          check(rule, names);
        } else if (d.prop === "animation-iteration-count" && /\binfinite\b/.test(d.value)) {
          iteration = true;
        } else if (d.prop === "animation-name") {
          longhandName = nameOf(d.value);
        }
      });
      if (iteration && longhandName) check(rule, [longhandName]);
    });
  }
  return [...out].sort();
}

/**
 * Idle loops still to fix, with the phase that removes each. Do NOT add to this list to make a test pass:
 * make the animation hover/focus-only, one pass, or compositor-only (transform, opacity) instead.
 */
const KNOWN: readonly string[] = [
  // The painted sky's waterfall (a tiny sprite, paused off screen; phase 1.2)
  "styles/scene.css | .wf | scene-fall",
  // Popover edges and open or current ring: only while a menu is open or an item is current (phase 1.4b)
  'styles/sky.css | :root:not([data-motion-tier="0"]) .sweep-edge::before | aurora-sweep',
  'styles/sky.css | :root:not([data-motion-tier="0"]) .sweep-hover:focus-visible::after, :root:not([data-motion-tier="0"]) .sweep-hover[aria-current="true"]::after, :root:not([data-motion-tier="0"]) .sweep-hover[data-state="open"]::after | aurora-sweep',
  // v2 backdrop and smoke (DECISIONS 33 and BUILD-PROMPT Phase 1: Arus with Gerak latar Hidup is the default, the smoke drifts).
  // Removed at Low Detail, still under reduced motion, on a slow machine (data-motion-tier 0), on a still page and with Gerak latar Diam.
  "styles/v2/backdrop.css | .smoke i:nth-child(1) | smoke-back",
  "styles/v2/backdrop.css | .smoke i:nth-child(2) | smoke-mid",
  "styles/v2/backdrop.css | .smoke i:nth-child(2)::after | smoke-hue",
  "styles/v2/backdrop.css | .smoke i:nth-child(3) | smoke-front",
  "styles/v2/backdrop.css | .smoke i:nth-child(3)::after | smoke-glit",
  "styles/v2/backdrop.css | .smoke i:nth-child(3)::after | smoke-hue",
  'styles/v2/backdrop.css | html[data-bg-motion="live"]:is([data-bg="grid"], [data-bg="dots"], [data-bg="circuit"]) body::before | backdrop-drift',
  'styles/v2/backdrop.css | html[data-bg-motion="live"][data-bg="current"] body::after | current-glide',
  'styles/v2/backdrop.css | html[data-bg-motion="live"][data-bg="current"] body::after | current-run',
  'styles/v2/backdrop.css | html[data-bg-motion="live"][data-bg="current"] body::before | current-glide',
  'styles/v2/backdrop.css | html[data-bg-motion="live"][data-bg="current"] body::before | current-roam',
];

describe("idle loops on the main thread", () => {
  const found = offenders();

  it("has no new rule that loops a non-compositor animation while idle", () => {
    const fresh = found.filter((f) => !KNOWN.includes(f));
    expect(
      fresh,
      "new idle loops (make them hover/focus-only, one pass, or transform/opacity)",
    ).toEqual([]);
  });

  it("lists nothing that has already been fixed", () => {
    const stale = KNOWN.filter((k) => !found.includes(k));
    expect(stale, "fixed: remove these from KNOWN").toEqual([]);
  });

  it("never loops the shared button, panel, tab and nav sweeps while idle (the Dashboard finding)", () => {
    const shared = [
      "styles/controls.css",
      "styles/app.css",
      "components/ui/Tabs.css",
      "components/console/console.css",
    ];
    const sweeps = found.filter(
      (f) => shared.some((p) => f.startsWith(`${p} |`)) && /\| (kit|aurora)-sweep$/.test(f),
    );
    expect(sweeps).toEqual([]);
  });
});
