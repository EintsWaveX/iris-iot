/**
 * The exam rooms on the page (prompt 11): the list and the console through the
 * recruitment API, and the live room, one WebSocket to the relay's
 * `rec-<id>` room (EXAM-ENGINE 6).
 *
 * The API is the truth; the socket only says something changed and carries
 * the room's state and who is connected. A page that lost the socket keeps
 * its timers from the last state and the server's clock, shows
 * "Sambungan langsung putus", reconnects with a new ticket after 1, 2, 5, 10,
 * then every 15 s, and only while it is down refetches the console every 15 s.
 * Nothing here polls on a timer while the socket is up.
 */
import { useEffect, useRef, useState } from "react";
import { usePoll, usePollBersama } from "../hooks";
import { jamServer } from "../jam";
import { LiveSocket, ticketUrl, type LiveStatus } from "../live-socket";
import { leaf, recGet } from "./client";
import type { PartKey } from "./exam-types";
import type { ConsoleView, RoomLogLine, RoomsResponse } from "./room-api";
import type { RoomPublic, PesanUjian } from "./room-relay";

/** The rooms the caller may watch. One shared fetch for the navbar and the panel. */
export function useRecRooms(enabled: boolean) {
    return usePollBersama("rec-rooms", () => leaf(recGet<RoomsResponse>("rooms"), true), 300_000, enabled, [
        "recroom",
        "recplotting",
        "reccalendar",
    ]);
}

/** One room's console. */
export function useRecRoom(id: number | null, enabled: boolean) {
    return usePoll(
        () => leaf(recGet<ConsoleView>("room", { id: String(id) }), true),
        300_000,
        enabled && id !== null,
        ["recroom"],
        400,
        id,
    );
}

export function useRecRoomLog(id: number | null, enabled: boolean) {
    return usePoll(
        () => leaf(recGet<{ ok: true; log: RoomLogLine[] }>("room-log", { id: String(id) }), true),
        300_000,
        enabled && id !== null,
        ["recroom"],
        1_000,
        id,
    );
}

/* ----------------------------------------------------------------- live */

export interface Hadir {
    kursi: number[];
    panitia: string[];
}

/** What a seat last said of its progress over the socket (display only, between two reads of the console) */
export type Kemajuan = Record<number, { part: PartKey; answered: number; total: number }>;

/** While the socket is down the console asks the API again this often (15 s until 15 Nov 2026) */
export const CADANGAN_MS = 5_000;
/**
 * While the socket looks fine, a seat's page and the console still ask now and then (10 Nov 2026).
 * A message lost on the way (a hold released, a part resumed, a warning cleared) otherwise left a
 * seat on a full-screen card until siaran.ts's 5 minute safety net, and a refresh was the only way
 * out. The site runs on the lab PC now, so the extra requests cost nothing. 20 s until 15 Nov 2026,
 * when the rooms moved into the server itself (reliable delivery, no 1.5 s give-up): a seat now
 * recovers from a lost message in 10 s. A seat page and a console are tens of tabs, not hundreds.
 */
export const CADANGAN_HIDUP_MS = 10_000;

/** The pauses, in ms, before a dropped exam socket tries again; the last one repeats */
const PAUSES = [1000, 2000, 5000, 10_000, 15_000];

/**
 * The socket of an exam room, for a seat or for the console. `ticket` is the address of its ticket, and `refused`
 * says what a refused ticket means. `onMessage` hears each message, `onBack` a reconnection.
 */
export function examSocket(options: {
    ticket: string;
    refused: (kode?: string) => "putus" | "mati";
    onStatus: (status: LiveStatus) => void;
    onMessage: (m: PesanUjian) => void;
    onBack: () => void;
}): LiveSocket {
    return new LiveSocket({
        pingMs: 25_000,
        pause: (attempt) => PAUSES[Math.min(attempt, PAUSES.length - 1)],
        // After three failed tries in a row: the old relay's address.
        address: async (attempt) => {
            const url = new URL(options.ticket, location.origin);
            if (attempt >= 3) url.searchParams.set("lama", "1");
            const t = await (await fetch(url, { cache: "no-store" })).json();
            return t.ok && t.url && t.tiket ? { url: ticketUrl(t) } : { rest: options.refused(t.kode) };
        },
        onStatus: options.onStatus,
        onOpen: (again) => again && options.onBack(),
        onFrame: (frame) => {
            for (const m of (frame as { m?: PesanUjian[] }).m ?? []) {
                try {
                    options.onMessage(m);
                } catch {
                    /* one view failing does not stop the next message */
                }
            }
        },
    });
}

/**
 * The room's socket for the Panitia. `onKabar` hears every message but progress: the page asks the API again.
 * `ruang` is the latest state the relay sent; the console's own fetch remains the source when it is null.
 */
export function useRuangLangsung(
    id: number | null,
    enabled: boolean,
    onKabar: (m: PesanUjian) => void,
    onBack: () => void,
): { status: LiveStatus; hadir: Hadir | null; ruang: RoomPublic | null; kemajuan: Kemajuan } {
    const [status, setStatus] = useState<LiveStatus>("putus");
    const [hadir, setHadir] = useState<Hadir | null>(null);
    const [kemajuan, setKemajuan] = useState<Kemajuan>({});
    const [ruang, setRuang] = useState<RoomPublic | null>(null);
    const handlers = useRef({ onKabar, onBack });
    handlers.current = { onKabar, onBack };

    useEffect(() => {
        if (!enabled || id === null) return;
        const socket = examSocket({
            ticket: `/api/recruitment/room-ticket?id=${id}`,
            refused: () => "mati",
            onStatus: setStatus,
            onBack: () => handlers.current.onBack(),
            onMessage: (m) => {
                // Progress moves a tile between two reads of the console; it never asks the API again.
                if (m.j === "kemajuan" && typeof m.s === "number") {
                    const seat = m.s;
                    return setKemajuan((k) => ({ ...k, [seat]: m.d as Kemajuan[number] }));
                }
                if (m.j === "ruang") setRuang(m.d as RoomPublic);
                else if (m.j === "hadir") setHadir(m.d as Hadir);
                handlers.current.onKabar(m);
            },
        });
        socket.start();
        return () => socket.stop();
    }, [id, enabled]);

    return { status, hadir, ruang, kemajuan };
}

/** Runs `fn` every `ms` (CADANGAN_MS by default) while `aktif` and the page is in view. */
export function useCadanganRuang(fn: () => void, aktif: boolean, ms: number = CADANGAN_MS) {
    const ref = useRef(fn);
    ref.current = fn;
    useEffect(() => {
        if (!aktif) return;
        const t = setInterval(() => {
            if (!document.hidden) ref.current();
        }, ms);
        return () => clearInterval(t);
    }, [aktif, ms]);
}

/** Server now, redrawn once a second (the room's clocks), from jamServer() and nothing on the laptop. */
export function useJamRuang(aktif = true): number {
    const [now, setNow] = useState(() => jamServer());
    useEffect(() => {
        if (!aktif) return;
        const t = setInterval(() => setNow(jamServer()), 1000);
        setNow(jamServer());
        return () => clearInterval(t);
    }, [aktif]);
    return now;
}

export type { PartKey };
