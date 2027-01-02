/**
 * The v2 primitives render the mockup's markup with the classes of src/styles/v2 (Phase 1), so a rebuilt page gets the
 * look by using the component, never by copying class strings.
 */
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Badge from "../Badge";
import Dialog from "../Dialog";
import Drawer from "../Drawer";
import Field from "../Field";
import FilterBar from "../FilterBar";
import PageHeader from "../PageHeader";
import StateView from "../StateView";
import Stepper from "../Stepper";

const html = (el: ReturnType<typeof h>) => renderToStaticMarkup(el);
const noop = () => {};

describe("v2 primitives", () => {
    it("PageHeader has the title, its context and one action", () => {
        const out = html(
            h(PageHeader, {
                title: "Jadwal",
                context: "Semester ganjil",
                action: h("button", null, "Tambah"),
            }),
        );
        expect(out).toMatch(
            /^<header class="ph"><div><h1>Jadwal<\/h1><p>Semester ganjil<\/p><\/div><button>Tambah<\/button><\/header>$/,
        );
    });

    it("PageHeader puts the eyebrow under the title, before the context", () => {
        const out = html(
            h(PageHeader, {
                title: "Penilaian",
                eyebrow: "Semester Ganjil 2026/2027",
                context: "TP dan nilai",
            }),
        );
        expect(out).toContain('<h1>Penilaian</h1><p class="eyebrow">Semester Ganjil 2026/2027</p><p>TP dan nilai</p>');
    });

    it("FilterBar gives the filter strip", () => {
        expect(html(h(FilterBar, null, "f"))).toBe('<div class="fb">f</div>');
    });

    it("Badge says its tone in words, never colour alone", () => {
        expect(html(h(Badge, { tone: "warn", children: "Belum" }))).toBe(
            '<span class="badge badge--warn">Belum</span>',
        );
    });

    it("StateView stands in for the table with one message", () => {
        const out = html(h(StateView, { kind: "forbidden", title: "Tidak ada akses", body: "Minta Admin." }));
        expect(out).toContain('class="sv sv--forbidden"');
        expect(out).toContain("<h2>Tidak ada akses</h2><p>Minta Admin.</p>");
        expect(html(h(StateView, { kind: "error", title: "Gagal", body: "Coba lagi." }))).toContain(
            'class="sv sv--error"',
        );
        expect(html(h(StateView, { kind: "loading", title: "Memuat", body: "" }))).toContain('aria-busy="true"');
    });

    it("Field ties its label, hint and error to the control inside", () => {
        const out = html(
            h(Field, {
                label: "Nama",
                hint: "Sesuai KTM",
                error: "Wajib diisi",
                children: h("input", { name: "nama" }),
            }),
        );
        const id = out.match(/<input[^>]* id="([^"]+)"[^>]*name="nama"/)?.[1];
        expect(id).toBeTruthy();
        expect(out).toContain(`<label for="${id}">Nama</label>`);
        expect(out).toContain(`aria-describedby="${id}-hint ${id}-error"`);
        expect(out).toContain('aria-invalid="true"');
        expect(out).toContain(`<p class="small" id="${id}-hint">Sesuai KTM</p>`);
        expect(out).toContain(`<p class="fld__error" id="${id}-error" role="alert">Wajib diisi</p>`);
    });

    it("Stepper cannot go below min or above max", () => {
        const low = html(h(Stepper, { value: 1, min: 1, max: 3, unit: "kelompok", onChange: noop }));
        expect(low).toMatch(/<button[^>]*aria-label="Kurangi"[^>]*aria-disabled="true"/);
        expect(low).not.toMatch(/<button[^>]*aria-label="Tambah"[^>]*aria-disabled="true"/);
        expect(low).toMatch(/<b[^>]*>1 kelompok<\/b>/);
        const high = html(h(Stepper, { value: 3, min: 1, max: 3, onChange: noop, lang: "en" }));
        expect(high).toMatch(/<button[^>]*aria-label="More"[^>]*aria-disabled="true"/);
    });

    it("Dialog is a native dialog in one of four sizes, with its title and a close button", () => {
        const out = html(h(Dialog, { open: false, onClose: noop, title: "Ubah Sesi", size: "wide", children: "isi" }));
        expect(out).toMatch(
            /^<dialog class="dlg dlg--wide" aria-labelledby="([^"]+)"><div class="dlg__in"><div class="dlg__head"><div><h2 id="\1">Ubah Sesi<\/h2><\/div><button type="button" class="icon-btn/,
        );
        expect(out).toContain('<button type="button" class="icon-btn icon-btn--sm" aria-label="Tutup">'); // no form: Enter in a field never closes it
        expect(html(h(Dialog, { open: false, onClose: noop, title: "A", size: "side", children: "x" }))).toContain(
            'class="dlg dlg--side"',
        );
        expect(html(h(Dialog, { open: false, onClose: noop, title: "A", children: "x" }))).toContain('class="dlg"');
    });

    it("a sheet Dialog carries a line under its title and buttons in its head", () => {
        const out = html(
            h(Dialog, {
                open: false,
                onClose: noop,
                title: "Nilai Modul 3",
                size: "sheet",
                sub: "Selasa",
                headActs: h("button", null, "Unduh XLSX"),
                children: "x",
            }),
        );
        expect(out).toContain('class="dlg dlg--sheet"');
        expect(out).toMatch(
            /Nilai Modul 3<\/h2><p class="small">Selasa<\/p><\/div><span class="acts"><button>Unduh XLSX<\/button><\/span><button type="button" class="icon-btn/,
        );
    });

    it("Drawer can carry a line under its title, tabs in its head and a footer", () => {
        const out = html(
            h(Drawer, {
                open: false,
                onClose: noop,
                title: "Kelompok 2",
                sub: "Asisten X · 4 hadir",
                tabs: h("div", { className: "ptabs" }),
                foot: "Tersimpan",
                children: "isi",
            }),
        );
        expect(out).toMatch(/Kelompok 2<\/h2><p>Asisten X · 4 hadir<\/p><\/div>/);
        expect(out).toMatch(
            /<div class="ptabs"><\/div><\/div><div class="drawer__body">isi<\/div><div class="drawer__foot">Tersimpan<\/div>/,
        );
    });

    it("Drawer is a side panel with its head and a body that scrolls", () => {
        const out = html(h(Drawer, { open: false, onClose: noop, title: "Kelompok 3", children: "isi" }));
        expect(out).toMatch(
            /^<dialog class="drawer" aria-labelledby="([^"]+)"><div class="drawer__head"><div class="drawer__who"><h2 id="\1">Kelompok 3<\/h2><\/div>/,
        );
        expect(out).toContain('<div class="drawer__body">isi</div>');
    });
});
