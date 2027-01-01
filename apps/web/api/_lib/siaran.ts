/**
 * Live updates, the API side: after a write succeeds, tell every open page
 * which kinds of data changed, through the relay's /siaran room (apps/relay).
 * Pages that show that data fetch it again (src/lib/siaran.ts), so a change
 * on one device shows on the others without a refresh.
 *
 * A message carries topic names only, never data: a page that hears one
 * asks the API again with its own sign-in. The topics, and which write sends
 * which, live in src/lib/siaran-topik.ts, shared with the pages.
 *
 * The answer also names its topics in an `x-siaran` header, so the tab that
 * made the write refreshes its other panels at once, relay or not
 * (2026-10-07).
 *
 * PC heartbeats (api/agent) send only when something a page shows changed.
 */
import { batalkanSemuaCache } from "../../src/lib/cache-tunggal.js";
import { waitUntil } from "./tunggu.js";
import type { ApiHandler, ApiRequest, ApiResponse } from "./http.js";
import { ambilAntre, kirimRelay } from "./aliran.js";
import { denganGalat } from "./galat.js";
import { topikUntuk, type Topik } from "../../src/lib/siaran-topik.js";

/** Sends the topics to the relay; quietly does nothing when the relay is
 *  not set up or doesn't answer within 1.5 s (pages also refetch when they
 *  come back into view, so a lost message only delays an update). */
export async function siarkan(topik: readonly Topik[]): Promise<void> {
    // Whatever changed, what the server remembers about it is out of date.
    batalkanSemuaCache();
    if (topik.length) await kirimRelay(topik);
}

/**
 * Wraps a route: once a non-GET request has answered with a success (a 2xx
 * whose JSON isn't `ok: false`), the route's topics go out. The answer has
 * already been sent by then, so the caller never waits on the relay.
 *
 * The send is kept alive with waitUntil (2026-11-06): awaited after the
 * response alone, the instance could freeze before the relay call finished
 * and about one broadcast in three never went out (a room opened or ended
 * showed on a candidate's page only after a refresh). api/agent had the
 * same bug on 2026-10-13 and the same fix.
 */
export function denganSiaran(rute: string, handler: ApiHandler): ApiHandler {
    // Errors it logs or throws are reported too (_lib/galat.ts).
    return denganGalat(rute, async (req: ApiRequest, res: ApiResponse) => {
        if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS") {
            return handler(req, res);
        }
        const aksi = req.query?.aksi;
        const topik = topikUntuk(rute, aksi) ?? [];
        // An answer that isn't JSON counts by its status alone.
        let berhasil: boolean | null = null;
        const json = res.json.bind(res);
        res.json = (body: unknown) => {
            // Before the answer leaves, so the refetch it triggers cannot meet a copy from before the write.
            batalkanSemuaCache();
            const gagal = !!body && typeof body === "object" && (body as { ok?: unknown }).ok === false;
            berhasil = !gagal && res.statusCode < 300;
            if (berhasil && topik.length && !res.headersSent) res.setHeader("x-siaran", topik.join(","));
            json(body);
        };
        await handler(req, res);
        batalkanSemuaCache();
        // Room messages the write queued (Phase 12) go in the same request.
        const antre = ambilAntre(res);
        if (!(berhasil ?? res.statusCode < 300)) return;
        if (topikUntuk(rute, aksi) === null) {
            // A write missing from siaran-topik.ts: reported, so it gets listed.
            console.error(`[siaran] ${rute}:${String(aksi ?? "")} has no topics`);
            waitUntil(kirimRelay([], antre));
            return;
        }
        waitUntil(kirimRelay(topik, antre));
    });
}
