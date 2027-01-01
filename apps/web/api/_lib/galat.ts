/**
 * Error reporting (2026-10-05). Before this, an error only lived in
 * Vercel's function logs, so nobody heard about it during a class. Now:
 *
 * - every console.error an API route writes (each route's catch block
 *   already logs `[api/...] unexpected error:`), and anything a route
 *   throws, is also saved as an audit row `galat_server`;
 * - the browser reports its own uncaught errors as `galat_klien`
 *   (api/auth/[aksi].ts, aksi=galat);
 * - the Asisten pages ask /api/session/waspada and raise an alert on a
 *   burst of server errors or a PC that drops out during a session
 *   (shell/LabAlert.tsx).
 *
 * The audit table holds them, so no new table or outside service. Rows are
 * capped per function instance (and the same message is saved once a
 * minute) so a failing loop can't flood it. A failed save only reaches the
 * original console.error, never this hook again.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { pgErrorCode, type ApiHandler, type ApiRequest, type ApiResponse } from "./http.js";
import { getDb } from "../../src/lib/db.js";
import { audit } from "../../src/lib/schema.js";

const MAKS_PER_MENIT = 20;
const PESAN_MAKS = 600;

const asli = console.error.bind(console);
const tertunda = new Set<Promise<unknown>>();
const baruSaja = new Map<string, number>();
let jendela = 0;
let hitung = 0;
/** Which route is answering, per request: one process now answers many at once, so a shared variable named the
 *  wrong route in a report whenever two overlapped. */
const ruteBerjalan = new AsyncLocalStorage<string>();
let terpasang = false;

/** An error's own line plus the one underneath it. drizzle wraps a driver failure as "Failed query: ..." and
 *  keeps the real reason ("timeout exceeded when trying to connect") in `cause`, so without it the report
 *  says which query failed but never why. */
export function teks(v: unknown): string {
    if (v instanceof Error) {
        const sebab = v.cause instanceof Error ? v.cause.message : typeof v.cause === "string" ? v.cause : "";
        // The cause goes first: the message can be a whole SQL statement and the report is cut at PESAN_MAKS.
        return sebab ? `${v.name}: [${sebab}] ${v.message}` : `${v.name}: ${v.message}`;
    }
    if (typeof v === "string") return v;
    try {
        return JSON.stringify(v);
    } catch {
        return String(v);
    }
}

/** Saves one error as an audit row (best effort, capped). */
export function catatGalat(aksi: "galat_server" | "galat_klien", detail: Record<string, unknown>) {
    const kini = Date.now();
    if (kini - jendela > 60_000) {
        jendela = kini;
        hitung = 0;
    }
    const kunci = `${aksi}|${String(detail.pesan ?? "").slice(0, 120)}`;
    if ((baruSaja.get(kunci) ?? 0) > kini - 60_000) return;
    if (++hitung > MAKS_PER_MENIT) return;
    baruSaja.set(kunci, kini);
    if (baruSaja.size > 200) baruSaja.clear();
    const p = (async () => {
        try {
            await getDb()
                .insert(audit)
                .values({ aktorNim: "sistem", aksi, detail: JSON.stringify(detail).slice(0, 2000) });
        } catch (err) {
            asli("[galat] could not save an error report:", err);
        }
    })();
    tertunda.add(p);
    void p.finally(() => tertunda.delete(p));
}

/** Node's own process warnings ("(node:4) [DEP0169] DeprecationWarning:
 *  ...", "ExperimentalWarning") also reach console.error, once per cold
 *  start; on production that was one row per cold start, enough to trip
 *  the burst alert during a class. They aren't errors of this site. */
export function bukanGalat(pesan: string): boolean {
    return /^\(node:\d+\) /.test(pesan);
}

/** Hooks console.error once per function instance. */
function pasangPencatat() {
    if (terpasang) return;
    terpasang = true;
    console.error = (...args: unknown[]) => {
        asli(...args);
        try {
            const pesan = args.map(teks).join(" ").slice(0, PESAN_MAKS);
            if (bukanGalat(pesan)) return;
            catatGalat("galat_server", { rute: ruteBerjalan.getStore() ?? "", pesan });
        } catch {
            /* reporting must never break the caller */
        }
    };
}

/** Waits for reports still being saved, so a frozen function doesn't drop
 *  them after its response went out. */
async function tungguGalat(): Promise<void> {
    if (tertunda.size) await Promise.allSettled([...tertunda]);
}

/** Postgres codes for a value that does not fit: numeric_value_out_of_range,
 *  invalid_text_representation, invalid_datetime_format, datetime_field_overflow. */
const MASUKAN_SALAH = new Set(["22003", "22P02", "22007", "22008"]);

/** Errors in the last `menit` minutes, for the alert. */
export const AMBANG_GALAT = { menit: 10, jumlah: 5 } as const;

/** Wraps a route: reports what it logs or throws, and answers 500 for a
 *  throw that left no answer behind. */
export function denganGalat(
    rute: string,
    handler: (req: ApiRequest, res: ApiResponse) => Promise<void> | void,
): ApiHandler {
    pasangPencatat();
    return (req: ApiRequest, res: ApiResponse) => {
        const aksi = req.query?.aksi;
        const nama = `${req.method ?? ""} ${rute}${typeof aksi === "string" && aksi ? `:${aksi}` : ""}`;
        return ruteBerjalan.run(nama, () => jalankan(rute, handler, req, res));
    };
}

async function jalankan(
    rute: string,
    handler: (req: ApiRequest, res: ApiResponse) => Promise<void> | void,
    req: ApiRequest,
    res: ApiResponse,
): Promise<void> {
    try {
        await handler(req, res);
    } catch (err) {
        // A number too big for its column, or text that is no number or date:
        // the caller's input, not a fault. Answered 400 and not reported, so
        // a stray query string cannot trip the error alert.
        if (MASUKAN_SALAH.has(pgErrorCode(err) ?? "")) {
            if (!res.headersSent) res.status(400).json({ ok: false, kode: "format_salah" });
            return;
        }
        console.error(`[api/${rute}] uncaught error:`, err);
        if (!res.headersSent) res.status(500).json({ ok: false, kode: "galat_server" });
    } finally {
        await tungguGalat();
    }
}
