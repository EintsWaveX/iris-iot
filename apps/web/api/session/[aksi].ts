/**
 * /api/session/:aksi: a practicum session, and what the Asisten do around it.
 * The table below says what answers each action and who may ask; each answer is described where it lives.
 */
// ===== Imports =====

import { asc } from "drizzle-orm";
import type { SessionPayload } from "../../src/lib/auth.js";
import { getDb } from "../../src/lib/db.js";
import { sesiModul4 } from "../../src/lib/session/sessions.js";
import { bolehDuduk } from "../../src/lib/recruitment/rights.js";
import { boleh } from "../../src/lib/rights.js";
import { asisten } from "../../src/lib/schema.js";
import { handleBeaconGet, handleBeaconPost } from "../_lib/hunt/beacons.js";
import { handlePerburuanPost } from "../_lib/hunt/hunt-switch.js";
import { handlePerburuan } from "../_lib/hunt/hunt.js";
import { handleJaringanGet, handleJaringanPost } from "../_lib/hunt/network.js";
import { handleTokenPapanGet } from "../_lib/hunt/scoreboard-token.js";
import { handleAksesGet, handleAksesMeta, handleAksesPost, handleFinal, handleJurnal } from "../_lib/module/access.js";
import { handleCerminGet, handleCerminPost, handleTangkapanGet, handleTangkapanPost } from "../_lib/module/captures.js";
import { handleBangunBerkas, handleBangunPost, handleBangunStatus } from "../_lib/module/live-upload.js";
import { handleUnggahCatat } from "../_lib/module/upload-log.js";
import { handleAliranGet } from "../_lib/pc/streams.js";
import { handleHadirRekap } from "../_lib/reports/attendance-report.js";
import { handleDokumenGet, handleDokumenPost } from "../_lib/reports/documents.js";
import { handleAuditLaporan } from "../_lib/reports/audit.js";
import { handleKejadianDaftar, handleKejadianPost } from "../_lib/reports/incidents.js";
import { handleRekapGet, handleRekapPost } from "../_lib/reports/session-recap.js";
import { handleRiwayatLaporan } from "../_lib/reports/session-history.js";
import { handleLaporan } from "../_lib/reports/session-report.js";
import { handlePenugasanGet, handlePenugasanPost } from "../_lib/schedule/substitutes.js";
import { handleScheduleGet } from "../_lib/schedule/week.js";
import { handleSchedulePost } from "../_lib/schedule/schedule.js";
import { handleSeelabsGet, handleSeelabsPost } from "../_lib/seelabs/export.js";
import { handleGerbang } from "../_lib/seelabs/gate.js";
import { handleRobotGet, handleRobotPost } from "../_lib/seelabs/robot.js";
import { jagaPengganti } from "../_lib/seelabs/robot-duty.js";
import { cekKendaliSesi } from "../_lib/session/control-rights.js";
import { handleAssignmentGet, handleAssignmentPost } from "../_lib/session/assignment.js";
import { handleFeedbackGet, handleFeedbackPost } from "../_lib/session/feedback.js";
import { handleMine, handleResults } from "../_lib/session/my-sessions.js";
import { handleHadirGet, handleHadirPost } from "../_lib/session/attendance.js";
import { handleBriefGet, handleBriefPost } from "../_lib/session/brief.js";
import { handlePanggil } from "../_lib/session/call-dev.js";
import { handleUbahSesi } from "../_lib/session/change.js";
import { handleBerandaGet, handleJendelaPost } from "../_lib/session/console-home.js";
import { handleLab } from "../_lib/session/lab.js";
import { handleCurrent, handleNow, handleWaspada } from "../_lib/session/now.js";
import {
    handlePraktikanGet,
    handlePraktikanPost,
    handleSusulanGet,
    handleSusulanPost,
} from "../_lib/session/preparation.js";
import { handleRosterSlotGet, handleRosterSlotPost } from "../_lib/session/slot-roster.js";
import {
    handleCancel,
    handleCatatan,
    handleDurasi,
    handleEnd,
    handleKit,
    handleLanjutkan,
    handleSiarkan,
} from "../_lib/session/running.js";
import { handleNilaiGet, handleNilaiPost } from "../_lib/session/scores.js";
import { handleTelemetry, handleTelemetryModul1 } from "../_lib/session/telemetry.js";
import { handleTotGet, handleTotPost } from "../_lib/session/tot.js";
import { nomorWakil, wakilKelompok } from "../_lib/session/view-as-group.js";
import {
    answer,
    anyone,
    assistant,
    signedIn,
    student,
    type Actions,
    type Answer,
    type Handler,
} from "../_lib/shared/actions.js";
import { denganSiaran } from "../_lib/shared/broadcast.js";
import { jsonBody, noStore, posInt, tolak, type ApiRequest, type ApiResponse } from "../_lib/shared/http.js";
import { handleAbaikanGet, handleAbaikanPost } from "../_lib/shared/ignored.js";
import { handleRetensiGet, handleRetensiPost } from "../_lib/shared/retention.js";
import { muatOrang } from "../_lib/shared/rights.js";
import { requireCurrentPraktikanSesi, requireRole, tolakPraktikanTot } from "../_lib/shared/session.js";
import { handleBayarGet, handleBayarPost } from "../_lib/team/payments.js";
import { handleHadirkuGet, handleHadirkuPost } from "../_lib/team/teaching-attendance-routes.js";
import { handleTimGet, handleTimJejak, handleTimPost } from "../_lib/team/team.js";

// ===== Constants =====

/** Every action, what answers it, and who may ask. The answers that are not an Asisten's come first. */
const ACTIONS: Actions = {
    now: { GET: signedIn(handleNow) },
    akses: { GET: openModules, POST: assistant(handleAksesPost, "jadwal") },
    jurnal: { GET: anyone(handleJurnal) },
    lab: { GET: anyone(handleLab) },
    brief: { GET: anyone(handleBriefGet), POST: assistant(handleBriefPost) },
    aliran: { GET: anyone(handleAliranGet) },
    telemetry: { GET: signedIn(handleTelemetry), POST: group(handleTelemetryModul1) },
    tangkapan: { GET: signedIn(handleTangkapanGet), POST: group(handleTangkapanPost) },
    cermin: { GET: assistant(handleCerminGet), POST: group(handleCerminPost) },
    perburuan: { GET: group(handlePerburuan, "read"), POST: control(handlePerburuanPost, "module4") },
    bangun: { POST: signedIn(handleBangunPost) },
    "bangun-status": { GET: signedIn(handleBangunStatus) },
    "bangun-berkas": { GET: signedIn(handleBangunBerkas) },
    "unggah-catat": { POST: signedIn(handleUnggahCatat) },
    feedback: { GET: assistant(handleFeedbackGet), POST: student(handleFeedbackPost) },
    mine: { GET: student(handleMine) },
    results: { GET: results },

    // The running session
    current: { GET: assistant(handleCurrent) },
    waspada: { GET: assistant(handleWaspada) },
    end: { POST: control(handleEnd) },
    durasi: { POST: control(handleDurasi) },
    siarkan: { POST: control(handleSiarkan) },
    ubah: { POST: control(handleUbahSesi) },
    catatan: { POST: control(handleCatatan, "named") },
    cancel: { POST: control(handleCancel, "named") },
    lanjutkan: { POST: control(handleLanjutkan, "named") },
    kit: { POST: assistant(handleKit) },
    panggil: { POST: assistant(handlePanggil) },
    assignment: { GET: assistant(handleAssignmentGet), POST: assistant(handleAssignmentPost) },
    hadir: { GET: assistant(handleHadirGet), POST: assistant(handleHadirPost) },
    nilai: { GET: assistant(handleNilaiGet), POST: assistant(handleNilaiPost) },
    jaringan: { GET: assistant(handleJaringanGet), POST: assistant(handleJaringanPost, "own") },
    beacons: { GET: assistant(handleBeaconGet), POST: assistant(handleBeaconPost, "own") },
    tokenpapan: { GET: assistant(handleTokenPapanGet) },

    // Before a session
    beranda: { GET: assistant(handleBerandaGet) },
    jendela: { POST: assistant(handleJendelaPost) },
    schedule: { GET: assistant(handleScheduleGet), POST: assistant(saveSchedule) },
    penugasan: { GET: assistant(handlePenugasanGet), POST: assistant(saveSlotPeople) },
    rosterslot: { GET: assistant(handleRosterSlotGet), POST: assistant(handleRosterSlotPost) },
    praktikan: { GET: assistant(handlePraktikanGet), POST: assistant(handlePraktikanPost) },
    susulan: { GET: assistant(handleSusulanGet), POST: assistant(handleSusulanPost) },
    tot: { GET: assistant(handleTotGet), POST: assistant(handleTotPost, "jadwal") },

    // Reports and the semester
    laporan: { GET: assistant(handleLaporan) },
    riwayat: { GET: assistant(handleRiwayatLaporan) },
    rekap: { GET: assistant(handleRekapGet), POST: assistant(handleRekapPost) },
    dokumen: { GET: assistant(handleDokumenGet), POST: assistant(handleDokumenPost) },
    kejadian: { GET: assistant(handleKejadianDaftar), POST: assistant(handleKejadianPost) },
    audit: { GET: assistant(handleAuditLaporan, "audit") },
    final: { GET: assistant(handleFinal), POST: assistant(handleFinal, "jadwal") },
    retensi: { GET: assistant(handleRetensiGet), POST: assistant(handleRetensiPost) },

    // SeeLabs
    seelabs: { GET: assistant(handleSeelabsGet), POST: assistant(handleSeelabsPost) },
    robot: { GET: assistant(handleRobotGet), POST: assistant(handleRobotPost) },
    gerbang: { GET: assistant(handleGerbang), POST: assistant(handleGerbang) },

    // The Asisten
    asisten: { GET: assistant(handleAsistenDirectory) },
    tim: { GET: assistant(handleTim), POST: assistant(handleTimPost) },
    hadirku: { GET: assistant(handleHadirkuGet), POST: assistant(handleHadirkuPost) },
    hadirrekap: { GET: assistant(handleHadirRekap) },
    bayar: { GET: assistant(handleBayarGet), POST: assistant(handleBayarPost) },
    abaikan: { GET: assistant((_req, res, s) => handleAbaikanGet(res, s)), POST: assistant(handleAbaikanPost) },
};

// ===== Helpers =====

/**
 * For a group: its Praktikan, signed in to the running session, or an Asisten as that group (Lihat Sebagai
 * Praktikan). Any Asisten may read a group; only the one who holds it may write for it.
 */
function group(handle: Handler, mode: "read" | "write" = "write"): Answer {
    return async (req, res) => {
        const number = nomorWakil(req, mode === "write" ? jsonBody(req) : undefined);
        const who = number
            ? await wakilKelompok(req, res, number, mode === "write")
            : await requireCurrentPraktikanSesi(req, res);
        return who ? handle(req, res, who) : undefined;
    };
}

/**
 * Running a session belongs to its own people: of the running one, of the one the request names, or of the Module 4
 * session, which may not be the one in view when two run.
 */
function control(handle: Handler, which: "running" | "named" | "module4" = "running"): Answer {
    return assistant(async (req, res, s) => {
        const id =
            which === "named"
                ? posInt(jsonBody(req).sesiId)
                : which === "module4"
                  ? ((await sesiModul4())?.id ?? null)
                  : null;
        if (which === "named" && id === null) return tolak(res, "format_salah");
        return (await cekKendaliSesi(res, s.nim, id)) ? handle(req, res, s) : undefined;
    });
}

/** The open modules are public and cached; who changed them last is for an Asisten. */
function openModules(req: ApiRequest, res: ApiResponse) {
    return (req.query.meta === "1" ? assistant(handleAksesMeta) : handleAksesGet)(req, res);
}

/** A group's results: its Praktikan, or any Asisten on the projector, also once the group changed hands. */
async function results(req: ApiRequest, res: ApiResponse) {
    const number = nomorWakil(req);
    const who = number ? await wakilKelompok(req, res, number, false) : requireRole(req, res, "praktikan");
    return who ? handleResults(req, res, who) : undefined;
}

/** Who sits in a slot. A cover accepted or seated also puts their shift into SeeLabs' Input Jaga. */
async function saveSlotPeople(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const person = await muatOrang(s.nim);
    if (!person || !bolehDuduk(person.status)) return tolak(res, "tanpa_hak", 403, { hak: "own" });
    await handlePenugasanPost(req, res, s);
    return jagaPengganti(getDb());
}

/** The jadwal right edits any slot; anyone else is judged slot by slot inside (a slot's PJ edits that slot). */
async function saveSchedule(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const person = await muatOrang(s.nim);
    const code = (person?.kode ?? "").trim().toUpperCase();
    const full = !!person && boleh(person, "jadwal");
    // No right and no code: nothing to judge slots by (an empty code must never read as "no restriction").
    if (!person || !bolehDuduk(person.status) || (!full && !code))
        return tolak(res, "tanpa_hak", 403, { hak: "jadwal" });
    await handleSchedulePost(req, res, s, full ? undefined : code);
    return jagaPengganti(getDb());
}

// ===== Handlers =====

/** The team, or one person's history with ?nim=. */
function handleTim(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    return typeof req.query.nim === "string" ? handleTimJejak(req, res, s) : handleTimGet(req, res, s);
}

/** Every Asisten's NIM, code and full name, so the pages can write people as "Full Name (CODE)". */
async function handleAsistenDirectory(_req: ApiRequest, res: ApiResponse) {
    const rows = await getDb()
        .select({ nim: asisten.nim, kode: asisten.kode, nama: asisten.nama })
        .from(asisten)
        .orderBy(asc(asisten.kode));
    res.status(200).json({ ok: true, asisten: rows });
}

async function handler(req: ApiRequest, res: ApiResponse) {
    noStore(res);
    if (await tolakPraktikanTot(req, res)) return;
    await answer(ACTIONS, req, res, "tidak_ditemukan");
}

// A successful write tells every open page what changed (_lib/shared/broadcast.ts).
export default denganSiaran("session", handler);
