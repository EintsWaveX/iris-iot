/**
 * /api/tp/:aksi: Tugas Pendahuluan, the homework before a practicum, handed in and kept in IRIS (the files on R2).
 * The table below says what answers each action and who may ask; each answer is described where it lives.
 */
// ===== Imports =====

import { createHmac, timingSafeEqual } from "node:crypto";
import { getDb } from "../../src/lib/db.js";
import { batasTidurJamLab, jamLabBilaPerlu } from "../_lib/session/lab-clock.js";
import { answer, anyone, assistant, signedIn, student, type Actions } from "../_lib/shared/actions.js";
import { denganSiaran } from "../_lib/shared/broadcast.js";
import { noStore, tolak, type ApiRequest, type ApiResponse } from "../_lib/shared/http.js";
import {
    handleHitung,
    handleKelompok,
    handleNilai,
    handlePegang,
    handlePraktikan,
    handlePraktikum,
    handleTanda,
    handleTelat,
} from "../_lib/tp/grading.js";
import { handleHapusKabar, handleKabar, handleOtoKabar, handleSimpanKabar } from "../_lib/tp/notices.js";
import { handleBawaan, handlePaket, handlePilih, handleSimpanPaket } from "../_lib/tp/question-set.js";
import { handleKuisAturan, handleKuisSoal, handlePengaturan } from "../_lib/tp/settings.js";
import { handleBerkas, handleSaya, handleTiket, handleUnggah } from "../_lib/tp/student.js";
import { handleJejak, handleKumpul, handleModul } from "../_lib/tp/submissions.js";
import {
    handleJendela,
    handleKalender,
    handleKecuali,
    handlePerpanjang,
    handlePerpanjangSemua,
} from "../_lib/tp/windows.js";

// ===== Types =====

// ===== Constants =====

const ACTIONS: Actions = {
    detak: { POST: anyone(handleDetak) },
    berkas: { GET: signedIn(handleBerkas) },
    kalender: { GET: signedIn(handleKalender) },

    // The Praktikan
    saya: { GET: student(handleSaya) },
    tiket: { POST: student(handleTiket) },
    unggah: { POST: student(handleUnggah) },

    // Grading
    modul: { GET: assistant(handleModul) },
    kelompok: { GET: assistant(handleKelompok) },
    praktikan: { GET: assistant(handlePraktikan) },
    praktikum: { GET: assistant(handlePraktikum) },
    hitung: { GET: assistant(handleHitung) },
    nilai: { POST: assistant(handleNilai) },
    tanda: { POST: assistant(handleTanda) },
    telat: { POST: assistant(handleTelat) },
    pegang: { POST: assistant(handlePegang) },
    kumpul: { GET: assistant(handleKumpul) },
    jejak: { GET: assistant(handleJejak) },

    // Windows, questions, settings and notices
    perpanjang: { POST: assistant(handlePerpanjang) },
    "perpanjang-semua": { POST: assistant(handlePerpanjangSemua) },
    jendela: { POST: assistant(handleJendela) },
    kecuali: { POST: assistant(handleKecuali) },
    paket: { GET: assistant(handlePaket), POST: assistant(handleSimpanPaket) },
    pilih: { POST: assistant(handlePilih) },
    bawaan: { POST: assistant(handleBawaan) },
    pengaturan: { GET: assistant(handlePengaturan) },
    "kuis-aturan": { POST: assistant(handleKuisAturan) },
    "kuis-soal": { GET: assistant(handleKuisSoal), POST: assistant(handleKuisSoal) },
    kabar: { GET: assistant(handleKabar), POST: assistant(handleSimpanKabar) },
    "kabar-hapus": { POST: assistant(handleHapusKabar) },
    "kabar-oto": { POST: assistant(handleOtoKabar) },
};

// ===== Helpers =====

/** The relay's signature over `detak|ts`, at most two minutes old. */
function detakSah(req: ApiRequest): boolean {
    const rahasia = process.env.KONSOL_RELAY_SECRET?.trim();
    const ts = String(req.headers["x-detak-ts"] ?? "");
    const tanda = String(req.headers["x-detak-tanda"] ?? "");
    if (!rahasia || rahasia.length < 32 || !/^\d{9,11}$/.test(ts) || !/^[0-9a-f]{64}$/.test(tanda)) return false;
    if (Math.abs(Date.now() / 1000 - Number(ts)) > 120) return false;
    const harus = createHmac("sha256", rahasia).update(`detak|${ts}`).digest();
    return timingSafeEqual(harus, Buffer.from(tanda, "hex"));
}

// ===== Handlers =====

/** The relay's minute timer runs the lab clock's automatic starts; the answer says how long it may sleep. */
async function handleDetak(req: ApiRequest, res: ApiResponse) {
    if (!detakSah(req)) return tolak(res, "tanda_salah", 403);
    const db = getDb();
    // The lab clock's minute (automatic starts); it never throws.
    await jamLabBilaPerlu(db);
    // Every minute through the day, asleep from 00:00 to 04:59 so the database can idle.
    res.status(200).json({ ok: true, tidurDetik: batasTidurJamLab(6 * 3600) });
}

async function handler(req: ApiRequest, res: ApiResponse) {
    noStore(res);
    await answer(ACTIONS, req, res, "aksi_tidak_dikenal");
}

export default denganSiaran("tp", handler);
