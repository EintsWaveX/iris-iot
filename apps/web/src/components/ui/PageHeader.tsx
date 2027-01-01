import type { ReactNode } from "react";

/** A page's title, an optional eyebrow under it (the semester, say), one line of context, and its one primary action (.ph). */
export default function PageHeader({
    title,
    eyebrow,
    context,
    action,
}: {
    title: string;
    eyebrow?: string;
    context?: ReactNode;
    action?: ReactNode;
}) {
    return (
        <header className="ph">
            <div>
                <h1>{title}</h1>
                {eyebrow && <p className="eyebrow">{eyebrow}</p>}
                {context && <p>{context}</p>}
            </div>
            {action}
        </header>
    );
}
