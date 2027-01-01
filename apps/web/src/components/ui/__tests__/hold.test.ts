// @vitest-environment jsdom
/**
 * The hold button (BUILD-PROMPT Phase 1: 1.2 s, keyboard too): a destructive act fires only after a full hold, so a click,
 * a slip or a stray Enter never fires it.
 */
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HoldButton from "../HoldButton";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

async function mount() {
    const onHeld = vi.fn();
    const box = document.body.appendChild(document.createElement("div"));
    root = createRoot(box);
    await act(async () => root!.render(h(HoldButton, { label: "Akhiri Sesi", onHeld })));
    return { button: box.querySelector("button")!, onHeld };
}

const fire = (el: Element, type: string, init: KeyboardEventInit & MouseEventInit = {}) =>
    act(() => {
        const E = type.startsWith("key") ? KeyboardEvent : MouseEvent;
        el.dispatchEvent(new E(type, { bubbles: true, button: 0, ...init }));
    });
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
    act(() => root?.unmount());
    document.body.innerHTML = "";
    vi.useRealTimers();
});

describe("HoldButton", () => {
    it("does nothing when let go at 1199 ms", async () => {
        const { button, onHeld } = await mount();
        fire(button, "pointerdown");
        wait(1199);
        fire(button, "pointerup");
        wait(2000);
        expect(onHeld).not.toHaveBeenCalled();
    });

    it("fires once after a full 1200 ms hold", async () => {
        const { button, onHeld } = await mount();
        fire(button, "pointerdown");
        expect(button.classList.contains("holding")).toBe(true);
        wait(1200);
        fire(button, "pointerup");
        wait(2000);
        expect(onHeld).toHaveBeenCalledTimes(1);
    });

    it("holds with Space too, and resets the fill when Space is let go early", async () => {
        const { button, onHeld } = await mount();
        fire(button, "keydown", { key: " " });
        wait(600);
        fire(button, "keyup", { key: " " });
        expect(button.classList.contains("holding")).toBe(false);
        wait(1000);
        expect(onHeld).not.toHaveBeenCalled();
        fire(button, "keydown", { key: " " });
        wait(1200);
        expect(onHeld).toHaveBeenCalledTimes(1);
    });

    it("is a danger button with the fill behind its label", async () => {
        const { button } = await mount();
        expect(button.className).toBe("btn btn--hold");
        expect(button.querySelector("i[aria-hidden]")).not.toBeNull();
        expect(button.textContent).toBe("Akhiri Sesi");
    });
});
