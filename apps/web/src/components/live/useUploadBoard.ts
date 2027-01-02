/**
 * Live Upload for one board row: the click, the port, and
 * lib/live/upload-flow.ts's steps with the real network and the real USB behind
 * them. The row's own useSerialBoard supplies the port: it is chosen in the
 * click (a browser opens its chooser only from one), closed just before the
 * flash, and opened again as Hubungkan afterwards.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { validateUploadValues, type UploadValues } from "../../lib/live/upload-build";
import { runUpload, type UploadApi, type UploadProgress } from "../../lib/live/upload-flow";
import type { UploadLihat } from "../../lib/live/upload-stages";
import { flashEsp32, writeMain, type PortLike } from "../../lib/live/upload-serial";
import type { BoardRole } from "../../lib/live/serial-lines";
import { LV } from "./liveStrings";
import { uploadError } from "./uploadStrings";
import { writing, type BoardStatus, type SerialPortLike } from "./useSerialBoard";

/** What an upload needs of the row's serial hook */
interface BoardHandle {
    status: BoardStatus;
    pickPort(): Promise<SerialPortLike | null>;
    /** Has whichever other row holds `p` let go of it */
    claim(p: SerialPortLike): Promise<void>;
    release(): Promise<SerialPortLike | null>;
    reopen(p: SerialPortLike): Promise<void>;
}

async function jsonOf<T>(r: Response): Promise<T> {
    return (await r.json()) as T;
}

const api: UploadApi = {
    start: async (body) =>
        jsonOf(
            await fetch("/api/session/bangun", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            }),
        ),
    status: async (id) => jsonOf(await fetch(`/api/session/bangun-status?id=${encodeURIComponent(id)}`)),
    image: async (id) => {
        const r = await fetch(`/api/session/bangun-berkas?id=${encodeURIComponent(id)}`);
        if (!r.ok || (r.headers.get("content-type") ?? "").includes("json")) return null;
        return new Uint8Array(await r.arrayBuffer());
    },
};

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const hex4 = (n: unknown) => (typeof n === "number" ? n.toString(16).padStart(4, "0") : "");

/** Tells the site how a flash went (api/_lib/module/upload-log.ts keeps it as one audit row), so Reports
 *  shows which laptops cannot upload and why. Never throws, never waits: a lost report costs nothing.
 *  Sends no value the person typed (no Wi-Fi password, no key), only the outcome and what esptool said. */
function laporkanUnggah(
    modul: number,
    role: string,
    port: SerialPortLike,
    result: { ok: true; via: string } | { ok: false; kode: string; log?: string },
    ms: number,
): void {
    try {
        const info = (port as { getInfo?: () => { usbVendorId?: number; usbProductId?: number } }).getInfo?.();
        const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
        void fetch("/api/session/unggah-catat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            keepalive: true,
            body: JSON.stringify({
                modul,
                role,
                hasil: result.ok ? "ok" : "gagal",
                kode: result.ok ? "" : result.kode,
                via: result.ok ? result.via : "",
                ua: navigator.userAgent,
                sistem: nav.userAgentData?.platform || navigator.platform || "",
                vid: hex4(info?.usbVendorId),
                pid: hex4(info?.usbProductId),
                log: result.ok ? "" : (result.log ?? "").slice(-1000),
                ms,
            }),
        }).catch(() => undefined);
    } catch {
        /* a report is never worth a failed upload */
    }
}

const IDLE: UploadLihat = { stage: "idle" };

export function useUploadBoard(
    modul: number,
    role: string,
    lang: "id" | "en",
    board: BoardHandle,
    values: UploadValues,
) {
    const [state, setState] = useState<UploadLihat>(IDLE);
    const lapor = useCallback(
        (s: UploadProgress) =>
            setState((dulu) =>
                s.kode === "dibatalkan" // what the person asked for, not a failure
                    ? IDLE
                    : {
                          ...s,
                          role,
                          ...(s.stage === "error" ? { dari: dulu } : {}),
                          terhapus: s.stage !== "building" && (!!dulu.terhapus || s.phase === "erase"),
                      },
            ),
        [role],
    );
    const hidup = useRef(true);
    const control = useRef<AbortController | null>(null);
    useEffect(() => {
        hidup.current = true;
        return () => {
            hidup.current = false;
            control.current?.abort(); // a build nobody watches must not erase a board later; a write that has begun goes on
        };
    }, []);
    const busy = state.stage === "building" || state.stage === "downloading" || state.stage === "flashing";

    const start = useCallback(async () => {
        if (busy) return;
        const check = validateUploadValues(modul, role, values);
        if (!check.ok) {
            setState({ stage: "error", kode: check.kode });
            return;
        }
        const wasOpen = board.status === "open";
        // Inside the click: the chooser opens only now.
        const port = await board.pickPort();
        if (!port) return;
        if (writing.has(port)) {
            setState({ stage: "error", kode: "port_baris_lain" });
            return;
        }
        writing.add(port);
        const ac = new AbortController();
        control.current = ac;
        let released = false;
        /** Asks before the page goes while this board is half written. Its own function: two uploads each need theirs. */
        const tahan = (e: BeforeUnloadEvent) => e.preventDefault();
        // Only now, with an image or a file in hand, does the board leave whichever row holds it: a
        // build that fails first leaves every connection as it was.
        const free = async () => {
            released = true;
            addEventListener("beforeunload", tahan);
            await board.claim(port);
            await board.release();
        };
        const began = Date.now();
        try {
            const result = await runUpload<SerialPortLike>(
                {
                    api,
                    flashEsp32: async (p, image, pct, phase) => {
                        await free();
                        await flashEsp32(p as PortLike, image, pct, phase);
                    },
                    writeMain: async (p, text, pct) => {
                        await free();
                        await writeMain(p as PortLike, text, pct);
                    },
                    sleep,
                },
                { modul, role, bahasa: lang === "id" ? "id" : "en", values, port },
                lapor,
                ac.signal,
            );
            writing.delete(port); // before the reopen below, which would refuse it
            // Only a flash that really started is reported: a build that failed, a cancel or a busy port
            // says nothing about this laptop's USB.
            if (released) laporkanUnggah(modul, role, port, result, Date.now() - began);
            // The board is on the cable again: connect to it, as Hubungkan would. A failed upload
            // gives back the connection the board had before.
            if (hidup.current) {
                if (released && (result.ok || wasOpen)) void board.reopen(port);
            } else {
                // The step or the sheet closed meanwhile: a write went on, a build was cancelled; how it ended is said here.
                const nama = LV[lang].board(role as BoardRole);
                window.Toast?.show(
                    `${nama}: ${result.ok ? LV[lang].written : uploadError(lang, result.kode)}`,
                    result.ok ? "ok" : result.kode === "dibatalkan" ? "info" : "danger",
                );
            }
        } finally {
            removeEventListener("beforeunload", tahan);
            writing.delete(port);
        }
    }, [busy, modul, role, lang, board, values, lapor]);

    const cancel = useCallback(() => control.current?.abort(), []);
    const clear = useCallback(() => setState(IDLE), []);
    return { state, busy, start, cancel, clear };
}
