/**
 * Who is asking, per request, so currentSesi() can answer with the asker's own session when several run
 * (src/lib/sesi-paralel.ts) without every caller passing the request along. server/app.ts runs each API
 * request inside `dalamKonteksSesi`; outside one (the lab clock, scripts, tests) there is no context and
 * currentSesi() answers with the newest running session, as it always did. Server only.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import type { PenanyaSesi } from "./sesi-paralel.js";

interface KonteksSesi {
    /** The signed-in cookie, read only when a session is actually picked. */
    siapa: () => PenanyaSesi | null;
    /** The session an Asisten picked in the Konsol (header X-Sesi or query _sesi). */
    diminta: number | null;
}

const als = new AsyncLocalStorage<KonteksSesi>();

export function dalamKonteksSesi<T>(k: KonteksSesi, fn: () => T): T {
    return als.run(k, fn);
}

export function konteksSesi(): KonteksSesi | undefined {
    return als.getStore();
}
