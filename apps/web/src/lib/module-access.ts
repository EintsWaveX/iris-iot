/**
 * Opening or locking a module for the Praktikan (the Home cards, the module page and the Konsol's session bar), with
 * Urungkan on the toast. Moved out of the v1 command palette (DECISIONS 23 removed the palette).
 *
 * Flips run one after another, each from the uncached list (?meta=1; the public one is edge-cached), so two quick flips
 * can't undo each other. Views reload only once the queue is empty, so a switch already flipped on screen doesn't jump
 * back while a later flip is still on its way.
 */
import { dict, getJson, postJson } from "./app";
import type { Lang } from "./kelas";

const T = dict({
    id: {
        opened: (n: number) => `Modul ${n} dibuka untuk praktikan.`,
        locked: (n: number) => `Modul ${n} ditutup.`,
        fail: "Tidak dapat menghubungi server.",
    },
    en: {
        opened: (n: number) => `Module ${n} unlocked for students.`,
        locked: (n: number) => `Module ${n} locked.`,
        fail: "Could not reach the server.",
    },
});

let queue: Promise<void> = Promise.resolve();
let pending = 0;

async function changeAccess(change: (before: number[]) => number[]): Promise<void> {
    const cur = await getJson<{ ok: boolean; terbuka: number[] }>("/api/session/akses?meta=1");
    if (!cur.ok) throw new Error();
    const r = await postJson<{ ok: boolean }>("/api/session/akses", {
        terbuka: change(cur.terbuka ?? []),
    });
    if (!r.ok) throw new Error();
}

export function setModuleAccess(n: number, open: boolean, lang: Lang): Promise<void> {
    const t = T[lang];
    const run = async () => {
        try {
            await changeAccess((before) =>
                open ? [...new Set([...before, n])].sort((a, b) => a - b) : before.filter((m) => m !== n),
            );
            // Undo puts back only this module, not the whole list as it was.
            window.Toast?.show(open ? t.opened(n) : t.locked(n), "ok", {
                undo: () => void setModuleAccess(n, !open, lang),
            });
        } catch {
            window.Toast?.show(t.fail, "danger");
        } finally {
            if (--pending === 0) window.dispatchEvent(new Event("iris:akses-berubah"));
        }
    };
    pending++;
    queue = queue.then(run);
    return queue;
}
