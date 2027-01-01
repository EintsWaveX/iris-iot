import type { ReactNode } from "react";

/** The strip above a table: search, the status filter with its counts, a group filter (.fb). */
export default function FilterBar({ children }: { children: ReactNode }) {
    return <div className="fb">{children}</div>;
}
