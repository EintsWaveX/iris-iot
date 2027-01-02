/** What is ready for a slot, each check with where it is fixed: the Konsol home's readiness list, and Persiapan's count. */
import { href, jamMenit } from "../../../lib/app";
import type { Lang } from "../../../lib/language";
import { adaPraktikum, type Beranda } from "../../../lib/console/home";
import { hariLabel, modulLabel } from "../../../lib/labels";
import type { Hx } from "../homeStrings";
import type { PrepTab } from "../../../lib/session/preparation";

/** "1, 2 dan 3" in the page language. */
export function daftar(items: string[], and: string): string {
    if (items.length <= 1) return items.join("");
    return `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`;
}

interface Cek {
    ok: boolean;
    key: "roster" | "akses" | "slides" | "skema" | "server";
    text: string;
    /** A Preparation tab, or a page path. */
    to: PrepTab | string;
}

/** What is ready for a slot: its roster, the open modules, the active
 *  slides and the server's Ready check, each with where it is fixed. */
export function cekSiap(data: Beranda, slot: number, susulan: boolean, h: Hx, lang: Lang): Cek[] {
    const r = data.hariIni.find((x) => x.slot === slot);
    const hari = hariLabel(data.hari, lang);
    const items: Cek[] = [];
    // A slot without a practicum today needs no roster: no warning for it.
    if (!susulan && adaPraktikum(r)) {
        items.push(
            r && r.roster.praktikan > 0
                ? {
                      ok: true,
                      key: "roster",
                      text: h.chkRoster(hari, slot, r.roster.kelompok, r.roster.praktikan),
                      to: "roster",
                  }
                : { ok: false, key: "roster", text: h.chkRosterNone(hari, slot), to: "roster" },
        );
    }
    const tertutup = !susulan && data.modulHari !== null && !data.terbuka.includes(data.modulHari);
    items.push(
        data.terbuka.length && !tertutup
            ? {
                  ok: true,
                  key: "akses",
                  text: h.chkAccess(
                      daftar(
                          data.terbuka.map((m) => modulLabel(m, lang)),
                          h.and,
                      ),
                  ),
                  to: "akses",
              }
            : {
                  ok: false,
                  key: "akses",
                  text: tertutup ? h.chkAccessDay(modulLabel(data.modulHari!, lang)) : h.chkAccessNone,
                  to: "akses",
              },
    );
    items.push(
        data.presentasiAktif
            ? { ok: true, key: "slides", text: h.chkSlides(data.presentasiAktif.nama), to: "slides" }
            : { ok: false, key: "slides", text: h.chkSlidesNone, to: "slides" },
    );
    const sk = data.skemaAktif;
    if (sk) {
        const m = modulLabel(sk.modul, lang);
        items.push(
            sk.gambar || sk.tautan
                ? {
                      ok: true,
                      key: "skema",
                      text: h.chkSkema(m, sk.gambar === "unggahan", sk.gambar === "bawaan", sk.tautan),
                      to: "skema",
                  }
                : { ok: false, key: "skema", text: h.chkSkemaNone(m), to: "skema" },
        );
    }
    const srvHref = data.server
        ? `${href(lang, "/servers")}?id=${data.server.id}&dari=persiapan#siap`
        : `${href(lang, "/servers")}?dari=persiapan`;
    const siap = data.server?.siap;
    const hariIni =
        !!siap?.waktu &&
        new Date(siap.waktu).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }) === data.tanggal;
    items.push(
        !data.server
            ? { ok: false, key: "server", text: h.chkServerAbsent, to: srvHref }
            : siap && hariIni
              ? siap.lulus
                  ? { ok: true, key: "server", text: h.chkServer(jamMenit(siap.waktu!, lang)), to: srvHref }
                  : { ok: false, key: "server", text: h.chkServerFail(siap.gagal), to: srvHref }
              : { ok: false, key: "server", text: h.chkServerNone, to: srvHref },
    );
    return items;
}
