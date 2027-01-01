/**
 * What a CaAs's page says first (mockup 13): one card for the most urgent thing to do now, and where the eight stages
 * stand. Everything else that waits is only a count on its tab. Pure; the page feeds it what the server answered.
 */
import { STAGES, type CandidateStatus, type EnvelopeView, type RecEvent, type StageKey } from "./types.js";

export interface KeadaanCaas {
    status: CandidateStatus;
    stage: StageKey;
    /** Their test room is open */
    ruang: boolean;
    amplop: readonly EnvelopeView[];
    /** Makeup offers waiting for an answer */
    tawar: readonly StageKey[];
    /** Pilih Jadwal is open and nothing is picked */
    pilih: readonly StageKey[];
    /** The Tubes submission is open and not complete */
    tubes: boolean;
}

export interface Sekarang {
    jenis:
        "ruang" | "revisi" | "amplop" | "susulan" | "pilih" | "tubes" | "berhenti" | "mundur" | "diterima" | "tunggu";
    stage?: StageKey;
}

export function sekarang(k: KeadaanCaas): Sekarang {
    if (k.status === "withdrawn") return { jenis: "mundur" };
    const tersegel = k.amplop.find((a) => !a.opened);
    const jalan = k.status !== "out" && k.status !== "accepted";
    if (jalan && k.ruang) return { jenis: "ruang" };
    if (k.status === "revision") return { jenis: "revisi" };
    if (tersegel) return { jenis: "amplop", stage: tersegel.stage };
    if (k.status === "out") return { jenis: "berhenti", stage: k.stage };
    if (k.status === "accepted") return { jenis: "diterima" };
    if (k.tawar[0]) return { jenis: "susulan", stage: k.tawar[0] };
    if (k.pilih[0]) return { jenis: "pilih", stage: k.pilih[0] };
    return { jenis: k.tubes ? "tubes" : "tunggu" };
}

type TahapKey = StageKey | "daftar";
const TAHAP: readonly TahapKey[] = ["daftar", ...STAGES];

interface Tahap {
    key: TahapKey;
    /** `tertutup`: a stage after the one where the journey ended */
    keadaan: "lewat" | "kini" | "nanti" | "berhenti" | "tertutup";
    /** What to date the stage with; null while its dates are not announced (the server leaves them out) */
    acara: Pick<RecEvent, "startsOn" | "endsOn" | "dayStart" | "dayEnd"> | null;
    /** `acara` is the day of the result, not of the stage itself */
    hasil: boolean;
}

/** The kinds that are the stage itself, not the work around it. */
const INTI: readonly RecEvent["kind"][] = [
    "meeting",
    "test",
    "interview",
    "work",
    "presentation",
    "teaching",
    "acceptance",
];

function rentang(es: readonly RecEvent[]): Tahap["acara"] {
    if (!es.length) return null;
    const [a] = es;
    const startsOn = es.reduce((m, e) => (e.startsOn < m ? e.startsOn : m), a.startsOn);
    const endsOn = es.reduce((m, e) => (e.endsOn > m ? e.endsOn : m), a.endsOn);
    const satu = es.length === 1;
    return {
        startsOn,
        endsOn,
        dayStart: satu ? a.dayStart : null,
        dayEnd: satu ? a.dayEnd : null,
    };
}

/** `cur` is the stage the CaAs is on (null: nobody's own journey); `akhir` says how it ended, if it did. */
export function tahapan(events: readonly RecEvent[], cur: TahapKey | null, akhir?: "berhenti" | "selesai"): Tahap[] {
    const terbuka = events.filter((e) => !e.internal);
    const ci = cur ? TAHAP.indexOf(cur) : -1;
    return TAHAP.map((key, i) => {
        const milik = terbuka.filter((e) => (key === "daftar" ? e.gates.includes("daftar") : e.stage === key));
        const inti = key === "daftar" ? milik : milik.filter((e) => INTI.includes(e.kind));
        const umum = milik.filter((e) => e.kind === "announcement");
        const hasil = !inti.length && umum.length > 0;
        const keadaan =
            akhir === "selesai" || i < ci
                ? "lewat"
                : i === ci
                  ? akhir === "berhenti"
                      ? "berhenti"
                      : "kini"
                  : akhir === "berhenti"
                    ? "tertutup"
                    : "nanti";
        return { key, keadaan, acara: rentang(hasil ? umum.slice(0, 1) : inti), hasil };
    });
}
