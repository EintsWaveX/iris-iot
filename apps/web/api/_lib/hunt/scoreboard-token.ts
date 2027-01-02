/**
 * GET /api/session/tokenpapan: the Asisten token for the scoreboard's Mission Control,
 * so nobody has to dig it out of the PC's module log. The route only lets a signed-in Asisten in
 * (requireRole in api/session/[aksi].ts); handlePerburuan, which Praktikan read, never carries it.
 *
 * The token is handed out only while a Module 4 session is running, and never cached by anyone.
 */
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { sesiModul4 } from "../../../src/lib/session/sessions.js";
import { tokenAsisten } from "./hunt.js";

export async function handleTokenPapanGet(_req: ApiRequest, res: ApiResponse): Promise<void> {
    res.setHeader("Cache-Control", "no-store");
    // The Module 4 session, whichever other sessions run too (src/lib/session/parallel.ts).
    const running = await sesiModul4();
    if (!running) {
        res.status(200).json({ ok: true, token: null, sesiModul4: false });
        return;
    }
    res.status(200).json({ ok: true, token: await tokenAsisten(), sesiModul4: true });
}
