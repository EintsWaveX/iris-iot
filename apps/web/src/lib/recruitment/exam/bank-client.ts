/**
 * The bank on the page: the config, the list and one question
 * through the recruitment API, all refetched at once on the
 * `recbank` siaran topic and never on a timer of their own.
 */
import { usePoll } from "../../hooks";
import { isFail, recGet, type RecResult } from "../client";
import type { ExamConfigResponse, QuestionResponse, QuestionsResponse } from "./bank-api";
import type { ProblemResponse, ProblemsResponse } from "../livecode/problem-api";

/** Only a record that is gone reads as "no data". A session or a right that ended throws: what is being written stays. */
async function leaf<T extends { ok: true }>(p: Promise<RecResult<T>>): Promise<T | null> {
    const r = await p;
    if (!isFail(r)) return r;
    if (r.status === 404) return null;
    throw new Error(String(r.status || 408));
}

/** The parts config, whether it is locked, and the pool counters. */
export function useBankConfig(enabled: boolean) {
    return usePoll(() => leaf(recGet<ExamConfigResponse>("exam-config")), 300_000, enabled, ["recbank"], 500);
}

/** Every question of the edition, without bodies or keys. */
export function useBankQuestions(enabled: boolean) {
    return usePoll(() => leaf(recGet<QuestionsResponse>("questions")), 300_000, enabled, ["recbank"], 500);
}

/** One question with its key and its log. */
export function useBankQuestion(id: number | null, enabled: boolean) {
    return usePoll(
        () => leaf(recGet<QuestionResponse>("question", { id: String(id) })),
        300_000,
        enabled && id !== null,
        ["recbank"],
        500,
        id,
    );
}

/** Every Live Coding problem, without its tests or key. */
export function useProblems() {
    return usePoll(() => leaf(recGet<ProblemsResponse>("problems")), 300_000, true, ["recbank"], 300);
}

/** One Live Coding problem with its hidden tests, its key and the newest check. */
export function useProblem(id: number | null) {
    return usePoll(
        () => leaf(recGet<ProblemResponse>("problem", { id: String(id) })),
        300_000,
        id !== null,
        ["recbank"],
        500,
        id,
    );
}
