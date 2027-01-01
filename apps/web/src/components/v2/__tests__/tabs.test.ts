// @vitest-environment jsdom
/**
 * Tabs follow the ARIA tab pattern (DECISIONS 23 allows arrows in tab lists, nothing else): one Tab stop, arrows move and
 * select, wrapping at either end; the vertical form (the ZSH rail) moves with up and down.
 */
import { act, createElement as h, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import Tabs from "../Tabs";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TABS = [
    { id: "a", label: "Ringkasan" },
    { id: "b", label: "Nilai", n: 3 },
    { id: "c", label: "Catatan" },
];
let root: Root | null = null;

async function mount(vertical = false) {
    const box = document.body.appendChild(document.createElement("div"));
    function Host() {
        const [value, setValue] = useState("c");
        return h(Tabs, { label: "Bagian", tabs: TABS, value, onChange: setValue, vertical });
    }
    root = createRoot(box);
    await act(async () => root!.render(h(Host)));
    return [...box.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
}

const press = (el: HTMLElement, key: string) =>
    act(async () => void el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));

afterEach(() => {
    act(() => root?.unmount());
    document.body.innerHTML = "";
});

describe("Tabs", () => {
    it("gives only the selected tab a Tab stop", async () => {
        const tabs = await mount();
        expect(tabs.map((t) => t.tabIndex)).toEqual([-1, -1, 0]);
        expect(tabs[2].getAttribute("aria-selected")).toBe("true");
        expect(tabs[1].querySelector(".n")?.textContent).toBe("3");
    });

    it("wraps from the last tab to the first with ArrowRight, and focuses it", async () => {
        const tabs = await mount();
        await press(tabs[2], "ArrowRight");
        expect(tabs[0].getAttribute("aria-selected")).toBe("true");
        expect(document.activeElement).toBe(tabs[0]);
        await press(tabs[0], "ArrowLeft");
        expect(tabs[2].getAttribute("aria-selected")).toBe("true");
    });

    it("stands up for a rail: aria-orientation vertical, and ArrowDown moves", async () => {
        const tabs = await mount(true);
        expect(tabs[0].parentElement?.getAttribute("aria-orientation")).toBe("vertical");
        await press(tabs[2], "ArrowDown");
        expect(tabs[0].getAttribute("aria-selected")).toBe("true");
        await press(tabs[0], "ArrowRight");
        expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    });
});
