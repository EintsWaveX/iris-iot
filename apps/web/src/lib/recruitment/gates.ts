/**
 * The calendar drives the flow (ARCHITECTURE 4): every window recruitment
 * opens or closes is computed here from the events, never from a separate
 * switch. The API calls the same functions on every write that depends on a
 * window; the pages use them for display only.
 *
 * Time is WIB (UTC+7, no daylight saving). Dates are "YYYY-MM-DD" and times
 * "HH:MM", compared as strings.
 *
 * Two readings of a gate:
 * - gateOpen: the date alone. Daftar, Berkas review and the exam day.
 * - gateLive: the date and the event's daily window (First Meet's QR is
 *   only live 18.30 to 21.00). An event without a window is live all day.
 */
import { bebas } from "./bebas.js";
import { addDays } from "./calendar.js";
import type {
    CandidateSlotsStage,
    CandidateStatus,
    GateKey,
    Phase,
    RecEvent,
    SlotSeat,
    StageKey,
    Viewer,
} from "./types.js";

const WIB_MS = 7 * 3_600_000;

/** The date and the time of day in WIB. */
export function tanggalWib(now: Date): { tanggal: string; jam: string } {
    const iso = new Date(now.getTime() + WIB_MS).toISOString();
    return { tanggal: iso.slice(0, 10), jam: iso.slice(11, 16) };
}

type Rentang = Pick<RecEvent, "startsOn" | "endsOn">;
type Jendela = Rentang & Pick<RecEvent, "dayStart" | "dayEnd">;

const dalamRentang = (e: Rentang, tanggal: string) => e.startsOn <= tanggal && e.endsOn >= tanggal;

/** Running now: today is one of its days and, with a window, the time is inside it. */
export function eventLive(e: Jendela, now: Date): boolean {
    const { tanggal, jam } = tanggalWib(now);
    if (!dalamRentang(e, tanggal)) return false;
    return !e.dayStart || !e.dayEnd || (jam >= e.dayStart && jam < e.dayEnd);
}

/**
 * How many days ahead an Asisten may prepare an event (the QR wall, the form link),
 * instead of only while it runs (user, 2026-11-03). Candidates never get this window.
 */
const ASISTEN_LEAD_DAYS = 3;

/** Not over yet and starting within `days` days (or already running): open for the Asisten to prepare. */
export function eventSegera(e: Jendela, now: Date, days = ASISTEN_LEAD_DAYS): boolean {
    // Free mode (Mode Latihan): any event may be prepared, past or far off.
    if (bebas()) return true;
    return !eventEnded(e, now) && e.startsOn <= addDays(tanggalWib(now).tanggal, days);
}

/** The kinds that are an evening people come to; registration, announcements, picks, reviews, plenos and cuttings are not. */
const KIND_HADIR: readonly string[] = ["meeting", "test", "makeup", "interview", "work", "presentation", "teaching"];

/** Whether a QR and a Kehadiran list make sense for the event: public, a gathering or opened with the qr gate. */
export const eventHadir = (e: Pick<RecEvent, "kind" | "gates" | "internal">): boolean =>
    !e.internal && (KIND_HADIR.includes(e.kind) || e.gates.includes("qr"));

/**
 * Attendance at the END of a gathering (the user, 4 Nov 2026: "absensi di akhir acara, bukan di awal").
 * First Meet and the other open gatherings take their QR in the last minutes (the `kehadiran` setting) of each
 * day's window, or sooner when Panitia open it by hand. Exams, interviews, teaching and Tubes
 * evenings are unchanged: there the check-in is also how a person gets in.
 */
/** The default of that setting. */
export const AKHIR_MENIT = 30;
const KIND_AKHIR: readonly string[] = ["meeting", "presentation"];
export const absensiAkhir = (e: Pick<RecEvent, "kind" | "gates" | "internal">): boolean =>
    eventHadir(e) && KIND_AKHIR.includes(e.kind);

/** The time of day (HH:MM, WIB) the closing window opens, or null for an event with no window. */
export function absensiBukaJam(e: Pick<RecEvent, "dayEnd">, menit: number): string | null {
    if (!e.dayEnd) return null;
    const [h, m] = e.dayEnd.split(":").map(Number);
    const t = Math.max(0, h * 60 + m - menit);
    return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/**
 * Whether the QR and the typed code count right now: the event is running and, for a gathering,
 * it is inside its closing window or Panitia opened it early (`manual`).
 */
export function absensiBuka(
    e: Jendela & Pick<RecEvent, "kind" | "gates" | "internal">,
    now: Date,
    manual: boolean,
    menit: number,
): boolean {
    if (bebas()) return true;
    if (!eventLive(e, now)) return false;
    if (!absensiAkhir(e) || manual) return true;
    const dari = absensiBukaJam(e, menit);
    return dari === null || tanggalWib(now).jam >= dari;
}

/** Over: past its last day, or past its window's end on that day. */
export function eventEnded(e: Jendela, now: Date): boolean {
    const { tanggal, jam } = tanggalWib(now);
    if (tanggal > e.endsOn) return true;
    return tanggal === e.endsOn && !!e.dayEnd && jam >= e.dayEnd;
}

/** The events on today's date, in calendar order. */
export function eventsToday<T extends Rentang & Pick<RecEvent, "sort">>(events: readonly T[], now: Date): T[] {
    const { tanggal } = tanggalWib(now);
    return events.filter((e) => dalamRentang(e, tanggal)).sort((a, b) => a.sort - b.sort);
}

type DenganGerbang = Jendela & Pick<RecEvent, "gates" | "stage">;

function cocok(e: DenganGerbang, gate: GateKey, stage?: StageKey) {
    return e.gates.includes(gate) && (!stage || e.stage === stage);
}

/** True while an event carrying the gate has today among its days. */
export function gateOpen(events: readonly DenganGerbang[], gate: GateKey, now: Date, stage?: StageKey): boolean {
    const { tanggal } = tanggalWib(now);
    return events.some((e) => cocok(e, gate, stage) && dalamRentang(e, tanggal));
}

/** gateOpen, narrowed by the event's daily window. */
export function gateLive(events: readonly DenganGerbang[], gate: GateKey, now: Date, stage?: StageKey): boolean {
    // Free mode: any event that carries the gate, whatever the day and the hour.
    return events.some((e) => cocok(e, gate, stage) && (bebas() || eventLive(e, now)));
}

/**
 * The instant a gate that is open now closes: 00.00 WIB after the last day
 * of the run of events that carry it back to back (Open then Extend count as
 * one registration). Null when the gate is closed.
 */
export function gateClosesAt(
    events: readonly DenganGerbang[],
    gate: GateKey,
    now: Date,
    stage?: StageKey,
): string | null {
    const { tanggal } = tanggalWib(now);
    const milik = events.filter((e) => cocok(e, gate, stage));
    const buka = milik.filter((e) => dalamRentang(e, tanggal));
    if (!buka.length) return null;
    let akhir = buka.reduce((m, e) => (e.endsOn > m ? e.endsOn : m), buka[0].endsOn);
    for (let lagi = true; lagi;) {
        lagi = false;
        for (const e of milik) {
            if (e.startsOn <= addDays(akhir, 1) && e.endsOn > akhir) {
                akhir = e.endsOn;
                lagi = true;
            }
        }
    }
    return new Date(`${addDays(akhir, 1)}T00:00:00+07:00`).toISOString();
}

/** How far along a stage the kind of event shows; pleno is internal talk and counts for none. */
const PERAN: Partial<Record<RecEvent["kind"], Phase>> = {
    registration: "open",
    meeting: "open",
    test: "open",
    makeup: "open",
    interview: "open",
    work: "open",
    presentation: "open",
    teaching: "open",
    review: "review",
    cutting: "cutting",
    announcement: "announced",
    acceptance: "announced",
};
const URUTAN: Phase[] = ["before", "open", "review", "cutting", "announced"];

/**
 * Where a stage stands: the furthest role among its events that have
 * started (open, then review, then cutting), or announced once the
 * Pengumuman has started. Before any of them starts, before.
 */
export function phaseOf(
    events: readonly Pick<RecEvent, "stage" | "kind" | "startsOn">[],
    stage: StageKey,
    now: Date,
): Phase {
    const { tanggal } = tanggalWib(now);
    let fase: Phase = "before";
    for (const e of events) {
        const peran = PERAN[e.kind];
        if (e.stage !== stage || !peran || e.startsOn > tanggal) continue;
        if (URUTAN.indexOf(peran) > URUTAN.indexOf(fase)) fase = peran;
    }
    return fase;
}

/**
 * What a viewer may see on the calendar. The Panitia (and hakPenuh) see
 * everything. Everyone else sees public events only, never an internal one;
 * a candidate also sees the events they are plotted into or were offered
 * (audience own and offered), by id.
 */
export function visibleEvents<T extends Pick<RecEvent, "id" | "internal" | "audience">>(
    events: readonly T[],
    viewer: Viewer,
): T[] {
    if (viewer.full || viewer.kind === "panitia") return [...events];
    const own = viewer.kind === "candidate" ? (viewer.ownEventIds ?? []) : [];
    return events.filter((e) => !e.internal && (e.audience === "all" || own.includes(e.id)));
}

/**
 * The next event a candidate (or anyone) can be told about: the first public
 * event, or own slot, that has not ended. One running now counts.
 */
export function nextPublicEvent<T extends Jendela & Pick<RecEvent, "id" | "internal" | "audience" | "sort">>(
    events: readonly T[],
    now: Date,
    ownEventIds?: readonly number[],
): T | null {
    const viewer: Viewer = ownEventIds ? { kind: "candidate", ownEventIds } : { kind: "visitor" };
    const naik = visibleEvents(events, viewer)
        .filter((e) => !eventEnded(e, now))
        .sort((a, b) => (a.startsOn < b.startsOn ? -1 : a.startsOn > b.startsOn ? 1 : a.sort - b.sort));
    return naik[0] ?? null;
}

/** The Berikutnya card points a candidate at the next event; a cut candidate has none. */
export function showsNextCard(status: CandidateStatus | null | undefined): boolean {
    return status !== "out";
}

/**
 * Has this event's stage begun? Then editing or deleting it needs a
 * confirmation and is written to rec_event_log (PRD 3). True once the event's
 * own first day came, or once its stage left "before".
 */
export function tahapSudahMulai(
    events: readonly Pick<RecEvent, "stage" | "kind" | "startsOn">[],
    e: Pick<RecEvent, "stage" | "startsOn">,
    now: Date,
): boolean {
    if (e.startsOn <= tanggalWib(now).tanggal) return true;
    return !!e.stage && phaseOf(events, e.stage, now) !== "before";
}

/**
 * The stages a candidate already picked a slot in. Their Pilih Jadwal window has nothing left to tell
 * them, so the Berikutnya card skips it (2026-11-07: it kept offering "Pilih Jadwal Tes Tulis" after a pick).
 */
export function pickedStages(stages: readonly Pick<CandidateSlotsStage, "stage" | "mine">[]): Set<StageKey> {
    return new Set(stages.filter((x) => x.mine).map((x) => x.stage));
}

/**
 * The candidate's own next slot: the earliest of the slots they picked or were placed in that has not
 * ended yet. It is what the Berikutnya card shows in place of the shared Pilih Jadwal window.
 */
export function ownNextSlot(
    stages: readonly Pick<CandidateSlotsStage, "stage" | "mine" | "slots">[],
    now: Date,
): { stage: StageKey; slot: SlotSeat } | null {
    let best: { stage: StageKey; slot: SlotSeat } | null = null;
    for (const st of stages) {
        if (!st.mine) continue;
        const slot = st.slots.find((x) => x.id === st.mine!.slotId);
        if (!slot || Date.parse(slot.endsAt) <= now.getTime()) continue;
        if (!best || Date.parse(slot.startsAt) < Date.parse(best.slot.startsAt)) best = { stage: st.stage, slot };
    }
    return best;
}
