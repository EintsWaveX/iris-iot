/**
 * Reads and (optionally) enforces the session cookie for a route. Every
 * assistant-only route in api/session/* calls requireRole(req, res, "asisten")
 * as its first line, so "who is allowed to call this" is answered the same
 * way everywhere rather than re-implemented per route.
 */
import type { ApiRequest, ApiResponse } from "./http.js";
import { parseCookies } from "./http.js";
import { KUE_SESI, readSessionCookie, type SessionPayload } from "../../../src/lib/auth.js";
import { resolvePraktikan, sesiBerjalanSemua } from "../../../src/lib/session/sessions.js";
import { getDb } from "../../../src/lib/db.js";
import { anggota, kelompok } from "../../../src/lib/schema.js";
import { eq } from "drizzle-orm";
import { praktikanSahTot } from "../../../src/lib/session/tot-setting.js";
import { konteksLatihan } from "../recruitment/practice-context.js";

export function currentSession(req: ApiRequest): SessionPayload | null {
    // Mode Latihan, As CaAs: the Asisten's own session is hidden so the request reads as a candidate's.
    if (konteksLatihan()?.mode === "caas") return null;
    const cookies = parseCookies(req);
    return readSessionCookie(cookies[KUE_SESI]);
}

/** Returns the session if it exists and matches `role`, otherwise writes
 *  a 401/403 response itself and returns null — callers just do
 *  `const session = requireRole(req, res, "asisten"); if (!session) return;` */
export function requireRole(req: ApiRequest, res: ApiResponse, role: "asisten" | "praktikan"): SessionPayload | null {
    const session = currentSession(req);
    if (!session) {
        res.status(401).json({ ok: false, kode: "belum_masuk" });
        return null;
    }
    if (session.role !== role) {
        res.status(403).json({ ok: false, kode: "peran_salah" });
        return null;
    }
    return session;
}

/**
 * requireRole(req, res, "praktikan"), plus one more check: when a
 * session IS currently running and this cookie was issued for a DIFFERENT
 * one, the cookie is stale -- carried over (its 3-hour TTL outlives a
 * single 150-minute practicum slot) from a session that has since ended,
 * without a fresh login for the new one. Refuses with `sesi_berganti`
 * rather than silently letting the action through: a stale cookie's
 * attendance record still points at the OLD session (see
 * verifyPraktikanLogin's own recordAttempt call), so a student who never
 * re-logs in would show as absent from the new session's report despite
 * actively working in it. Scoped to api/modul's three actions only --
 * NOT api/session/now or /telemetry, which are read-only, carry no
 * per-student data, and are exactly the poll a client uses to notice a
 * new session started in the first place; gating those the same way would
 * make the rollover undetectable instead of just prompting a re-login.
 */
export async function requireCurrentPraktikanSesi(req: ApiRequest, res: ApiResponse): Promise<SessionPayload | null> {
    const session = requireRole(req, res, "praktikan");
    if (!session) return null;

    // Any running session of theirs counts (parallel sessions): another one starting is no rollover.
    const semua = await sesiBerjalanSemua();
    const running = semua.find((s) => s.id === session.sesiId) ?? semua[0] ?? null;
    if (running && session.sesiId !== running.id) {
        res.status(401).json({ ok: false, kode: "sesi_berganti" });
        return null;
    }
    // An Asisten moved this student to another group during the
    // session (api/_lib/session/attendance.ts). The cookie still names the old one,
    // so they sign in again and land in the new group.
    if (running && session.kelompokId) {
        const [r] = await getDb()
            .select({ kelompokId: anggota.kelompokId, nomor: kelompok.nomor })
            .from(anggota)
            .leftJoin(kelompok, eq(kelompok.id, anggota.kelompokId))
            .where(eq(anggota.nim, session.nim))
            .limit(1);
        if (r && r.kelompokId !== session.kelompokId) {
            // `alasan` lets the page say "moved to Kelompok N", not "a new session".
            res.status(401).json({ ok: false, kode: "sesi_berganti", alasan: "pindah", ke: r.nomor });
            return null;
        }
    }
    return session;
}

/**
 * For reading a journal (draft, download) rather than writing to it:
 * history needs no sign-in to the running session, so a
 * Praktikan who signed in only to look around, or whose own slot is another
 * day, still reads it. Only the running module asks someone on its roster
 * to sign in for it first; inside the session it is the full check above.
 */
export async function requirePraktikanBaca(
    req: ApiRequest,
    res: ApiResponse,
    modul: number,
): Promise<SessionPayload | null> {
    const session = requireRole(req, res, "praktikan");
    if (!session) return null;
    const semua = await sesiBerjalanSemua();
    if (semua.some((s) => s.id === session.sesiId)) return requireCurrentPraktikanSesi(req, res);
    if (!semua.length) return session;
    // Their own running session (several may run), not just the newest.
    const milik = await resolvePraktikan(session.nim);
    const running = milik ? semua.find((s) => s.id === milik.sesiId) : undefined;
    if (running?.modul === modul) {
        res.status(401).json({ ok: false, kode: "sesi_berganti" });
        return null;
    }
    return session;
}

/**
 * Mode TOT: while it is on only the dummy Praktikan may use the
 * site, and while it is off only real ones may. A Praktikan cookie on the
 * wrong side gets 401 `sesi_berganti` (the client already signs out and asks
 * for a new sign-in on it, which then says why). Returns true when it
 * answered. Asisten and visitors pass through untouched.
 */
export async function tolakPraktikanTot(req: ApiRequest, res: ApiResponse): Promise<boolean> {
    const session = currentSession(req);
    if (!session || session.role !== "praktikan") return false;
    if (await praktikanSahTot(session.nim, session.exp)) return false;
    res.status(401).json({ ok: false, kode: "sesi_berganti", alasan: "mode_tot" });
    return true;
}

/** Same contract as requireRole, but accepts any role in the given list --
 *  for routes both asisten and praktikan can call (e.g. the narrow session
 *  banner endpoint), where requireRole's exact match would wrongly reject
 *  one of the two legitimate callers. */
export function requireAnyRole(
    req: ApiRequest,
    res: ApiResponse,
    roles: ReadonlyArray<"asisten" | "praktikan">,
): SessionPayload | null {
    const session = currentSession(req);
    if (!session) {
        res.status(401).json({ ok: false, kode: "belum_masuk" });
        return null;
    }
    if (!roles.includes(session.role)) {
        res.status(403).json({ ok: false, kode: "peran_salah" });
        return null;
    }
    return session;
}
