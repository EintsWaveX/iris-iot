/**
 * The scores on the page (prompt 13): the table and the question statistics
 * through the recruitment API, refetched on the `recscore` siaran topic (a
 * void, a freeze, a decided cut), `recroom` (a room finished), `reclive` (a
 * sheet came in) and `recjudge` (the judge answered), never on a timer of
 * their own. A session that ends leaves what is on the page, and typed in it.
 */
import { usePoll } from "../hooks";
import { leaf, recGet } from "./client";
import type { ScoresResponse, StatsResponse } from "./score-api";

/** Every row of the table, with the freeze it comes from; the room filter is the page's. */
export function useScores(enabled: boolean) {
    return usePoll(
        () => leaf(recGet<ScoresResponse>("scores"), true),
        300_000,
        enabled,
        ["recscore", "recroom", "reclive", "recjudge"],
        // During an evening the judge answers all the time.
        3000,
    );
}

/** Per question N, M, p, w and the most picked wrong answer (the bank right). */
export function useScoreStats(enabled: boolean) {
    return usePoll(
        () => leaf(recGet<StatsResponse>("score-stats"), true),
        300_000,
        enabled,
        ["recscore", "recroom"],
        500,
    );
}
