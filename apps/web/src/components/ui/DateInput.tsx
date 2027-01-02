/**
 * A date, a time or both. It is typed as in any browser field, or picked from IRIS's own month and clock, which open
 * from the button at its end. The value is the input's own: "2027-01-02", "08:30" or "2027-01-02T08:30".
 */

// ===== Imports =====
import { flushSync } from "react-dom";
import { useState, type ComponentProps, type KeyboardEvent } from "react";
import { CalendarBlankIcon, CaretLeftIcon, CaretRightIcon, ClockIcon } from "@phosphor-icons/react";
import { dict, localeOf, pageLang } from "../../lib/app";
import { jamServer } from "../../lib/clock";
import { addDays, layoutMonth } from "../../lib/recruitment/calendar";
import { hariIniWib } from "../../lib/schedule/timetable";
import Popover from "./Popover";

// ===== Types =====
type Props = Omit<ComponentProps<"input">, "type" | "value" | "min" | "max" | "onChange"> & {
    type: "date" | "time" | "datetime-local";
    value: string;
    min?: string;
    max?: string;
    onChange(value: string): void;
};

// ===== Constants =====
const T = dict({
    id: {
        date: "Pilih tanggal",
        time: "Pilih jam",
        prev: "Bulan sebelumnya",
        next: "Bulan berikutnya",
        today: "Hari Ini",
        hour: "Jam",
        minute: "Menit",
    },
    en: {
        date: "Pick a date",
        time: "Pick a time",
        prev: "Previous month",
        next: "Next month",
        today: "Today",
        hour: "Hour",
        minute: "Minute",
    },
});
const CELL =
    "grid place-items-center h-10 max-tablet:h-9 p-0 border-0 rounded-ctl bg-transparent text-text font-mono cursor-pointer hover:bg-surface-1 aria-pressed:bg-accent aria-pressed:text-accent-ink aria-pressed:font-bold focus-visible:outline-2 focus-visible:outline-focus disabled:text-faint disabled:cursor-not-allowed disabled:hover:bg-transparent";
const two = (n: number) => String(n).padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, i) => two(i));
const MINUTES = Array.from({ length: 12 }, (_, i) => two(i * 5));

// ===== Helpers =====
/** Arrow keys walk the buttons of one group: by one, or by a row where the group has rows. */
function walk(e: KeyboardEvent<HTMLElement>, row: number) {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -row, ArrowDown: row }[e.key];
    if (!by) return;
    e.preventDefault();
    const all = [...e.currentTarget.querySelectorAll("button")];
    all[all.indexOf(e.target as HTMLButtonElement) + by]?.focus();
}

const dayName = (date: string, as: Intl.DateTimeFormatOptions) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString(localeOf(pageLang()), { ...as, timeZone: "UTC" });

// ===== Component =====
export default function DateInput({ type, value, min, max, onChange, className, ...rest }: Props) {
    const t = T[pageLang()];
    const [open, setOpen] = useState(false);
    const Icon = type === "time" ? ClockIcon : CalendarBlankIcon;
    const [date, time] = type === "time" ? ["", value] : value.split("T");
    return (
        <span className="relative block w-full min-w-0">
            <input
                {...rest}
                type={type}
                value={value}
                min={min}
                max={max}
                className={`peer pr-11! [&::-webkit-calendar-picker-indicator]:hidden ${value ? "not-focus:text-transparent!" : ""} ${className ?? ""}`}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={(e) => {
                    // The keys that would open the browser's own picker
                    if (e.key !== " " && e.key !== "F4" && !(e.altKey && e.key === "ArrowDown")) return;
                    e.preventDefault();
                    setOpen(true);
                }}
            />
            {/* At rest the day is written out: a browser set to English shows 3 December as 12/03 */}
            {value && (
                <span
                    className="absolute inset-y-0 left-3 right-11 flex items-center font-normal whitespace-nowrap overflow-hidden pointer-events-none peer-focus:hidden peer-disabled:opacity-60"
                    aria-hidden="true"
                >
                    {[
                        date && dayName(date, { weekday: "short", day: "numeric", month: "short", year: "numeric" }),
                        time,
                    ]
                        .filter(Boolean)
                        .join(" · ")}
                </span>
            )}
            <Popover
                align="end"
                label={type === "time" ? t.time : t.date}
                open={open}
                onOpenChange={setOpen}
                trigger={
                    <button
                        type="button"
                        disabled={rest.disabled}
                        aria-label={type === "time" ? t.time : t.date}
                        className="absolute right-0 top-0 grid place-items-center size-11 p-0 border-0 rounded-ctl bg-transparent text-muted cursor-pointer hover:text-accent-bright focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                        <Icon className="size-5" aria-hidden="true" />
                    </button>
                }
            >
                <div className="flex flex-wrap gap-5">
                    {type !== "time" && (
                        <Month
                            value={date}
                            min={min?.slice(0, 10)}
                            max={max?.slice(0, 10)}
                            onPick={(d) => {
                                onChange(type === "date" ? d : `${d}T${time || "00:00"}`);
                                if (type === "date") setOpen(false);
                            }}
                        />
                    )}
                    {type !== "date" && (
                        <Clock
                            value={time ?? ""}
                            first={type === "time"}
                            onPick={(j, done) => {
                                onChange(type === "time" ? j : `${date || hariIniWib(jamServer())}T${j}`);
                                if (done) setOpen(false);
                            }}
                        />
                    )}
                </div>
            </Popover>
        </span>
    );
}

// ===== Parts =====
function Month(p: { value: string; min?: string; max?: string; onPick(date: string): void }) {
    const t = T[pageLang()];
    const today = hariIniWib(jamServer());
    const [month, setMonth] = useState((p.value || p.min || today).slice(0, 7));
    const days = layoutMonth([], month).weeks.flatMap((w) => w.days);
    const out = (d: string) => (!!p.min && d < p.min) || (!!p.max && d > p.max);
    /** The one day Tab stops at; the arrows walk from there */
    const stop =
        [p.value, today].find((d) => d.startsWith(month) && !out(d)) ??
        days.find((d) => d.inMonth && !out(d.date))?.date;
    const beside = (by: 1 | -1) => addDays(`${month}-${by > 0 ? "28" : "01"}`, by > 0 ? 7 : -1).slice(0, 7);
    return (
        <div
            className="grid gap-2"
            onKeyDown={(e) => {
                const by = e.key === "PageDown" ? 1 : e.key === "PageUp" ? -1 : 0;
                if (!by) return;
                e.preventDefault(); // or the page behind scrolls, and the month with it
                const next = beside(by);
                if ((p.max && `${next}-01` > p.max) || (p.min && `${next}-31` < p.min)) return;
                const here = e.currentTarget;
                flushSync(() => setMonth(next));
                here.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
            }}
        >
            <div className="flex items-center gap-1">
                <b className="flex-1 pl-2">{dayName(`${month}-01`, { month: "long", year: "numeric" })}</b>
                <button
                    type="button"
                    className="icon-btn icon-btn--sm"
                    aria-label={t.prev}
                    onClick={() => setMonth(beside(-1))}
                >
                    <CaretLeftIcon aria-hidden="true" />
                </button>
                <button
                    type="button"
                    className="icon-btn icon-btn--sm"
                    aria-label={t.next}
                    onClick={() => setMonth(beside(1))}
                >
                    <CaretRightIcon aria-hidden="true" />
                </button>
            </div>
            <div
                className="grid grid-cols-[repeat(7,2.5rem)] gap-0.5"
                role="group"
                aria-label={t.date}
                onKeyDown={(e) => walk(e, 7)}
            >
                {days.slice(0, 7).map((d) => (
                    <span
                        key={d.date}
                        className="grid place-items-center h-8 text-muted text-[0.85rem]"
                        aria-hidden="true"
                    >
                        {dayName(d.date, { weekday: "short" })}
                    </span>
                ))}
                {days.map((d, i) => (
                    <button
                        // By place, not by date: the focus stays where it is when the month turns
                        key={i}
                        type="button"
                        className={`${CELL} ${d.inMonth ? "" : "opacity-45"} ${d.date === today ? "shadow-[inset_0_0_0_1px_var(--accent)]" : ""}`}
                        aria-label={dayName(d.date, {
                            weekday: "long",
                            day: "numeric",
                            month: "long",
                            year: "numeric",
                        })}
                        aria-pressed={d.date === p.value}
                        aria-current={d.date === today ? "date" : undefined}
                        disabled={out(d.date)}
                        tabIndex={d.date === stop ? 0 : -1}
                        autoFocus={d.date === stop}
                        onClick={() => p.onPick(d.date)}
                    >
                        {Number(d.date.slice(8))}
                    </button>
                ))}
            </div>
            <button
                type="button"
                className="btn btn--small justify-self-start"
                disabled={out(today)}
                onClick={() => p.onPick(today)}
            >
                {t.today}
            </button>
        </div>
    );
}

function Clock(p: { value: string; first: boolean; onPick(time: string, done: boolean): void }) {
    const t = T[pageLang()];
    const [hour = "", minute = ""] = p.value.split(":");
    const column = (label: string, all: string[], on: string, pick: (v: string) => void, first: boolean) => (
        <div className="grid grid-rows-[auto_minmax(0,1fr)] gap-2">
            <b className="text-center">{label}</b>
            <div
                className="grid content-start gap-0.5 w-16 h-64 pr-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]"
                role="group"
                aria-label={label}
                onKeyDown={(e) => walk(e, 1)}
                ref={(el) => {
                    const now = el?.querySelector<HTMLElement>("[aria-pressed=true]");
                    if (el && now && !el.dataset.seen) el.scrollTop = now.offsetTop - el.offsetTop - 108;
                    if (el) el.dataset.seen = "1";
                }}
            >
                {all.map((v, i) => (
                    <button
                        key={v}
                        type="button"
                        className={CELL}
                        aria-pressed={v === on}
                        tabIndex={v === on || (!on && !i) ? 0 : -1}
                        autoFocus={first && (v === on || (!on && !i))}
                        onClick={() => pick(v)}
                    >
                        {v}
                    </button>
                ))}
            </div>
        </div>
    );
    return (
        <div className="flex gap-2">
            {column(t.hour, HOURS, hour, (h) => p.onPick(`${h}:${minute || "00"}`, false), p.first)}
            {/* A minute typed between the fives stays in the list */}
            {column(
                t.minute,
                [...new Set([...MINUTES, minute || "00"])].sort(),
                minute,
                (m) => p.onPick(`${hour || "00"}:${m}`, true),
                false,
            )}
        </div>
    );
}
