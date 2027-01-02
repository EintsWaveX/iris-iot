/**
 * /api/modul/:aksi: the module page's code. The table below says what answers each action and who may ask; each answer is
 * described where it lives. Blanks and answers come from the module's published version (_lib/module/active-code.ts).
 *
 * The single most important rule here: a correct answer string never appears in any response body, bundled script, or error
 * message that a Praktikan can reach. `kunci` and the code editor's actions are the exceptions, and they ask for an Asisten
 * (and the `kode` right) first. cekCelah() only ever returns a boolean plus a "why" line that exists independently of the
 * answer itself.
 */
import type { SessionPayload } from "../../src/lib/auth.js";
import { dalamKonteksSesi, konteksSesi } from "../../src/lib/session/context.js";
import { currentSesi } from "../../src/lib/session/sessions.js";
import { handleBlank, handleMatriks } from "../_lib/module/blank-reads.js";
import {
    handleKodeBuang,
    handleKodeEdit,
    handleKodePulihkan,
    handleKodeSimpan,
    handleKodeTerbit,
} from "../_lib/module/code-editor.js";
import { handleCek, handleDraft, handleUnduh } from "../_lib/module/group-code.js";
import { handleKode, handleKunci } from "../_lib/module/published-code.js";
import { nomorWakil, wakilKelompok } from "../_lib/session/view-as-group.js";
import { answer, anyone, assistant, type Actions, type Answer } from "../_lib/shared/actions.js";
import { denganSiaran } from "../_lib/shared/broadcast.js";
import { jsonBody, noStore, tolak, type ApiRequest, type ApiResponse } from "../_lib/shared/http.js";
import { requireCurrentPraktikanSesi, requirePraktikanBaca, tolakPraktikanTot } from "../_lib/shared/session.js";

/** `asGroup` is set when an Asisten acts for the group (Lihat Sebagai Praktikan). */
type GroupHandler = (req: ApiRequest, res: ApiResponse, s: SessionPayload, asGroup?: boolean) => unknown;

const ACTIONS: Actions = {
    kode: { GET: anyone(handleKode) },
    draft: { GET: group(handleDraft, "read") },
    unduh: { GET: group(handleUnduh, "read") },
    cek: { POST: group(handleCek, "write") },

    kunci: { GET: assistant(handleKunci) },
    blank: { GET: assistant(handleBlank) },
    matriks: { GET: assistant(handleMatriks) },

    // The ASO code editor: each asks for the kode right itself
    "kode-edit": { GET: assistant(handleKodeEdit) },
    "kode-simpan": { POST: assistant(handleKodeSimpan) },
    "kode-terbit": { POST: assistant(handleKodeTerbit) },
    "kode-buang": { POST: assistant(handleKodeBuang) },
    "kode-pulihkan": { POST: assistant(handleKodePulihkan) },
};

/**
 * A Praktikan for their own group, or an Asisten for group N of the running module (`kelompok=N`): reading is open to
 * every Asisten, writing only to N's own. A Praktikan reads from their history; writing needs the running session.
 */
function group(handle: GroupHandler, access: "read" | "write"): Answer {
    return async (req, res) => {
        const module = Number(access === "write" ? jsonBody(req).modul : req.query.modul);
        const number = nomorWakil(req, jsonBody(req));
        if (number === null) {
            const s =
                access === "read"
                    ? await requirePraktikanBaca(req, res, module)
                    : await requireCurrentPraktikanSesi(req, res);
            return s ? handle(req, res, s) : undefined;
        }
        const as = await wakilKelompok(req, res, number, access === "write");
        if (!as) return;
        // The group's own session (several may run, src/lib/session/parallel.ts), not the one this Asisten has open in the Konsol.
        const context = konteksSesi();
        return dalamKonteksSesi({ siapa: context?.siapa ?? (() => as), diminta: as.sesiId ?? null }, async () => {
            const running = await currentSesi();
            if (running?.modul !== module) return tolak(res, "modul_bukan_sesi", 200);
            return handle(req, res, as, true);
        });
    };
}

async function handler(req: ApiRequest, res: ApiResponse) {
    noStore(res);
    if (await tolakPraktikanTot(req, res)) return;
    await answer(ACTIONS, req, res, "tidak_ditemukan");
}

// A successful write tells every open page what changed (_lib/shared/broadcast.ts).
export default denganSiaran("modul", handler);
