/** A list whose rows are made already, on the one paginator. */
import type { ReactNode } from "react";
import type { Lang } from "../../lib/kelas";
import { Paged } from "../ui/Pager";

export default function Beberapa({
    id,
    className,
    awal = 5,
    lang,
    children,
}: {
    id: string;
    className?: string;
    awal?: number;
    lang: Lang;
    children: ReactNode[];
}) {
    return (
        <Paged items={children} id={id} size={awal} lang={lang}>
            {(hal) => <ul className={className}>{hal}</ul>}
        </Paged>
    );
}
