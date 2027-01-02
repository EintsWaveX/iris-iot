/**
 * /api/presentasi/:aksi: the Asisten's slides, the wiring schematics and the pin tables, one set per module. The table below
 * says what answers each action and who may ask. Changing any of them needs the jadwal right.
 */
import type { SessionPayload } from "../../src/lib/auth.js";
import { terimaBerkas } from "../_lib/module/module-files.js";
import { handlePinGet, handlePinGrupGet, handlePinGrupPost, handlePinSimpan } from "../_lib/module/pins.js";
import {
    handleSchematicActivate,
    handleSchematicDefault,
    handleSchematicDelete,
    handleSchematicLink,
    handleSchematicList,
    handleSchematics,
    handleSchematicSave,
    handleSkemaBawaan,
    handleUnggahSkema,
} from "../_lib/module/schematics.js";
import {
    handleSlides,
    handleSlidesAssign,
    handleSlidesDelete,
    handleSlidesLink,
    handleSlidesList,
    handleSlidesSave,
    handleUnggahSlides,
} from "../_lib/module/slides.js";
import { LAMPIRAN_MAKS, LAMPIRAN_TIPE } from "../_lib/reports/documents.js";
import { answer, anyone, assistant, signedIn, type Actions } from "../_lib/shared/actions.js";
import { denganSiaran } from "../_lib/shared/broadcast.js";
import { noStore, tolak, type ApiRequest, type ApiResponse } from "../_lib/shared/http.js";
import { tolakPraktikanTot } from "../_lib/shared/session.js";

const ACTIONS: Actions = {
    // The pins are in the public handbook too
    pin: { GET: anyone(handlePinGet) },
    "pin-grup": { GET: signedIn(handlePinGrupGet), POST: signedIn(rewire) },
    "skema-bawaan": { GET: signedIn(handleSkemaBawaan) },
    slides: { GET: signedIn(handleSlides) },
    schematics: { GET: signedIn(handleSchematics) },

    "slides-list": { GET: assistant(handleSlidesList) },
    "schematic-list": { GET: assistant(handleSchematicList) },
    "lampiran-unggah": { POST: assistant(uploadAttachment) },

    "slides-unggah": { POST: assistant(handleUnggahSlides, "jadwal") },
    "slides-save": { POST: assistant(handleSlidesSave, "jadwal") },
    "slides-link": { POST: assistant(handleSlidesLink, "jadwal") },
    "slides-assign": { POST: assistant(handleSlidesAssign, "jadwal") },
    "slides-delete": { POST: assistant(handleSlidesDelete, "jadwal") },
    "schematic-unggah": { POST: assistant(handleUnggahSkema, "jadwal") },
    "schematic-save": { POST: assistant(handleSchematicSave, "jadwal") },
    "schematic-link": { POST: assistant(handleSchematicLink, "jadwal") },
    "schematic-activate": { POST: assistant(handleSchematicActivate, "jadwal") },
    "schematic-default": { POST: assistant(handleSchematicDefault, "jadwal") },
    "schematic-delete": { POST: assistant(handleSchematicDelete, "jadwal") },
    "pin-simpan": { POST: assistant(handlePinSimpan, "jadwal") },
};

/** A group's own wiring in the running session: an Asisten reads any group's, only its Praktikan rewire it. */
function rewire(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    return s.role === "praktikan" ? handlePinGrupPost(req, res, s) : tolak(res, "ditolak", 403);
}

/** A written report's photo or file, up to 10 MB; the report row itself is written by /api/session/dokumen. */
function uploadAttachment(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    return terimaBerkas(req, res, s, LAMPIRAN_TIPE, LAMPIRAN_MAKS, "lampiran-unggah");
}

async function handler(req: ApiRequest, res: ApiResponse) {
    noStore(res);
    if (await tolakPraktikanTot(req, res)) return;
    await answer(ACTIONS, req, res, "tidak_ditemukan");
}

// A successful write tells every open page what changed (_lib/shared/broadcast.ts).
export default denganSiaran("presentasi", handler);
