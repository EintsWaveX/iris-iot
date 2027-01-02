/**
 * Sends what a saver still holds at every moment it could be lost: the page hidden or closed, the seat's last instant,
 * the server's grace after it, and the end of a hold. What an earlier page left in storage comes back through `onBack`.
 */
import { useEffect, useRef } from "react";
import { jamServer, pada } from "../../../lib/clock";
import type { AnswerSaver } from "../../../lib/recruitment/exam/seat-answers";

export function useKirimSisa<V>(
    saver: AnswerSaver<V>,
    o: { left: number; paused: boolean; timeUp: boolean; held: boolean; belum: number },
    onBack: (back: Record<number, V>) => void,
) {
    const { left, paused, timeUp, held, belum } = o;
    const kembali = useRef(onBack);
    kembali.current = onBack;
    useEffect(() => {
        const back = saver.resume();
        if (Object.keys(back).length) kembali.current(back);
        const flush = () => {
            if (document.visibilityState === "hidden") void saver.flush();
        };
        document.addEventListener("visibilitychange", flush);
        window.addEventListener("pagehide", flush);
        return () => {
            document.removeEventListener("visibilitychange", flush);
            window.removeEventListener("pagehide", flush);
            saver.dispose();
        };
    }, [saver]);
    // The seat's own end: the last save leaves at that instant, without waiting for a message.
    useEffect(() => {
        if (paused || timeUp) return;
        return pada(jamServer() + left, () => void saver.flush());
    }, [paused, timeUp, left, saver]);
    // After that instant the server still takes answers for its grace: try every second, not every 15.
    useEffect(() => {
        if (!timeUp || !belum) return;
        const id = setInterval(() => void saver.flush(), 1000);
        return () => clearInterval(id);
    }, [timeUp, belum, saver]);
    // Let go: what was typed as the hold came down goes out now
    useEffect(() => {
        if (!held) void saver.flush();
    }, [held, saver]);
}
