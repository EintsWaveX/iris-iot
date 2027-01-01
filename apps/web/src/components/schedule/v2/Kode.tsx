import type { ReactNode } from "react";
import type { Lang } from "../../../lib/kelas";
import { tri } from "../../../lib/labels";

/** A group's colour, 1 to 10. */
export const warna = (g: number) => ({ "--g": `var(--group-${g})` }) as React.CSSProperties;

/** The slot's own group number: unlike kelompokLabel it never follows a running session's numbering. */
export const namaGrup = (g: number, lang: Lang) => tri(lang, `Kelompok ${g}`, `Group ${g}`);

/** An asisten's code behind their group's dot; `cara` says how they hold it: izin and lepas are struck through, sub and vol cover. */
export default function Kode({
    g,
    cara,
    saya,
    asing,
    nama,
    children,
}: {
    g?: number;
    cara?: "izin" | "lepas" | "sub" | "vol" | "none";
    saya?: boolean;
    asing?: boolean;
    nama?: string;
    children: ReactNode;
}) {
    return (
        <span
            className={["ac", cara && `ac--${cara}`, saya && "ac--me", asing && "ac--asing"].filter(Boolean).join(" ")}
            style={g ? warna(g) : undefined}
        >
            {g !== undefined && <i />}
            {nama && <span className="sr">{nama} </span>}
            <b>{children}</b>
        </span>
    );
}
