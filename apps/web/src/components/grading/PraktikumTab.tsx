/**
 * Penilaian › Histori Praktikum (mockup 02): every session this semester where I hold a group (Sesiku), or the whole lab's
 * (Semua Sesi Lab, another's read only, narrowed to one assistant), newest first, with no three week limit (that stays on
 * the Home inbox). Four tally tiles count and filter at once; Perlu Tindakan keeps the sessions with a group still to grade
 * or send. Buka Tabel Nilai opens the session's score table, where TP cells graded in Nilai TP are read only.
 */
import { useMemo, useState } from "react";
import { CheckCircleIcon, LockSimpleIcon } from "@phosphor-icons/react";
import Dialog from "../ui/Dialog";
import ScoreTable, { downloadScores } from "./nilai/ScoreTable";
import { SC } from "./nilai/scoreStrings";
import { canEditGroup } from "../../lib/score-entry";
import { getJson, tanggalPanjang, useMe } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/kelas";
import { kelompokLabel, modulLabel } from "../../lib/labels";
import { useAssignment, useNilaiLive } from "../console/data";
import { useSeelabs } from "../console/seelabs/data";
import type { AsistenRef } from "../console/types";
import { TPS } from "../tp/tpStrings";
import Badge from "../ui/Badge";
import StateView from "../ui/StateView";
import { filterHistory, historyTally, type HistoryFilter, type HistoryTallyKey } from "./derive";
import { PEN } from "./penilaianStrings";
import type { SesiNilai } from "./types";
import { Paged } from "../ui/Pager";

const pct = (a: number, b: number) => `${b ? Math.round((a / b) * 100) : 0}%`;
const TONE = { todo: "warn", ready: "ok", sent: "ok" } as const;

export default function PraktikumTab({ lang }: { lang: Lang }) {
    const t = TPS[lang];
    const p = PEN[lang];
    const [f, setF] = useState<HistoryFilter>({ scope: "mine", who: "", act: false, tally: null });
    const set = (x: Partial<HistoryFilter>) => setF((o) => ({ ...o, ...x }));
    const [open, setOpen] = useState<SesiNilai | null>(null);
    const poll = usePoll(
        () =>
            getJson<{ ok: boolean; sesi: SesiNilai[] }>(
                `/api/tp/praktikum${f.scope === "lab" ? "?lingkup=lab" : ""}`,
            ).then((d) => (d.ok ? { scope: f.scope, sesi: d.sesi } : null)),
        120_000,
        true,
        ["nilai", "sesi", "tp"],
        0,
        f.scope,
    );
    // The other scope's answer until this one's arrives is not this list.
    const list = poll.data?.scope === f.scope ? poll.data.sesi : null;
    const base = useMemo(() => (list ? filterHistory(list, { ...f, act: false, tally: null }) : []), [list, f]);
    const tally = historyTally(base);
    const nAct = filterHistory(base, { ...f, act: true, tally: null }).length;
    const codes = useMemo(
        () => [...new Set((list ?? []).flatMap((s) => s.kelompok.map((g) => g.pemegang)))].sort(),
        [list],
    );
    const shown = list ? filterHistory(list, f) : [];
    const press = (k: HistoryTallyKey) => set({ tally: f.tally === k ? null : k });
    const me = useMe();

    return (
        <div className="v2">
            <div className="gpanel">
                <div className="tally" role="group" aria-label={p.filterSessions}>
                    <button type="button" aria-pressed={f.tally === "all"} onClick={() => press("all")}>
                        <b className="mono">{tally.all}</b>
                        <span className="font-semibold">{t.kSesi}</span>
                        <span className="mchips">
                            {tally.perModul.map((n, i) => (
                                <span key={i} className="mbadge" data-m={i + 1} data-off={n ? undefined : ""}>
                                    {modulLabel(i + 1, lang)} · {n}
                                </span>
                            ))}
                        </span>
                    </button>
                    <button type="button" aria-pressed={f.tally === "sent"} onClick={() => press("sent")}>
                        <b className="mono">{tally.sent}</b>
                        <span className="font-semibold">{t.kTerkirim}</span>
                        <span className="tile__bar">
                            <i style={{ "--w": pct(tally.sent, tally.groups) } as React.CSSProperties} />
                        </span>
                        <small>{t.kTerkirimSub(tally.sent, tally.groups)}</small>
                    </button>
                    <button
                        type="button"
                        aria-pressed={f.tally === "ready"}
                        data-tone="ok"
                        onClick={() => press("ready")}
                    >
                        <b className="mono">{tally.ready}</b>
                        <span className="font-semibold">{t.kSiap}</span>
                        <span className="tile__bar tile__bar--ok">
                            <i style={{ "--w": pct(tally.ready, tally.ready + tally.todo) } as React.CSSProperties} />
                        </span>
                        <small>{t.kSiapSub}</small>
                    </button>
                    <button
                        type="button"
                        aria-pressed={f.tally === "todo"}
                        data-tone="warn"
                        onClick={() => press("todo")}
                    >
                        <b className="mono">{tally.todo}</b>
                        <span className="font-semibold">{t.kBelum}</span>
                        <span className="tile__bar tile__bar--warn">
                            <i style={{ "--w": pct(tally.todo, tally.ready + tally.todo) } as React.CSSProperties} />
                        </span>
                        <small>{t.kBelumSub(tally.empty)}</small>
                    </button>
                </div>

                <div className="hbar">
                    <div className="seg" role="group" aria-label={p.whose}>
                        {(
                            [
                                ["mine", p.mineScope],
                                ["lab", p.labScope],
                            ] as const
                        ).map(([v, l]) => (
                            <button
                                key={v}
                                type="button"
                                aria-pressed={f.scope === v}
                                onClick={() => set({ scope: v, who: "" })}
                            >
                                {l}
                            </button>
                        ))}
                    </div>
                    {f.scope === "lab" && (
                        <select
                            className="hbar__who"
                            aria-label={p.asisten}
                            value={f.who}
                            onChange={(e) => set({ who: e.target.value })}
                        >
                            <option value="">{p.allAsisten}</option>
                            {codes.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>
                    )}
                    <div className="seg" role="group" aria-label={p.show}>
                        <button type="button" aria-pressed={f.act} onClick={() => set({ act: true })}>
                            {t.perluTindakan}
                            <span className="n" data-tone={nAct ? "warn" : undefined}>
                                {nAct}
                            </span>
                        </button>
                        <button type="button" aria-pressed={!f.act} onClick={() => set({ act: false })}>
                            {t.fSemua}
                        </button>
                    </div>
                    <p className="small hbar__hint">{f.scope === "lab" ? p.labHint : t.praktikumHint}</p>
                </div>

                {!list ? (
                    <StateView kind="loading" title={p.loadingTp} />
                ) : !list.length ? (
                    <StateView kind="empty" title={f.scope === "lab" ? p.labEmpty : t.kosongPraktikum} />
                ) : !shown.length ? (
                    <StateView kind="empty" title={t.kosongTindakan} />
                ) : (
                    <Paged items={shown} id="histori" reset={[f]} size={10} lang={lang}>
                        {(hal) => (
                            <div className="grid grid-cols-2 gap-4 max-desktop:grid-cols-1">
                                {hal.map((s) => (
                                    <SessionCard
                                        key={s.sesiId}
                                        lang={lang}
                                        s={s}
                                        lab={f.scope === "lab"}
                                        myCode={me?.kode ?? ""}
                                        onOpen={() => setOpen(s)}
                                    />
                                ))}
                            </div>
                        )}
                    </Paged>
                )}
            </div>
            {open && <SheetDialog lang={lang} s={open} onClose={() => setOpen(null)} onChanged={poll.refresh} />}
        </div>
    );
}

function SessionCard({
    lang,
    s,
    lab,
    myCode,
    onOpen,
}: {
    lang: Lang;
    s: SesiNilai;
    lab: boolean;
    /** In Semua Sesi Lab a session holds others' groups too: the action follows mine. */
    myCode: string;
    onOpen: () => void;
}) {
    const t = TPS[lang];
    const p = PEN[lang];
    const sent = s.kelompok.filter((g) => g.status === "sent").length;
    const todo = s.kelompok.some((g) => g.status !== "sent" && (!lab || g.pemegang === myCode));
    return (
        <article className="hs" data-mine={s.milikku} data-sesi={s.sesiId}>
            <div className="hs__head">
                <span className="mbadge" data-m={s.modul}>
                    {modulLabel(s.modul, lang)}
                </span>
                <span className="small">{sessionKind(s, lang)}</span>
                {s.berjalan && <Badge tone="ok">{t.berjalan}</Badge>}
                {!s.milikku && (
                    <Badge tone="muted">
                        <LockSimpleIcon aria-hidden="true" />
                        {p.readOnly}
                    </Badge>
                )}
            </div>
            <h3>{tanggalPanjang(s.tanggal, lang)}</h3>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <span className="tile__bar">
                    <i style={{ "--w": pct(sent, s.kelompok.length) } as React.CSSProperties} />
                </span>
                <span className="mono small">{p.sentOf(sent, s.kelompok.length)}</span>
            </div>
            <ul className="hs__groups">
                {s.kelompok.map((g) => (
                    <li key={g.nomor} data-tone={TONE[g.status]}>
                        <span
                            className="grp"
                            style={{ "--g": `var(--group-${((g.nomor - 1) % 10) + 1})` } as React.CSSProperties}
                        >
                            <i />
                            <b>{kelompokLabel(g.nomor, lang)}</b>
                        </span>
                        <span className="small">
                            {[
                                t.gst[g.status],
                                g.status === "todo" ? `${g.lengkap}/${g.anggota}` : "",
                                lab ? g.pemegang : "",
                            ]
                                .filter(Boolean)
                                .join(" · ")}
                        </span>
                    </li>
                ))}
            </ul>
            <div className="hs__act">
                {!s.milikku ? (
                    <button type="button" className="btn" onClick={onOpen}>
                        <LockSimpleIcon aria-hidden="true" />
                        {t.lihat}
                    </button>
                ) : todo ? (
                    <button type="button" className="btn btn--primary" onClick={onOpen}>
                        {t.bukaTabel}
                    </button>
                ) : (
                    <button type="button" className="btn" onClick={onOpen}>
                        <CheckCircleIcon aria-hidden="true" />
                        {t.bukaTabelSudah}
                    </button>
                )}
            </div>
        </article>
    );
}

/** "Reguler · Slot 2", "Susulan" */
function sessionKind(s: SesiNilai, lang: Lang): string {
    const t = TPS[lang];
    if (s.jenis === "susulan") return PEN[lang].susulan;
    return [s.kelas === "internasional" ? t.internasional : t.reguler, s.slot ? `Slot ${s.slot}` : ""]
        .filter(Boolean)
        .join(" · ");
}

/** "Nilai Modul N": the session's score table (mockup 02 d-sesi), the same table as the Konsol. Groups another
 *  assistant holds are view only in it. */
function SheetDialog({
    lang,
    s,
    onClose,
    onChanged,
}: {
    lang: Lang;
    s: SesiNilai;
    onClose: () => void;
    onChanged: () => void;
}) {
    const t = SC[lang];
    const me = useMe();
    const nilai = useNilaiLive(s.sesiId, me?.nim);
    const assign = useAssignment(s.sesiId);
    const seelabs = useSeelabs(s.sesiId);
    const asisten = useMemo(
        () => new Map<string, AsistenRef>((assign.data?.asisten ?? []).map((a) => [a.nim, a])),
        [assign.data],
    );
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" }) === s.tanggal;
    return (
        <Dialog
            open
            onClose={() => {
                onClose();
                onChanged();
            }}
            title={TPS[lang].nilaiModul(modulLabel(s.modul, lang))}
            sub={`${tanggalPanjang(s.tanggal, lang)} · ${sessionKind(s, lang)}`}
            size="sheet"
            lang={lang}
            headActs={
                <button
                    type="button"
                    className="btn btn--small"
                    disabled={!nilai.data}
                    onClick={() => nilai.data && downloadScores(s.sesiId, nilai.data, [])}
                >
                    {t.xlsx}
                </button>
            }
        >
            <p className="small -mt-2">
                {t.note}
                {today && ` ${t.noteToday}`}
            </p>
            {/* view only when no group is open to me: none mine and none free (a free group takes anyone's scores) */}
            {me && nilai.data?.kelompok.every((k) => !canEditGroup(nilai.data!.pemilik, k.id, me.nim)) && (
                <p className="gbanner">
                    <span>
                        <b>{t.roHead}</b> {t.roBody}
                    </span>
                </p>
            )}
            {me && (
                <ScoreTable
                    lang={lang}
                    sesiId={s.sesiId}
                    modul={s.modul}
                    nilai={nilai}
                    groups={[]}
                    asisten={asisten}
                    meNim={me.nim}
                    seelabs={seelabs.data}
                />
            )}
        </Dialog>
    );
}
