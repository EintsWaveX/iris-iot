import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";

/**
 * Press and hold to confirm: `start` arms a timer of `ms`, `stop` cancels it, and `onDone` runs only when the hold lasted.
 * Pointer and Space or Enter both hold, so a click or a stray Enter (a dialog's main-button key) never fires it.
 * Shared by the v1 and v2 hold buttons.
 */
function useHold(ms: number, onDone: () => void, disabled = false) {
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

/** An act confirmed by holding (pointer, Space or Enter) for `ms`; the fill sweeps while held (.btn--hold). Red, for what is hard to take back; `utama` for a step that is only meant to be deliberate, `biasa` for one that is easily undone. */
export default function HoldButton({
    label,
    onHeld,
    ms = 1200,
    disabled,
    utama,
    biasa,
}: {
    label: string;
    onHeld(): void;
    ms?: number;
    disabled?: boolean;
    utama?: boolean;
    biasa?: boolean;
}) {
    const { holding, handlers } = useHold(ms, onHeld, disabled);
    const nada = utama ? " btn--hold-utama" : biasa ? " btn--hold-biasa" : "";
    return (
        <button
            type="button"
            className={`btn btn--hold${nada}${holding ? " holding" : ""}`}
            disabled={disabled}
            {...handlers}
        >
            <i aria-hidden="true" style={ms === 1200 ? undefined : { transitionDuration: `${ms}ms` }} />
            <span>{label}</span>
        </button>
    );
}
