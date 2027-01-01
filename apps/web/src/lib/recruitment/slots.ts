/**
 * Pilih Jadwal, pure (PRD 6, Shifts): when a stage's picking window is open,
 * whether a pick or a change request may go through, what Auto Isi does.
 * The API calls these on every write and then does the one thing a pure
 * function cannot, counting seats inside a transaction that holds the slot's
 * row lock. The pages use the same functions for display only.
 *
 * Rulings (docs/recruitment/prompts/STATUS.md, 2026-10-23 and 2026-10-24):
 * first come first served, one open change request at a time, a change is
 * allowed until H-1 23.59 of the candidate's current slot, a requested seat
 * is not held while the request waits, Panitia may go over capacity.
 *
 * Time is WIB (UTC+7). A pick event's `dayStart` is when picking opens on its
 * first day and `dayEnd` when it closes on its last day (exclusive, like
 * eventLive); it is not a daily window.
 */
import { isObj } from "../guards.js";
import { bebas } from "./bebas.js";
import { addDays } from "./calendar.js";
import { tanggalWib } from "./gates.js";
import type { RecEvent, StageKey } from "./types.js";

export interface SlotInfo {
    id: number;
    stage: StageKey;
    /** The test, interview or teaching event the slot belongs to */
    eventId: number | null;
    room: string;
    /** ISO instants */
    startsAt: string;
    endsAt: string;
    capacity: number;
}

const wib = (tanggal: string, jam: string) => new Date(`${tanggal}T${jam}:00+07:00`);

type Jendela = Pick<RecEvent, "startsOn" | "endsOn" | "dayStart" | "dayEnd">;

/** The instants a pick event opens and closes picking. */
export function pickWindow(e: Jendela): { opensAt: Date; closesAt: Date } {
    return {
        opensAt: wib(e.startsOn, e.dayStart ?? "00:00"),
        closesAt: e.dayEnd ? wib(e.endsOn, e.dayEnd) : wib(addDays(e.endsOn, 1), "00:00"),
    };
}

/**
 * The close as people read it. The window shuts at `dayEnd` exclusive, so a
 * 23:59 close shows as 23:59; one at midnight shows as 23:59 the day before.
 */
export function tutupTampil(closesAt: Date | string): Date {
    const t = new Date(closesAt);
    return tanggalWib(t).jam === "00:00" ? new Date(t.getTime() - 60_000) : t;
}

type Peristiwa = Jendela & Pick<RecEvent, "kind" | "stage">;

/** The Pilih Jadwal event of a stage, if the calendar has one. */
export function pickEvent<T extends Pick<RecEvent, "kind" | "stage">>(events: readonly T[], stage: StageKey): T | null {
    return events.find((e) => e.kind === "pick" && e.stage === stage) ?? null;
}

/** Picking is open now: inside the pick event's window. */
export function pickOpen(events: readonly Peristiwa[], stage: StageKey, now: Date): boolean {
    if (bebas()) return true;
    const e = pickEvent(events, stage);
    if (!e) return false;
    const { opensAt, closesAt } = pickWindow(e);
    return now >= opensAt && now < closesAt;
}

/** The WIB date a slot falls on. */
export const slotDate = (s: Pick<SlotInfo, "startsAt">): string => tanggalWib(new Date(s.startsAt)).tanggal;

/** What the committee sets for Plotting (the `plotting` setting). */
export interface PlottingSetting {
    /** The hours and seats a new room starts from */
    mulai: string;
    selesai: string;
    kursi: number;
    kursiSusulan: number;
    /** A change may be asked until 23.59 this many days before the slot */
    ubahHari: number;
    /** The shortest reason for a change */
    alasanMin: number;
    /** Tes Tulis: the Susulan answer is due this many days before, at this hour (the interview stages have it in their template) */
    susulanHari: number;
    susulanJam: number;
}

export const PLOTTING_DEFAULT: PlottingSetting = {
    mulai: "18:30",
    selesai: "21:00",
    kursi: 15,
    kursiSusulan: 10,
    ubahHari: 1,
    alasanMin: 10,
    susulanHari: 1,
    susulanJam: 12,
};
/** The bounds of every number, for the checker and the steppers. */
export const PLOTTING_BATAS = {
    kursi: [1, 200],
    kursiSusulan: [1, 200],
    ubahHari: [1, 14],
    alasanMin: [1, 100],
    susulanHari: [0, 14],
    susulanJam: [0, 23],
} as const satisfies Partial<Record<keyof PlottingSetting, readonly [number, number]>>;

export function checkPlotting(v: unknown): PlottingSetting | null {
    if (!isObj(v)) return null;
    const s = { ...PLOTTING_DEFAULT, ...v } as PlottingSetting;
    const jam = (x: unknown) => typeof x === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(x);
    if (!jam(s.mulai) || !jam(s.selesai) || s.selesai <= s.mulai) return null;
    const { mulai, selesai } = s;
    const out = { mulai, selesai } as PlottingSetting;
    for (const [k, [lo, hi]] of Object.entries(PLOTTING_BATAS)) {
        const n = s[k as keyof typeof PLOTTING_BATAS];
        if (!Number.isInteger(n) || n < lo || n > hi) return null;
        out[k as keyof typeof PLOTTING_BATAS] = n;
    }
    return out;
}

/** With 1 day, H-1 23.59 is the last minute: changes stop at the start of the slot's own day. */
export const changeCutoff = (s: Pick<SlotInfo, "startsAt">, hari = 1): Date =>
    wib(addDays(slotDate(s), 1 - hari), "00:00");

export const canChange = (s: Pick<SlotInfo, "startsAt">, now: Date, hari = 1): boolean =>
    bebas() || now < changeCutoff(s, hari);

type Hari = Pick<RecEvent, "kind" | "stage" | "startsOn" | "endsOn">;
const diHari = (e: Hari, hari: string) => hari >= e.startsOn && hari <= e.endsOn;

/** A room on a Susulan day of its stage: the committee seats people there, nobody picks it. */
export const slotSusulan = (s: Pick<SlotInfo, "stage" | "startsAt">, events: readonly Hari[]): boolean =>
    events.some((e) => e.kind === "makeup" && e.stage === s.stage && diHari(e, slotDate(s)));

/** The event an evening belongs to: the stage's one on that day, else its first test, interview or teaching. */
export function slotAcara(stage: StageKey, startsAt: Date, events: readonly (Hari & { id: number })[]): number | null {
    const kerja = events.filter((e) => e.stage === stage && ["test", "interview", "teaching"].includes(e.kind));
    const susulan = events.filter((e) => e.stage === stage && e.kind === "makeup");
    const hari = tanggalWib(startsAt).tanggal;
    return ([...kerja, ...susulan].find((e) => diHari(e, hari)) ?? kerja[0])?.id ?? null;
}

/** Whether a room may be picked, asked for or filled by Auto Isi. Free mode offers every room. */
export const bisaDipilih = (s: Pick<SlotInfo, "stage" | "startsAt">, events: readonly Hari[], now: Date): boolean =>
    bebas() || (!slotSusulan(s, events) && new Date(s.startsAt) > now);

/**
 * Whether a slot's button is locked on the picker: a full slot, or the one the CaAs already holds. Free mode
 * (Mode Latihan) opens a full slot too, since the server will take the pick; the held slot stays locked.
 */
export const slotTerkunci = (full: boolean, mine: boolean | undefined): boolean => !!mine || (full && !bebas());

/** Whether asking for a change is locked: past the cutoff, except in free mode. */
export const perubahanTerkunci = (lewat: boolean): boolean => lewat && !bebas();

/** Whether the picker of a stage shows: the envelope that unlocks it is opened and Lolos (no spoilers). Free mode shows it always. */
export const pilihTampil = (sudahDibuka: boolean): boolean => sudahDibuka || bebas();

export const seatsLeft = (s: Pick<SlotInfo, "capacity">, taken: number): number => Math.max(0, s.capacity - taken);

type PickError = "jendela_tutup" | "sudah_pilih" | "penuh" | "slot_salah" | "bukan_peserta";

interface PickInput {
    open: boolean;
    /** The candidate is in this stage (standing.ts) */
    eligible: boolean;
    hasPick: boolean;
    slot: SlotInfo | null;
    stage: StageKey;
    /** Seats taken now, read under the slot's row lock */
    taken: number;
}

/** Whether a candidate may take this seat. The order is the order of the answers the page can act on. */
export function judgePick(i: PickInput): "ok" | PickError {
    // Free mode (Mode Latihan): only a slot that does not exist, or is of another stage, still refuses.
    if (bebas()) return !i.slot || i.slot.stage !== i.stage ? "slot_salah" : "ok";
    if (!i.eligible) return "bukan_peserta";
    if (!i.slot || i.slot.stage !== i.stage) return "slot_salah";
    if (!i.open) return "jendela_tutup";
    if (i.hasPick) return "sudah_pilih";
    if (i.taken >= i.slot.capacity) return "penuh";
    return "ok";
}

type ChangeError = "belum_memilih" | "lewat_batas" | "sudah_ada_permintaan" | "slot_sama" | "slot_salah" | "penuh";

interface ChangeInput {
    now: Date;
    from: SlotInfo | null;
    to: SlotInfo | null;
    hasOpen: boolean;
    /** Seats taken in the target at the moment of asking */
    takenTo: number;
    /** How many days before the slot asking ends; 1 when left out */
    ubahHari?: number;
}

/** Whether a candidate may ask for another slot. The seat is checked now and not held. */
export function judgeChange(i: ChangeInput): "ok" | ChangeError {
    // Free mode: no pick yet, a late change, an open request and a full target all go through.
    if (bebas()) {
        if (!i.to || (i.from && i.to.stage !== i.from.stage)) return "slot_salah";
        if (i.from && i.to.id === i.from.id) return "slot_sama";
        return "ok";
    }
    if (!i.from) return "belum_memilih";
    if (!canChange(i.from, i.now, i.ubahHari)) return "lewat_batas";
    if (i.hasOpen) return "sudah_ada_permintaan";
    if (!i.to || i.to.stage !== i.from.stage) return "slot_salah";
    if (i.to.id === i.from.id) return "slot_sama";
    if (new Date(i.to.startsAt) <= i.now) return "slot_salah"; // over, or already running
    if (i.takenTo >= i.to.capacity) return "penuh";
    return "ok";
}

/** Approving a request needs a seat unless Panitia confirm going over; declining never does. */
export function judgeDecision(i: { approve: boolean; capacity: number; taken: number; over: boolean }): "ok" | "penuh" {
    if (!i.approve || i.over) return "ok";
    return i.taken >= i.capacity ? "penuh" : "ok";
}

interface FillSlot extends SlotInfo {
    /** Seats already taken, picks included */
    taken: number;
}

/**
 * Auto Isi: those who did not pick, in NIM order, each into the room with the
 * most seats free (ties go to the earlier slot id). Deterministic for the same
 * input whatever order it arrives in. The caller passes only people without
 * a seat and the real counts, so earlier picks are never touched. Whoever
 * finds every room full comes back in `left`.
 */
export function autoFill(
    candidates: readonly { id: number; nim: string }[],
    slots: readonly FillSlot[],
): { placed: { candidateId: number; slotId: number }[]; left: number[] } {
    const bebas = new Map(slots.map((s) => [s.id, s.capacity - s.taken]));
    const urut = [...slots].sort((a, b) => a.id - b.id);
    const orang = [...candidates].sort((a, b) => (a.nim < b.nim ? -1 : a.nim > b.nim ? 1 : a.id - b.id));
    const placed: { candidateId: number; slotId: number }[] = [];
    const left: number[] = [];
    for (const c of orang) {
        let pilih: FillSlot | null = null;
        for (const s of urut) {
            const sisa = bebas.get(s.id) ?? 0;
            if (sisa > 0 && (!pilih || sisa > (bebas.get(pilih.id) ?? 0))) pilih = s;
        }
        if (!pilih) {
            left.push(c.id);
            continue;
        }
        bebas.set(pilih.id, (bebas.get(pilih.id) ?? 0) - 1);
        placed.push({ candidateId: c.id, slotId: pilih.id });
    }
    return { placed, left };
}
