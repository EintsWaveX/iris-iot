import type { ReactNode } from "react";
import { CircleNotchIcon, LockSimpleIcon, TrayIcon, WarningCircleIcon } from "@phosphor-icons/react";

const ICON = {
    empty: TrayIcon,
    loading: CircleNotchIcon,
    error: WarningCircleIcon,
    forbidden: LockSimpleIcon,
};

/** Stands in for a table in the same box: one message and at most one action. */
export default function StateView(props: {
    kind: "empty" | "loading" | "error" | "forbidden";
    title: string;
    body?: string;
    action?: ReactNode;
}) {
    const Icon = ICON[props.kind];
    return (
        <div className={`sv sv--${props.kind}`} aria-busy={props.kind === "loading" || undefined}>
            <div>
                <Icon aria-hidden="true" />
                <h2>{props.title}</h2>
                {props.body && <p>{props.body}</p>}
                {props.action}
            </div>
        </div>
    );
}
