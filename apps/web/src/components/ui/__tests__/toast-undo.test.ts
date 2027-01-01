// @vitest-environment jsdom
/**
 * Toast with Urungkan (BUILD-PROMPT Phase 1): a change that already applied can carry undo; the toast offers it as one
 * button, which undoes and closes the toast. Every existing caller keeps window.Toast.show(message, tone, opts).
 */
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import Toast from "../Toast";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

async function mount() {
    const box = document.body.appendChild(document.createElement("div"));
    root = createRoot(box);
    await act(async () => root!.render(h(Toast)));
    return box;
}

afterEach(() => {
    act(() => root?.unmount());
    document.body.innerHTML = "";
});

const buttons = (box: Element) =>
    [...box.querySelectorAll(".toast button")].map((b) => b.textContent || b.getAttribute("aria-label"));

describe("Toast", () => {
    it("offers Urungkan when given undo; pressing it undoes and closes the toast", async () => {
        const box = await mount();
        const undo = vi.fn();
        await act(async () => window.Toast!.show("Kelompok 3 dihapus.", "ok", { undo }));
        expect(box.querySelector(".v2 .toast-host .toast .toast__msg")?.textContent).toBe("Kelompok 3 dihapus.");
        expect(buttons(box)).toEqual(["Urungkan", "Tutup"]);
        const urungkan = [...box.querySelectorAll<HTMLButtonElement>(".toast button")].find(
            (b) => b.textContent === "Urungkan",
        )!;
        await act(async () => urungkan.click());
        expect(undo).toHaveBeenCalledTimes(1);
        // The two frames the toast waits before sliding in must not bring a closed one back.
        await act(async () => void (await new Promise((r) => setTimeout(r, 60))));
        expect(box.querySelector(".toast")?.hasAttribute("data-shown")).toBe(false);
    });

    it("has no Urungkan without undo", async () => {
        const box = await mount();
        await act(async () => window.Toast!.show("Tersimpan.", "ok"));
        expect(buttons(box)).toEqual(["Tutup"]);
    });
});
