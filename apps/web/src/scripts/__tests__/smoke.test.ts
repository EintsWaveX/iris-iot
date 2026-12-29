// @vitest-environment jsdom
/**
 * The foreground smoke (DECISIONS 33): three bands along the bottom of every page, parted to the side edges while the
 * footer is in view, never on the full-screen pages (an exam room with sky off, the Kuis without its footer), and one set
 * only, however many page loads the ClientRouter fires.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mountSmoke } from "../smoke";

let seen: ((entries: { isIntersecting: boolean }[]) => void) | null = null;
let watching: Element[] = [];

beforeEach(() => {
  seen = null;
  watching = [];
  (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = class {
    constructor(cb: typeof seen) {
      seen = cb;
    }
    observe(el: Element) {
      watching.push(el);
    }
    disconnect() {
      watching = [];
    }
  };
  document.body.innerHTML = '<main></main><footer class="ftr"></footer>';
  document.documentElement.removeAttribute("data-sky");
  document.documentElement.removeAttribute("data-footer");
});
afterEach(() => (document.body.innerHTML = ""));

const bands = () => [...document.querySelectorAll(".v2 > .smoke")];

describe("mountSmoke", () => {
  it("adds three hidden-from-readers bands in a .v2 holder, the side ones parted away", () => {
    mountSmoke();
    expect(bands().map((b) => b.className)).toEqual([
      "smoke",
      "smoke smoke--l smoke--off",
      "smoke smoke--r smoke--off",
    ]);
    expect(
      bands().every((b) => b.getAttribute("aria-hidden") === "true" && b.children.length === 3),
    ).toBe(true);
  });

  it("parts at the footer: the bottom band sinks, the side bands come in, and back when it leaves", () => {
    mountSmoke();
    expect(watching).toEqual([document.querySelector(".ftr")]);
    seen!([{ isIntersecting: true }]);
    expect(bands().map((b) => b.classList.contains("smoke--off"))).toEqual([true, false, false]);
    seen!([{ isIntersecting: false }]);
    expect(bands().map((b) => b.classList.contains("smoke--off"))).toEqual([false, true, true]);
  });

  it("stays away from an exam room (sky off) and from a page without its footer (the Kuis)", () => {
    document.documentElement.setAttribute("data-sky", "off");
    mountSmoke();
    expect(bands()).toEqual([]);
    document.documentElement.removeAttribute("data-sky");
    document.documentElement.setAttribute("data-footer", "off");
    mountSmoke();
    expect(bands()).toEqual([]);
  });

  it("keeps one set over repeated page loads, and its cleanup removes it", () => {
    const stop = mountSmoke();
    mountSmoke();
    expect(bands()).toHaveLength(3);
    stop();
    expect(bands()).toEqual([]);
    expect(watching).toEqual([]);
  });
});
