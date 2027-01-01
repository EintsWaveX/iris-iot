import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { LockSimpleIcon } from "@phosphor-icons/react";
import { adaTingkat } from "../../../lib/nilai-rubrik";
import { typeLevel, typeNumber, boxNote } from "../../../lib/score-entry";
import type { Lang } from "../../../lib/kelas";
import { MAX } from "./PartGuide";

/** The event a guide's level button sends to the box it explains (the guide lives outside the box). */
export const PICK = "score-pick";

/** Box to box: in the table along the column (Enter, Up, Down) or the row (Left, Right); in the panel to the next or
 *  previous box of the same panel. Read-only boxes are never stops. */
function move(el: HTMLInputElement, mode: "table" | "box", dir: "up" | "down" | "left" | "right"): boolean {
    const open = (x: Element | null | undefined) =>
        x?.querySelector<HTMLInputElement>("input.cell:not([readonly])") ?? null;
    if (mode === "box") {
        const all = [
            ...(el.closest(".drawer__body")?.querySelectorAll<HTMLInputElement>("input.cell:not([readonly])") ?? []),
        ];
        const next = all[all.indexOf(el) + (dir === "left" || dir === "up" ? -1 : 1)];
        next?.focus();
        return !!next;
    }
    const cell = el.closest("td");
    const row = cell?.parentElement;
    if (!cell || !row) return false;
    if (dir === "left" || dir === "right") {
        let next = dir === "left" ? cell.previousElementSibling : cell.nextElementSibling;
        while (next && !open(next)) next = dir === "left" ? next.previousElementSibling : next.nextElementSibling;
        open(next)?.focus();
        return !!next;
    }
    const col = Array.prototype.indexOf.call(row.children, cell);
    let target = dir === "up" ? row.previousElementSibling : row.nextElementSibling;
    // group rows have one wide cell, so children[col] is empty there and they are skipped
    while (target && !open(target.children[col]))
        target = dir === "up" ? target.previousElementSibling : target.nextElementSibling;
    open(target?.children[col])?.focus();
    return !!target;
}

/**
 * One score box (mockup table-edit.js). Level boxes (D1 to D4, L2) take a level from a digit; number boxes (TP, TA, L1)
 * take digits up to their maximum. What is typed stays a local draft until Enter, an arrow or leaving the box saves
 * it, so a value another assistant saves meanwhile never overwrites it. Escape drops the draft.
 */
export default function ScoreCell({
    lang,
    part,
    label,
    value,
    auto = false,
    readOnly,
    mode,
    placeholder = "·",
    onCommit,
    onNote,
    onFocusBox,
    onDraft,
    onLast,
    state,
    flash,
}: {
    lang: Lang;
    part: string;
    label: string;
    value: number | undefined;
    /** An L1 showing the group's automatic value. */
    auto?: boolean;
    /** Why the box cannot be typed in; set means read only. Empty: no tooltip and no lock (another's group). */
    readOnly?: { reason: string };
    mode: "table" | "box";
    placeholder?: string;
    onCommit: (raw: string) => void;
    onNote: (text: string) => void;
    onFocusBox?: (el: HTMLInputElement | null) => void;
    /** What is typed and not yet saved (null: nothing), so the guide marks a level as it is typed. */
    onDraft?: (v: string | null) => void;
    /** Panel: Enter on the last box (to the next student). */
    onLast?: () => void;
    /** The save of this box: saving, saved or error (the live score state's). */
    state?: "idle" | "saving" | "saved" | "error";
    /** Another assistant just changed it. */
    flash?: boolean;
}) {
    const ref = useRef<HTMLInputElement>(null);
    const [draft, setDraftState] = useState<string | null>(null);
    const setDraft = (v: string | null) => {
        setDraftState(v);
        onDraft?.(v);
    };
    const typed = useRef("");
    const level = adaTingkat(part);
    const max = MAX[part] ?? 100;
    const shown = draft ?? (value == null ? "" : String(value));
    const over = !level && typeNumber(shown, max).over;

    function commit() {
        if (draft === null) return;
        setDraft(null);
        onNote("");
        if (draft !== (value == null ? "" : String(value))) onCommit(draft);
    }

    // a level picked in the guide (outside this box) saves at once
    const pickRef = useRef<(n: number) => void>(() => {});
    pickRef.current = (n) => {
        setDraft(null);
        onNote("");
        if (n !== value) onCommit(String(n));
    };
    useEffect(() => {
        const el = ref.current;
        const on = (e: Event) => pickRef.current((e as CustomEvent<number>).detail);
        const ins = (e: Event) => insertRef.current(e as InputEvent);
        el?.addEventListener(PICK, on);
        el?.addEventListener("beforeinput", ins);
        return () => {
            el?.removeEventListener(PICK, on);
            el?.removeEventListener("beforeinput", ins);
        };
    }, []);

    function onKey(e: KeyboardEvent<HTMLInputElement>) {
        if (readOnly) return;
        const el = e.currentTarget;
        const k = e.key;
        if (k === "Escape" && draft !== null) {
            e.preventDefault(); // drop the draft, keep the sheet open
            setDraft(null);
            onNote("");
            return;
        }
        const edge =
            (k === "ArrowLeft" && (el.selectionStart ?? 0) === 0) ||
            (k === "ArrowRight" && (el.selectionEnd ?? 0) === el.value.length);
        const dir =
            k === "Enter"
                ? mode === "box"
                    ? "right"
                    : e.shiftKey
                      ? "up"
                      : "down"
                : k === "ArrowUp" && mode === "table"
                  ? "up"
                  : k === "ArrowDown" && mode === "table"
                    ? "down"
                    : edge
                      ? k === "ArrowLeft"
                          ? "left"
                          : "right"
                      : null;
        if (dir) {
            e.preventDefault();
            commit();
            if (!move(el, mode, dir) && k === "Enter" && mode === "box") onLast?.();
            return;
        }
        if (!level || e.ctrlKey || e.metaKey || e.altKey) return;
        if (k.length !== 1 && k !== "Backspace" && k !== "Delete") return;
        e.preventDefault();
        levelKey(k);
    }

    function levelKey(k: string) {
        const r = typeLevel(typed.current, k);
        typed.current = r.typed;
        if (r.value !== undefined) setDraft(r.value);
        onNote(r.refused ? boxNote(lang, part, "level") : "");
    }
    // A phone keyboard (Gboard on Android) sends key "Unidentified" for a digit, so a level box also reads the text it
    // inserts; on a desktop the keydown above already took the key and this never fires.
    const insertRef = useRef<(e: InputEvent) => void>(() => {});
    insertRef.current = (e) => {
        if (!level || readOnly) return;
        e.preventDefault();
        if (e.inputType.startsWith("delete")) levelKey("Backspace");
        else for (const ch of e.data ?? "") levelKey(ch);
    };

    return (
        <>
            {readOnly?.reason && <LockSimpleIcon className="lock" aria-hidden="true" />}
            <input
                ref={ref}
                className="cell"
                inputMode="numeric"
                maxLength={3}
                data-part={part}
                data-max={level ? undefined : max}
                data-levels={level ? "" : undefined}
                data-auto={auto && draft === null ? "" : undefined}
                data-state={state && state !== "idle" ? state : undefined}
                data-flash={flash || undefined}
                aria-label={label}
                aria-invalid={over || undefined}
                title={readOnly?.reason || undefined}
                placeholder={placeholder}
                readOnly={!!readOnly}
                value={shown}
                onFocus={(e) => {
                    typed.current = "";
                    e.currentTarget.select();
                    onFocusBox?.(readOnly ? null : e.currentTarget);
                }}
                onBlur={commit}
                onKeyDown={onKey}
                onChange={(e) => {
                    if (level || readOnly) return;
                    const r = typeNumber(e.target.value, max);
                    setDraft(r.value);
                    onNote(r.over ? boxNote(lang, part, "over", max) : "");
                }}
            />
        </>
    );
}
