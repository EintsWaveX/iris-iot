/**
 * A drop zone with a "choose file" button. The file dialog itself belongs to the operating system; what is around it is
 * ours, with the type and the size checked before anything is uploaded.
 */
import { useEffect, useRef, useState, type DragEvent } from "react";
import { CircleNotchIcon, UploadSimpleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import type { Lang } from "../../lib/language";
import { dict } from "../../lib/app";

const T = dict({
    id: {
        drop: "Seret berkas ke sini",
        choose: "Pilih Berkas",
        busy: "Mengunggah…",
        max: (mb: number) => `Maksimal ${mb} MB`,
        type: "Jenis berkas ini tidak diterima.",
        size: (mb: number) => `Berkas terlalu besar. Maksimal ${mb} MB.`,
    },
    en: {
        drop: "Drag a file here",
        choose: "Choose a File",
        busy: "Uploading…",
        max: (mb: number) => `Up to ${mb} MB`,
        type: "This file type is not accepted.",
        size: (mb: number) => `The file is too large. Up to ${mb} MB.`,
    },
});

export default function FileDrop({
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
    const t = T[lang];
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
            className={`filedrop group flex items-center justify-center gap-2 px-4 rounded-card border-[1.5px] border-dashed border-hairline-strong text-center transition duration-150
                bg-surface-1 bg-[image:radial-gradient(120%_90%_at_50%_0%,var(--accent-soft),transparent_70%)]
                data-over:border-accent data-over:bg-accent-soft data-over:bg-none data-over:scale-[1.01] ${compact ? "flex-wrap py-3" : "flex-col py-6"}`}
            data-over={over || undefined}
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
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(e) => {
                    if (onFiles) takeAll(e.target.files);
                    else take(e.target.files?.[0]);
                    e.target.value = "";
                }}
            />
            <span
                className="inline-grid place-items-center size-11 rounded-full bg-accent-soft text-accent motion-safe:group-data-over:animate-bounce"
                aria-hidden="true"
            >
                {busy ? <CircleNotchIcon className="animate-spin" size={22} /> : <UploadSimpleIcon size={22} />}
            </span>
            {!compact && <span className="font-semibold">{busy ? t.busy : (dropLabel ?? t.drop)}</span>}
            <button type="button" className="btn" disabled={busy} onClick={() => inputRef.current?.click()}>
                {busy && compact ? t.busy : t.choose}
            </button>
            <span className="filedrop__hint text-faint text-[0.8rem]">
                {kinds} · {t.max(mb)}
            </span>
            {err && (
                <span className="inline-flex items-center gap-1 text-danger text-[0.8rem]" role="alert">
                    <WarningCircleIcon size={16} aria-hidden="true" /> {err}
                </span>
            )}
        </div>
    );
}
