/** Riwayat Kelas (mockup 04 d-riwayat): what happened in the room, newest first, for the class or one group. */
import { useState, type CSSProperties } from "react";
import { jamMenit } from "../../lib/app";
import type { Lang } from "../../lib/kelas";
import type { Catat, Part } from "../../lib/konsol-tugas";
import { kelompokLabel } from "../../lib/labels";
import { tampil } from "../../lib/nomor-tampil";
import Dialog from "../v2/Dialog";
import { SIDE } from "./sideStrings";
import { Paged } from "../ui/Pager";

export default function Riwayat({
    lang,
    rows,
    groups,
    onOpen,
    onClose,
}: {
    lang: Lang;
    rows: Catat[];
    /** The group numbers of this session. */
    groups: number[];
    onOpen: (nomor: number, part: Part, soal?: string) => void;
    onClose: () => void;
}) {
    const t = SIDE[lang];
    const [g, setG] = useState<number | null>(null);
    const shown = rows.filter((r) => g === null || r.g === g);
    return (
        <Dialog open onClose={onClose} title={t.log} sub={t.logSub} size="side" lang={lang}>
            <div className="seg seg--wrap" role="group" aria-label={t.log}>
                {[null, ...groups].map((n) => (
                    <button
                        key={n ?? 0}
                        type="button"
                        aria-pressed={g === n}
                        aria-label={n === null ? undefined : kelompokLabel(n, lang)}
                        onClick={() => setG(n)}
                    >
                        {n === null ? t.logAll : tampil(n)}
                    </button>
                ))}
            </div>
            {shown.length === 0 && <p className="small">{t.logNone}</p>}
            <Paged items={shown} id="konsol-riwayat" reset={[g]} size={10} lang={lang}>
                {(hal) => (
                    <ul className="rows log">
                        {hal.map((r, i) => (
                            <li key={`${r.t}${r.tag}${r.g}${i}`}>
                                <time className="mono" dateTime={r.t}>
                                    {jamMenit(r.t)}
                                </time>
                                <span className={`tag${r.tone ? ` tag--${r.tone}` : ""}`}>{t.tag[r.tag]}</span>
                                <p>
                                    {r.g !== null && <b>{kelompokLabel(r.g, lang)}</b>} {r.text}{" "}
                                    {r.kode && <span className="mono">{r.kode}</span>}
                                </p>
                                {r.g !== null && r.part && (
                                    <button
                                        type="button"
                                        className="gchip"
                                        style={{ "--g": `var(--group-${tampil(r.g)})` } as CSSProperties}
                                        aria-label={`${t.openIt} ${kelompokLabel(r.g, lang)}`}
                                        onClick={() => onOpen(r.g!, r.part!, r.soal)}
                                    >
                                        {t.openIt}
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </Paged>
        </Dialog>
    );
}
