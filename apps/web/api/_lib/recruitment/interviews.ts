/**
 * Interviews and teaching turns, one engine for both stages: which action goes to which handler.
 * The template (src/lib/recruitment/interview/interview.ts) is an editable setting; what only Mengajar has is in teaching.ts.
 *
 * interview-common.ts  the slots with their crew, one CaAs's sheet and who may open it
 * interview-crew.ts    who examines which slot, and an examiner's own list
 * interview-sheet.ts   the sheet: reading it and the autosave
 * interview-send.ts    sending a sheet, taking it back, starting over
 * interview-cases.ts   late, absent and the other special cases
 * interview-audio.ts   the voice recording
 * interview-scores.ts  Penilaian and the notes of the committee
 *
 * Panitia only (an Asisten session); each action checks its own right. An examiner reads and writes only the CaAs of
 * their own booth (or panel); a CaAs never sees who examines them. The levels of the other examiners stay hidden
 * until every sheet is sent, unless the template says otherwise.
 */
import { handleAudio, handleAudioList, handleAudioUp } from "./interview-audio.js";
import { handleCase, handleCaseClear } from "./interview-cases.js";
import { handleCrew, handleCrewSet, handleMine, handlePair, handleStandIn } from "./interview-crew.js";
import { handleCatatan, handleCatatanSave, handleNilai } from "./interview-scores.js";
import { handleSheetReopen, handleSheetReset, handleSheetSend } from "./interview-send.js";
import { handleSheet, handleSheetSave, handleTes } from "./interview-sheet.js";
import type { Handler } from "../shared/actions.js";

export const S4_GET: Record<string, Handler> = {
    "iv-crew": handleCrew,
    "iv-mine": handleMine,
    "iv-sheet": handleSheet,
    "iv-nilai": handleNilai,
    "iv-catatan": handleCatatan,
    "iv-tes": handleTes,
    "iv-audio-list": handleAudioList,
    "iv-audio": handleAudio,
};

export const S4_POST: Record<string, Handler> = {
    "iv-crew-set": handleCrewSet,
    "iv-pair": handlePair,
    "iv-audio-up": handleAudioUp,
    "iv-standin": handleStandIn,
    "iv-sheet-save": handleSheetSave,
    "iv-sheet-send": handleSheetSend,
    "iv-sheet-reopen": handleSheetReopen,
    "iv-sheet-reset": handleSheetReset,
    "iv-case": handleCase,
    "iv-case-clear": handleCaseClear,
    "iv-catatan-save": handleCatatanSave,
};
