/**
 * The panel's rail (mockup 14-panel): where each stage stands and the one line under its name. Pure; a note is data,
 * the page words it. A note that needs a right (how many passed) is left out when `rows` is null.
 */
import { funnelOf } from "./funnel.js";
import type { PanelTab } from "./panel-tab.js";
import { CUT_STAGES, type CandidateRow, type CutStage, type EventKind, type RecEvent, type StageKey } from "./types.js";

export type Catatan =
    | { jenis: "lolos"; n: number }
    | { jenis: "hadir"; n: number }
    | { jenis: "minta"; n: number }
    | { jenis: "terkunci" }
    | { jenis: "belumDikunci" }
    | { jenis: "hariIni"; kind: EventKind }
    | { jenis: "lanjut"; kind: EventKind; tanggal: string }
    | { jenis: "mulai"; tanggal: string };

export interface RelRow {
    id: PanelTab;
    tanda: "sudah" | "kini" | "nanti";
    catatan: Catatan | null;
}

export interface RelInput {
    events: readonly RecEvent[];
    /** YYYY-MM-DD, WIB */
    hariIni: string;
    /** null for someone who may not see the candidates */
    rows: readonly CandidateRow[] | null;
    /** The stages whose results are locked, or announced; null for someone who is not told */
    kunci: Partial<Record<StageKey, "kunci" | "umum">> | null;
    /** Open slot change requests */
    minta: number;
    /** How many came to First Meet; null for someone who may not see it */
    hadir: number | null;
}

/** The stages in the order of the Oprec; Plotting is the work before the evenings, not a stage. */
const TAHAP: readonly [PanelTab, StageKey | null][] = [
    ["berkas", "berkas"],
    ["firstmeet", "first_meet"],
    ["plotting", null],
    ["tes", "tes_tulis"],
    ["wawancara", "wawancara"],
    ["tubes", "tubes"],
    ["mengajar", "mengajar"],
    ["penerimaan", "penerimaan"],
];

export function rel({ events, hariIni, rows, kunci, minta, hadir }: RelInput): RelRow[] {
    const lolos = rows?.length && new Map(funnelOf(rows).map((f) => [f.stage, f.through]));
    return TAHAP.map(([id, stage]) => {
        if (!stage && minta > 0) return { id, tanda: "kini", catatan: { jenis: "minta", n: minta } };
        const milik = events
            .filter((e) => (stage ? e.stage === stage && e.kind !== "pleno" && e.kind !== "pick" : e.kind === "pick"))
            .sort((a, b) => (a.startsOn < b.startsOn ? -1 : a.startsOn > b.startsOn ? 1 : 0));
        const umum = stage !== null && kunci?.[stage] === "umum";
        if (stage && kunci?.[stage] === "kunci") return { id, tanda: "kini", catatan: { jenis: "terkunci" } };
        // Its days are over and nobody locked its Cutting: the candidates still wait.
        const lewat = milik.length > 0 && milik.every((e) => e.endsOn < hariIni);
        if (lewat && !umum && lolos && kunci && CUT_STAGES.includes(stage as CutStage))
            return { id, tanda: "kini", catatan: { jenis: "belumDikunci" } };
        if (stage === "first_meet" && lewat)
            return { id, tanda: "sudah", catatan: hadir === null ? null : { jenis: "hadir", n: hadir } };
        if (umum || lewat) {
            // Nothing comes after Penerimaan: through means they are an Asisten now.
            const n =
                stage === "penerimaan" && lolos
                    ? rows!.filter((r) => r.status === "accepted").length
                    : stage && lolos
                      ? lolos.get(stage)
                      : undefined;
            return { id, tanda: "sudah", catatan: n === undefined ? null : { jenis: "lolos", n } };
        }
        const lanjut = milik.find((e) => e.startsOn > hariIni);
        if (!milik.length || milik[0].startsOn > hariIni)
            return {
                id,
                tanda: "nanti",
                // Somebody outside the committee sees only the announcement, which starts nothing.
                catatan: lanjut && lanjut.kind !== "announcement" ? { jenis: "mulai", tanggal: lanjut.startsOn } : null,
            };
        const kini = milik.find((e) => e.startsOn <= hariIni && hariIni <= e.endsOn);
        return {
            id,
            tanda: "kini",
            catatan: kini
                ? { jenis: "hariIni", kind: kini.kind }
                : lanjut
                  ? { jenis: "lanjut", kind: lanjut.kind, tanggal: lanjut.startsOn }
                  : null,
        };
    });
}
