/**
 * Press and hold to confirm: `start` arms a timer of `ms`, `stop` cancels it, and `onDone` runs only when the hold lasted.
 * Pointer and Space or Enter both hold, so a click or a stray Enter (a dialog's main-button key) never fires it.
 * Shared by the v1 and v2 hold buttons.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

export function useHold(ms: number, onDone: () => void, disabled = false) {
    const [holding, setHolding] = useState(false);
    const timer = useRef<number | null>(null);
    const done = useRef(onDone);
    done.current = onDone;

    const stop = () => {
        if (timer.current !== null) window.clearTimeout(timer.current);
        timer.current = null;
        setHolding(false);
    };
    const start = () => {
        if (disabled || timer.current !== null) return;
        setHolding(true);
        timer.current = window.setTimeout(() => {
            timer.current = null;
            setHolding(false);
            done.current();
        }, ms);
    };
    useEffect(() => stop, []);
    useEffect(() => {
        if (disabled) stop();
    }, [disabled]);

    const handlers = {
        onPointerDown(e: PointerEvent<HTMLButtonElement>) {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture?.(e.pointerId);
            start();
        },
        onPointerUp: stop,
        onPointerCancel: stop,
        onLostPointerCapture: stop,
        onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
            if (e.key !== " " && e.key !== "Enter") return;
            e.preventDefault();
            if (!e.repeat) start();
        },
        onKeyUp(e: KeyboardEvent<HTMLButtonElement>) {
            if (e.key === " " || e.key === "Enter") stop();
        },
        onBlur: stop,
        onContextMenu(e: { preventDefault(): void }) {
            e.preventDefault();
        },
    };
    return { holding, handlers };
}
