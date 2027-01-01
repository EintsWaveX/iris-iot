// @vitest-environment jsdom
/** The upload sheet's settings: which boxes a module shows, where a filled key came from, when a mistake is named, and that a refused form uploads nothing. */
import { createElement as h, act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import UploadSheet from "../UploadSheet";
import type { Boards, Papan } from "../useBoards";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeAll(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
        this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
        this.open = false;
    };
});

let root: Root | null = null;
let box: HTMLElement;
afterEach(() => {
    act(() => root?.unmount());
    box.remove();
});

const kosong = { ssid: "", password: "", group: 2, key: "" };
function buka(
    modul: number,
    untuk: string,
    o: { values?: object; keyFilled?: boolean; groups?: number[]; stage?: object } = {},
) {
    const start = vi.fn();
    const change = vi.fn();
    const x = {
        slot: 0,
        role: untuk,
        untuk,
        optional: false,
        up: {
            state: o.stage ?? { stage: "idle" },
            busy: false,
            start,
            cancel: vi.fn(),
            clear: vi.fn(),
        },
    } as unknown as Papan;
    const settings = {
        values: { ...kosong, ...o.values },
        change,
        keyFilled: o.keyFilled ?? false,
    } as unknown as Boards["settings"];
    box = document.body.appendChild(document.createElement("div"));
    root = createRoot(box);
    act(() =>
        root!.render(
            h(UploadSheet, {
                lang: "en",
                modul,
                nomor: 2,
                x,
                settings,
                groups: o.groups,
                onClose: () => undefined,
            }),
        ),
    );
    const upload = () => act(() => [...document.querySelectorAll<HTMLButtonElement>(".btn--primary")].at(-1)!.click());
    return { start, change, upload };
}
const names = () => [...document.querySelectorAll("input")].map((i) => i.name);

describe("UploadSheet", () => {
    it("asks only for what the module's code needs", () => {
        buka(1, "central");
        expect(names()).toEqual([]);
        act(() => root?.unmount());
        buka(2, "esp32");
        expect(names()).toEqual(["ssid", "password"]);
        act(() => root?.unmount());
        buka(4, "hunter");
        expect(names()).toEqual(["ssid", "password", "key"]);
    });
    it("says where a filled key came from", () => {
        buka(4, "hunter", { keyFilled: true, values: { key: "HD9LAUK9" } });
        expect(document.body.textContent).toContain("Filled in from the Hunt step");
    });
    it("names a mistake when Upload is pressed, puts the focus there and uploads nothing", () => {
        const { start, upload } = buka(2, "esp32");
        expect(document.querySelector(".fld__error")).toBeNull();
        upload();
        expect(document.querySelector(".fld__error")).not.toBeNull();
        expect((document.activeElement as HTMLInputElement).name).toBe("ssid");
        expect(start).not.toHaveBeenCalled();
    });
    it("uploads when the form is right", () => {
        const { start, upload } = buka(2, "esp32", { values: { ssid: "HP", password: "12345678" } });
        upload();
        expect(start).toHaveBeenCalledOnce();
    });
    it("practice picks whose code is written", () => {
        const { change } = buka(1, "central", { groups: [1, 2, 3] });
        act(() => document.querySelectorAll<HTMLButtonElement>(".seg button")[2].click());
        expect(change).toHaveBeenCalledWith({ ...kosong, group: 3 });
    });
    it("tells a screen reader the stage, not every percent", () => {
        buka(3, "publisher", { stage: { stage: "flashing", percent: 42 } });
        const kata = [...document.querySelectorAll('.sr[role="status"]')].map((e) => e.textContent).join("");
        expect(kata).not.toBe("");
        expect(kata).not.toContain("42");
    });
});
