/**
 * Phase 8: the app's own form controls, replacing every native browser
 * widget that renders in the operating system's style (the user asked for
 * all of them, the date picker first):
 *
 * - Checkbox: a real role="checkbox" button, big enough to hit (48px row)
 * - Switch:   role="switch", for settings that apply immediately
 * - DateField / DatePicker: a calendar in the app's own popover
 *   (react-day-picker), the date written out in full in the page language;
 *   TimeField: hours and minutes as two boxes, plus an Hour and Minute picker (Phase 9)
 * - FileDrop: a drop zone with a big "choose file" button. The file dialog
 *   itself belongs to the operating system and cannot be restyled, but the
 *   control around it is ours, with type and size checks before upload
 * - ScoreInput: the 56px score field (text + inputmode numeric, never a
 *   number spinner), with saving / saved / error / read-only states
 *
 * Dropdown.tsx remains the select replacement; Dialog.tsx and Confirm.tsx
 * replace alert/confirm/prompt.
 */
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import {
    CaretLeftIcon,
    CaretRightIcon,
    CircleNotchIcon,
    UploadSimpleIcon,
    WarningCircleIcon,
} from "@phosphor-icons/react";
import * as RadixPopover from "@radix-ui/react-popover";
import "./Controls.css";
import type { Lang } from "../../lib/kelas";
import { dict } from "../../lib/app";

/* --------------------------------------------------------------- Switch */

export function Switch({
    on,
    onChange,
    label,
    showLabel = false,
    disabled,
    busy,
    badge,
}: {
    on: boolean;
    onChange: (v: boolean) => void;
    label: string;
    showLabel?: boolean;
    disabled?: boolean;
    busy?: boolean;
    /** Shown after the visible label. */
    badge?: ReactNode;
}) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={showLabel ? undefined : label}
            aria-busy={busy || undefined}
            disabled={disabled}
            className="ctl-switch"
            onClick={() => onChange(!on)}
        >
            <span className="ctl-switch__track" aria-hidden="true">
                <span className="ctl-switch__thumb" />
            </span>
            {showLabel && (
                <span className="ctl-switch__label">
                    {label}
                    {badge}
                </span>
            )}
        </button>
    );
}

/* ------------------------------------------------------------- FileDrop */

const FD_TEXT = dict({
    id: {
        drop: "Seret berkas ke sini",
        or: "atau",
        choose: "Pilih Berkas",
        busy: "Mengunggah…",
        max: (mb: number) => `Maksimal ${mb} MB`,
        type: "Jenis berkas ini tidak diterima.",
        size: (mb: number) => `Berkas terlalu besar. Maksimal ${mb} MB.`,
    },
    en: {
        drop: "Drag a file here",
        or: "or",
        choose: "Choose a File",
        busy: "Uploading…",
        max: (mb: number) => `Up to ${mb} MB`,
        type: "This file type is not accepted.",
        size: (mb: number) => `The file is too large. Up to ${mb} MB.`,
    },
});

export function FileDrop({
    accept,
    maxBytes,
    onFile,
    busy,
    lang = "id",
    kinds,
    compact,
    onTooBig,
    pick,
    onFiles,
    dropLabel,
}: {
    /** MIME types, e.g. ["application/pdf"], or extensions (".ino"). */
    accept: string[];
    maxBytes: number;
    onFile?: (f: File) => void;
    /** Takes several files at once (each checked like one); then onFile is
     *  not called. */
    onFiles?: (f: File[]) => void;
    /** The drop area's own words in place of "Drag a file here". */
    dropLabel?: string;
    /** Hands an oversized file to the caller (the 413 view) instead of the
     *  inline error. */
    onTooBig?: (f: File) => void;
    /** Bump to open the file picker (e.g. the 413 view's "Pilih Berkas Lain"). */
    pick?: number;
    busy?: boolean;
    lang?: Lang;
    /** Human label of the accepted kinds, e.g. "PDF" or "PNG, JPG". */
    kinds: string;
    compact?: boolean;
}) {
    const t = FD_TEXT[lang];
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [over, setOver] = useState(false);
    const [err, setErr] = useState<string | null>(null);
    const mb = Math.floor(maxBytes / 1024 / 1024);
    useEffect(() => {
        if (pick) inputRef.current?.click();
    }, [pick]);

    function salah(f: File): string | null {
        const cocok = (x: string) => (x.startsWith(".") ? f.name.toLowerCase().endsWith(x) : x === f.type);
        if (!accept.some(cocok)) return t.type;
        if (f.size > maxBytes) return t.size(mb);
        return null;
    }

    function take(f: File | undefined) {
        if (!f) return;
        const e = salah(f);
        if (e === t.size(mb) && onTooBig) return onTooBig(f);
        if (e) return setErr(e);
        setErr(null);
        onFile?.(f);
    }

    function takeAll(list: FileList | null | undefined) {
        const fs = [...(list ?? [])];
        if (!fs.length) return;
        const e = fs.map(salah).find((x) => x);
        if (e) return setErr(e);
        setErr(null);
        onFiles!(fs);
    }

    function onDrop(e: DragEvent) {
        e.preventDefault();
        setOver(false);
        if (busy) return;
        if (onFiles) takeAll(e.dataTransfer.files);
        else take(e.dataTransfer.files?.[0]);
    }

    return (
        <div
            className="ctl-drop"
            data-over={over ? "yes" : undefined}
            data-busy={busy ? "yes" : undefined}
            data-compact={compact ? "yes" : undefined}
            onDragOver={(e) => {
                e.preventDefault();
                if (!busy) setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={onDrop}
        >
            <input
                ref={inputRef}
                type="file"
                accept={accept.join(",")}
                multiple={!!onFiles}
                className="visually-hidden"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => {
                    if (onFiles) takeAll(e.target.files);
                    else take(e.target.files?.[0]);
                    e.target.value = "";
                }}
            />
            <span className="ctl-drop__icon" aria-hidden="true">
                {busy ? <CircleNotchIcon className="ctl-spin" size={22} /> : <UploadSimpleIcon size={22} />}
            </span>
            {!compact && <span className="ctl-drop__title">{busy ? t.busy : (dropLabel ?? t.drop)}</span>}
            <button
                type="button"
                className="btn btn--secondary"
                disabled={busy}
                onClick={() => inputRef.current?.click()}
            >
                {busy && compact ? t.busy : t.choose}
            </button>
            <span className="ctl-drop__hint">
                {kinds} · {t.max(mb)}
            </span>
            {err && (
                <span className="ctl-drop__error" role="alert">
                    <WarningCircleIcon size={16} aria-hidden="true" /> {err}
                </span>
            )}
        </div>
    );
}

/* ----------------------------------------------------------- ScoreInput */

export type SaveState = "idle" | "saving" | "saved" | "error";

/* -------------------------------------------------------------- Stepper */

/** A number picked with minus and plus (Phase 9 kit, mockup Stepper): a
 *  session's length, a group count, a start window. The ends disable their
 *  button; `fmt` writes the value ("90 menit"). The number in the middle is a
 *  field too: click it, type the number you want and press Enter (or leave the
 *  field), so nobody has to hold the arrows down to get there. Up and Down
 *  step it, Esc drops what was typed. */
export function Stepper({
    value,
    onChange,
    min,
    max,
    step = 1,
    label,
    fmt = String,
    lessLabel,
    moreLabel,
    disabled = false,
}: {
    value: number;
    onChange: (v: number) => void;
    min: number;
    max: number;
    step?: number;
    label: string;
    fmt?: (v: number) => string;
    lessLabel: string;
    moreLabel: string;
    /** Locked: the value shows but neither button nor the field moves it. */
    disabled?: boolean;
}) {
    const grain = step < 1 ? step : 1;
    const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v / grain) * grain)));
    const [draft, setDraft] = useState<string | null>(null);
    const field = useRef<HTMLInputElement | null>(null);
    const pickAll = useRef(false);
    const dropped = useRef(false);
    useEffect(() => {
        if (draft !== null && pickAll.current) {
            pickAll.current = false;
            field.current?.select();
        }
    }, [draft]);
    const commit = () => {
        if (draft === null) return;
        const n = Number.parseFloat(draft.replace(",", "."));
        setDraft(null);
        if (Number.isFinite(n)) set(n);
    };
    return (
        <div className="ctl-stepper" role="group" aria-label={label}>
            <button
                type="button"
                aria-label={lessLabel}
                disabled={disabled || value <= min}
                onClick={() => set(value - step)}
            >
                <CaretLeftIcon size={18} aria-hidden="true" />
            </button>
            <input
                ref={field}
                type="text"
                inputMode={grain < 1 ? "decimal" : "numeric"}
                autoComplete="off"
                spellCheck={false}
                aria-label={label}
                disabled={disabled}
                value={draft ?? fmt(value)}
                style={{ width: `${Math.max(5, (draft ?? fmt(value)).length + 1)}ch` }}
                onFocus={() => {
                    pickAll.current = true;
                    setDraft(String(value));
                }}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={() => {
                    if (dropped.current) dropped.current = false;
                    else commit();
                }}
                onKeyDown={(e) => {
                    if (e.key === "Enter") {
                        e.preventDefault();
                        commit();
                        field.current?.select();
                    } else if (e.key === "Escape" && draft !== null) {
                        e.stopPropagation();
                        dropped.current = true;
                        setDraft(null);
                        field.current?.blur();
                    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                        e.preventDefault();
                        const base = draft === null ? value : Number.parseFloat(draft.replace(",", "."));
                        const next = (Number.isFinite(base) ? base : value) + (e.key === "ArrowUp" ? step : -step);
                        set(next);
                        setDraft(String(Math.min(max, Math.max(min, next))));
                    }
                }}
            />
            <button
                type="button"
                aria-label={moreLabel}
                disabled={disabled || value >= max}
                onClick={() => set(value + step)}
            >
                <CaretRightIcon size={18} aria-hidden="true" />
            </button>
        </div>
    );
}
