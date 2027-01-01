import type { ReactNode } from "react";

/** Tone plus words: the colour never carries the meaning alone. */
export default function Badge({
    tone,
    children,
}: {
    tone: "muted" | "accent" | "ok" | "warn" | "danger";
    children: ReactNode;
}) {
    return <span className={`badge badge--${tone}`}>{children}</span>;
}
