/** A part of a page before its data is there: loading, or what went wrong with its code and a way to try again. */
import type { ReactNode } from "react";
import type { PollState } from "../../lib/hooks";
import type { Lang } from "../../lib/kelas";
import ErrorView from "../ui/ErrorView";
import StateView from "./StateView";

/** What this view needs to know of a poll */
export type Waited = Pick<PollState<unknown>, "errors" | "updatedAt" | "galat" | "ditolak" | "refresh">;

const RETRY: Record<Lang, string> = { id: "Coba Lagi", en: "Try Again" };

export default function LoadView({
    lang,
    poll,
    loading,
    failed,
    body,
}: {
    lang: Lang;
    poll: Waited;
    /** What is loading, in words, or a skeleton of it */
    loading: ReactNode;
    /** What could not be loaded */
    failed: string;
    /** More about it when the server answered without data */
    body?: string;
}) {
    // One miss is not a failure yet: the poll tries again by itself after two seconds.
    if (poll.updatedAt === null && poll.errors < 2 && !poll.ditolak)
        return typeof loading === "string" ? <StateView kind="loading" title={loading} /> : loading;
    if (poll.galat)
        return (
            <ErrorView
                code={poll.galat}
                lang={lang}
                title={failed}
                actions={poll.galat === 401 ? undefined : false}
                onRetry={poll.galat === 401 ? undefined : poll.refresh}
            />
        );
    return (
        <StateView
            kind="error"
            title={failed}
            body={body}
            action={
                <button type="button" className="btn" onClick={poll.refresh}>
                    {RETRY[lang]}
                </button>
            }
        />
    );
}
