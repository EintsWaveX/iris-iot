/**
 * A list to pick one from whose options show more than text: a highlighted line of code, formatted text, a note. Any other
 * list is a plain <select>. Focus stays on the button; the arrow keys, Home, End, Enter and typing a name work the list.
 */
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Content, Portal, Anchor, Root } from "@radix-ui/react-popover";
import { CaretDownIcon } from "@phosphor-icons/react";
import { useDialogHost } from "./Popover";

export interface DropdownOption {
    value: string;
    /** The plain text: what typing finds, and what shows without a node */
    label: string;
    node?: ReactNode;
    chip?: string;
    /** A small second line, in the list only */
    note?: string;
}

const Chip = ({ text }: { text: string }) => (
    <span className="flex-none py-[3px] px-[7px] rounded-[6px] border border-hairline-strong bg-surface-4 font-mono font-bold text-[0.8rem]">
        {text}
    </span>
);

export default function Dropdown({
    label,
    options,
    value,
    onChange,
}: {
    label: string;
    options: DropdownOption[];
    value: string;
    onChange: (value: string) => void;
}) {
    const id = useId();
    const trigger = useRef<HTMLButtonElement>(null);
    const typed = useRef({ text: "", at: 0 });
    const chosen = Math.max(
        0,
        options.findIndex((o) => o.value === value),
    );
    /** The highlighted option while the list is open */
    const [active, setActive] = useState<number | null>(null);
    const { marker, host } = useDialogHost();
    const open = active !== null;
    const current = options[chosen];

    const pick = (i: number) => {
        onChange(options[i].value);
        setActive(null);
    };
    /** Opens the list, or moves in it, with that option in sight */
    const go = (i: number) => {
        setActive(i);
        requestAnimationFrame(() => document.getElementById(`${id}-${i}`)?.scrollIntoView?.({ block: "nearest" }));
    };
    const onKeyDown = (e: KeyboardEvent) => {
        const last = options.length - 1;
        const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
        if (e.key === "Tab") return setActive(null);
        if (e.key === "Enter" || e.key === " ") {
            if (open) pick(active);
            else go(chosen);
        } else if (step) go(open ? (active + step + options.length) % options.length : chosen);
        else if (open && (e.key === "Home" || e.key === "End")) go(e.key === "Home" ? 0 : last);
        else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
            const t = typed.current;
            typed.current = { text: (e.timeStamp - t.at < 700 ? t.text : "") + e.key.toLowerCase(), at: e.timeStamp };
            const found = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
            if (found >= 0) go(found);
        } else return;
        e.preventDefault();
    };

    return (
        <Root open={open} onOpenChange={(o) => !o && setActive(null)}>
            <span className="sr-only" id={`${id}-label`}>
                {label}
            </span>
            {marker}
            <Anchor asChild>
                <button
                    ref={trigger}
                    type="button"
                    id={id}
                    className="dropdown__trigger"
                    role="combobox"
                    aria-haspopup="listbox"
                    aria-expanded={open}
                    aria-controls={`${id}-list`}
                    aria-labelledby={`${id}-label ${id}`}
                    aria-activedescendant={open ? `${id}-${active}` : undefined}
                    onClick={() => (open ? setActive(null) : go(chosen))}
                    onKeyDown={onKeyDown}
                >
                    <span className="dropdown__value">{current?.node ?? current?.label}</span>
                    {current?.chip && <Chip text={current.chip} />}
                    <CaretDownIcon size={18} aria-hidden="true" />
                </button>
            </Anchor>
            <Portal container={host}>
                <Content
                    className="v2 popover dropdown__popup"
                    role="listbox"
                    id={`${id}-list`}
                    aria-labelledby={`${id}-label`}
                    align="start"
                    sideOffset={6}
                    collisionPadding={8}
                    onOpenAutoFocus={(e) => e.preventDefault()}
                    onCloseAutoFocus={(e) => e.preventDefault()}
                    onInteractOutside={(e) => trigger.current?.contains(e.target as Node) && e.preventDefault()}
                >
                    {options.map((o, i) => (
                        <div
                            key={o.value}
                            id={`${id}-${i}`}
                            role="option"
                            aria-selected={i === chosen}
                            data-active={i === active || undefined}
                            className="flex items-center gap-2.5 min-h-[46px] py-1.5 px-3 rounded-[8px] leading-[1.3] cursor-pointer transition-colors duration-150 aria-selected:bg-accent-soft aria-selected:text-accent-bright data-active:bg-accent-soft data-active:text-accent-bright"
                            onMouseEnter={() => setActive(i)}
                            onClick={() => pick(i)}
                        >
                            <span className="flex-1 min-w-0 wrap-break-word">
                                {o.node ?? o.label}
                                {o.note && (
                                    <small className="block text-faint text-[0.8rem] font-medium">{o.note}</small>
                                )}
                            </span>
                            {o.chip && <Chip text={o.chip} />}
                        </div>
                    ))}
                </Content>
            </Portal>
        </Root>
    );
}
