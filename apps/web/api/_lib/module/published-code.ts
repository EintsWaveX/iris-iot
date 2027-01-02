/**
 * The module's published code.
 *
 * GET /api/modul/kunci?modul=&berkas=[&unduh=1&bahasa=]   Asisten only: the key per blank (Show Answers), or the complete file
 * GET /api/modul/kode?modul=   anyone: the module's Praktikan files as published (blanks only, never answers), so the Code
 *                              step shows a version newer than the build
 */
// ===== Imports =====

import { bacaJaringanHunt } from "../../../src/lib/hunt/network-setting.js";
import { parseBlanks } from "../../../src/lib/module/blanks.js";
import { personalize, personalizeJaringan } from "../../../src/lib/module/group-identity.js";
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { bantuanCelah, jumlahCelah, kanonik, kenapaCelah, kodeModul } from "./active-code.js";
import { bahasaUi } from "./blank-reads.js";
import { parseModulBerkas } from "./group-code.js";

// ===== Handlers =====

/** The Asisten's key for one file, as group `kelompok` would get it (group
 *  1 by default, the generic template's own identity). With `unduh=1` the
 *  complete file instead, in the asked language track. */
export async function handleKunci(req: ApiRequest, res: ApiResponse) {
    const parsed = await parseModulBerkas(req.query);
    if (!parsed) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const k = Number(req.query.kelompok ?? 1);
    // Stored numbers: a parallel session's groups go on past the first one's (lib/session/parallel.ts).
    const nomorKelompok = Number.isInteger(k) && k >= 1 && k <= 99 ? k : 1;
    const total = jumlahCelah(parsed.kode, parsed.berkas);
    const kunci: Record<string, string> = {};
    for (let n = 1; n <= total; n++) {
        const v = kanonik(parsed.kode, parsed.berkas, n, nomorKelompok);
        if (v !== undefined) kunci[n] = v;
    }
    if (req.query.unduh !== "1") {
        // What the Praktikan get around each blank, so the Asisten knows it too.
        const lang = bahasaUi(req.query.lang);
        const bantu: Record<
            string,
            { kenapa: string; bantuan1: string; bantuan: string; bantuan3: string; juga: string[] }
        > = {};
        for (let n = 1; n <= total; n++) {
            bantu[n] = {
                kenapa: kenapaCelah(parsed.kode, parsed.berkas, n, lang),
                bantuan1: bantuanCelah(parsed.kode, parsed.berkas, n, lang, 1),
                bantuan: bantuanCelah(parsed.kode, parsed.berkas, n, lang, 2),
                bantuan3: bantuanCelah(parsed.kode, parsed.berkas, n, lang, 3),
                juga: parsed.kode.berkas.get(parsed.berkas)?.urut[n - 1]?.juga ?? [],
            };
        }
        res.status(200).json({ ok: true, kunci, bantu });
        return;
    }
    const bahasa = req.query.bahasa === "en" ? "en" : "id";
    const aktif = parsed.kode.berkas.get(parsed.berkas)!;
    const filename = aktif.berkas.path;
    const template = aktif.templat[bahasa];
    const generic = parseBlanks(template)
        .map((s) => (s.kind === "text" ? s.text : (kunci[s.nomor] ?? "")))
        .join("");
    res.status(200);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    const untukJaringan =
        parsed.modul === 4
            ? personalizeJaringan(
                  parsed.berkas,
                  personalize(parsed.berkas, generic, nomorKelompok),
                  await bacaJaringanHunt(),
              )
            : personalize(parsed.berkas, generic, nomorKelompok);
    res.end(untukJaringan);
}

/** The module's Praktikan files as published: blanks only, no answers. */
export async function handleKode(req: ApiRequest, res: ApiResponse) {
    const modul = Number(req.query.modul);
    if (!Number.isInteger(modul) || modul < 1 || modul > 4) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const k = await kodeModul(modul);
    res.status(200).json({
        ok: true,
        versi: k.versi,
        pin: k.pin,
        berkas: [...k.berkas.values()].map((b) => ({
            slug: b.berkas.slug,
            path: b.berkas.path,
            templat: b.templat,
        })),
    });
}
