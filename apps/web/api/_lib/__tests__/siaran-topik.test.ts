/**
 * Live updates stay complete: every write a route accepts is
 * listed in src/lib/live/topics.ts, every listed write still exists, and
 * every topic a write sends has a page listening to it. A write missing from
 * the list sends its route's name, which no page hears.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TOPIK, TOPIK_TULIS } from "../../../src/lib/live/topics.js";

const WEB = resolve(__dirname, "..", "..", "..");

/** Read-only actions: they answer GET only and never broadcast. */
const BACA: Record<string, string[]> = {
    session: [
        "aliran",
        "asisten",
        "audit",
        "bangun-berkas",
        "bangun-status",
        "beranda",
        "current",
        "hadirrekap",
        "jurnal",
        "lab",
        "laporan",
        "mine",
        "now",
        "perburuan",
        "results",
        "riwayat",
        "tokenpapan",
        "waspada",
    ],
    modul: ["draft", "kode", "kode-edit", "kunci", "unduh"],
    presentasi: ["pin", "schematic-list", "schematics", "slides", "slides-list"],
    auth: ["me"],
    tp: [
        "berkas",
        "hitung",
        "jejak",
        "kalender",
        "kelompok",
        "kumpul",
        "modul",
        "pengaturan",
        "praktikan",
        "praktikum",
        "saya",
    ],
    profil: ["baca"],
    recruitment: [
        "banner",
        "berkas",
        "calendar",
        "candidate",
        "candidates",
        "committee",
        "edition",
        "me",
        "account",
        "attendance",
        "envelopes",
        "qr-events",
        "qr-token",
        "qr-recent",
        "results",
        "cutting-detail",
        "settings",
        "rights-config",
        "slots",
        // The exam, api/_lib/recruitment/exam-actions.ts
        "test",
        "test-ticket",
        "lcc",
        "media",
        "questions",
        "question",
        "problems",
        "problem",
        "rooms",
        "room",
        "scores",
        "exam-config",
        "bank-export",
        "problem-export",
        "room-ticket",
        "room-log",
        "lcc-room",
        "lcc-judge",
        "score-stats",
        // Interviews and teaching turns, api/_lib/recruitment/interviews.ts
        "iv-crew",
        "iv-mine",
        "iv-sheet",
        "iv-nilai",
        "iv-catatan",
        "iv-tes",
        "iv-audio-list",
        "iv-audio",
        "mg-rekap",
        // The Susulan offer
        "ms-list",
        "ms-mine",
        // Admission, api/_lib/recruitment/admission.ts
        "pn-list",
        // api/_lib/recruitment/code-requests.ts
        "code-list",
        "code-mine",
        "pn-state",
        // Mode Latihan, api/_lib/recruitment/practice.ts
        "latihan",
        // Tubes, api/_lib/recruitment/tubes.ts and recruitment/tubes-panel.ts
        "tubes",
        "tubes-board",
        "tubes-file",
        "tubes-giliran",
        "tubes-lembar",
        "tubes-rekap",
    ],
};

const RUTE: Record<string, string[]> = {
    session: ["api/session/[aksi].ts"],
    modul: ["api/modul/[aksi].ts"],
    presentasi: ["api/presentasi/[aksi].ts"],
    auth: ["api/auth/[aksi].ts"],
    tp: ["api/tp/[aksi].ts"],
    profil: ["api/profil/[aksi].ts"],
    recruitment: [
        "api/recruitment/[aksi].ts",
        "api/_lib/recruitment/exam-actions.ts",
        "api/_lib/recruitment/interviews.ts",
        "api/_lib/recruitment/teaching.ts",
        "api/_lib/recruitment/admission.ts",
        "api/_lib/recruitment/code-requests.ts",
        "api/_lib/recruitment/makeup.ts",
        "api/_lib/recruitment/tubes.ts",
        "api/_lib/recruitment/tubes-panel.ts",
        "api/_lib/recruitment/tubes-plotting.ts",
        "api/_lib/recruitment/tubes-scores.ts",
        "api/_lib/recruitment/practice.ts",
        "api/_lib/recruitment/rollback.ts",
        "api/_lib/recruitment/close-edition.ts",
    ],
};

/** Every action name a route dispatches on: `aksi === "x"` comparisons, the keys of
 *  its handler tables, and the keys of an `Actions` table (_lib/shared/actions.ts). */
function aksiDari(files: string[]): Set<string> {
    const src = files.map((f) => readFileSync(join(WEB, f), "utf8")).join(String.fromCharCode(10));
    const out = new Set<string>();
    for (const m of src.matchAll(/aksi\s*===\s*"([a-z0-9-]+)"/g)) out.add(m[1]);
    for (const m of src.matchAll(/(?:^|[{,])\s*"?([a-z0-9-]+)"?:\s*handle\w+(?=,| \})/gm)) out.add(m[1]);
    for (const m of src.matchAll(/^\s*"?([a-z0-9-]+)"?: \{\s*(?:GET|POST):/gm)) out.add(m[1]);
    out.delete("string"); // typeof aksi === "string"
    return out;
}

function sumber(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = join(dir, e.name);
        if (e.isDirectory()) return sumber(p);
        return /\.(tsx?|astro)$/.test(e.name) && !e.name.includes(".test.") ? [p] : [];
    });
}

describe("siaran topics", () => {
    it("lists every write each route accepts, and nothing it doesn't", () => {
        const hilang: string[] = [];
        const basi: string[] = [];
        for (const [rute, files] of Object.entries(RUTE)) {
            const ada = aksiDari(files);
            for (const a of ada) {
                if (!BACA[rute].includes(a) && !(`${rute}:${a}` in TOPIK_TULIS)) hilang.push(`${rute}:${a}`);
            }
            for (const k of Object.keys(TOPIK_TULIS)) {
                const [r, a] = k.split(":");
                if (r === rute && a && !ada.has(a)) basi.push(k);
            }
            for (const a of BACA[rute]) if (!ada.has(a)) basi.push(`${rute}:${a} (BACA)`);
        }
        expect(hilang, "add these writes to src/lib/live/topics.ts").toEqual([]);
        expect(basi, "these listed actions no longer exist").toEqual([]);
    });

    it("covers the routes without an action", () => {
        for (const r of ["session", "server", "action"]) expect(TOPIK_TULIS[r]).toBeDefined();
    });

    it("uses topic names the relay accepts", () => {
        for (const t of TOPIK) expect(t).toMatch(/^[a-z]{2,16}$/);
    });

    it("has a page listening to every topic", () => {
        // Subscriptions name their topics as string literals next to
        // useSiaran, useSegar, usePoll or dengar; a topic named nowhere in src is unheard.
        const teks = sumber(join(WEB, "src"))
            .filter((f) => !f.endsWith("live/topics.ts"))
            .map((f) => readFileSync(f, "utf8"))
            .filter((s) => /\b(useSiaran|useSegar|usePoll|dengar|useSessionNow)\b/.test(s))
            .join("\n");
        const tuli = TOPIK.filter((t) => !new RegExp(`["']${t}["']`).test(teks));
        expect(tuli, "topics no page subscribes to").toEqual([]);
    });
});
