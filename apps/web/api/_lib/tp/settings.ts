/**
 * The requests of Penilaian › Pengaturan TP: the settings of the TP and of the quiz. What is stored, and the window that
 * follows from it, is in stored-settings.ts.
 *
 * GET  pengaturan      Peserta TP, the default window, the IRIS and SeeLabs cross-check
 * POST kuis-aturan     the quiz's rules
 * GET, POST kuis-soal  the quiz's questions
 */
// ===== Imports =====

import { desc, eq, sql } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb, type Db } from "../../../src/lib/db.js";
import { cekBank, isiBank, KUNCI_SOAL_KUIS } from "../../../src/lib/quiz/question-bank.js";
import { bacaAturan, cekAturan, KUNCI_ATURAN_KUIS } from "../../../src/lib/quiz/rules.js";
import type { SoalKuis } from "../../../src/lib/quiz/types.js";
import { boleh, hakPenuh } from "../../../src/lib/rights.js";
import { pengaturan, praktikan, tpPerpanjang } from "../../../src/lib/schema.js";
import { KUNCI_ROBOT } from "../../../src/lib/seelabs/robot.js";
import { keadaanJendela, POLA_BAWAAN, tanpaAsisten, TP_MENUNGGU } from "../../../src/lib/tp/tp.js";
import { bacaBankKuis } from "../quiz/question-bank.js";
import { simpanBila, waktuBaca } from "../recruitment/settings.js";
import { bacaJumlah } from "../schedule/module-pairing.js";
import { jsonBody, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { bolehSoal } from "./question-set.js";
import { bacaSet, jendelaUntuk, nimKecuali, petaKode, type SetTp } from "./stored-settings.js";
import { kelompokTp, nimAsistenTim } from "./tp.js";

// ===== Types =====

/** One thing on Pengaturan TP's Perlu Dicek, with what it counts. */
type Cek =
    | { k: "jendela"; modul: number }
    | { k: "pemegang" | "nilai"; modul: number; n: number }
    | { k: "tanpaSeelabs" | "bukanIris" | "perpanjang"; n: number };

// ===== Helpers =====

/**
 * Silang Data on Pengaturan TP: who is registered where. SeeLabs from the
 * robot's last KLP pull, and the registered Praktikan who are Asisten as
 * well.
 */
async function silangData(db: Db, set: SetTp, kodeOf: Map<string, string>) {
    const semua = await db
        .select({ nim: praktikan.nim, nama: praktikan.nama, kelas: praktikan.kelas })
        .from(praktikan)
        .where(eq(praktikan.semester, set.semester));
    // The Asisten registered as Praktikan too are listed as both below and
    // counted on neither side.
    const tim = await nimAsistenTim(db);
    const terdaftar = tanpaAsisten(semua, tim);
    const iris = new Set(terdaftar.map((p) => p.nim));
    const [klp] = await db
        .select({ nilai: pengaturan.nilai })
        .from(pengaturan)
        .where(eq(pengaturan.kunci, KUNCI_ROBOT.kelompok))
        .limit(1);
    const tarik = klp?.nilai as
        { pada: string; kelompok: Record<string, { anggota?: { nim: string; nama: string }[] }[]> } | undefined;
    let seelabs = null;
    if (tarik?.kelompok) {
        const orang = new Map<string, string>();
        for (const daftar of Object.values(tarik.kelompok))
            for (const g of daftar) for (const a of g.anggota ?? []) if (!tim.has(a.nim)) orang.set(a.nim, a.nama);
        seelabs = {
            pada: tarik.pada,
            total: orang.size,
            klp: Object.values(tarik.kelompok).reduce((n, d) => n + d.length, 0),
            bukanIris: [...orang].filter(([nim]) => !iris.has(nim)).map(([nim, nama]) => ({ nim, nama })),
            tanpaSeelabs: terdaftar
                .filter((p) => !orang.has(p.nim))
                .map((p) => ({ nim: p.nim, nama: p.nama, kelas: p.kelas })),
        };
    }
    const juga = semua
        .filter((p) => tim.has(p.nim) && kodeOf.has(p.nim))
        .map((p) => ({
            nim: p.nim,
            nama: p.nama,
            kode: kodeOf.get(p.nim)!,
            kelas: p.kelas,
        }));
    return { iris: terdaftar.length, seelabs, asisten: juga };
}

/** The Module 4 quiz's rules, as saved. */
async function aturanKuis(db: Db) {
    const [r] = await db
        .select({ nilai: pengaturan.nilai })
        .from(pengaturan)
        .where(eq(pengaturan.kunci, KUNCI_ATURAN_KUIS));
    return bacaAturan(r?.nilai);
}

/**
 * Perlu Dicek (the LMS Ringkasan's checklist on IRIS's facts):
 * the next module still without a window, groups with files and no Per Modul
 * seat, files left ungraded after a close, the IRIS and SeeLabs mismatches,
 * and extensions ending within a day.
 */
async function perluDicek(
    db: Db,
    set: Awaited<ReturnType<typeof bacaSet>>,
    nim: string,
    seelabs: { bukanIris: unknown[]; tanpaSeelabs: unknown[] } | null,
    perpanjang: { sampai: string }[],
): Promise<Cek[]> {
    const out: Cek[] = [];
    // The module after the last one that has a window.
    const ada = [1, 2, 3, 4].filter((m) => jendelaUntuk(set, m));
    const akhir = Math.min(4, await bacaJumlah(db, set.semester));
    const berikut = (ada.length ? Math.max(...ada) : 0) + 1;
    if (berikut <= akhir) out.push({ k: "jendela", modul: berikut });
    for (const m of ada) {
        const k = keadaanJendela(jendelaUntuk(set, m));
        if (k !== "buka" && k !== "tutup") continue;
        const d = await kelompokTp(db, set, m, nim);
        const grup = d.slot
            .flatMap((s) => s.kelompok)
            .filter((g) => !g.pemegang && g.anggota.some((a) => !a.kecuali && a.berkas > 0)).length;
        if (grup) out.push({ k: "pemegang", modul: m, n: grup });
        if (k === "tutup") {
            const n = [...d.slot.flatMap((s) => s.kelompok.flatMap((g) => g.anggota)), ...d.tanpaKelompok].filter(
                (a) => !a.kecuali && TP_MENUNGGU.includes(a.status),
            ).length;
            if (n) out.push({ k: "nilai", modul: m, n });
        }
    }
    if (seelabs?.tanpaSeelabs.length) out.push({ k: "tanpaSeelabs", n: seelabs.tanpaSeelabs.length });
    if (seelabs?.bukanIris.length) out.push({ k: "bukanIris", n: seelabs.bukanIris.length });
    const now = Date.now();
    const habis = perpanjang.filter((p) => {
        const t = Date.parse(p.sampai);
        return t > now && t - now < 86_400_000;
    }).length;
    if (habis) out.push({ k: "perpanjang", n: habis });
    return out;
}

// ===== Handlers =====

/** Penilaian › Pengaturan TP: Peserta TP, the default window, Silang Data. */
export async function handlePengaturan(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const orang = await muatOrang(s.nim);
    if (!orang) return tolak(res, "tidak_berhak", 403);
    const db = getDb();
    const set = await bacaSet(db);
    const semua = await db
        .select({ nim: praktikan.nim, nama: praktikan.nama })
        .from(praktikan)
        .where(eq(praktikan.semester, set.semester));
    const terdaftar = tanpaAsisten(semua, await nimAsistenTim(db));
    const namaOf = new Map(semua.map((p) => [p.nim, p.nama]));
    const kodeOf = await petaKode(db);
    const silang = await silangData(db, set, kodeOf);
    // Every extension this semester, the newest end first.
    const pj = await db
        .select()
        .from(tpPerpanjang)
        .where(eq(tpPerpanjang.semester, set.semester))
        .orderBy(desc(tpPerpanjang.sampai));
    const perpanjang = pj.map((p) => ({
        modul: p.modul,
        nim: p.nim,
        nama: namaOf.get(p.nim) ?? p.nim,
        sampai: p.sampai.toISOString(),
        alasan: p.alasan,
        oleh: kodeOf.get(p.oleh) ?? p.oleh,
        pada: p.pada.toISOString(),
    }));
    res.status(200).json({
        ok: true,
        bolehPola: boleh(orang, "jadwal"),
        bolehKecuali: boleh(orang, "tp"),
        bolehPerpanjang: boleh(orang, "tp") || hakPenuh(orang),
        cek: await perluDicek(db, set, s.nim, silang.seelabs, perpanjang),
        perpanjang,
        peserta: {
            terdaftar: terdaftar.length,
            // An exclusion may outlive its Praktikan on the roster; only registered people are counted.
            dihitung: terdaftar.filter((p) => !nimKecuali(set).has(p.nim)).length,
            kecuali: set.kecuali.map((k) => ({
                ...k,
                nama: namaOf.get(k.nim) ?? k.nim,
                oleh: kodeOf.get(k.oleh) ?? k.oleh,
            })),
        },
        pola: set.jendela.pola ?? POLA_BAWAAN,
        silang: { iris: silang.iris, seelabs: silang.seelabs, asisten: silang.asisten },
        kuis: await aturanKuis(db),
        kuisIsi: isiBank((await bacaBankKuis(db)).soal),
    });
}

/** Saves only what was changed ({ ubah }). */
export async function handleKuisAturan(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const orang = await muatOrang(s.nim);
    if (!orang || !boleh(orang, "tp")) return tolak(res, "tidak_berhak", 403);
    const b = jsonBody(req);
    const db = getDb();
    const ubah = cekAturan(b.ubah);
    if (!ubah) return tolak(res, "format_salah");
    // The most and the lowest points belong together, also when only one of them is changed.
    const baru = { ...(await aturanKuis(db)), ...ubah };
    if (baru.poinMin > baru.poin) return tolak(res, "format_salah");
    await db
        .insert(pengaturan)
        .values({ kunci: KUNCI_ATURAN_KUIS, nilai: ubah, diubahOleh: s.nim })
        .onConflictDoUpdate({
            target: pengaturan.kunci,
            set: {
                nilai: sql`${pengaturan.nilai} || ${JSON.stringify(ubah)}::jsonb`,
                diubahOleh: s.nim,
                diubahPada: new Date(),
            },
        });
    await writeAudit(s.nim, "kuis_aturan", ubah);
    res.status(200).json({ ok: true, kuis: await aturanKuis(db) });
}

/** The quiz's questions with their right answers: only for who may edit them. */
export async function handleKuisSoal(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    if (!bolehSoal(await muatOrang(s.nim))) return tolak(res, "tidak_berhak", 403);
    const db = getDb();
    if (req.method === "GET") return void res.status(200).json({ ok: true, ...(await bacaBankKuis(db)) });
    const { soal, pada } = jsonBody(req);
    const bank = cekBank(soal);
    const at = waktuBaca(pada);
    if (!bank || at === undefined || at === false) return tolak(res, "format_salah");
    const lama = await bacaBankKuis(db);
    if (!(await simpanBila(db, KUNCI_SOAL_KUIS, bank, s.nim, at)))
        return void res.status(200).json({ ok: false, kode: "versi_berubah", terbaru: await bacaBankKuis(db) });
    // Which questions, never their texts: the audit is read by more people than the bank.
    const beda = (a: readonly SoalKuis[], b: readonly SoalKuis[]) =>
        a.filter((x) => !b.some((y) => JSON.stringify(x) === JSON.stringify(y)));
    await writeAudit(s.nim, "kuis_soal", {
        jumlah: bank.length,
        berubah: beda(bank, lama.soal).map((x) => `${x.tipe}${x.nomor}`),
    });
    res.status(200).json({ ok: true, ...(await bacaBankKuis(db)) });
}
