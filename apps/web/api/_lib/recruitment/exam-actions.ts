/**
 * The exam's actions (Open Recruitment S3, EXAM-ENGINE 10.3): which action
 * goes to which area's handler, and who may call it. One table per audience
 * and method; each handler reads `req.query.aksi` to tell its own actions
 * apart and checks its own rights (the table only settles who is signed in).
 *
 *   09  recruitment/bank.ts       the bank and the config
 *   10  recruitment/seat.ts       the runner, a candidate's seat
 *   11  recruitment/room.ts       rooms, the console, the Master
 *   12  recruitment-livecode.ts   Live Coding (seat, graders, topic pool)
 *   13  recruitment/score.ts      scores, voids, Finalkan
 *
 * To add an action: put its name in the right table below (the siaran test
 * then asks for its entry in src/lib/live/topics.ts).
 */
// ===== Imports =====

import type { SessionPayload } from "../../../src/lib/auth.js";
import { requireMethod, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { currentSession, requireRole } from "../shared/session.js";
import { sesiOprec, wajibOprec } from "./accounts.js";
import { guardTutup } from "./admission-data.js";
import { S5_GET, S5_OPREC_POST, S5_POST } from "./admission.js";
import { handleBank } from "./bank.js";
import { PURGE_POST } from "./close-edition.js";
import { CODE_GET, CODE_POST } from "./code-requests.js";
import { S4_GET, S4_POST } from "./interviews.js";
import { handleLcc } from "./livecode.js";
import { S6_GET, S6_OPREC_GET, S6_OPREC_POST, S6_POST } from "./makeup.js";
import { ROLLBACK_POST } from "./rollback.js";
import { handleRoom } from "./room.js";
import { handleScore } from "./score.js";
import { handleSeat } from "./seat.js";
import { MG_GET, MG_POST } from "./teaching.js";
import { S7_BERSAMA_GET, S7_GET, S7_POST } from "./tubes-panel.js";
import { PLOT_GET, PLOT_POST } from "./tubes-plotting.js";
import { TB_NILAI_GET, TB_NILAI_POST } from "./tubes-scores.js";
import { S7_OPREC_GET, S7_OPREC_POST } from "./tubes.js";
import type { Handler } from "../shared/actions.js";

// ===== Types =====

type Jalur = {
    tabel: Record<string, Handler>;
    method: "GET" | "POST";
    siapa: "oprec" | "bersama" | "asisten";
};

// ===== Constants =====

/** A candidate's seat, signed in with an oprec account (never the practicum session). */
const OPREC_GET: Record<string, Handler> = {
    test: handleSeat,
    "test-ticket": handleSeat,
    lcc: handleLcc,
    ...S6_OPREC_GET,
    ...S7_OPREC_GET,
};

const OPREC_POST: Record<string, Handler> = {
    ...S5_OPREC_POST,
    "test-checkin": handleSeat,
    "test-answer": handleSeat,
    "test-strike": handleSeat,
    "test-submit": handleSeat,
    "test-bonus": handleSeat,
    "test-warning": handleSeat,
    "test-help": handleSeat,
    "lcc-send": handleLcc,
    "lcc-draft": handleLcc,
    "lcc-bonus": handleLcc,
    "lcc-done": handleLcc,
    ...S6_OPREC_POST,
    ...S7_OPREC_POST,
};

/** A seat during its part or a Panitia member: the handler tells them apart. */
const BERSAMA_GET: Record<string, Handler> = {
    media: handleBank,
    ...S7_BERSAMA_GET,
};

/** The Panitia (an Asisten session); each handler checks the right. */
const ASISTEN_GET: Record<string, Handler> = {
    "exam-config": handleBank,
    questions: handleBank,
    question: handleBank,
    problems: handleBank,
    problem: handleBank,
    "bank-export": handleBank,
    "problem-export": handleBank,
    rooms: handleRoom,
    room: handleRoom,
    "room-ticket": handleRoom,
    "room-log": handleRoom,
    "lcc-room": handleLcc,
    "lcc-judge": handleLcc,
    scores: handleScore,
    "score-stats": handleScore,
    ...S4_GET,
    ...MG_GET,
    ...S5_GET,
    ...CODE_GET,
    ...S6_GET,
    ...S7_GET,
    ...PLOT_GET,
    ...TB_NILAI_GET,
};

const ASISTEN_POST: Record<string, Handler> = {
    "exam-config-save": handleBank,
    "question-save": handleBank,
    "question-delete": handleBank,
    "problem-save": handleBank,
    "problem-check": handleBank,
    "problem-delete": handleBank,
    "problem-import": handleBank,
    "bank-import": handleBank,
    "bank-seed": handleBank,
    "media-ticket": handleBank,
    "room-setup": handleRoom,
    "room-delete": handleRoom,
    "room-act": handleRoom,
    "room-master": handleRoom,
    "room-note": handleRoom,
    "room-strike": handleRoom,
    "room-help": handleRoom,
    "room-warn": handleRoom,
    "room-hold": handleRoom,
    "room-penalty": handleRoom,
    "lcc-flush": handleLcc,
    "lcc-rejudge": handleLcc,
    "room-seat-reset": handleRoom,
    "question-void": handleScore,
    "question-unvoid": handleScore,
    "score-finalize": handleScore,
    "score-unfreeze": handleScore,
    ...S4_POST,
    ...MG_POST,
    ...S5_POST,
    ...CODE_POST,
    ...ROLLBACK_POST,
    ...PURGE_POST,
    ...S6_POST,
    ...S7_POST,
    ...PLOT_POST,
    ...TB_NILAI_POST,
};

/** What is still written once the edition is closed: closing it, opening it again, the accounts of who was accepted, and the codes of the Asisten. */
const AFTER_CLOSING = new Set(["pn-close", "pn-reopen", "pn-activate", "edition-purge", ...Object.keys(CODE_POST)]);

const JALUR: Jalur[] = [
    { tabel: OPREC_GET, method: "GET", siapa: "oprec" },
    { tabel: OPREC_POST, method: "POST", siapa: "oprec" },
    { tabel: BERSAMA_GET, method: "GET", siapa: "bersama" },
    { tabel: ASISTEN_GET, method: "GET", siapa: "asisten" },
    { tabel: ASISTEN_POST, method: "POST", siapa: "asisten" },
];

// ===== Handlers =====

/** True when `aksi` is an S3 action and has been answered here, false to let the route go on. */
export async function handleS3(aksi: unknown, req: ApiRequest, res: ApiResponse): Promise<boolean> {
    if (typeof aksi !== "string") return false;
    const jalur = JALUR.find((j) => Object.hasOwn(j.tabel, aksi));
    if (!jalur) return false;
    if (!requireMethod(req, res, jalur.method)) return true;
    let s: SessionPayload | null;
    if (jalur.siapa === "oprec") s = await wajibOprec(req, res);
    else if (jalur.siapa === "asisten") s = requireRole(req, res, "asisten");
    else {
        const sesiku = currentSession(req);
        s = sesiku?.role === "asisten" ? sesiku : await sesiOprec(req);
        if (!s) res.status(401).json({ ok: false, kode: "belum_masuk" });
    }
    // A closed edition is read-only for the Panitia.
    if (
        s &&
        jalur.siapa === "asisten" &&
        jalur.method === "POST" &&
        !AFTER_CLOSING.has(aksi) &&
        (await guardTutup(res))
    )
        return true;
    if (s) await jalur.tabel[aksi](req, res, s);
    return true;
}
