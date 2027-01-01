/**
 * Cutting, pure (PRD 6): the tally, the threshold slider's bulk proposals,
 * when a stage may be locked or unlocked, and the one rule that keeps a
 * result private: an envelope exists for the candidate only when the stage is
 * locked and the reveal time has come. The API calls these on every write
 * and on the candidate's own read; the pages use them for display only.
 */
import { bebas } from "./bebas.js";
import { CUT_STAGES, type CutStage, type RecEvent, type Proposal, type StageKey } from "./types.js";

export interface CutRow {
    id: number;
    /** The stage total; null until the scores are in */
    total: number | null;
    /** Came to the evening(s) the stage counts */
    present: boolean;
    proposal: Proposal | null;
}

export function tally(rows: readonly { proposal: Proposal | null }[]) {
    const t = { lolos: 0, gagal: 0, tahan: 0, belum: 0, total: rows.length };
    for (const r of rows) {
        if (r.proposal === "lolos") t.lolos++;
        else if (r.proposal === "gagal") t.gagal++;
        else if (r.proposal === "tahan") t.tahan++;
        else t.belum++;
    }
    return t;
}

/**
 * What an examiners' verdict proposes: Fix Lolos is Lolos, Fix Cut is Gagal, and Ragu-ragu is Tahan: it is not
 * decided yet, and the stage cannot be locked until the Pleno settles it.
 */
export const proposalFromVerdict = (v: "lolos" | "ragu" | "cut"): Proposal =>
    v === "lolos" ? "lolos" : v === "ragu" ? "tahan" : "gagal";

/** What the examiners' part of a row proposes: out is out, whatever was written; null while there is nothing to go by. */
export function usulanPenguji(
    iv: Pick<NonNullable<ReasonRow["iv"]>, "verdict" | "case"> | null | undefined,
): Proposal | null {
    if (iv?.case?.status === "gugur") return "gagal";
    return iv?.verdict && iv.case?.status !== "susulan" ? proposalFromVerdict(iv.verdict) : null;
}

type Ambang = { mode: "top"; n: number } | { mode: "min"; min: number };

/**
 * What the threshold proposes. Top N passes the N highest totals and anyone
 * tied with the Nth, so equal scores are never split. A minimum passes
 * everyone at or above it. No-shows fail when asked to; a present candidate
 * with no score yet is left alone. Existing proposals stay unless
 * `replaceExisting`. Returns only the candidates the rule sets.
 */
export function thresholdProposals(
    rows: readonly CutRow[],
    rule: Ambang,
    opts: { noShowsFail: boolean; replaceExisting: boolean },
): Map<number, Proposal> {
    const out = new Map<number, Proposal>();
    const nilai = rows.filter((r) => r.present && r.total !== null).map((r) => r.total as number);
    let batas = Number.NEGATIVE_INFINITY;
    if (rule.mode === "min") batas = rule.min;
    else if (rule.n > 0 && nilai.length) {
        const urut = [...nilai].sort((a, b) => b - a);
        batas = urut[Math.min(rule.n, urut.length) - 1];
    } else batas = Number.POSITIVE_INFINITY;
    for (const r of rows) {
        if (r.proposal && !opts.replaceExisting) continue;
        if (!r.present) {
            if (opts.noShowsFail) out.set(r.id, "gagal");
            continue;
        }
        if (r.total === null) continue;
        out.set(r.id, r.total >= batas ? "lolos" : "gagal");
    }
    return out;
}

/** Whether bar `i` of `n` equal bars from 0 to `skala` holds a score that passes a minimum. The last one also holds the full score. */
export const batangLolos = (i: number, min: number, skala: number, n = 20): boolean =>
    i === n - 1 || ((i + 1) * skala) / n > min;

/**
 * The lock needs a proposal for everyone on the board, and nobody on hold: a Tahan is a decision not yet made,
 * so the stage cannot go to its announcement while one is left. Free mode (Mode Latihan) fills the missing
 * proposals itself, but never a Tahan: that one only a person can settle.
 */
export function canLock(rows: readonly { proposal: Proposal | null }[]): {
    ok: boolean;
    missing: number;
    tahan: number;
} {
    const missing = rows.filter((r) => !r.proposal).length;
    const tahan = rows.filter((r) => r.proposal === "tahan").length;
    return { ok: tahan === 0 && (bebas() || (rows.length > 0 && missing === 0)), missing, tahan };
}

/**
 * Whether the Kunci hold button is disabled on the board: someone on Tahan, nothing on it, a proposal missing, or
 * no Pengumuman to take the reveal time from. Free mode (Mode Latihan) lifts the last three; the server fills what
 * is missing. A Tahan blocks in every mode.
 */
export const kunciTertutup = (i: { baris: number; missing: number; adaWaktu: boolean; tahan?: number }): boolean =>
    (i.tahan ?? 0) > 0 || (!bebas() && (i.baris === 0 || i.missing > 0 || !i.adaWaktu));

/** Buka Kunci shows while the envelopes are still sealed; free mode shows it after the reveal too. */
export const bukaKunciTampil = (dikunci: boolean, dibuka: boolean): boolean => dikunci && (!dibuka || bebas());

/**
 * The stages the Cutting tab offers: those whose Cutting (or, for Berkas, review) event has begun. Free mode
 * (Mode Latihan) offers every stage with a Cutting board, begun or not (Penerimaan has none).
 */
export function tahapCuttingAktif(
    events: readonly Pick<RecEvent, "stage" | "kind" | "startsOn">[],
    hariIni: string,
): CutStage[] {
    if (bebas()) return CUT_STAGES.filter((s) => s !== "penerimaan");
    return CUT_STAGES.filter((s) =>
        events.some(
            (e) =>
                e.stage === s &&
                ((e.kind === "cutting" && e.startsOn <= hariIni) ||
                    (s === "berkas" && e.kind === "review" && e.startsOn <= hariIni)),
        ),
    );
}

interface Kunci {
    locked: boolean;
    revealAt: Date | null;
}

/** A candidate may see the result only when locked and the time has come. */
export const envelopeVisible = (r: Kunci, now: Date): boolean =>
    r.locked && (bebas() || (!!r.revealAt && r.revealAt <= now));

/** The Ketua may unlock only before the reveal time (free mode: any locked row). */
export const canUnlock = (r: Kunci, now: Date): boolean => r.locked && (bebas() || (!!r.revealAt && now < r.revealAt));

/**
 * The instant a stage's envelopes open: the start of its Pengumuman, 12.00
 * WIB on that day unless the event has its own start time (user,
 * 2026-10-23: every Pengumuman defaults to 12.00 and the Ketua may change it
 * at any time). Null when the stage has no Pengumuman.
 */
export function revealAtFor(
    events: readonly Pick<RecEvent, "kind" | "stage" | "startsOn" | "dayStart">[],
    stage: StageKey,
): Date | null {
    const e = events
        .filter((v) => v.kind === "announcement" && v.stage === stage)
        .sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1))[0];
    return e ? new Date(`${e.startsOn}T${e.dayStart ?? "12:00"}:00+07:00`) : null;
}

/* ---------------------------------------------------------------------------
   Why a row sits where it does (3 Nov 2026): the order of the board, the
   distance to the cut line, and the reason tags and filters built from them.
   --------------------------------------------------------------------------- */

/** How many places either side of the cut line count as "near the line", unless Titik Awal says otherwise. */
export const NEAR_LINE = 5;

/** The part of a board row these helpers read (CutRowView satisfies it). */
export interface ReasonRow {
    id: number;
    nama: string;
    total: number | null;
    fm: boolean;
    tt: boolean;
    berkas: { status: string; score: number | null } | null;
    iv?: {
        wide: boolean;
        flag?: boolean;
        verdict: "lolos" | "ragu" | "cut" | null;
        sheets: number;
        expected: number;
        case: { status: "susulan" | "gugur" | null } | null;
        /** Mengajar only: the interview score, which orders those with the same verdict */
        waw?: number | null;
    } | null;
    potensiCut: boolean;
    revisions: number;
    hasPanitiaNote: boolean;
    note: string | null;
}

/**
 * The board in the order the committee reads it: best score first. Berkas has no total, so
 * its own score leads and a file with no score comes after those with one; ties and gaps
 * fall back to the name so the order never jumps between refreshes. Mengajar has a verdict instead
 * of a score: Lolos, Ragu-ragu, Cut, then who is out, each by the interview score.
 */
export function boardOrder<T extends ReasonRow>(rows: readonly T[]): T[] {
    const key = (r: T) => r.total ?? r.iv?.waw ?? r.berkas?.score ?? Number.NEGATIVE_INFINITY;
    const vonis = (r: T) => {
        if (r.iv?.waw === undefined) return -1;
        return r.iv.case?.status || !r.iv.verdict ? 0 : { lolos: 3, ragu: 2, cut: 1 }[r.iv.verdict];
    };
    return [...rows].sort((a, b) => {
        if (vonis(a) !== vonis(b)) return vonis(b) - vonis(a);
        if (key(a) !== key(b)) return key(b) > key(a) ? 1 : -1;
        return a.nama.localeCompare(b.nama, "id");
    });
}

type NearLine = { side: "above" | "below"; n: number } | null;

/**
 * Where a place (1-based, in boardOrder) sits against the cut line, when it is within
 * `near` places of it: "above" counts back from the last place inside (1 = the last one
 * in), "below" counts forward from the first place out (1 = the first one out).
 */
export function nearLine(rank: number, passN: number | null, near = NEAR_LINE): NearLine {
    if (passN === null || passN <= 0) return null;
    if (rank <= passN) return passN - rank < near ? { side: "above", n: passN - rank + 1 } : null;
    return rank - passN <= near ? { side: "below", n: rank - passN } : null;
}

export type ReasonKey =
    | "nearAbove"
    | "nearBelow"
    | "potensiCut"
    | "revisions"
    | "noFm"
    | "noTt"
    | "noScore"
    | "wide"
    | "flag"
    | "ragu"
    | "susulan"
    | "gugur"
    | "sheetsMissing"
    | "hasNote";

export interface Reason {
    key: ReasonKey;
    /** A count the tag mentions (places from the line, revision rounds, missing sheets) */
    n?: number;
}

/**
 * The reasons worth a tag on a row, most telling first. `ivStage` is Wawancara, Tubes or Mengajar,
 * where "tt" means "sat the session" and the examiners' sheets stand in for a score.
 */
export function reasonsOf(
    r: ReasonRow,
    o: { stage: StageKey; ivStage: boolean; rank: number; passN: number | null; near?: number },
): Reason[] {
    const out: Reason[] = [];
    const line = nearLine(o.rank, o.passN, o.near);
    if (line) out.push({ key: line.side === "above" ? "nearAbove" : "nearBelow", n: line.n });
    if (r.potensiCut) out.push({ key: "potensiCut" });
    if (r.revisions > 0) out.push({ key: "revisions", n: r.revisions });
    if (o.stage !== "berkas") {
        if (o.ivStage) {
            if (r.iv?.case?.status === "gugur") out.push({ key: "gugur" });
            else if (r.iv?.case?.status === "susulan") out.push({ key: "susulan" });
            if (r.iv?.flag) out.push({ key: "flag" });
            if (r.iv?.wide) out.push({ key: "wide" });
            if (r.iv?.verdict === "ragu") out.push({ key: "ragu" });
            if (r.iv && !r.iv.case?.status && r.iv.sheets < r.iv.expected)
                out.push({ key: "sheetsMissing", n: r.iv.expected - r.iv.sheets });
        } else {
            if (!r.fm) out.push({ key: "noFm" });
            if (!r.tt) out.push({ key: "noTt" });
            else if (r.total === null) out.push({ key: "noScore" });
        }
    }
    if (r.hasPanitiaNote) out.push({ key: "hasNote" });
    return out;
}

/** The extra filters of the Saring list; each reads the same reasons the tags show. */
export type ReasonFilter = "catatan" | "potensi" | "dekat" | "ragu" | "selisih" | "susulan";

export function matchesReason(f: ReasonFilter, reasons: readonly Reason[], r: ReasonRow): boolean {
    const has = (k: ReasonKey) => reasons.some((x) => x.key === k);
    switch (f) {
        case "catatan":
            return r.hasPanitiaNote || !!r.note;
        case "potensi":
            return r.potensiCut;
        case "dekat":
            return has("nearAbove") || has("nearBelow");
        case "ragu":
            return has("ragu");
        case "selisih":
            return has("wide");
        case "susulan":
            return has("susulan") || has("gugur") || has("sheetsMissing");
    }
}
