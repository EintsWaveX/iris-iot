/**
 * The runner's calls to the seat API (EXAM-ENGINE 10.3) in one place: this
 * browser tab's id, check-in, saving an answer, Kumpulkan and the phone
 * hotspot. Reads come from usePoll in the page; these are the writes.
 */
import type { Value } from "../../../lib/recruitment/exam-types";
import type { BonusOffer } from "../../../lib/recruitment/bonus";
import { isFail, recPost } from "../../../lib/recruitment/client";
import type { SaveBody, SaveResult } from "../../../lib/recruitment/seat-answers";
import type { CheckinBody, SeatSelf } from "../../../lib/recruitment/seat-types";

/** Told apart per browser tab, so a second tab or device is noticed (7: ganda) */
function makeTab(): string {
  const mk = () => `t${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
  try {
    const k = "iris-rec-tab";
    const old = sessionStorage.getItem(k);
    if (old && /^[A-Za-z0-9_-]{4,64}$/.test(old)) return old;
    const n = mk();
    sessionStorage.setItem(k, n);
    return n;
  } catch {
    return mk();
  }
}
export const TAB = typeof window === "undefined" ? "ssr" : makeTab();

export const toast = (m: string, tone: "ok" | "warn" | "danger" = "ok") =>
  (window as unknown as { Toast?: { show: (m: string, t: string) => void } }).Toast?.show(m, tone);

export async function postCheckin(
  step: CheckinBody["step"],
  info?: CheckinBody["info"],
): Promise<{ ok: true; seat: SeatSelf } | { ok: false; kode: string }> {
  const r = await recPost<{ ok: true; seat: SeatSelf }>("test-checkin", { step, tab: TAB, info });
  return isFail(r) ? { ok: false, kode: r.kode } : r;
}

/** An AnswerSaver's `send`: a lost connection and a server error are retried; the saver judges a refusal */
async function simpan<V>(aksi: string, b: object): Promise<SaveResult<V>> {
  const r = await recPost<{ ok: true; rev: number; at: number; warn?: "tab_lain" }>(aksi, b);
  if (!isFail(r)) return r;
  // A reply without the API's own body (a proxy's 403 page) reads as data_salah with another status
  const bukanApi = r.kode === "data_salah" && r.status !== 400;
  if (r.kode === "offline" || r.status >= 500 || r.status === 429 || bukanApi)
    return { ok: false, offline: true };
  if ((r.kode as string) === "basi")
    return { ok: false, kode: "basi", value: r.value as V, rev: Number(r.rev) };
  return { ok: false, kode: r.kode };
}

export const sendAnswer = (b: SaveBody) => simpan<Value>("test-answer", b);

/** The code of a Live Coding problem, kept as it is typed; only Submit has it judged */
export const sendDraft = ({ q, value, rev, tab }: SaveBody<{ code: string }>) =>
  simpan<{ code: string }>("lcc-draft", { problemId: q, code: value.code, rev, tab });

export async function submitPart(part: string): Promise<{ ok: boolean; kode?: string }> {
  const r = await recPost<{ ok: true; done: number }>("test-submit", { part });
  return isFail(r) ? { ok: false, kode: r.kode } : { ok: true };
}

/** The bonus round: the part's other questions, dealt once (4 Nov 2026) */
export async function askBonus(
  part: string,
  /** Only count what the seat would get, deal nothing */
  dry = false,
): Promise<{ ok: boolean; kode?: string; status?: number; quote?: BonusOffer }> {
  const r = await recPost<{ ok: true; quote?: BonusOffer }>("test-bonus", {
    part,
    ...(dry ? { dry: true } : {}),
  });
  return isFail(r) ? { ok: false, kode: r.kode, status: r.status } : { ok: true, quote: r.quote };
}

/** The seat saw a warning: it stops coming back with the view (9 Nov 2026) */
export async function ackWarning(id: number): Promise<void> {
  await recPost("test-warning", { id });
}

/** Panggil Asisten: true when the room was told now, false within the same minute, null when it did not go out */
export async function callHelp(): Promise<boolean | null> {
  const r = await recPost<{ ok: true; baru: boolean }>("test-help", {});
  return isFail(r) ? null : r.baru;
}

export async function saveHotspot(
  b: { ssid: string; pass: string } | { clear: true },
): Promise<{ ok: boolean; ssid?: string; kode?: string }> {
  const r = await recPost<{ ok: true; ssid?: string }>("test-hotspot", b);
  return isFail(r) ? { ok: false, kode: r.kode } : r;
}
