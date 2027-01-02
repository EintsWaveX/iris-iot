/**
 * How a `[aksi].ts` route answers: one table of actions, each with what answers GET and POST and who may ask.
 *
 *   const ACTIONS: Actions = {
 *       brief: { GET: anyone(handleBriefGet), POST: assistant(handleBriefPost) },
 *       tot: { GET: assistant(handleTotGet), POST: assistant(handleTotPost, "jadwal") },
 *   };
 */
import type { SessionPayload } from "../../../src/lib/auth.js";
import type { HakKey } from "../../../src/lib/rights.js";
import { requireMethod, tolak, type ApiRequest, type ApiResponse } from "./http.js";
import { cekHak } from "./rights.js";
import { requireAnyRole, requireRole } from "./session.js";

export type Answer = (req: ApiRequest, res: ApiResponse) => unknown;
/** A handler that needs to know who asks. */
export type Handler = (req: ApiRequest, res: ApiResponse, s: SessionPayload) => unknown;
export type Actions = Record<string, { GET?: Answer; POST?: Answer }>;

export const anyone = (handle: Answer): Answer => handle;

/** An Asisten, with a right when the action asks for one. */
export const assistant =
    (handle: Handler, right?: HakKey): Answer =>
    async (req, res) => {
        const s = requireRole(req, res, "asisten");
        if (!s || (right && !(await cekHak(res, s.nim, right)))) return;
        return handle(req, res, s);
    };

export const student =
    (handle: Handler): Answer =>
    (req, res) => {
        const s = requireRole(req, res, "praktikan");
        return s ? handle(req, res, s) : undefined;
    };

/** Anybody signed in, Asisten or Praktikan. */
export const signedIn =
    (handle: Handler): Answer =>
    (req, res) => {
        const s = requireAnyRole(req, res, ["asisten", "praktikan"]);
        return s ? handle(req, res, s) : undefined;
    };

/** Runs the request's action. An unknown one is refused with `unknown`, after the sign-in check. */
export async function answer(actions: Actions, req: ApiRequest, res: ApiResponse, unknown: string): Promise<unknown> {
    const name = String(req.query.aksi);
    const action = Object.hasOwn(actions, name) ? actions[name] : undefined;
    const handle = req.method === "GET" || req.method === "POST" ? action?.[req.method] : undefined;
    if (handle) return handle(req, res);
    if (!requireRole(req, res, "asisten")) return;
    if (!action) return tolak(res, unknown, 404);
    return void requireMethod(req, res, action.GET ? "GET" : "POST");
}
