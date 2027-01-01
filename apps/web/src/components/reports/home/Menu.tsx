/** A button that opens a small list under it: the filters of Laporan, "Kolom" and every "Ekspor". */
import * as RadixPopover from "@radix-ui/react-popover";
import { useState, type ReactNode } from "react";
import { CaretDownIcon, CheckIcon, DownloadSimpleIcon } from "@phosphor-icons/react";
import type { Format } from "../data";

export default function Menu(p: {
    label: string;
    /** What is chosen, under the label; without it the button is a plain one. */
    value?: string;
    /** The choice narrows the page. */
    set?: boolean;
    icon?: ReactNode;
    /** The button is its icon; `label` is what a screen reader says. */
    kecil?: boolean;
    lebar?: boolean;
    align?: "start" | "end";
    /** Its own button instead of the ones above. */
    pemicu?: ReactNode;
    /** The press was meant for something else (true): the list stays shut. */
    tahan?: () => boolean;
    children: (tutup: () => void) => ReactNode;
}) {
    const [open, setOpen] = useState(false);
    return (
        <RadixPopover.Root open={open} onOpenChange={(o) => !(o && p.tahan?.()) && setOpen(o)}>
            <RadixPopover.Trigger asChild>
                {p.pemicu ? (
                    p.pemicu
                ) : p.kecil ? (
                    <button type="button" className="icon-btn icon-btn--sm" aria-label={p.label}>
                        {p.icon}
                    </button>
                ) : p.value === undefined ? (
                    <button type="button" className="btn">
                        {p.icon}
                        {p.label}
                    </button>
                ) : (
                    <button type="button" className="btn pick11" data-set={p.set || undefined}>
                        <span className="small">{p.label}</span>
                        <b>{p.value}</b>
                        <CaretDownIcon aria-hidden="true" />
                    </button>
                )}
            </RadixPopover.Trigger>
            <RadixPopover.Portal>
                <RadixPopover.Content
                    className="v2"
                    sideOffset={6}
                    collisionPadding={{ top: 72, right: 8, bottom: 80, left: 8 }}
                    align={p.align ?? "start"}
                >
                    <div className={`menu11${p.lebar ? " w-80" : ""}`} role="group" aria-label={p.label}>
                        {p.children(() => setOpen(false))}
                    </div>
                </RadixPopover.Content>
            </RadixPopover.Portal>
        </RadixPopover.Root>
    );
}

/** One line of a Menu; `on` marks a choice. */
export function Baris({
    on,
    sub,
    mati,
    onClick,
    children,
}: {
    on?: boolean;
    sub?: string;
    mati?: boolean;
    onClick(): void;
    children: ReactNode;
}) {
    return (
        <button type="button" className="menu11__i" aria-pressed={on} disabled={mati} onClick={onClick}>
            <span>{children}</span>
            {sub && <span className="small">{sub}</span>}
            {on && <CheckIcon aria-hidden="true" />}
        </button>
    );
}

/** "Ekspor" as XLSX, CSV or PDF. */
export function EksporMenu({ label, onPick }: { label: string; onPick(f: Format): void }) {
    return (
        <Menu label={label} icon={<DownloadSimpleIcon aria-hidden="true" />} align="end">
            {(tutup) =>
                (["xlsx", "csv", "pdf"] as const).map((f) => (
                    <Baris
                        key={f}
                        onClick={() => {
                            tutup();
                            onPick(f);
                        }}
                    >
                        {f.toUpperCase()}
                    </Baris>
                ))
            }
        </Menu>
    );
}
