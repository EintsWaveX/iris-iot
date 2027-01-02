/**
 * Unsaved edits on this page. Editors with a dirty state say so
 * here, so a live change that would pull the page from under them waits:
 * rights taken away while someone types (lib/app.ts useMe) apply once the
 * edits are saved or discarded, not mid-sentence.
 */
import { useEffect, useId, useRef } from "react";
import { endsWord, saveDelay } from "./recruitment/interview/sheet-sync";

const kotor = new Set<string>();
const pemantau = new Set<() => void>();

/** Whether any editor on this page holds unsaved edits. */
export function adaBelumSimpan(): boolean {
    return kotor.size > 0;
}

/** Runs `fn` each time the page goes from unsaved edits to none. */
export function saatBersih(fn: () => void): () => void {
    pemantau.add(fn);
    return () => pemantau.delete(fn);
}

function tandai(id: string, belum: boolean) {
    const tadi = kotor.size;
    if (belum) kotor.add(id);
    else kotor.delete(id);
    if (tadi > 0 && kotor.size === 0) for (const f of [...pemantau]) f();
}

/** React: report an editor's dirty state while it is mounted. */
function useBelumSimpan(belum: boolean): void {
    const id = useId();
    useEffect(() => {
        tandai(id, belum);
    }, [id, belum]);
    useEffect(() => () => tandai(id, false), [id]);
}

/** The same, and leaving the page asks first. The router swaps pages without the browser's own question, so it is sent through a full load. */
export function useTahanPergi(belum: boolean): void {
    useBelumSimpan(belum);
    useEffect(() => {
        if (!belum) return;
        const tahan = (e: Event) => e.preventDefault();
        window.addEventListener("beforeunload", tahan);
        document.addEventListener("astro:before-preparation", tahan);
        return () => {
            window.removeEventListener("beforeunload", tahan);
            document.removeEventListener("astro:before-preparation", tahan);
        };
    }, [belum]);
}

/**
 * Saves a sheet while it is filled in: soon after a word, after a short pause otherwise, once a second at least while
 * the typing goes on, and at once when the tab is put away or the sheet closes. A failed save is tried again, a refused
 * one is not. Returns what to call on a change, with the typed text when it was typing.
 */
export function useAutoSave(
    save: () => Promise<unknown>,
    content: unknown,
    unsaved: boolean,
    state: "diam" | "menyimpan" | "tersimpan" | "gagal" | "ditolak",
): (typed?: string) => void {
    const latest = useRef(save),
        since = useRef(0),
        wordEnded = useRef(false);
    latest.current = save;
    useTahanPergi(unsaved);
    useEffect(() => {
        if (state === "menyimpan") since.current = 0;
        if (!unsaved || state === "menyimpan" || state === "ditolak") return;
        since.current ||= Date.now();
        const wait = saveDelay(wordEnded.current, Date.now() - since.current, state === "gagal");
        const timer = setTimeout(() => void latest.current(), wait);
        return () => clearTimeout(timer);
    }, [content, unsaved, state]);
    useEffect(() => {
        const putAway = () => document.visibilityState === "hidden" && void latest.current();
        document.addEventListener("visibilitychange", putAway);
        return () => {
            document.removeEventListener("visibilitychange", putAway);
            void latest.current();
        };
    }, []);
    return (typed) => {
        wordEnded.current = typed !== undefined && endsWord(typed);
    };
}
