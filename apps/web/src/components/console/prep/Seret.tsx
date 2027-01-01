import type { MouseEventHandler, ReactNode } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";

/** A row that can be dragged; `jatuh`: another may be dropped before it. The keyboard uses the row's own button. */
export default function Seret({
    nim,
    nama,
    mati,
    jatuh = false,
    className,
    children,
}: {
    nim: string;
    nama: string;
    mati: boolean;
    jatuh?: boolean;
    className?: string;
    children: ReactNode;
}) {
    const a = useDraggable({ id: nim, data: { nama }, disabled: mati });
    const b = useDroppable({ id: nim, disabled: mati || !jatuh });
    return (
        <li
            ref={(el) => (a.setNodeRef(el), b.setNodeRef(el))}
            className={className}
            data-nim={nim}
            data-over={b.isOver || undefined}
            data-lift={a.isDragging || undefined}
            onMouseDown={mati ? undefined : (a.listeners?.onMouseDown as MouseEventHandler | undefined)}
        >
            {children}
        </li>
    );
}
