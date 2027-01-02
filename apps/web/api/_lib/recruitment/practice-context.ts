/**
 * The Mode Latihan context of one request (src/lib/recruitment/practice.ts).
 * `denganLatihan` in recruitment/practice.ts sets it from the __Host-iris_latihan
 * cookie after checking the site session is an active Asisten; the readers
 * (the live edition lookup, the seat, the sessions) only ask `konteksLatihan`.
 * It holds no imports, so any module can read it without a cycle.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import type { EditionInfo } from "../../../src/lib/recruitment/types.js";
import type { LatihanMode } from "../../../src/lib/recruitment/practice.js";
import { setBebasHook } from "../../../src/lib/recruitment/free-mode.js";

export interface KonteksLatihan {
    mode: LatihanMode;
    nim: string;
    nama: string;
    /** The practice edition every recruitment read and write in this request uses */
    edisi: EditionInfo;
}

const als = new AsyncLocalStorage<KonteksLatihan>();

export const konteksLatihan = (): KonteksLatihan | undefined => als.getStore();

// Free mode on the server is exactly "this request is inside a practice context".
setBebasHook(() => als.getStore() !== undefined);

export const jalankanLatihan = <T>(k: KonteksLatihan, fn: () => T): T => als.run(k, fn);
