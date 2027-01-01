// @vitest-environment jsdom
/**
 * The v2 site header (mockup 01-shell): the links each role gets, in order, the Lab menu for the Asisten only, the
 * guest's Tampilan button in place of an avatar, and the menus' open and close rules (one at a time, Esc, outside click).
 */
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { faceOf, isActive, navFor } from "../nav";
import { HeaderFrame } from "../SiteHeader";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = (role: Parameters<typeof navFor>[0], side: Parameters<typeof navFor>[1], lang?: "id" | "en") =>
    navFor(role, side, lang).map((l) => `${l.label} ${l.href}`);

describe("navFor", () => {
    it("gives each role the mockup's links, in order", () => {
        expect(labels("asisten", "practicum")).toEqual([
            "Beranda /",
            "Konsol /session",
            "Persiapan /preparation",
            "Penilaian /grading",
            "Jadwal /schedule",
        ]);
        expect(labels("praktikan", "practicum")).toEqual(["Beranda /", "Dasbor /dashboard", "Modul /modules"]);
        expect(labels("guest", "practicum")).toEqual(["Beranda /", "Modul /modules"]);
        expect(labels("guest", "practicum", "en")).toEqual(["Home /en/", "Modules /en/modules"]);
    });

    it("gives the recruitment side its own links: the Panel for Panitia, Jadwalku for a CaAs, Tahapan for a guest", () => {
        const links = (role: Parameters<typeof navFor>[0], panitia?: boolean) =>
            navFor(role, "recruitment", "id", panitia).map((l) => `${l.label} ${l.href}`);
        expect(links("asisten", true)).toEqual(["Beranda /recruitment", "Panel /recruitment/panel"]);
        expect(links("asisten")).toEqual(["Beranda /recruitment", "Tahapan /recruitment#tahapan"]);
        expect(links("praktikan")).toEqual(["Beranda /recruitment", "Jadwalku /recruitment?tab=jadwal"]);
        expect(links("guest")).toEqual(["Beranda /recruitment", "Tahapan /recruitment#tahapan"]);
    });

    it("marks the current page, Kelola TP under Penilaian, every module under Modul", () => {
        expect(isActive("/", "/")).toBe(true);
        expect(isActive("/", "/session")).toBe(false);
        expect(isActive("/grading", "/tp")).toBe(true);
        expect(isActive("/modules", "/modules/3/live")).toBe(true);
        expect(isActive("/recruitment", "/recruitment/panel")).toBe(false);
        expect(isActive("/recruitment", "/recruitment?tab=jadwal")).toBe(false);
        expect(isActive("/recruitment?tab=jadwal", "/recruitment?tab=jadwal")).toBe(true);
    });

    it("draws an Asisten's code and a Praktikan's initials", () => {
        expect(faceOf({ role: "asisten", nama: "Rafi Pratama", kode: "rfp" })).toBe("RFP");
        expect(faceOf({ role: "praktikan", nama: "Aldi Contoh" })).toBe("AC");
    });
});

let root: Root | null = null;
async function mount(props: Parameters<typeof HeaderFrame>[0]) {
    const box = document.body.appendChild(document.createElement("div"));
    root = createRoot(box);
    await act(async () => root!.render(h(HeaderFrame, props)));
    return box;
}
afterEach(() => {
    act(() => root?.unmount());
    document.body.innerHTML = "";
});
const base = { lang: "id" as const, brandHref: "/", current: "/" };

describe("HeaderFrame", () => {
    it("gives the Asisten the Lab menu and an avatar", async () => {
        const box = await mount({
            ...base,
            nav: navFor("asisten", "practicum"),
            lab: [{ href: "/servers", label: "Server", desc: "PC Server" }],
            account: {
                face: "RFP",
                label: "Akun dan tampilan",
                body: h("a", { className: "menu__link", href: "/account" }, "Akun Saya"),
            },
        });
        expect([...box.querySelectorAll(".nav a")].map((a) => a.textContent)).toEqual([
            "Beranda",
            "Konsol",
            "Persiapan",
            "Penilaian",
            "Jadwal",
        ]);
        expect(box.querySelector(".nav__more")?.textContent).toBe("Lab");
        expect(box.querySelector("button.avatar")?.textContent).toBe("RFP");
        expect(box.querySelector('.nav a[aria-current="page"]')?.textContent).toBe("Beranda");
    });

    it("gives the guest the Tampilan button, no avatar and no Lab menu", async () => {
        const box = await mount({
            ...base,
            nav: navFor("guest", "practicum"),
            display: h("div", { className: "menu__row" }, "Bahasa"),
        });
        expect(box.querySelector(".nav__more")).toBeNull();
        expect(box.querySelector("button.avatar")).toBeNull();
        expect(box.querySelector('button.icon-btn[aria-label="Tampilan"]')).not.toBeNull();
    });

    it("opens one menu at a time and closes it on Esc and on an outside click", async () => {
        const box = await mount({
            ...base,
            nav: navFor("asisten", "practicum"),
            lab: [{ href: "/servers", label: "Server", desc: "PC Server" }],
            account: { face: "RFP", label: "Akun dan tampilan", body: h("span", null, "isi") },
        });
        const avatar = box.querySelector<HTMLButtonElement>("button.avatar")!;
        const lab = box.querySelector<HTMLButtonElement>(".nav__more")!;
        const open = () => [...box.querySelectorAll(".menu.open")].length;
        await act(async () => avatar.click());
        expect(avatar.getAttribute("aria-expanded")).toBe("true");
        expect(open()).toBe(1);
        await act(async () => lab.click());
        expect(open()).toBe(1);
        expect(avatar.getAttribute("aria-expanded")).toBe("false");
        await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
        expect(open()).toBe(0);
        await act(async () => avatar.click());
        await act(async () => box.querySelector<HTMLElement>(".menu.open span")!.click());
        expect(open()).toBe(1); // a click inside the menu keeps it
        await act(async () => document.body.click());
        expect(open()).toBe(0);
    });

    it("menus are disclosures that take focus in and give it back on Esc; a [data-keep] control keeps its menu open", async () => {
        const box = await mount({
            ...base,
            nav: navFor("asisten", "practicum"),
            account: {
                face: "RFP",
                label: "Akun dan tampilan",
                body: h("button", { type: "button", className: "menu__link", "data-keep": "" }, "Keluar"),
            },
        });
        expect(box.querySelectorAll('[role="menu"], [aria-haspopup="menu"]').length).toBe(0);
        const avatar = box.querySelector<HTMLButtonElement>("button.avatar")!;
        expect(avatar.getAttribute("aria-controls")).toBe(box.querySelector(".menu")!.id);
        await act(async () => avatar.click());
        const keluar = box.querySelector<HTMLButtonElement>(".menu.open button")!;
        expect(document.activeElement).toBe(keluar);
        await act(async () => keluar.click());
        expect(box.querySelectorAll(".menu.open").length).toBe(1);
        await act(async () => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
        expect(box.querySelectorAll(".menu.open").length).toBe(0);
        expect(document.activeElement).toBe(avatar);
    });
});
