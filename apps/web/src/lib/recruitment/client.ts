/**
 * The recruitment pages' way to /api/recruitment/:aksi (prompt 03). Unlike
 * getJson and postJson, which throw on any non-2xx, a refusal here comes back
 * as a value ({ ok:false, kode, status }) because the pages act on the kode:
 * a closed gate, a 409 that asks to confirm, a field error. A dead network
 * is { kode: "offline", status: 0 }.
 *
 * The hooks refetch at once on the three siaran topics (recedition,
 * reccalendar, reccandidates) and never poll on a timer of their own.
 */
import { useEffect, useRef } from "react";
import { usePoll, usePollBersama } from "../hooks";
import type { Topik } from "../siaran";
import { SESI_HABIS, signInHref } from "../signin";
import { setBebasHook } from "./bebas";
import { modeDariCookie } from "./latihan";
import type { SettingKey, SettingMap } from "./settings";
import { qrDengan, qrUntuk, type QrSetting } from "./qr-luar";
import type {
    AccountResponse,
    HakConfigResponse,
    SettingsResponse,
    AttendanceResponse,
    BannerResponse,
    CalendarResponse,
    CandidateSlotsResponse,
    CandidateDetailResponse,
    CandidatesResponse,
    CommitteeResponse,
    CutBoardResponse,
    CutDetailResponse,
    CutStage,
    EditionResponse,
    MeResponse,
    PlotBoardResponse,
    QrEventsResponse,
    QrRecentResponse,
    RecError,
    StageKey,
} from "./types";

// Free mode on the page: the practice cookie is on. Every recruitment page loads this file, so the
// shared rule functions answer the same way here as on the server. The cookie is read on each call.
if (typeof document !== "undefined") setBebasHook(() => modeDariCookie(document.cookie) !== null);

export interface RecFail {
    ok: false;
    kode: RecError | "offline";
    status: number;
    /** The server's field name on a data_salah, and any other extras */
    [extra: string]: unknown;
}

export type RecResult<T> = T | RecFail;

/** A refusal that trying again does not change. Signed out (401) is not one: the page asks to sign in, then it goes on. */
export const isFinal = ({ status }: RecFail): boolean =>
    status >= 400 && status < 500 && ![401, 408, 429].includes(status);

export const isFail = <T extends { ok: true }>(r: RecResult<T>): r is RecFail => r.ok === false;

const TIMEOUT_MS = 15_000;

async function call<T>(aksi: string, init: RequestInit, query = ""): Promise<RecResult<T>> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
        const r = await fetch(`/api/recruitment/${aksi}${query}`, { ...init, signal: ctl.signal });
        const body = (await r.json().catch(() => ({}))) as Record<string, unknown>;
        if (r.ok && body.ok !== false) return body as T;
        if (r.status === 401 && body.kode === "belum_masuk" && typeof window !== "undefined")
            window.dispatchEvent(new Event(SESI_HABIS));
        return { ...body, ok: false, kode: (body.kode as RecError) ?? "data_salah", status: r.status };
    } catch {
        return { ok: false, kode: "offline", status: 0 };
    } finally {
        clearTimeout(timer);
    }
}

export function recGet<T>(aksi: string, query: Record<string, string> = {}) {
    const q = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== ""));
    return call<T>(aksi, { headers: { Accept: "application/json" } }, q.size ? `?${q}` : "");
}

export function recPost<T>(aksi: string, body: unknown = {}) {
    return call<T>(aksi, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
}

/**
 * Refusals a page expects (signed out, not Panitia, no edition) read as "no data"; a lost network throws so the poller retries. With
 * `tahan` a session that ended throws too: what is on the screen, and typed in it, stays until they signed in again.
 */
export async function leaf<T extends { ok: true }>(p: Promise<RecResult<T>>, tahan = false): Promise<T | null> {
    const r = await p;
    if (!isFail(r)) return r;
    if (r.kode === "offline" || r.status >= 500 || (tahan && r.status === 401))
        throw new Error(String(r.status || 408));
    return null;
}

const TOPIK_EDISI: Topik[] = ["recedition"];
/** The edition also carries the open Plotting requests (navbar badge) and which stages are locked (the panel's rail) */
const TOPIK_EDITION_PLOT: Topik[] = ["recedition", "recplotting", "reccutting"];
const TOPIK_KAL: Topik[] = ["recedition", "reccalendar"];

/**
 * The oprec account signed in on this browser (2026-10-24), apart from the
 * practicum's useMe(): one shared fetch for every island on the page.
 * `data.account` is null when nobody is signed in to oprec.
 */
export function useRecAkun(enabled = true) {
    return usePollBersama("rec-akun", () => leaf(recGet<AccountResponse>("account")), 600_000, enabled, TOPIK_EDISI);
}

/** The CaAs's page opened another tab: the header marks Jadwalku. */
export const TAB_GANTI = "iris:rec-tab";

/** To the sign-in page with "Saya CaAs" on, and back here (or to `next`) after. */
export function bukaAkun(next?: string) {
    const to = signInHref(next);
    location.assign(`${to}${to.includes("?") ? "&" : "?"}caas=1`);
}

export function useRecBanner(enabled = true) {
    return usePoll(
        () => leaf(recGet<BannerResponse>("banner")),
        300_000,
        enabled,
        ["recedition", "reccalendar", "reccandidates", "reccutting", "recplotting"],
        5_000,
    );
}

export function useRecEdition(enabled = true) {
    return usePoll(() => leaf(recGet<EditionResponse>("edition")), 300_000, enabled, TOPIK_EDITION_PLOT);
}

/** The editable settings (Panitia only); refresh() after saving one. */
export function useRecSettings(enabled = true) {
    return usePoll(() => leaf(recGet<SettingsResponse>("settings"), true), 300_000, enabled, TOPIK_EDISI);
}

/** Hak Akses (Panitia only): who holds which right; refresh() after saving. */
export function useRecHak(enabled = true) {
    return usePoll(() => leaf(recGet<HakConfigResponse>("rights-config")), 300_000, enabled, TOPIK_EDISI);
}

export function useRecCalendar(enabled = true) {
    return usePoll(() => leaf(recGet<CalendarResponse>("calendar")), 300_000, enabled, TOPIK_KAL);
}

export function useRecMe(enabled = true) {
    return usePoll(
        () => leaf(recGet<MeResponse>("me")),
        300_000,
        enabled,
        ["recedition", "reccalendar", "reccandidates", "reccutting", "recplotting", "recpn"],
        2_000,
    );
}

export function useRecCandidates(enabled: boolean) {
    return usePoll(
        () => leaf(recGet<CandidatesResponse>("candidates"), true),
        300_000,
        enabled,
        ["reccandidates"],
        2_000,
    );
}

/** One CaAs in full, for the drawer; null when they are gone. `id` null asks nothing: a seat without the candidates right. */
export function useRecCandidate(id: number | null) {
    return usePoll(
        () => leaf(recGet<CandidateDetailResponse>("candidate", { id: String(id) }), true),
        300_000,
        id !== null,
        ["reccandidates"],
        1_000,
        id ?? undefined,
    );
}

export function useRecCommittee(enabled: boolean) {
    return usePoll(() => leaf(recGet<CommitteeResponse>("committee")), 300_000, enabled, TOPIK_EDISI);
}

/* ------------------------------------------------------------------- S2 */

/** The candidate's own Pilih Jadwal: seat counts per stage, live on recplotting. */
export function useRecSlots(enabled: boolean) {
    return usePoll(
        () => leaf(recGet<CandidateSlotsResponse>("slots")),
        300_000,
        enabled,
        ["recplotting", "reccalendar", "reccandidates", "recedition"],
        1_000,
    );
}

/** The Panitia's plotting board for one stage. */
export function useRecBoard(stage: StageKey, enabled: boolean) {
    return usePoll(
        () => leaf(recGet<PlotBoardResponse>("slots", { stage }), true),
        300_000,
        enabled,
        ["recplotting", "reccandidates", "reccalendar", "recedition"],
        1_000,
        stage,
    );
}

/** The Cutting board of one stage. */
export function useRecCut(stage: CutStage, enabled: boolean) {
    return usePoll(
        () => leaf(recGet<CutBoardResponse>("results", { stage }), true),
        300_000,
        enabled,
        ["reccutting", "reccandidates", "reccalendar"],
        1_000,
        stage,
    );
}

/**
 * One candidate's whole picture for the Cutting drawer (null id = closed, nothing is fetched). It refetches when the
 * proposal, a Catatan, attendance or the Berkas review changes, so the drawer never shows a stale reason.
 */
export function useRecCutDetail(stage: CutStage, id: number | null) {
    return usePoll(
        () => leaf(recGet<CutDetailResponse>("cutting-detail", { stage, id: String(id) }), true),
        300_000,
        id !== null,
        ["reccutting", "reccandidates"],
        500,
        `${stage}:${id}`,
    );
}

/**
 * Changes a setting as it is on the server now, so what a colleague saved meanwhile in its other parts stays. Who saved
 * between this read and this write makes it start again from theirs.
 */
export async function ubahSetelan<K extends SettingKey>(key: K, f: (kini: SettingMap[K] | undefined) => SettingMap[K]) {
    for (let sisa = 3; ; sisa--) {
        const s = await recGet<SettingsResponse>("settings");
        if (isFail(s)) return s;
        const kini = s.settings.find((x) => x.key === key);
        const value = f(kini?.value as SettingMap[K] | undefined);
        const r = await recPost<{ ok: true }>("setting-save", { key, value, at: kini?.at ?? null });
        if (!isFail(r) || r.kode !== "setelan_berubah" || !sisa) return r;
    }
}

/** Changes one event's QR entry; the other events' entries stay as they are. */
export const ubahQr = (eventId: number, f: (q: QrSetting) => QrSetting) =>
    ubahSetelan("qr", (map) => qrDengan(map, eventId, f(qrUntuk(map, eventId))));

/** What the projector may show right now, with the counts. */
export function useRecQrEvents(enabled: boolean) {
    return usePoll(
        () => leaf(recGet<QrEventsResponse>("qr-events")),
        300_000,
        enabled,
        // recedition: a colleague saved Atur QR on another laptop
        ["reccandidates", "reccalendar", "recedition"],
        1_000,
    );
}

/** The last four scans of an event that shows a Google Form QR, read from its responses sheet (not ours, so it polls).
 *  `sheet` is part of the key: names read from another spreadsheet never stay under a new link. */
export function useRecQrRecent(eventId: number | null, sheet: string, enabled: boolean) {
    const aktif = enabled && eventId !== null;
    const p = usePoll(
        () => leaf(recGet<QrRecentResponse>("qr-recent", { event: String(eventId) })),
        20_000,
        aktif,
        ["recqr"],
        500,
        `${eventId} ${sheet}`,
    );
    // The server announces a new scan (recqr). This slower ask backs that up, and keeps the server reading the sheet.
    const segarkan = useRef(p.refresh);
    segarkan.current = p.refresh;
    useEffect(() => {
        if (!aktif) return;
        const id = setInterval(() => {
            if (!document.hidden) segarkan.current();
        }, 20_000);
        return () => clearInterval(id);
    }, [aktif]);
    return p;
}

/** The Kehadiran drawer's list for one event. */
export function useRecAttendance(eventId: number | null, enabled: boolean) {
    return usePoll(
        () => leaf(recGet<AttendanceResponse>("attendance", { event: String(eventId) })),
        300_000,
        enabled && eventId !== null,
        ["reccandidates"],
        1_000,
        eventId,
    );
}
