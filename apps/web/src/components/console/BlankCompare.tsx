/** One blank across every group (mockup 04 .xb): each group's line with its answer, and one hint for all when two are stuck. */
import type { CSSProperties } from "react";
import { XIcon } from "@phosphor-icons/react";
import { jamMenit } from "../../lib/app";
import { kelompokLabel } from "../../lib/labels";
import { tampil } from "../../lib/nomor-tampil";
import type { Lang } from "../../lib/kelas";
import Badge from "../v2/Badge";
import { cellOf, type Kolom, type Matriks } from "./RunBoard";
import { ROOM } from "./roomStrings";
import type { GroupRow } from "./types";

export default function BlankCompare({
    lang,
    k,
    mtx,
    groups,
    kunci,
    onOpen,
    onAnnounce,
    onClose,
}: {
    lang: Lang;
    k: Kolom;
    mtx: Matriks;
    /** The groups in this session. */
    groups: GroupRow[];
    /** Show the answer key. */
    kunci: boolean;
    onOpen: (id: number, soal: string) => void;
    /** Umumkan with this text ready; absent when I may not announce. */
    onAnnounce?: (draft: string) => void;
    onClose: () => void;
}) {
    const t = ROOM[lang];
    const file = mtx.berkas.find((b) => b.slug === k.slug);
    const [before, after = ""] = k.kode.trim().split(/_{4,}/);
    const rows = groups.map((g) => ({ g, c: mtx.sel[g.id]?.[k.soal] })).map((r) => ({ ...r, s: cellOf(r.c) }));
    const right = rows.filter((r) => r.s === "b").length;
    const wrong = rows.filter((r) => r.s === "w").length;
    // Some blanks have a key per group: one key stands for the class only when two groups or more share it.
    const keys = rows.flatMap((r) => r.c?.kunci || []);
    const key = keys.length > 1 && new Set(keys).size === 1 ? keys[0] : null;
    return (
        <section className="xb" aria-label={t.headsTitle}>
            <div className="xb__head">
                <h3 className="h3">{t.xTitle(k.label)}</h3>
                <button
                    type="button"
                    className="icon-btn icon-btn--sm side__close"
                    aria-label={t.xClose}
                    onClick={onClose}
                >
                    <XIcon aria-hidden="true" />
                </button>
            </div>
            <p className="small">
                {t.file} <span className="mono">{file?.path.split("/").pop()}</span>, {t.line}{" "}
                <span className="mono">{file?.blank.find((b) => b.soal === k.soal)?.baris}</span> ·{" "}
                <b className="mono">{`${right}/${rows.length}`}</b> {t.right}, <b className="mono">{wrong}</b> {t.wrong}
            </p>
            {kunci && (key || !keys.length) && (
                <p className="key">
                    {key ? (
                        <>
                            {t.key} <span className="mono">{key}</span>
                        </>
                    ) : (
                        t.noKey
                    )}
                </p>
            )}
            <ul className="blk">
                {rows.map(({ g, c, s }) => {
                    const name = kelompokLabel(g.nomor, lang);
                    return (
                        <li key={g.id}>
                            <div className="blk__top">
                                <span
                                    className="grp"
                                    style={{ "--g": `var(--group-${tampil(g.nomor)})` } as CSSProperties}
                                >
                                    <i />
                                    <b>{name}</b>
                                </span>
                                <Badge tone={s === "b" ? "ok" : s === "w" ? "warn" : "muted"}>
                                    {s === "b"
                                        ? t.stRight
                                        : s === "w"
                                          ? t.stWrong(c!.salah || c!.percobaan)
                                          : t.stEmpty}
                                </Badge>
                                {s !== "e" && c?.pada && (
                                    <span className="blk__who">
                                        {c.oleh && `${c.oleh} · `}
                                        <span className="mono">{jamMenit(c.pada)}</span>
                                    </span>
                                )}
                                <button type="button" className="btn btn--small" onClick={() => onOpen(g.id, k.soal)}>
                                    {t.openGroup(name)}
                                </button>
                            </div>
                            <code>
                                {before}
                                <mark className={s === "w" ? "no" : undefined}>
                                    {s === "e" || !c?.isi.trim() ? "________" : c.isi}
                                </mark>
                                {after}
                            </code>
                            {kunci && !key && c?.kunci && (
                                <p className="key">
                                    {t.key} <span className="mono">{c.kunci}</span>
                                </p>
                            )}
                        </li>
                    );
                })}
            </ul>
            {wrong >= 2 && onAnnounce && (
                <div className="xb__foot">
                    <span className="small">{t.hint(wrong)}</span>
                    <button type="button" className="btn btn--primary" onClick={() => onAnnounce(t.draft(k.label))}>
                        {t.announce(k.label)}
                    </button>
                </div>
            )}
        </section>
    );
}
