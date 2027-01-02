/**
 * Which modules a Praktikan may open, and which journals.
 *
 * GET  akses               public, cacheable: the open modules
 * GET  akses?meta=1        an Asisten: also who changed it last
 * POST akses { terbuka }   sets the open modules
 * GET  jurnal              which journals the viewer may open
 * GET, POST final          Selesaikan Praktikum: every module's history open to who did it
 */
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import {
    getModulTerbuka,
    getModulTerbukaMeta,
    getPraktikumFinal,
    setModulTerbuka,
    setPraktikumFinal,
    statusRiwayat,
} from "../../../src/lib/module/access.js";
import { jsonBody, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { currentSession } from "../shared/session.js";

/** Public: the module cards render before anyone has signed in. Cached at the edge for 15 s. */
export async function handleAksesGet(req: ApiRequest, res: ApiResponse) {
    // max-age=0: browsers keep a "public" answer otherwise. `?segar=1` skips
    // the edge too, for a page refetching after a live update.
    res.setHeader(
        "Cache-Control",
        req.query.segar === "1" ? "no-store" : "public, max-age=0, s-maxage=15, stale-while-revalidate=30",
    );
    const terbuka = await getModulTerbuka();
    res.status(200).json({ ok: true, terbuka });
}

/** The same list plus who changed it and when. Apart from the public answer, which is cached: an
 *  Asisten's name must never come back to a visitor from the same cache entry. */
export async function handleAksesMeta(_req: ApiRequest, res: ApiResponse) {
    const meta = await getModulTerbukaMeta();
    res.status(200).json({ ok: true, ...meta });
}

/** The only way a module opens; a closed module can't be started. */
export async function handleAksesPost(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    if (!Array.isArray(body.terbuka)) {
        res.status(400).json({ ok: false, kode: "terbuka_tidak_valid" });
        return;
    }
    const terbuka = await setModulTerbuka(body.terbuka as unknown[] as number[], session.nim);
    await writeAudit(session.nim, "modul_akses_ubah", { terbuka });
    res.status(200).json({ ok: true, terbuka });
}

/** Anyone may ask; a visitor who is not signed in gets none. Also which modules they did and whose history is open. */
export async function handleJurnal(req: ApiRequest, res: ApiResponse) {
    const who = currentSession(req);
    const status = who ? await statusRiwayat(who) : { jurnal: [], diikuti: [], riwayat: [], final: false };
    res.status(200).json({ ok: true, ...status });
}

/** POST { aktif } opens every module's history to the Praktikan who did it, Module 4 included; it can be undone. */
export async function handleFinal(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    if (req.method === "POST") {
        const aktif = jsonBody(req).aktif === true;
        await setPraktikumFinal(aktif, session.nim);
        await writeAudit(session.nim, aktif ? "praktikum_final" : "praktikum_final_batal", {});
    }
    const [final, terbuka] = await Promise.all([getPraktikumFinal(), getModulTerbuka()]);
    res.status(200).json({ ok: true, final, terbuka });
}
