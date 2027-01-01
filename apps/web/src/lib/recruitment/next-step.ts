/**
 * Ringkasan's next step: per stage and per seat a few steps in the order they are done, without the ones that are finished
 * or that this person cannot do. Pure. The panel turns the keys into words (panel/ringkas/langkahKata.ts) and fills the
 * numbers and dates from the real data, so nothing here is a sample.
 */
import { eventEnded, phaseOf, tanggalWib } from "./gates.js";
import { alamatCutting, type Alamat, type PanelTab } from "./panel-tab.js";
import {
    CUT_STAGES,
    STAGES,
    type CommitteeDivision,
    type CutStage,
    type RecEvent,
    type RecRights,
    type StageKey,
} from "./types.js";

export type StepKey =
    | "seatPanitia"
    | "watchApplicants"
    | "prepReview"
    | "decideExtend"
    | "checkWaiting"
    | "addFromForm"
    | "tellFix"
    | "followReview"
    | "buildBank"
    | "plot"
    | "followPick"
    | "pleno"
    | "prepFirstMeet"
    | "attendFirstMeet"
    | "runFirstMeet"
    | "recordFirstMeet"
    | "markAbsent"
    | "prepNights"
    | "rehearse"
    | "followNight"
    | "runNight"
    | "superviseNight"
    | "recordNight"
    | "makeup"
    | "form"
    | "followIv"
    | "runIv"
    | "recordIv"
    | "tubesTeams"
    | "tubesTopics"
    | "tubesFollow"
    | "tubesOrder"
    | "finalScore"
    | "recap"
    | "cutPropose"
    | "cutLock"
    | "pnConfirm"
    | "pnWait"
    | "pnAccounts"
    | "pnClose"
    | "closed"
    | "watchCalendar";

export interface Step extends Alamat {
    key: StepKey;
    /** The stage the step is about, for its words and its date */
    stage: StageKey | "daftar";
}

/** Where the edition stands: one of the stages and how far it is. */
export interface Where {
    stage: StageKey | "daftar";
    /** The phase of that stage (gates.ts) */
    phase: ReturnType<typeof phaseOf>;
    /**
     * Every gathering of the stage has ended (the First Meet evening, the exam nights, the interviews, the Presentasi), so
     * the steps move on to what follows even though the next stage has not begun.
     */
    over?: boolean;
    /** `stage:kind` of what is not over yet */
    depan?: ReadonlySet<string>;
}

/** What the panel knows of the edition and of the person looking. */
export interface Fakta {
    /** The parts this person has */
    tabs: readonly PanelTab[];
    /** What this person may do; null when they have no right at all */
    hak: RecRights | null;
    /** The Cutting page of the stage that runs is open (tahapCuttingAktif) */
    cuttingBuka: boolean;
    /** The stages whose results are locked */
    terkunci: Partial<Record<StageKey, boolean>>;
    kursiLengkap: boolean;
    /** Documents that wait for a check, and that need a fix; null when this person is not told */
    tunggu: number | null;
    revisi: number | null;
    /** CaAs without a proposal in the stage that runs, whether its recap was sent, whether Tes Tulis's scores are final */
    belum: number | null;
    rekap: boolean | null;
    nilaiFinal: boolean | null;
    /** How far Penerimaan is */
    akhir: "belum" | "dikonfirmasi" | "diumumkan" | "selesai" | "ditutup";
}

const GATHERING: Partial<Record<StageKey, RecEvent["kind"]>> = {
    first_meet: "meeting",
    tes_tulis: "test",
    wawancara: "interview",
    tubes: "presentation",
    mengajar: "teaching",
};
function selesai(events: readonly RecEvent[], stage: StageKey, now: Date): boolean {
    const kind = GATHERING[stage];
    const rows = events.filter((e) => e.stage === stage && e.kind === kind);
    return rows.length > 0 && rows.every((e) => eventEnded(e, now));
}

/** The last stage that has begun; "daftar" as long as registration is open or still to open. */
export function whereNow(events: readonly RecEvent[], now: Date): Where {
    const hari = tanggalWib(now).tanggal;
    const depan = new Set(events.filter((e) => !eventEnded(e, now)).map((e) => `${e.stage}:${e.kind}`));
    const daftar = events.filter((e) => e.gates.includes("daftar"));
    // Registration still open: the edition is in "daftar", whatever else has begun.
    if (daftar.some((e) => e.endsOn >= hari))
        return {
            stage: "daftar",
            phase: daftar.some((e) => e.startsOn <= hari) ? "open" : "before",
            depan,
        };
    let hasil: Where = { stage: "daftar", phase: "before", depan };
    for (const stage of STAGES) {
        const phase = phaseOf(events, stage, now);
        if (phase !== "before") hasil = { stage, phase, over: selesai(events, stage, now), depan };
    }
    return hasil;
}

type Role = "ketua" | "acara" | "akademik" | "admin" | "other";
/** The Wakil works beside the Ketua: the same steps, less what the Wakil has no right to. */
export const roleOf = (division: CommitteeDivision | null, penuh: boolean): Role => {
    if (penuh || division === "ketua" || division === "wakil") return "ketua";
    if (division === "acara" || division === "akademik" || division === "admin") return division;
    return "other";
};

type Tahap = Step["stage"];
/** A step with the part that does it: the first of `tabs` this person has. */
type Baris = { key: StepKey; stage: Tahap; tabs: readonly PanelTab[]; sub?: Alamat["sub"] };
type Table = Partial<Record<Role, Baris[]>>;
const s = (key: StepKey, stage: Tahap, ...tabs: PanelTab[]): Baris => ({ key, stage, tabs });

const PLENO = (stage: StageKey) => s("pleno", stage, "kalender");
const PLOT = (stage: StageKey) => s("plot", stage, "plotting");
const PICK = (stage: StageKey) => s("followPick", stage, "plotting");
const BANK = s("buildBank", "tes_tulis", "bank");
const MALAM = s("prepNights", "tes_tulis", "tes", "kalender");
const ABSEN = s("markAbsent", "first_meet", "firstmeet");

/** While a stage runs. */
const JALAN: Partial<Record<Tahap, Table>> = {
    daftar: {
        ketua: [
            s("seatPanitia", "daftar", "panitia"),
            s("watchApplicants", "daftar", "kandidat"),
            s("prepReview", "berkas", "kalender"),
        ],
        acara: [s("decideExtend", "daftar", "kalender"), s("prepFirstMeet", "first_meet", "firstmeet", "kalender")],
        akademik: [BANK, PLOT("tes_tulis")],
        admin: [
            s("checkWaiting", "berkas", "kandidat"),
            s("tellFix", "berkas", "kandidat"),
            s("addFromForm", "daftar", "kandidat"),
        ],
    },
    berkas: {
        ketua: [s("followReview", "berkas", "kandidat")],
        acara: [s("prepFirstMeet", "first_meet", "firstmeet", "kalender")],
        akademik: [BANK, PLOT("tes_tulis")],
        admin: [s("checkWaiting", "berkas", "kandidat"), s("tellFix", "berkas", "kandidat")],
    },
    first_meet: {
        ketua: [s("attendFirstMeet", "first_meet", "firstmeet", "kalender"), PLENO("tes_tulis")],
        acara: [s("runFirstMeet", "first_meet", "firstmeet", "kalender"), MALAM],
        akademik: [BANK, PLOT("tes_tulis")],
        admin: [s("recordFirstMeet", "first_meet", "firstmeet"), ABSEN],
    },
    tes_tulis: {
        ketua: [s("followNight", "tes_tulis", "tes")],
        acara: [s("runNight", "tes_tulis", "tes")],
        akademik: [s("superviseNight", "tes_tulis", "tes")],
        admin: [s("recordNight", "tes_tulis", "tes")],
    },
    tubes: {
        ketua: [
            s("tubesTeams", "tubes", "tubes"),
            s("tubesFollow", "tubes", "tubes"),
            s("tubesOrder", "tubes", "tubes"),
        ],
        akademik: [
            s("tubesTopics", "tubes", "tubes"),
            s("tubesOrder", "tubes", "tubes"),
            s("tubesFollow", "tubes", "tubes"),
        ],
        admin: [
            s("tubesTeams", "tubes", "tubes"),
            s("tubesFollow", "tubes", "tubes"),
            s("tubesOrder", "tubes", "tubes"),
        ],
        acara: [s("tubesFollow", "tubes", "tubes")],
    },
};
for (const x of ["wawancara", "mengajar"] as const)
    JALAN[x] = {
        ketua: [s("followIv", x, x)],
        acara: [s("runIv", x, x)],
        akademik: [s("followIv", x, x)],
        admin: [s("recordIv", x, x)],
    };

/** Before a stage begins, once the one before it is locked, announced, or over. */
const SIAP: Partial<Record<StageKey, Table>> = {
    first_meet: {
        ...JALAN.first_meet,
        acara: [s("prepFirstMeet", "first_meet", "firstmeet", "kalender"), MALAM],
    },
    tes_tulis: {
        ketua: [PICK("tes_tulis"), PLENO("tes_tulis")],
        acara: [MALAM],
        akademik: [BANK, s("rehearse", "tes_tulis", "tes"), PLOT("tes_tulis")],
        admin: [ABSEN, PICK("tes_tulis")],
    },
    tubes: JALAN.tubes,
};
for (const x of ["wawancara", "mengajar"] as const)
    SIAP[x] = {
        ketua: [s("form", x, x), PICK(x), PLENO(x)],
        acara: [PLENO(x)],
        akademik: [s("form", x, x), PLOT(x)],
        admin: [PICK(x)],
    };

/** Steps the server refuses without one of these rights. */
const BUTUH_HAK: Partial<Record<StepKey, readonly (keyof RecRights)[]>> = {
    seatPanitia: ["board", "seatKetua"],
    checkWaiting: ["documents"],
    tellFix: ["approve"],
    buildBank: ["bank"],
    form: ["bank"],
    finalScore: ["bank"],
    plot: ["plotting"],
    markAbsent: ["attendance"],
    recordFirstMeet: ["attendance"],
    tubesTopics: ["bank"],
    tubesTeams: ["plotting"],
    tubesOrder: ["plotting", "plotPengawas"],
};

const AKHIR = {
    belum: "pnConfirm",
    dikonfirmasi: "pnWait",
    diumumkan: "pnAccounts",
    selesai: "pnClose",
    ditutup: "closed",
} as const satisfies Record<Fakta["akhir"], StepKey>;

function daftarLangkah(where: Where, role: Role, f: Fakta): Baris[] {
    const { stage, phase, over, depan } = where;
    if (f.akhir === "ditutup" || stage === "penerimaan" || f.terkunci.mengajar)
        return f.hak?.accept || f.akhir === "ditutup" ? [s(AKHIR[f.akhir], "penerimaan", "penerimaan")] : [];
    if (stage !== "daftar") {
        const beres = phase === "announced" || f.terkunci[stage] || (stage === "first_meet" && over);
        if (beres) return SIAP[STAGES[STAGES.indexOf(stage) + 1]]?.[role] ?? [];
    }
    const kerja = over ? [] : (JALAN[stage]?.[role] ?? []);
    if (!(CUT_STAGES as readonly string[]).includes(stage)) return kerja;
    const x = stage as CutStage;
    // The page takes no proposal before its own day, nor before the recap was sent.
    const usulBuka = f.cuttingBuka && f.rekap !== false;
    const susulan = (role === "acara" || role === "admin") && depan?.has(`${x}:makeup`);
    const cutting = (key: StepKey): Baris => {
        const a = alamatCutting(x);
        return { key, stage: x, tabs: [a.tab], sub: a.sub };
    };
    return [
        ...kerja,
        ...(susulan ? [s("makeup", x, "plotting", "kalender")] : []),
        ...(f.nilaiFinal === false && x === "tes_tulis"
            ? [{ ...s("finalScore", x, "tes"), sub: "nilai" as const }]
            : []),
        ...(f.hak?.cuttingLock && f.rekap === false && (x === "tubes" || x === "mengajar") ? [s("recap", x, x)] : []),
        ...(usulBuka && f.hak?.cuttingPropose && f.belum !== 0 ? [cutting("cutPropose")] : []),
        ...(usulBuka && f.hak?.cuttingLock ? [cutting("cutLock")] : []),
    ];
}

/** Whether a step is behind this edition already. */
function sudah(b: Baris, where: Where, f: Fakta): boolean {
    if (b.key === "seatPanitia") return f.kursiLengkap;
    if (b.key === "checkWaiting") return f.tunggu === 0;
    if (b.key === "tellFix") return !f.revisi;
    if (b.key === "followReview") return !f.tunggu && !f.revisi;
    if (b.key === "pleno") return !where.depan?.has(`${b.stage}:pleno`);
    return false;
}

/** What this person does now, and what they do after it. */
export function nextSteps(where: Where, role: Role, f: Fakta): { now: Step; others: Step[] } {
    const bisa = daftarLangkah(where, role, f).flatMap((b) => {
        const tab = b.tabs.find((x) => f.tabs.includes(x));
        const boleh = BUTUH_HAK[b.key]?.some((h) => f.hak?.[h]) ?? true;
        return tab && boleh && !sudah(b, where, f)
            ? [{ key: b.key, stage: b.stage, tab, sub: b.sub ?? null } satisfies Step]
            : [];
    });
    const [now = { key: "watchCalendar", stage: where.stage, tab: "kalender", sub: null }, ...others] = bisa as Step[];
    return { now, others };
}

/** What in the calendar a step is about; the evenings of its stage unless named here. */
const JENIS: Partial<Record<StepKey, RecEvent["kind"]>> = {
    watchApplicants: "registration",
    decideExtend: "registration",
    prepReview: "review",
    checkWaiting: "review",
    tellFix: "review",
    followReview: "review",
    buildBank: "pleno",
    pleno: "pleno",
    followPick: "pick",
    makeup: "makeup",
    cutPropose: "cutting",
    cutLock: "cutting",
    pnConfirm: "announcement",
    pnWait: "announcement",
};
/** Registration's own event is one of Berkas's. */
const tahapAcara = (stage: Tahap): StageKey => (stage === "daftar" ? "berkas" : stage);

/** The first event a step is about that is not over yet. */
export function eventStep(x: Step, events: readonly RecEvent[], hariIni: string): RecEvent | null {
    const stage = tahapAcara(x.stage);
    if (x.key === "watchCalendar" || x.key === "seatPanitia" || x.key === "addFromForm") return null;
    const kind = JENIS[x.key] ?? GATHERING[stage];
    const milik = events
        .filter((e) => e.stage === stage && e.kind === kind && e.endsOn >= hariIni)
        .sort((a, b) => (a.startsOn < b.startsOn ? -1 : 1));
    if (!milik.length) return null;
    // An extension is part of the same registration.
    return kind === "registration" ? { ...milik[0], endsOn: milik.at(-1)!.endsOn } : milik[0];
}
