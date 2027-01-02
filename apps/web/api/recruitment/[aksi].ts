/**
 * /api/recruitment/:aksi: the assistant selection (Open Recruitment). The table below says what answers each action and
 * who may ask; the exam, the interviews, Tubes and admission have their own tables in _lib/recruitment/exam-actions.ts.
 *
 * The calendar drives every window (src/lib/recruitment/gates.ts): nothing opens or closes a stage by a switch of its
 * own. A candidate signs in with their oprec account, never the practicum session, and only ever reads their own row.
 */
// ===== Imports =====

import type { SessionPayload } from "../../src/lib/auth.js";
import { getDb, type Db } from "../../src/lib/db.js";
import {
    handleAkun,
    handleBuatKode,
    handleBukaKunciAkun,
    handleGantiKode,
    handleKeluarAkun,
    handleMasukAkun,
    sesiOprec,
    wajibOprec,
} from "../_lib/recruitment/accounts.js";
import {
    handleCatatanKandidat,
    handleDokumenPanitia,
    handleHapusBerkas,
    handleHapusKandidat,
    handleMetaKandidat,
    handleTambahKandidat,
    handleTiketPanitia,
} from "../_lib/recruitment/add-candidates.js";
import { guardTutup } from "../_lib/recruitment/admission-data.js";
import {
    handleDaftar,
    handleDokumen,
    handleMundur,
    handleSaya,
    handleTiket,
    handleAmplop,
    handleAmplopBuka,
} from "../_lib/recruitment/apply.js";
import { handleHadir, handleHadirManual, handleKehadiran } from "../_lib/recruitment/attendance.js";
import { handleQrAcara, handleQrTerbaru, handleQrToken, handleQrUjiReset } from "../_lib/recruitment/attendance-qr.js";
import {
    handleBerkas,
    handleDaftarKandidat,
    handleKandidatRinci,
    handleTinjau,
} from "../_lib/recruitment/candidates.js";
import { handleCabut, handleDuduk, handlePanitia } from "../_lib/recruitment/committee.js";
import { handleBukaKunci, handleKunci, handleUsul } from "../_lib/recruitment/cutting-decide.js";
import { handleCuttingRinci } from "../_lib/recruitment/cutting-detail.js";
import { handleHasil } from "../_lib/recruitment/cutting.js";
import { wajibEdisi } from "../_lib/recruitment/data.js";
import { handleBanner, handleEdisi, handleKalender } from "../_lib/recruitment/edition.js";
import { handleAcaraGeser, handleAcaraHapus, handleAcaraSimpan } from "../_lib/recruitment/events.js";
import { handleS3 } from "../_lib/recruitment/exam-actions.js";
import { handleTampil, jawabTersembunyi, oprecTersembunyi } from "../_lib/recruitment/hidden.js";
import { denganLatihan, handleLatihan, konteksLatihan } from "../_lib/recruitment/practice.js";
import { handleHakBaca, handleHakSimpan } from "../_lib/recruitment/rights-settings.js";
import { handleSettingReset, handleSettings, handleSettingSave } from "../_lib/recruitment/settings.js";
import { handleAtur, handleIsiOtomatis } from "../_lib/recruitment/slots-manage.js";
import { handleKeputusan, handleUbah } from "../_lib/recruitment/slots-change.js";
import { handlePilih, handleSlot } from "../_lib/recruitment/slots.js";
import { answer, anyone, assistant, type Actions, type Answer, type Handler } from "../_lib/shared/actions.js";
import { denganSiaran } from "../_lib/shared/broadcast.js";
import { jsonBody, noStore, tolak, type ApiRequest, type ApiResponse } from "../_lib/shared/http.js";
import { currentSession } from "../_lib/shared/session.js";

// ===== Types =====

type EditionHandler = (req: ApiRequest, res: ApiResponse, s: SessionPayload, db: Db, editionId: number) => unknown;

// ===== Constants =====

const ACTIONS: Actions = {
    // Anyone, signed in or not
    banner: { GET: anyone(handleBanner) },
    edition: { GET: anyone(handleEdisi) },
    calendar: { GET: calendar },
    account: { GET: anyone(handleAkun) },
    "account-signin": { POST: signIn },
    "account-signout": { POST: anyone(handleKeluarAkun) },

    // A candidate; the first two also answer the Panitia
    berkas: { GET: candidateOrAssistant(handleBerkas) },
    slots: { GET: candidateOrAssistant(handleSlot) },
    me: { GET: candidate(handleSaya) },
    ticket: { POST: candidate(handleTiket) },
    apply: { POST: candidate(handleDaftar) },
    document: { POST: candidate(handleDokumen) },
    withdraw: { POST: candidate(handleMundur) },
    envelopes: { GET: candidate(handleAmplop) },
    "envelope-open": { POST: candidate(handleAmplopBuka) },
    attend: { POST: candidate(handleHadir) },
    "slot-pick": { POST: candidate(handlePilih) },
    "slot-change": { POST: candidate(handleUbah) },

    // The Panitia: each handler checks the finer right
    candidates: { GET: assistant(handleDaftarKandidat) },
    candidate: { GET: assistant(handleKandidatRinci) },
    committee: { GET: assistant(handlePanitia) },
    results: { GET: assistant(handleHasil) },
    "cutting-detail": { GET: assistant(handleCuttingRinci) },
    "qr-events": { GET: assistant(handleQrAcara) },
    "qr-token": { GET: assistant(handleQrToken) },
    "qr-recent": { GET: assistant(handleQrTerbaru) },
    attendance: { GET: assistant(handleKehadiran) },
    settings: { GET: assistant(inEdition(handleSettings)) },
    "rights-config": { GET: assistant(inEdition(handleHakBaca)) },
    propose: { POST: whileOpen(handleUsul) },
    lock: { POST: whileOpen(handleKunci) },
    unlock: { POST: whileOpen(handleBukaKunci) },
    "attend-manual": { POST: whileOpen(handleHadirManual) },
    "qr-test-reset": { POST: whileOpen(handleQrUjiReset) },
    "slot-decide": { POST: whileOpen(handleKeputusan) },
    "slot-set": { POST: whileOpen(handleAtur) },
    "slot-autofill": { POST: whileOpen(handleIsiOtomatis) },
    review: { POST: whileOpen(handleTinjau) },
    "event-save": { POST: whileOpen(handleAcaraSimpan) },
    "event-move": { POST: whileOpen(handleAcaraGeser) },
    "event-delete": { POST: whileOpen(handleAcaraHapus) },
    seat: { POST: whileOpen(handleDuduk) },
    unseat: { POST: whileOpen(handleCabut) },
    "setting-save": { POST: saveSetting(handleSettingSave) },
    "setting-reset": { POST: saveSetting(handleSettingReset) },
    "account-codes": { POST: whileOpen(handleBuatKode) },
    "candidate-add": { POST: whileOpen(handleTambahKandidat) },
    "candidate-delete": { POST: whileOpen(handleHapusKandidat) },
    "candidate-note": { POST: whileOpen(handleCatatanKandidat) },
    "candidate-meta": { POST: whileOpen(handleMetaKandidat) },
    "candidate-document": { POST: whileOpen(handleDokumenPanitia) },
    "candidate-document-delete": { POST: whileOpen(handleHapusBerkas) },
    "candidate-ticket": { POST: whileOpen(handleTiketPanitia) },

    // These change what the live site shows, who may sign in or who holds which right: never from Mode Latihan
    visibility: { POST: whileOpen(inEdition(handleTampil), "live") },
    "account-reset": { POST: whileOpen(handleGantiKode, "live") },
    "account-unlock": { POST: whileOpen(handleBukaKunciAkun, "live") },
    "rights-save": { POST: whileOpen(inEdition(handleHakSimpan), "live") },
    "rights-reset": { POST: whileOpen(inEdition(handleHakSimpan), "live") },
};

// ===== Helpers =====

/** A candidate, by their oprec account only (never the practicum session). */
function candidate(handle: Handler): Answer {
    return async (req, res) => {
        const s = await wajibOprec(req, res);
        return s ? handle(req, res, s) : undefined;
    };
}

function candidateOrAssistant(handle: Handler): Answer {
    return async (req, res) => {
        const signedIn = currentSession(req);
        const s = signedIn?.role === "asisten" ? signedIn : await sesiOprec(req);
        return s ? handle(req, res, s) : tolak(res, "belum_masuk", 401);
    };
}

/** A write of the Panitia: a closed edition is read-only, and a "live" one is refused in Mode Latihan. */
function whileOpen(handle: Handler, where: "anywhere" | "live" = "anywhere"): Answer {
    return assistant(async (req, res, s) => {
        if (await guardTutup(res)) return;
        if (where === "live" && konteksLatihan()) return tolak(res, "latihan_tidak_bisa", 403);
        return handle(req, res, s);
    });
}

function inEdition(handle: EditionHandler): Handler {
    return async (req, res, s) => {
        const edition = await wajibEdisi(res, getDb());
        return edition ? handle(req, res, s, getDb(), edition.id) : undefined;
    };
}

/** A setting of the edition. When an Asisten may ask for another code is no part of it, so a closed edition does not lock that one. */
function saveSetting(handle: EditionHandler): Answer {
    const save = inEdition(handle);
    return (req, res) => (jsonBody(req).key === "codeWindow" ? assistant(save) : whileOpen(save))(req, res);
}

/** Every Asisten hands out codes in the practice edition, so there they open nothing. */
function signIn(req: ApiRequest, res: ApiResponse) {
    return konteksLatihan() ? tolak(res, "latihan_tidak_bisa", 403) : handleMasukAkun(req, res);
}

// ===== Handlers =====

/** A visitor sees the public events; the filter inside hides every internal one. */
function calendar(req: ApiRequest, res: ApiResponse) {
    return handleKalender(req, res, currentSession(req));
}

async function handler(req: ApiRequest, res: ApiResponse) {
    noStore(res);
    const aksi = req.query.aksi;
    // Mode Latihan: its own routes first (they need the real session), then every other route runs inside the context.
    if (typeof aksi === "string" && (await handleLatihan(aksi, req, res))) return;
    // Sembunyikan Oprec: to anyone but an Asisten there is no edition at all.
    if (currentSession(req)?.role !== "asisten" && (await oprecTersembunyi(getDb())))
        return jawabTersembunyi(aksi, res);
    // The exam, the interviews, Tubes and admission.
    if (await handleS3(aksi, req, res)) return;
    await answer(ACTIONS, req, res, "aksi_tidak_dikenal");
}

export default denganSiaran("recruitment", (req, res) => denganLatihan(req, () => handler(req, res)));
