/**
 * The room: one desk per group, where the lens picks what every desk's sentence is about, and under
 * the Blank lens one head per blank. What a desk says is decided in src/lib/console/room.ts. Callers put it in `.v2`.
 */
import { useState, type CSSProperties, type ReactNode } from "react";
import {
    CheckCircleIcon,
    ClockIcon,
    CodeIcon,
    ExamIcon,
    SquaresFourIcon,
    TableIcon,
    UsersIcon,
    WarningIcon,
    WaveSineIcon,
} from "@phosphor-icons/react";
import { deskSays, lensCounts, roomOf, type Cell, type DeskFacts, type Lens } from "../../lib/console/room";
import { kelompokLabel } from "../../lib/labels";
import { tampil } from "../../lib/session/group-number";
import type { Lang } from "../../lib/language";
import Tabs from "../ui/Tabs";
import { jamDetik } from "../../lib/app";
import { cellOf, type Kolom, type Matriks } from "./RunBoard";
import { ROOM } from "./roomStrings";
import type { GroupRow } from "./types";
import Switch from "../ui/Switch";

export interface Desk {
    g: GroupRow;
    /** Its assistant's code. */
    kode: string | null;
    facts: DeskFacts;
}

const LENSES: [Lens, ReactNode][] = [
    ["semua", <SquaresFourIcon key="s" aria-hidden="true" />],
    ["blank", <CodeIcon key="b" aria-hidden="true" />],
    ["data", <WaveSineIcon key="d" aria-hidden="true" />],
    ["nilai", <ExamIcon key="n" aria-hidden="true" />],
    ["anggota", <UsersIcon key="a" aria-hidden="true" />],
];

function BlankCell({ c }: { c: Cell }) {
    if (c.state === "b")
        return (
            <span className="bcell border-transparent bg-ok-soft">
                <CheckCircleIcon />
            </span>
        );
    return (
        <span className={`bcell${c.state === "w" ? " border-warn text-warn bg-warn-soft" : ""}`}>
            {c.state === "w" ? c.tries : ""}
        </span>
    );
}

export default function Room({
    lang,
    desks,
    now,
    lens,
    onLens,
    sel,
    onPick,
    stale,
    onTable,
    empty,
    children,
}: {
    lang: Lang;
    desks: Desk[];
    /** The server's clock, ms. */
    now: number;
    lens: Lens;
    onLens: (l: Lens) => void;
    /** The open group's id. */
    sel: number | null;
    onPick: (id: number, part: Exclude<Lens, "semua">) => void;
    /** "10:16" while the connection is down: the desks are as old as that. */
    stale: string | null;
    onTable: () => void;
    /** What stands here instead of the desks when nobody is on the roster. */
    empty: ReactNode;
    /** The blank heads, under the desks. */
    children?: ReactNode;
}) {
    const t = ROOM[lang];
    const [mine, setMine] = useState(false);
    const facts = desks.map((d) => d.facts);
    const room = roomOf(facts);
    const counts = lensCounts(facts, now);
    const shown = mine ? desks.filter((d) => d.facts.mine) : desks;

    return (
        <section className="room" data-lens={lens} data-stale={stale ? "yes" : undefined} aria-labelledby="h-room">
            <div className="room__bar">
                <div className="room__t">
                    <h2 className="h2" id="h-room">
                        {t.title}
                    </h2>
                    <p className="small">{t.sub}</p>
                    {stale && (
                        <p className="small room__stale" role="status">
                            <ClockIcon aria-hidden="true" />
                            {t.stale(stale)}
                        </p>
                    )}
                </div>
                {!empty && (
                    <>
                        {lens === "nilai" && (
                            <button type="button" className="btn btn--small" onClick={onTable}>
                                <TableIcon aria-hidden="true" />
                                {t.table}
                            </button>
                        )}
                        <Switch checked={mine} onChange={setMine} className="room__mine">
                            {t.mine}
                        </Switch>
                        <div className="lensbar">
                            <Tabs
                                label={t.lensAria}
                                value={lens}
                                onChange={(id) => onLens(id as Lens)}
                                panels
                                tabs={LENSES.map(([id, icon]) => {
                                    const c = id === "semua" ? null : counts[id];
                                    return {
                                        id,
                                        icon,
                                        label: t.lens[id],
                                        n: c?.n,
                                        tone: c?.warn ? "warn" : undefined,
                                    };
                                })}
                            />
                        </div>
                    </>
                )}
            </div>
            {empty || (
                <div className="grid gap-4" role="tabpanel" id={`p-${lens}`} aria-labelledby={`t-${lens}`}>
                    <p className="plan__front">
                        <span>{t.front}</span>
                        <span className="small">{t.frontSub}</span>
                    </p>
                    {mine && shown.length === 0 && <p className="note">{t.noMine}</p>}
                    <ol className="plan">
                        {shown.map(({ g, kode, facts: f }) => {
                            const says = deskSays(f, room, now, lang);
                            const say = says[lens];
                            const open = sel === g.id;
                            const last = f.data?.terakhir;
                            return (
                                <li
                                    key={g.id}
                                    className="desk"
                                    data-tone={say.tone || undefined}
                                    data-off={f.aktif ? undefined : "yes"}
                                    style={{ "--g": `var(--group-${tampil(g.nomor)})` } as CSSProperties}
                                >
                                    <button
                                        type="button"
                                        className="desk__open"
                                        data-g={g.id}
                                        aria-pressed={open}
                                        onClick={() => onPick(g.id, lens === "semua" ? says.part : lens)}
                                    >
                                        <span className="desk__head">
                                            <span className="grp">
                                                <i />
                                                <b>{kelompokLabel(g.nomor, lang)}</b>
                                            </span>
                                            <span className="desk__as">
                                                {kode ?? t.free}
                                                {f.mine && ` · ${t.you}`}
                                            </span>
                                        </span>
                                        {!!g.klp?.length && (
                                            <span className="badge badge--muted mono justify-self-start">{`KLP ${g.klp.join(" · ")}`}</span>
                                        )}
                                        <span className={`say${say.tone ? ` say--${say.tone}` : ""}`}>
                                            {say.tone === "warn" ? (
                                                <WarningIcon aria-hidden="true" />
                                            ) : say.tone === "ok" ? (
                                                <CheckCircleIcon aria-hidden="true" />
                                            ) : null}
                                            <span>{say.text}</span>
                                        </span>
                                        {f.aktif && lens === "blank" && f.cells && (
                                            <span className="desk__fig" aria-hidden="true">
                                                {f.cells.map((c) => (
                                                    <BlankCell key={c.label} c={c} />
                                                ))}
                                            </span>
                                        )}
                                        {f.aktif && lens === "data" && f.data && (
                                            <span className="desk__pulse">
                                                {last ? (
                                                    <>
                                                        {t.last} <span className="mono">{jamDetik(last)}</span>
                                                    </>
                                                ) : (
                                                    t.noMsg
                                                )}
                                            </span>
                                        )}
                                        {f.members.length > 0 && (
                                            <span
                                                className="seats"
                                                role="img"
                                                aria-label={t.seats(
                                                    f.members.filter((m) => m.hadir).length,
                                                    f.members.length,
                                                )}
                                            >
                                                {f.members.map((m, i) => (
                                                    <i key={i} className={m.hadir ? "on" : undefined}>
                                                        {m.nama.slice(0, 2).toUpperCase()}
                                                    </i>
                                                ))}
                                            </span>
                                        )}
                                    </button>
                                </li>
                            );
                        })}
                    </ol>
                    {desks.some((d) => d.g.klp?.length) && <p className="small plan__klp">{t.klp}</p>}
                    {children}
                </div>
            )}
        </section>
    );
}

/** Under the Blank lens: each blank with how many groups have it right; amber where two or more are stuck on it. */
export function BlankHeads({
    lang,
    groups,
    mtx,
    kolom,
    blank,
    onBlank,
    kunci,
    onKunci,
}: {
    lang: Lang;
    /** The groups in this session. */
    groups: GroupRow[];
    mtx: Matriks | null;
    kolom: Kolom[];
    /** The blank being compared. */
    blank: string | null;
    onBlank: (soal: string | null) => void;
    kunci: boolean;
    onKunci: (on: boolean) => void;
}) {
    const t = ROOM[lang];
    if (!mtx || !kolom.length) return null;
    const count = (soal: string, s: "b" | "w") => groups.filter((g) => cellOf(mtx.sel[g.id]?.[soal]) === s).length;
    return (
        <div className="bheads">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <b>{t.headsTitle}</b>
                <Switch checked={kunci} onChange={onKunci}>
                    {t.keys}
                </Switch>
            </div>
            <div className="grid grid-cols-12 gap-1.5 max-tablet:grid-cols-6">
                {kolom.map((k) => {
                    const right = count(k.soal, "b");
                    return (
                        <button
                            key={k.soal}
                            type="button"
                            className={`bh${count(k.soal, "w") >= 2 ? " hot" : ""}`}
                            data-soal={k.soal}
                            aria-pressed={blank === k.soal}
                            aria-label={t.headAria(k.label, right, groups.length)}
                            onClick={() => onBlank(blank === k.soal ? null : k.soal)}
                        >
                            <b>{k.label}</b>
                            <span>{`${right}/${groups.length}`}</span>
                        </button>
                    );
                })}
            </div>
            {kunci && (
                <p className="kwarn">
                    <WarningIcon aria-hidden="true" />
                    {t.keysWarn}
                </p>
            )}
        </div>
    );
}
