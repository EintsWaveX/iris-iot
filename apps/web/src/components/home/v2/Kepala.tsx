import type { ReactNode } from "react";

/** A section's heading on Beranda, with the editor's way in when there is one. */
export default function Kepala({
    id,
    title,
    lede,
    aksi,
}: {
    id: string;
    title: string;
    lede?: string;
    aksi?: ReactNode;
}) {
    return (
        <div className="sec9__h">
            <div>
                <h2 id={id}>{title}</h2>
                {lede && <p>{lede}</p>}
            </div>
            {aksi}
        </div>
    );
}
