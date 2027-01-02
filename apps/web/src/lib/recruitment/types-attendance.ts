/**
 * The attendance QR and who attended.
 */
// ===== Imports =====

import type { EventLite } from "./types-edition.js";

// ===== Types =====

/** GET qr-events (attendance): the events a QR can be shown for right now. */
export interface QrEventsResponse {
    ok: true;
    events: (EventLite & {
        here: number;
        expected: number;
        /** Running now; false is an event within the Asisten's lead days, shown to prepare its QR */
        live: boolean;
        /** Which QR the event shows: IRIS's own, or one made from a pasted link (recruitment/outside-qr.ts) */
        qr: { mode: "iris" | "luar"; link: string; sheet: string };
        /** Attendance counts right now (a gathering: only in its closing 30 minutes, or once Panitia open it) */
        open: boolean;
        /** When a gathering's closing window opens (HH:MM WIB); null for events that take it all along */
        opensAt: string | null;
        /** Panitia opened the attendance early by hand */
        manual: boolean;
        /** Test mode is on: the wall behaves as if the event were running and open, and scans are marked as tests */
        test: boolean;
        /** How many test scans are saved for this event (what Reset Data Uji would remove) */
        testCount: number;
    })[];
    now: string;
}

/** POST qr-test-reset { event } (attendance): removes the test scans of one event. */
export interface QrTestResetResponse {
    ok: true;
    removed: number;
}

/** GET qr-recent?event= (attendance): the last scans read from the event's responses sheet */
export interface QrRecentResponse {
    ok: true;
    scans: { nama: string; jam: string }[];
    now: string;
}

/** GET qr-token?event= (attendance) */
export interface QrTokenResponse {
    ok: true;
    token: string;
    /** 6 characters for a phone that cannot scan */
    code: string;
    period: number;
    /** ISO instant this token stops being the wall's */
    until: string;
    /** the server's clock when it answered: the wall times its swap from it, not from its own */
    now: string;
    event: EventLite;
    here: number;
    expected: number;
}

export interface AttendResponse {
    ok: true;
    /** Already marked present before this scan */
    sudah: boolean;
    event: EventLite;
}

/** GET attendance?event= (attendance): the Kehadiran drawer. */
export interface AttendanceRow {
    id: number;
    nim: string;
    nama: string;
    present: boolean;
    via: "qr" | "manual" | "uji" | null;
    reason: string | null;
    by: string | null;
    at: string | null;
}

export interface AttendanceResponse {
    ok: true;
    event: EventLite;
    rows: AttendanceRow[];
    live: boolean;
    /** When a gathering's code starts to count (HH:MM, WIB); null for an event that takes it at the door */
    opensAt: string | null;
}

/** POST attend-manual */
export interface AttendManualRequest {
    id: number;
    event: number;
    reason?: string;
    /** Take a manual mark back (QR marks cannot be taken back) */
    undo?: boolean;
    /** Take back a scan too: only a seat that may roll back */
    force?: boolean;
}

// ===== Constants =====

/** "uji" is a scan made while the QR wall's test mode was on (before the real window); it is purged, never counted. */
export const ATTENDANCE_VIA = ["qr", "manual", "uji"] as const;
