/**
 * The candidate's page and its two connections (prompt 10, EXAM-ENGINE 6):
 * the API (GET test, the writes) and one WebSocket to the relay's `rec-<id>`
 * room for a seat. The API is the truth; the socket only says something
 * changed and carries the room's public state, so 35 seats never refetch at
 * once. A page that lost the socket keeps its timers from the last state and
 * the server's clock, shows "Sambungan langsung putus", and reconnects with a
 * new ticket after 1, 2, 5, 10, then every 15 s. Only while the socket is down
 * does the caller ask the API on a timer (useCadanganRuang in room-client).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveSocket, LiveStatus } from "../live-socket";
import type { PartKey } from "./exam-types";
import type { KursiPesan } from "./room-api";
import { examSocket } from "./room-client";
import type { PesanUjian, RoomPublic } from "./room-relay";

/** At most one progress frame in this long (EXAM-ENGINE 6.3) */
const PROGRESS_MS = 2000;

interface Progress {
    part: PartKey;
    answered: number;
    total: number;
}

export function useSeatLive(
    seatId: number | null,
    enabled: boolean,
    onKursi: (d: KursiPesan) => void,
    onBack: () => void,
    /** Live Coding's messages (a compile finished, the queue moved): only the seat's own compile and the room's queue reach it */
    onOther?: (m: PesanUjian) => void,
): { status: LiveStatus; room: RoomPublic | null; progress: (p: Progress) => void } {
    const [status, setStatus] = useState<LiveStatus>("putus");
    const [room, setRoom] = useState<RoomPublic | null>(null);
    const handlers = useRef({ onKursi, onBack, onOther });
    handlers.current = { onKursi, onBack, onOther };
    const socket = useRef<LiveSocket | null>(null);
    const last = useRef<Progress | null>(null);
    const sentAt = useRef(0);
    const sendTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (!enabled || seatId === null) return;
        const s = examSocket({
            ticket: "/api/recruitment/test-ticket",
            // No relay set: the page runs on the API alone.
            refused: (kode) => (kode === "relay_belum_diatur" ? "mati" : "putus"),
            onStatus: setStatus,
            onBack: () => handlers.current.onBack(),
            onMessage: (m) => {
                if (m.j === "ruang") setRoom(m.d as RoomPublic);
                else if (m.j === "kursi") handlers.current.onKursi(m.d as KursiPesan);
                else if (m.j === "kompilasi" || m.j === "antrean") handlers.current.onOther?.(m);
            },
        });
        socket.current = s;
        s.start();
        return () => {
            s.stop();
            socket.current = null;
            if (sendTimer.current) clearTimeout(sendTimer.current);
            sendTimer.current = null;
        };
    }, [seatId, enabled]);

    /** Display only, at most once in PROGRESS_MS: the console's real counts come from GET room */
    const progress = useCallback((p: Progress) => {
        last.current = p;
        if (sendTimer.current) return;
        const wait = Math.max(0, PROGRESS_MS - (Date.now() - sentAt.current));
        sendTimer.current = setTimeout(() => {
            sendTimer.current = null;
            if (socket.current?.send({ j: "kemajuan", d: last.current })) sentAt.current = Date.now();
        }, wait);
    }, []);

    return { status, room, progress };
}
