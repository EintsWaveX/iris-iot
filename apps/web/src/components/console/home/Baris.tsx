/** One thing that waits: what, about which session, and what to do. */
import { useContext, type ReactNode } from "react";
import type { Icon } from "@phosphor-icons/react";
import { AbaiCtx, TombolAbaikan } from "../../v2/Abaikan";

export default function Baris({
    Icon,
    info,
    judul,
    sub,
    kunci,
    wajib,
    children,
}: {
    Icon: Icon;
    /** Quieter: nothing of mine is late. */ info?: boolean;
    judul: ReactNode;
    sub?: ReactNode;
    /** What it is, in what state (src/lib/abaikan.ts). */ kunci: string;
    /** Someone waits for my answer: it cannot be put aside. */ wajib?: boolean;
    children?: ReactNode;
}) {
    const c = useContext(AbaiCtx);
    if (c && !c.tampil.has(kunci)) return null;
    return (
        <li className={`task task--${info ? "info" : "warn"}`}>
            <span className="task__ic">
                <Icon weight="fill" aria-hidden="true" />
            </span>
            <div className="task__b">
                <p className="task__t">{judul}</p>
                {sub && <p className="small">{sub}</p>}
                {(children || (c && !wajib)) && (
                    <div className="acts">
                        {children}
                        {c && !wajib && <TombolAbaikan abai={c.abai} kunci={kunci} />}
                    </div>
                )}
            </div>
        </li>
    );
}
