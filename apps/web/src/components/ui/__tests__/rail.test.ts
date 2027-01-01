// @vitest-environment jsdom
/**
 * The rail under the header (mockup 01-shell): the first alert in full, the others behind one "N Peringatan Lain"
 * button, and no rail at all while no notice has anything to say.
 */
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import AlertRail from "../../shell/AlertRail";
import RailRow from "../../shell/RailRow";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
afterEach(() => {
    act(() => root?.unmount());
    document.body.innerHTML = "";
});

async function mount(count: number) {
    const box = document.body.appendChild(document.createElement("div"));
    root = createRoot(box);
    const rows = Array.from({ length: count }, (_, i) => h(RailRow, { key: i, icon: null, title: `Alert ${i + 1}` }));
    await act(async () => root!.render(h(AlertRail, { lang: "id", children: rows })));
    return box.querySelector<HTMLElement>(".rail")!;
}

describe("AlertRail", () => {
    it("hides the rail while no notice shows", async () => {
        expect((await mount(0)).hidden).toBe(true);
    });

    it("shows one alert in full with no fold button", async () => {
        const rail = await mount(1);
        expect(rail.hidden).toBe(false);
        expect(rail.querySelector(".rail__more")).toBeNull();
    });

    it("folds the rest behind one button that opens and closes them", async () => {
        const rail = await mount(3);
        const more = rail.querySelector<HTMLButtonElement>(".rail__more")!;
        expect(more.textContent).toBe("2 Peringatan Lain");
        expect(rail.dataset.open).toBe("no");
        expect(more.getAttribute("aria-expanded")).toBe("false");
        await act(async () => more.click());
        expect(rail.dataset.open).toBe("yes");
        expect(more.textContent).toBe("Sembunyikan");
        expect(more.getAttribute("aria-expanded")).toBe("true");
    });
});
