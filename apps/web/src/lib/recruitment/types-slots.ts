/**
 * Pilih Jadwal: slots, changes, and the Panitia's Plotting board.
 */
// ===== Imports =====

import type { PlottingSetting } from "./slots.js";
import type { StageKey } from "./types-edition.js";

// ===== Types =====

export type SlotVia = (typeof SLOT_VIA)[number];

export type SlotChangeStatus = (typeof SLOT_CHANGE_STATUS)[number];

/** A seat count in a slot, with no names. */
export interface SlotSeat {
    id: number;
    stage: StageKey;
    eventId: number | null;
    room: string;
    startsAt: string;
    endsAt: string;
    capacity: number;
    taken: number;
}

export interface PickWindowInfo {
    stage: StageKey;
    eventId: number;
    opensAt: string;
    closesAt: string;
    open: boolean;
}

interface MySlotChange {
    id: number;
    toSlot: number | null;
    reason: string;
    status: SlotChangeStatus;
    /** What Panitia wrote when declining */
    note: string | null;
    decidedAt: string | null;
}

/** What one stage's Pilih Jadwal looks like to the candidate who is in it. */
export interface CandidateSlotsStage {
    stage: StageKey;
    /** Null when the stage has no Pilih Jadwal: the Panitia gave the seat */
    window: PickWindowInfo | null;
    slots: SlotSeat[];
    mine: { slotId: number; via: SlotVia; at: string } | null;
    /** When asking for another slot ends (H-1 23.59 unless the committee set more days); an ISO instant */
    changeUntil: string | null;
    canChange: boolean;
    /** The shortest reason a request takes */
    alasanMin: number;
    /** Their latest request, open or decided */
    change: MySlotChange | null;
    /** Their attendance at this stage is in (a test scan does not count) */
    hadir: boolean;
    /** Mengajar with a seat: minutes to come early, late before they are out, and before which to excuse */
    tata?: { datang: number; late: number; excuse: number; bukti: boolean };
}

/** GET slots (a candidate): stages they may pick in; no other candidate's name or number ever. */
export interface CandidateSlotsResponse {
    ok: true;
    stages: CandidateSlotsStage[];
    now: string;
}

/** The Panitia board. */
interface BoardSeat {
    candidateId: number;
    nim: string;
    kode: string | null;
    nama: string;
    via: SlotVia;
    /** Another slot (any stage) the same candidate holds at the same time, if any */
    clash?: { stage: StageKey; room: string; startsAt: string; endsAt: string } | null;
}

export interface BoardRequest {
    id: number;
    candidateId: number;
    nim: string;
    kode: string | null;
    nama: string;
    fromSlot: number | null;
    toSlot: number | null;
    reason: string;
    status: SlotChangeStatus;
    note: string | null;
    createdAt: string;
    /** The code of the Asisten who decided */
    decidedBy: string | null;
    decidedAt: string | null;
}

export interface PlotBoardResponse {
    ok: true;
    stage: StageKey;
    window: PickWindowInfo | null;
    slots: (SlotSeat & { susulan: boolean; seats: BoardSeat[] })[];
    /** In the stage with no seat yet */
    unplaced: { candidateId: number; nim: string; kode: string | null; nama: string }[];
    requests: BoardRequest[];
    /** The committee's rules: what a new room starts from */
    aturan: PlottingSetting;
    now: string;
}

export interface SlotAutofillResponse {
    ok: true;
    placed: number;
    left: number;
    /** ISO instant that names this run, for one Urungkan */
    at: string | null;
}

// ===== Constants =====

/** Who put a candidate in a slot: themself, Auto Isi, or Panitia. */
export const SLOT_VIA = ["self", "auto", "panitia"] as const;

export const SLOT_CHANGE_STATUS = ["open", "approved", "declined", "withdrawn"] as const;
