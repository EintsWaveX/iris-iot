/**
 * Live updates stay complete (2026-10-07): every write a route accepts is
 * listed in src/lib/siaran-topik.ts, every listed write still exists, and
 * every topic a write sends has a page listening to it. Before this a write
 * missing from the list sent its route's name, which no page heard.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { TOPIK, TOPIK_TULIS } from "../../../src/lib/siaran-topik.js";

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
    // Phase 23: the public Lab Profile.
    profil: ["baca"],
    // Open Recruitment (2026-10-23).
    recruitment: [
        "banner",
        "berkas",
        "calendar",
        "candidate",
        "candidates",
        "committee",
        "edition",
        "me",
        // Oprec accounts (2026-10-24)
        "account",
        // S2 (2026-10-24)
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
        // S3 (2026-10-24), the reads of api/_lib/recruitment-s3.ts
        "test-ticket",
        "exam-config",
        "bank-export",
        "problem-export",
        "room-ticket",
        "room-log",
        "lcc-room",
        "lcc-judge",
        "score-stats",
        // R4 and R6 (2026-11-01), api/_lib/recruitment-s4.ts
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
        // R8, api/_lib/recruitment-s5.ts
        "pn-list",
        "pn-state",
        // Mode Latihan, api/_lib/recruitment-latihan.ts
        "latihan",
        // Tubes (R5), api/_lib/recruitment-s7.ts and recruitment-s7-panel.ts
        // ("tubes" itself is a bare key in the CaAs table, which this scan does not read)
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
        "api/_lib/recruitment-s3.ts",
        "api/_lib/recruitment-s4.ts",
        "api/_lib/recruitment-mengajar.ts",
        "api/_lib/recruitment-s5.ts",
        "api/_lib/recruitment-s6.ts",
        "api/_lib/recruitment-s7.ts",
        "api/_lib/recruitment-s7-panel.ts",
        "api/_lib/recruitment-tubes-plot.ts",
        "api/_lib/recruitment-tubes-nilai.ts",
        "api/_lib/recruitment-latihan.ts",
        "api/_lib/recruitment-rollback.ts",
        "api/_lib/recruitment-purge.ts",
    ],
};

/** Every action name a route dispatches on: `aksi === "x"` comparisons and
 *  the keys of its handler tables. */
function aksiDari(files: string[]): Set<string> {
    const src = files.map((f) => readFileSync(join(WEB, f), "utf8")).join(String.fromCharCode(10));
    const out = new Set<string>();
    for (const m of src.matchAll(/aksi\s*===\s*"([a-z0-9-]+)"/g)) out.add(m[1]);
    for (const m of src.matchAll(/^\s*"([a-z0-9-]+)":\s*handle\w+,$/gm)) out.add(m[1]);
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
        expect(hilang, "add these writes to src/lib/siaran-topik.ts").toEqual([]);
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
            .filter((f) => !f.endsWith("siaran-topik.ts"))
            .map((f) => readFileSync(f, "utf8"))
            .filter((s) => /\b(useSiaran|useSegar|usePoll|dengar|useSessionNow)\b/.test(s))
            .join("\n");
        const tuli = TOPIK.filter((t) => !new RegExp(`["']${t}["']`).test(teks));
        expect(tuli, "topics no page subscribes to").toEqual([]);
    });
});
