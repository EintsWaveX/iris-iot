/**
 * The phone's bottom bar (mockup 01-shell .tabbar): below 700px the header's links move here, each with an icon, and Lab
 * opens the Lab menu as a sheet above it. HeaderFrame renders it, so it shares the header's links and open menu.
 */
import type { ComponentType, ReactNode } from "react";
import {
    BookOpenIcon,
    BroadcastIcon,
    CalendarBlankIcon,
    ClipboardTextIcon,
    ExamIcon,
    FlaskIcon,
    HouseIcon,
    ListNumbersIcon,
    SlidersHorizontalIcon,
    SquaresFourIcon,
    type IconProps,
} from "@phosphor-icons/react";
import { isActive, type NavLink } from "./nav";
import type { HeaderLink } from "./SiteHeader";

const ICON: Record<string, ComponentType<IconProps>> = {
    "/": HouseIcon,
    "/session": BroadcastIcon,
    "/preparation": ClipboardTextIcon,
    "/grading": ExamIcon,
    "/schedule": CalendarBlankIcon,
    "/dashboard": SquaresFourIcon,
    "/modules": BookOpenIcon,
    "/recruitment": HouseIcon,
    "/recruitment/panel": SlidersHorizontalIcon,
    "/recruitment?tab=jadwal": CalendarBlankIcon,
    "/recruitment#tahapan": ListNumbersIcon,
};

export default function TabBar({
    label,
    nav,
    current,
    mark,
    lab,
}: {
    label: string;
    nav: HeaderLink[];
    current: string;
    /** The link's badge or dot, as the header draws it */
    mark: (link: NavLink) => ReactNode;
    /** The Lab button: its label, current when a Lab page is on screen, its menu props and its dot */
    lab?: { label: string; here: boolean; button: object; dot?: ReactNode };
}) {
    return (
        <nav className="tabbar" aria-label={label}>
            {nav.map((l) => {
                const Icon = ICON[l.path] ?? BookOpenIcon;
                return (
                    <a
                        key={l.path}
                        href={l.href}
                        aria-current={isActive(l.path, current) ? "page" : undefined}
                        onClick={l.onClick}
                    >
                        <Icon aria-hidden="true" />
                        {l.label}
                        {mark(l)}
                    </a>
                );
            })}
            {lab && (
                <button type="button" aria-current={lab.here ? "page" : undefined} {...lab.button}>
                    <FlaskIcon aria-hidden="true" />
                    {lab.label}
                    {lab.dot}
                </button>
            )}
        </nav>
    );
}
