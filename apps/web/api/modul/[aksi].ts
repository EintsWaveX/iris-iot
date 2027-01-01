/**
 * /api/modul/:aksi — Praktikan only, except `kunci` (Asisten only). The editor's server side: draft
 * retrieval, per-blank checking, and the gated full-file download. Kept as
 * one dynamic-segment function for the same reason api/session/[aksi].ts
 * and api/auth/[aksi].ts already are: the Vercel Hobby plan's serverless
 * function ceiling (see MIGRATIONS.md's Stage 4 note).
 *
 * GET  /api/modul/draft?modul=&berkas=   — this group's saved answers for one file (isi + benar only, never the key).
 * POST /api/modul/cek    { modul, berkas, nomor, jawaban } — check one blank, persist the attempt.
 * GET  /api/modul/unduh?modul=&berkas=   — the reconstructed file, gated on every blank being correct.
 * GET  /api/modul/kunci?modul=&berkas=[&unduh=1&bahasa=] — Asisten only: the key per blank
 *      (Show Answers on the module page), or the complete file.
 * GET  /api/modul/kode?modul=             — anyone: the module's Praktikan files as published
 *      (blanks only, never answers), so the Code step shows a version newer than the build.
 * GET  /api/modul/matriks                 — Asisten only: every group against every blank of
 *        the running session (Phase 10 Blank Matrix).
 * GET  /api/modul/blank?kelompok=          — Asisten only: one group's every blank in the
 *      running session (answer, tries, who, key, hint), for the Konsol's Blank tab.
 * kode-edit, kode-simpan, kode-terbit, kode-buang, kode-pulihkan — the ASO code editor
 *      (_lib/kode-editor.ts), for the `kode` right.
 * Blanks and answers come from the module's published version (_lib/kode-aktif.ts).
 * draft, cek and unduh also take `kelompok=N` from an Asisten (Lihat Sebagai Praktikan, Phase 9):
 *      any Asisten reads group N of the running module; only N's Asisten answers for it.
 *
 * The single most important rule in this file: a correct answer string
 * never appears in any response body, bundled script, or error message
 * that a Praktikan can reach. `kunci` and the code editor's actions are the
 * exceptions, and they check the Asisten role (and the `kode` right) first.
 * cekCelah() only ever returns a boolean plus a "why" line that exists
 * independently of the answer itself.
 */
import type { ApiRequest, ApiResponse } from "../_lib/http.js";
import { requireMethod, jsonBody, noStore, pgErrorCode } from "../_lib/http.js";
import { requireCurrentPraktikanSesi, requirePraktikanBaca, requireRole, tolakPraktikanTot } from "../_lib/session.js";
import { nomorWakil, wakilKelompok } from "../_lib/wakil.js";
import { getDb } from "../../src/lib/db.js";
import { anggota, asisten, jawaban } from "../../src/lib/schema.js";
import { isNimTot } from "../../src/lib/tot.js";
import { currentSesi } from "../../src/lib/sesi.js";
import { pinGrupUntuk } from "../_lib/pin.js";
import { gantiPinTeks } from "../../src/lib/pin-kode.js";
import { parseBlanks, soalKode, soalKodePrefix } from "../../src/lib/blanks.js";
import {
    bantuanCelah,
    bantuanKeluar,
    bantuanUntuk,
    cekCelah,
    jumlahCelah,
    kanonik,
    kenapaCelah,
    kodeModul,
    type BahasaUi,
    type BantuanKeluar,
    type KodeAktif,
} from "../_lib/kode-aktif.js";
import { handleBlank, handleMatriks } from "../_lib/petunjuk.js";
import {
    handleKodeBuang,
    handleKodeEdit,
    handleKodePulihkan,
    handleKodeSimpan,
    handleKodeTerbit,
} from "../_lib/kode-editor.js";
import { isiKunciPapan, personalize, personalizeJaringan } from "../../src/lib/group-identity.js";
import { bacaJaringanHunt } from "../../src/lib/jaringan-hunt.js";
import { kunciPapanKelompok } from "../_lib/perburuan-api.js";
import { pasangBeaconBersama } from "../_lib/beacon-bersama.js";
import { tambahanBeacon } from "../_lib/beacon-tambahan.js";
import { statusRiwayat } from "../../src/lib/akses.js";
import { jawabanScope, sesiBaca } from "../_lib/jawaban-scope.js";
import type { SessionPayload } from "../../src/lib/auth.js";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { denganSiaran } from "../_lib/siaran.js";
import { antreSesi } from "../_lib/aliran.js";
import { dalamKonteksSesi, konteksSesi } from "../../src/lib/sesi-konteks.js";

const MAX_JAWABAN_LEN = 200;

/** The UI language a reply's help text is written in. */
function bahasaUi(v: unknown): BahasaUi {
    const x = Array.isArray(v) ? v[0] : v;
    return x === "en" ? x : "id";
}

async function parseModulBerkas(
    query: Record<string, string | string[] | undefined>,
): Promise<{ modul: number; berkas: string; kode: KodeAktif } | null> {
    const modulRaw = query.modul;
    const berkasRaw = query.berkas;
    const modul = Number(Array.isArray(modulRaw) ? modulRaw[0] : modulRaw);
    const berkas = Array.isArray(berkasRaw) ? berkasRaw[0] : berkasRaw;
    if (!Number.isInteger(modul) || modul < 1 || modul > 4) return null;
    if (!berkas || !/^[a-z0-9_]+$/.test(berkas)) return null;
    const kode = await kodeModul(modul);
    // A file with no blanks is still a file: it is read and downloaded whole
    if (!kode.berkas.has(berkas)) return null;
    return { modul, berkas, kode };
}

/** The journal gate (akses.ts statusRiwayat): this student's running
 *  session of the module, or its history once that is open (2026-10-06).
 *  Answers "riwayat_belum_terbuka" to someone who did the practicum but
 *  whose history isn't open yet, "belum_praktikum" to anyone else. */
async function bolehJurnal(res: ApiResponse, session: SessionPayload, modul: number): Promise<boolean> {
    const st = await statusRiwayat(session);
    if (st.jurnal.includes(modul)) return true;
    res.status(200).json({
        ok: false,
        kode: st.diikuti.includes(modul) ? "riwayat_belum_terbuka" : "belum_praktikum",
    });
    return false;
}

/** History is read only (2026-10-06): a Praktikan checks blanks only in
 *  the running session of that module they signed in to. Practising at
 *  home after the class used to be allowed. */
async function bolehTulis(res: ApiResponse, session: SessionPayload, modul: number) {
    if (session.role !== "praktikan") return true;
    const running = await currentSesi();
    if (running && session.sesiId === running.id && running.modul === modul) return true;
    res.status(200).json({ ok: false, kode: "riwayat_baca_saja" });
    return false;
}

async function handleDraft(req: ApiRequest, res: ApiResponse, session: SessionPayload, wakil = false) {
    const parsed = await parseModulBerkas(req.query);
    if (!parsed) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    if (!wakil && !(await bolehJurnal(res, session, parsed.modul))) return;
    const kelompokId = session.kelompokId;
    if (!kelompokId) {
        res.status(200).json({ ok: false, kode: "kelompok_tidak_diketahui" });
        return;
    }

    const prefix = soalKodePrefix(parsed.modul, parsed.berkas);
    const sesiIni = await sesiBaca(session, parsed.modul, wakil);
    const db = getDb();
    const rows = await db
        .select({
            soalKode: jawaban.soalKode,
            isi: jawaban.isi,
            benar: jawaban.benar,
            salah: jawaban.salah,
            oleh: jawaban.diubahOleh,
            pada: jawaban.diubahPada,
            sesiId: jawaban.sesiId,
        })
        .from(jawaban)
        .where(await jawabanScope(sesiIni, kelompokId, prefix, session.nim))
        .orderBy(asc(jawaban.diubahPada));

    // Who filled each blank, by first name of the group's own members only:
    // the editor says "Kirana filled blank (4)" without exposing anyone
    // outside the group.
    const nims = [...new Set(rows.map((r) => r.oleh).filter((x): x is string => !!x))];
    const nama = new Map<string, string>();
    if (nims.length > 0) {
        const ang = await db
            .select({ nim: anggota.nim, nama: anggota.nama })
            .from(anggota)
            .where(and(eq(anggota.kelompokId, kelompokId), inArray(anggota.nim, nims)));
        for (const a of ang) nama.set(a.nim, a.nama);
    }

    // A filler outside the group is an Asisten (Lihat Sebagai Praktikan):
    // the group sees "diisi asisten", Asisten see the name and code.
    const luar = nims.filter((n) => !nama.has(n));
    const asistenNama = new Map<string, string>();
    if (luar.length > 0) {
        const as = await db
            .select({ nim: asisten.nim, nama: asisten.nama, kode: asisten.kode })
            .from(asisten)
            .where(inArray(asisten.nim, luar));
        for (const a of as) asistenNama.set(a.nim, a.kode ? `${a.nama} (${a.kode.toUpperCase()})` : a.nama);
    }

    // The explanation once a blank is right, the hint of the tier its wrong
    // tries opened while it is not (from the third, with the answer).
    const lang = bahasaUi(req.query.lang);
    const out: Record<
        string,
        {
            isi: string;
            benar: boolean;
            saya: boolean;
            oleh: string | null;
            asisten?: boolean;
            salah: number;
            pada: string;
            kenapa?: string;
        } & Partial<BantuanKeluar>
    > = {};
    for (const row of rows) {
        const nomor = row.soalKode.slice(prefix.length);
        const olehAsisten = !!row.oleh && asistenNama.has(row.oleh);
        const kenapa = row.benar ? kenapaCelah(parsed.kode, parsed.berkas, Number(nomor), lang) : "";
        const bantuan = row.benar
            ? null
            : bantuanUntuk(parsed.kode, parsed.berkas, Number(nomor), lang, row.salah, session.kelompokNomor ?? 1);
        out[nomor] = {
            isi: row.isi,
            benar: row.benar,
            saya: row.oleh === session.nim,
            oleh: row.oleh ? (nama.get(row.oleh) ?? (wakil ? (asistenNama.get(row.oleh) ?? null) : null)) : null,
            ...(olehAsisten ? { asisten: true } : {}),
            salah: row.salah,
            pada: row.pada.toISOString(),
            ...(kenapa ? { kenapa } : {}),
            ...bantuanKeluar(bantuan),
        };
    }
    // Not a secret -- a group already knows its own number, and this is the
    // signal the editor's Code step uses to show the sketch's identity line
    // (GROUP_ID, LORA_SYNC_WORD) as THIS group's own value rather than the
    // generic template's, matching what the gated download already produces.
    res.status(200).json({
        ok: true,
        jawaban: out,
        nomorKelompok: session.kelompokNomor ?? null,
        // Module 4: which network the sketch shown is for (Wi-Fi name, scoreboard)
        ...(parsed.modul === 4 ? { jaringan: await bacaJaringanHunt() } : {}),
    });
}

async function handleCek(req: ApiRequest, res: ApiResponse, session: SessionPayload, wakil = false) {
    const body = jsonBody(req);
    const modul = Number(body.modul);
    const berkas = typeof body.berkas === "string" ? body.berkas : "";
    const nomor = Number(body.nomor);
    const jawabanTeks = typeof body.jawaban === "string" ? body.jawaban : "";

    if (
        !Number.isInteger(modul) ||
        modul < 1 ||
        modul > 4 ||
        !/^[a-z0-9_]+$/.test(berkas) ||
        !Number.isInteger(nomor) ||
        nomor < 1 ||
        jawabanTeks.length === 0 ||
        jawabanTeks.length > MAX_JAWABAN_LEN
    ) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }

    if (!wakil && !(await bolehJurnal(res, session, modul))) return;
    if (!wakil && !(await bolehTulis(res, session, modul))) return;

    const kelompokId = session.kelompokId;
    const nomorKelompok = session.kelompokNomor;
    if (!kelompokId || !nomorKelompok) {
        res.status(200).json({ ok: false, kode: "kelompok_tidak_diketahui" });
        return;
    }

    const soal = soalKode(modul, berkas, nomor);
    const lang = bahasaUi(body.lang ?? body.bahasa);
    const kode = await kodeModul(modul);
    const result = cekCelah(kode, berkas, nomor, jawabanTeks, nomorKelompok, lang);
    if (!result.ditemukan) {
        res.status(200).json({ ok: false, kode: "soal_tidak_ada" });
        return;
    }

    const running = await currentSesi();
    const db = getDb();

    // Mode TOT: a dummy writes only inside a TOT session. Home practice rows
    // (sesiId null) sit on group ids real groups share, so they'd leak.
    if (!running && isNimTot(session.nim)) {
        res.status(200).json({ ok: false, kode: "modul_terkunci" });
        return;
    }

    // sesiId is only meaningful while a session is running (see jawaban's own
    // schema comment); practising at home writes a row with sesiId null, and
    // the table's partial unique index is what still keeps that to one row
    // per group per blank instead of growing one per attempt.
    //
    // The no-session branch must match sesiId IS NULL explicitly: without it,
    // one home-practice check rewrote this blank's row in every past session
    // too, overwriting the isi/benar/percobaan those sessions' reports read.
    const target = and(
        running ? eq(jawaban.sesiId, running.id) : isNull(jawaban.sesiId),
        eq(jawaban.kelompokId, kelompokId),
        eq(jawaban.soalKode, soal),
    );

    // Incremented in SQL rather than read-then-written, so two groupmates
    // checking the same blank at once both count.
    const perbarui = () =>
        db
            .update(jawaban)
            .set({
                isi: jawabanTeks,
                benar: result.benar,
                percobaan: sql`${jawaban.percobaan} + 1`,
                salah: result.benar ? sql`${jawaban.salah}` : sql`${jawaban.salah} + 1`,
                versi: 1,
                diubahOleh: session.nim,
                diubahPada: new Date(),
            })
            .where(target)
            .returning({ id: jawaban.id, salah: jawaban.salah, percobaan: jawaban.percobaan });

    let [baris] = await perbarui();
    if (!baris) {
        try {
            [baris] = await db
                .insert(jawaban)
                .values({
                    sesiId: running?.id ?? null,
                    kelompokId,
                    soalKode: soal,
                    isi: jawabanTeks,
                    benar: result.benar,
                    percobaan: 1,
                    salah: result.benar ? 0 : 1,
                    diubahOleh: session.nim,
                })
                .returning({ id: jawaban.id, salah: jawaban.salah, percobaan: jawaban.percobaan });
        } catch (err) {
            // A groupmate inserted this same row between our update and insert
            // (the editor is shared by the whole group). Their row exists now, so
            // record this attempt on it instead of failing the request.
            if (pgErrorCode(err) !== "23505") throw err;
            [baris] = await perbarui();
        }
    }

    const salah = baris?.salah ?? 0;
    const bantuan = result.benar ? null : bantuanUntuk(kode, berkas, nomor, lang, salah, nomorKelompok);
    res.status(200).json({
        ok: true,
        benar: result.benar,
        kenapa: result.kenapa,
        salah,
        ...bantuanKeluar(bantuan),
    });
    // Phase 12: the group's own answer to its groupmates and the Asisten (the
    // room keeps it from other groups); never the key or the explanation.
    if (running)
        antreSesi(res, running.id, [
            {
                j: "jawaban",
                g: nomorKelompok,
                d: {
                    kelompokId,
                    soal,
                    isi: jawabanTeks,
                    benar: result.benar,
                    salah,
                    percobaan: baris?.percobaan ?? 1,
                    oleh: session.nim,
                    olehNama: session.nama,
                    pada: new Date().toISOString(),
                },
            },
        ]);
}

async function handleUnduh(req: ApiRequest, res: ApiResponse, session: SessionPayload, wakil = false) {
    const parsed = await parseModulBerkas(req.query);
    if (!parsed) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    if (!wakil && !(await bolehJurnal(res, session, parsed.modul))) return;
    const kelompokId = session.kelompokId;
    const nomorKelompok = session.kelompokNomor;
    if (!kelompokId || !nomorKelompok) {
        res.status(200).json({ ok: false, kode: "kelompok_tidak_diketahui" });
        return;
    }

    const total = jumlahCelah(parsed.kode, parsed.berkas);
    const prefix = soalKodePrefix(parsed.modul, parsed.berkas);

    const sesiIni = await sesiBaca(session, parsed.modul, wakil);
    const db = getDb();
    const rows = await db
        .select({ soalKode: jawaban.soalKode, benar: jawaban.benar })
        .from(jawaban)
        .where(await jawabanScope(sesiIni, kelompokId, prefix, session.nim))
        .orderBy(asc(jawaban.diubahPada));

    // The downloaded file gets each blank's as-authored canonical text, not
    // the student's raw isi: "blescan.h" with stray spaces passes the
    // normalized check but would not compile spliced into `#include <...>`.
    // Newest row per blank wins, the same rule handleDraft shows the editor,
    // so a blank the editor currently marks wrong never passes the gate.
    const answers = new Map<number, string>();
    for (const row of rows) {
        const nomor = Number(row.soalKode.slice(prefix.length));
        if (!row.benar) {
            answers.delete(nomor);
            continue;
        }
        const canonical = kanonik(parsed.kode, parsed.berkas, nomor, nomorKelompok);
        if (canonical === undefined) continue;
        answers.set(nomor, canonical);
    }

    if (answers.size < total) {
        res.status(200).json({ ok: false, kode: "belum_lengkap", benar: answers.size, total });
        return;
    }

    // Reconstruct from this praktikan's own selected language track -- a
    // student working the id/ carousel gets the id/ comments back, not a
    // silently swapped-in en/ file with the same code.
    const bahasa = req.query.bahasa === "en" ? "en" : "id";
    const aktif = parsed.kode.berkas.get(parsed.berkas)!;
    const filename = aktif.berkas.path;
    const template = aktif.templat[bahasa];

    // A group that rewired its pins in the running session (the Pin dan
    // Skema card) downloads its own pins; the module's stay for the rest.
    const running = await currentSesi();
    const grup =
        running && running.id === session.sesiId && running.modul === parsed.modul
            ? await pinGrupUntuk(running.id, kelompokId, parsed.modul)
            : null;
    const segments = parseBlanks(template).map((s) =>
        grup && s.kind === "text"
            ? { ...s, text: gantiPinTeks(parsed.modul, parsed.berkas, s.text, grup.dari, grup.ke) }
            : s,
    );
    const reconstructedGeneric = segments
        .map((s) => (s.kind === "text" ? s.text : (answers.get(s.nomor) ?? "")))
        .join("");

    // The single most safety-critical line in this handler: every group's
    // download otherwise carries group 1's identity verbatim (GROUP_ID, and
    // for Module 4, LORA_SYNC_WORD too), which is not a cosmetic label -- it
    // is what keeps five groups' boards from colliding with each other over
    // the air or on the same BLE UUID / MQTT topic. See group-identity.ts's
    // own header for the concrete failure this fixes.
    let reconstructed = personalize(parsed.berkas, reconstructedGeneric, nomorKelompok);
    // Module 4: the sketch for the network the lab picked (IRIS_IOT or internet)
    if (parsed.modul === 4) {
        reconstructed = personalizeJaringan(parsed.berkas, reconstructed, await bacaJaringanHunt());
    }

    // Module 4: once the Asisten has opened the hunt, the group's board key is
    // already in the sketch. Before that the placeholder stays, and the Hunt
    // step says to paste the key when it appears.
    if (parsed.modul === 4 && running && running.id === session.sesiId && running.modul === 4) {
        reconstructed = isiKunciPapan(
            parsed.berkas,
            reconstructed,
            await kunciPapanKelompok(running.id, nomorKelompok),
        );
        // A Beacon that shares its board with other groups carries them too (2026-11-13)
        if (parsed.berkas === "modul4_beacon") {
            const tb = await tambahanBeacon(nomorKelompok);
            if (!tb.ok) {
                res.status(200).json({ ok: false, kode: tb.kode });
                return;
            }
            reconstructed = pasangBeaconBersama(reconstructed, tb.tambahan);
        }
    }

    res.status(200);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.end(reconstructed);
}

/** The Asisten's key for one file, as group `kelompok` would get it (group
 *  1 by default, the generic template's own identity). With `unduh=1` the
 *  complete file instead, in the asked language track. */
async function handleKunci(req: ApiRequest, res: ApiResponse) {
    const parsed = await parseModulBerkas(req.query);
    if (!parsed) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const k = Number(req.query.kelompok ?? 1);
    // Stored numbers: a parallel session's groups go on past the first one's (lib/sesi-paralel.ts).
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
async function handleKode(req: ApiRequest, res: ApiResponse) {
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

const EDITOR: Record<string, (req: ApiRequest, res: ApiResponse, s: SessionPayload) => Promise<void>> = {
    "kode-simpan": handleKodeSimpan,
    "kode-terbit": handleKodeTerbit,
    "kode-buang": handleKodeBuang,
    "kode-pulihkan": handleKodePulihkan,
};

async function handler(req: ApiRequest, res: ApiResponse) {
    noStore(res);
    if (await tolakPraktikanTot(req, res)) return;

    if (req.query.aksi === "kode") {
        if (!requireMethod(req, res, "GET")) return;
        return handleKode(req, res);
    }
    if (req.query.aksi === "kode-edit") {
        if (!requireMethod(req, res, "GET")) return;
        const s = requireRole(req, res, "asisten");
        if (!s) return;
        return handleKodeEdit(req, res, s);
    }
    const editor = EDITOR[String(req.query.aksi)];
    if (editor) {
        if (!requireMethod(req, res, "POST")) return;
        const s = requireRole(req, res, "asisten");
        if (!s) return;
        return editor(req, res, s);
    }

    if (req.query.aksi === "kunci") {
        if (!requireMethod(req, res, "GET")) return;
        if (!requireRole(req, res, "asisten")) return;
        return handleKunci(req, res);
    }
    if (req.query.aksi === "blank") {
        if (!requireMethod(req, res, "GET")) return;
        if (!requireRole(req, res, "asisten")) return;
        return handleBlank(req, res);
    }
    if (req.query.aksi === "matriks") {
        if (!requireMethod(req, res, "GET")) return;
        if (!requireRole(req, res, "asisten")) return;
        return handleMatriks(req, res);
    }

    const aksi = req.query.aksi;

    // Lihat Sebagai Praktikan (Phase 9): an Asisten reads any group of the
    // running module, and answers only for the group they hold.
    const wakil = aksi === "draft" || aksi === "cek" || aksi === "unduh" ? nomorWakil(req, jsonBody(req)) : null;
    if (wakil !== null) {
        const as = await wakilKelompok(req, res, wakil, aksi === "cek");
        if (!as) return;
        // Everything below reads the group's own session (several may run, src/lib/sesi-paralel.ts),
        // not the one this Asisten has open in the Konsol.
        const k = konteksSesi();
        return dalamKonteksSesi({ siapa: k?.siapa ?? (() => as), diminta: as.sesiId ?? null }, async () => {
            const running = await currentSesi();
            const m = Number(aksi === "cek" ? jsonBody(req).modul : req.query.modul);
            if (!running || running.modul !== m) {
                res.status(200).json({ ok: false, kode: "modul_bukan_sesi" });
                return;
            }
            if (aksi === "draft") {
                if (!requireMethod(req, res, "GET")) return;
                return handleDraft(req, res, as, true);
            }
            if (aksi === "unduh") {
                if (!requireMethod(req, res, "GET")) return;
                return handleUnduh(req, res, as, true);
            }
            if (!requireMethod(req, res, "POST")) return;
            return handleCek(req, res, as, true);
        });
    }

    // Reading (draft, unduh) works from history; writing (cek) is the session's.
    const session =
        aksi === "draft" || aksi === "unduh"
            ? await requirePraktikanBaca(req, res, Number(req.query.modul))
            : await requireCurrentPraktikanSesi(req, res);
    if (!session) return;

    if (aksi === "draft") {
        if (!requireMethod(req, res, "GET")) return;
        return handleDraft(req, res, session);
    }
    if (aksi === "cek") {
        if (!requireMethod(req, res, "POST")) return;
        return handleCek(req, res, session);
    }
    if (aksi === "unduh") {
        if (!requireMethod(req, res, "GET")) return;
        return handleUnduh(req, res, session);
    }

    res.status(404).json({ ok: false, kode: "tidak_ditemukan" });
}

// A successful write tells every open page what changed (_lib/siaran.ts).
export default denganSiaran("modul", handler);
