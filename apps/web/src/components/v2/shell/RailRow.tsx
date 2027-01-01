import type { ReactNode } from "react";

/**
 * One alert in the rail under the header (mockup 01-shell .rail__in): an icon, the point in bold, a line of detail, then
 * its actions. AlertRail shows the first in full and folds the rest behind one button. The tone colours the icon.
 */
export default function RailRow({
    icon,
    title,
    text,
    tone = "warn",
    role = "status",
    className,
    children,
}: {
    icon: ReactNode;
    title: ReactNode;
    text?: ReactNode;
    tone?: "warn" | "ok" | "danger" | "info";
    role?: "status" | "alert";
    className?: string;
    children?: ReactNode;
}) {
    return (
        <div className={className ? `wrap rail__in ${className}` : "wrap rail__in"} data-tone={tone} role={role}>
            {icon}
            <p>
                <b>{title}</b>
                {text ? (
                    <>
                        {" "}
                        <span>{text}</span>
                    </>
                ) : null}
            </p>
            {children}
        </div>
    );
}
