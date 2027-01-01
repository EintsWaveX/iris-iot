/** A seat's violations: per part the points and the cut they suggest, who decided what, and each violation with a way to forgive it. */
import { useState } from "react";
import type { Lang } from "../../../../../lib/kelas";
import { PART_KEYS, type PartKey } from "../../../../../lib/recruitment/exam-types";
import { masihKeluar } from "../../../../../lib/recruitment/konsol";
import Badge from "../../../../ui/Badge";
import Dialog from "../../../../ui/Dialog";
import Field from "../../../../ui/Field";
import { RG } from "../ruang/ruangStrings";
import type { LembarProps } from "./Lembar";
import { kirim, lama, pukul, useSatu } from "./bantu";
import { KO } from "./konsolStrings";
import NumberRow from "../../../../ui/NumberRow";

function UbahPersen({
    lang,
    awal,
    onClose,
    onSimpan,
}: {
    lang: Lang;
    awal: number;
    onClose(): void;
    onSimpan(pct: number, note: string): Promise<void>;
}) {
    const t = RG[lang].con,
        d = t.vio.decision;
    const [pct, setPct] = useState(awal);
    const [note, setNote] = useState("");
    const { sibuk, satu } = useSatu();
    return (
        <Dialog
            open
            lang={lang}
            title={d.custom}
            onClose={onClose}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onClose}>
                        {t.cancel}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={sibuk}
                        onClick={() => void satu(() => onSimpan(pct, note.trim()))}
                    >
                        {d.save}
                    </button>
                </>
            }
        >
            <NumberRow
                lang={lang}
                name={d.pctLabel}
                value={pct}
                min={0}
                max={100}
                step={5}
                fmt={(n) => `${n}%`}
                onChange={(n) => setPct(n)}
            />
            <Field label={d.notePh}>
                <input maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
        </Dialog>
    );
}

function Maafkan({ lang, onClose, onYa }: { lang: Lang; onClose(): void; onYa(alasan: string): Promise<void> }) {
    const t = RG[lang].con.vio;
    const [alasan, setAlasan] = useState("");
    const { sibuk, satu } = useSatu();
    return (
        <Dialog
            open
            lang={lang}
            title={t.forgiveTitle}
            sub={t.forgiveBody}
            onClose={onClose}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onClose}>
                        {t.cancel}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={alasan.trim().length < 3 || sibuk}
                        onClick={() => void satu(() => onYa(alasan.trim()))}
                    >
                        {t.forgive}
                    </button>
                </>
            }
        >
            <Field label={t.reasonPh}>
                <input maxLength={300} value={alasan} onChange={(e) => setAlasan(e.target.value)} />
            </Field>
        </Dialog>
    );
}

export default function Pelanggaran({ lang, v, s, refresh }: LembarProps) {
    const T = RG[lang],
        t = T.con.vio,
        d = t.decision,
        k = KO[lang].lembar;
    const [ubah, setUbah] = useState<{ part: PartKey; awal: number; saran: number } | null>(null);
    const [maaf, setMaaf] = useState<string | null>(null);
    const bagian = PART_KEYS.filter((p) => s.violations[p] || s.penalties[p] || s.kejadian.some((x) => x.part === p));
    if (!bagian.length) return <p className="small">{t.none}</p>;

    const cutOf = (part: PartKey) => s.violations[part]?.cut ?? 0;
    // The suggestion that was looked at goes along: one that grew meanwhile asks again. A refusal keeps the dialog and what is in it.
    async function putuskan(part: PartKey, isi: Record<string, unknown>, saran = cutOf(part)) {
        if (await kirim(lang, "room-penalty", { id: v.room.id, seatId: s.seatId, part, saran, ...isi }, d.saved))
            setUbah(null);
        refresh();
    }
    async function maafkan(strikeId: string, excuse: boolean, reason?: string) {
        if (
            await kirim(
                lang,
                "room-strike",
                { id: v.room.id, seatId: s.seatId, strikeId, excuse, reason },
                excuse ? t.forgiven : t.unforgiven,
            )
        )
            setMaaf(null);
        refresh();
    }
    return (
        <>
            {bagian.map((p) => {
                const x = s.violations[p],
                    putusan = s.penalties[p],
                    cut = cutOf(p),
                    tunggu = s.pending.includes(p),
                    lebih = s.overflow[p] ?? 0;
                return (
                    <section key={p} className="pan-vio" data-tunggu={tunggu || undefined}>
                        <h5>{T.part[p].l}</h5>
                        <p className="flex items-center gap-2 font-semibold">
                            {t.points(x?.points ?? 0)}{" "}
                            <Badge tone={(x?.level ?? 0) >= 2 ? "danger" : x?.level ? "warn" : "muted"}>
                                {t.levels[x?.level ?? 0]}
                            </Badge>
                        </p>
                        <p className="small">{cut > 0 ? t.suggested(cut) : t.noCut}</p>
                        {lebih > 0 && <p className="small">{t.overflow(lebih)}</p>}
                        {putusan && (
                            <p>
                                <b>{putusan.state === "applied" ? d.applied(putusan.pct) : d.waived}</b>
                                <small>
                                    {" "}
                                    {d.by(putusan.by)}
                                    {putusan.note && ` · ${putusan.note}`}
                                </small>
                            </p>
                        )}
                        {putusan && tunggu && <p className="text-warn">{k.ulang(putusan.pct, putusan.saran ?? 0)}</p>}
                        {(cut > 0 || putusan) &&
                            (v.me.canPenalty ? (
                                <div className="acts">
                                    {cut > 0 && (tunggu || putusan?.state !== "applied" || putusan.pct !== cut) && (
                                        <button
                                            type="button"
                                            className={`btn btn--small${tunggu ? " btn--primary" : ""}`}
                                            onClick={() => void putuskan(p, { state: "applied", pct: cut })}
                                        >
                                            {d.apply(cut)}
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        className="btn btn--small"
                                        onClick={() =>
                                            setUbah({ part: p, awal: putusan?.pct || cut || 10, saran: cut })
                                        }
                                    >
                                        {d.custom}
                                    </button>
                                    {(tunggu || putusan?.state !== "waived") && (
                                        <button
                                            type="button"
                                            className="btn btn--small"
                                            onClick={() => void putuskan(p, { state: "waived" })}
                                        >
                                            {d.waive}
                                        </button>
                                    )}
                                    {putusan && (
                                        <button
                                            type="button"
                                            className="btn btn--small"
                                            onClick={() => void putuskan(p, { clear: true })}
                                        >
                                            {d.undo}
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <p className="small">{d.onlyBoard}</p>
                            ))}
                    </section>
                );
            })}
            <section className="pan-langgar">
                <h5>{t.timeline}</h5>
                <ul className="pan-baris">
                    {[...s.kejadian]
                        .sort((a, b) => b.at - a.at)
                        .map((x) => (
                            <li key={x.id} data-maaf={x.excused ? "" : undefined}>
                                <span>
                                    {x.kinds.map((q) => T.con.drawer.kinds[q] ?? q).join(", ")}
                                    <small>
                                        {pukul(x.at)} · {T.part[x.part].s} ·{" "}
                                        {x.backAt !== null
                                            ? t.away(lama(x.backAt - x.at))
                                            : masihKeluar(s, x)
                                              ? t.stillAway
                                              : k.takKembali}
                                    </small>
                                    {x.excused && <small>{t.excused(x.excused.by, x.excused.reason)}</small>}
                                </span>
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    onClick={() => (x.excused ? void maafkan(x.id, false) : setMaaf(x.id))}
                                >
                                    {x.excused ? t.unforgive : t.forgive}
                                </button>
                            </li>
                        ))}
                </ul>
            </section>
            {ubah && (
                <UbahPersen
                    lang={lang}
                    awal={ubah.awal}
                    onClose={() => setUbah(null)}
                    onSimpan={(pct, note) => putuskan(ubah.part, { state: "applied", pct, note }, ubah.saran)}
                />
            )}
            {maaf && (
                <Maafkan lang={lang} onClose={() => setMaaf(null)} onYa={(alasan) => maafkan(maaf, true, alasan)} />
            )}
        </>
    );
}
