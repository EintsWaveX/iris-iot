/** The seat itself: how it stands, a message, holding it, more time, signing in by hand; what is rare sits under "Lainnya". */
import { useState } from "react";
import type { Lang } from "../../../../../lib/language";
import { roomView, seatLeft } from "../../../../../lib/recruitment/exam/room";
import type { ConsoleSeat, ConsoleView, RerollReason } from "../../../../../lib/recruitment/exam/room-api";
import Confirm from "../../../../ui/Confirm";
import Field from "../../../../ui/Field";
import { RB } from "../../rollback/rollbackStrings";
import { RG } from "../ruang/ruangStrings";
import type { LembarProps } from "./Lembar";
import { MENIT, depan, kabar, kirim, kirimAksi, lama, pukul, useKontrol, useSatu } from "./bantu";
import { KO } from "./konsolStrings";

type P = { lang: Lang; v: ConsoleView; s: ConsoleSeat; refresh(): void };

/** What was typed for a seat and not sent yet, while this page is open. */
const draf = new Map<string, string>();

function Pesan({ lang, v, s, refresh }: P) {
    const t = RG[lang].con.vio.warn,
        k = KO[lang].lembar,
        kunci = `${v.room.id}:${s.candidateId}`;
    const [teks, setTeks] = useState(draf.get(kunci) ?? "");
    const tulis = (x: string) => {
        draf.set(kunci, x);
        setTeks(x);
    };
    const { sibuk, satu } = useSatu();
    const krm = () =>
        satu(async () => {
            // The next message may be typed while this one is on its way: that one stays.
            if (
                (await kirim(lang, "room-warn", { id: v.room.id, seatId: s.seatId, text: teks.trim() }, k.terkirim)) &&
                draf.get(kunci) === teks
            )
                tulis("");
            refresh();
        });
    return (
        <section className="pan-pesan">
            <h5>{k.pesan}</h5>
            <div className="pan-saring">
                {(v.atur.pesan ?? t.presets).map((m) => (
                    <button key={m} type="button" className="chipbtn" onClick={() => tulis(m)}>
                        {m}
                    </button>
                ))}
            </div>
            <Field label={k.pesanIsi}>
                <textarea rows={2} maxLength={300} value={teks} onChange={(e) => tulis(e.target.value)} />
            </Field>
            <div className="acts">
                <button
                    type="button"
                    className="btn btn--small btn--primary"
                    disabled={!teks.trim() || sibuk}
                    onClick={() => void krm()}
                >
                    {t.send}
                </button>
            </div>
            {s.warnings.length > 0 && (
                <ul className="pan-baris">
                    {[...s.warnings]
                        .sort((a, b) => b.at - a.at)
                        .map((w) => (
                            <li key={w.id}>
                                <span>
                                    {w.source === "auto" ? t.auto(w.level) : w.text}
                                    <small>
                                        {pukul(w.at)}
                                        {w.source === "staff" && ` · ${t.staff(w.by)}`} · {w.seen ? t.seen : t.unseen}
                                    </small>
                                </span>
                            </li>
                        ))}
                </ul>
            )}
        </section>
    );
}

function Tahan({ lang, v, s, refresh }: P) {
    const t = RG[lang].con.vio.hold,
        tahan = s.heldAt !== null;
    async function ganti() {
        const r = await kirim<{ ok: true; creditedMs?: number }>(
            lang,
            "room-hold",
            { id: v.room.id, seatId: s.seatId, hold: !tahan },
            tahan ? undefined : t.held,
        );
        if (r && tahan) kabar(t.released(Math.round((r.creditedMs ?? 0) / MENIT)));
        refresh();
    }
    return (
        <section>
            <h5>{t.title}</h5>
            <p className="small">{tahan ? t.since(pukul(s.heldAt!)) : t.body}</p>
            {v.me.isMaster ? (
                <div className="acts">
                    <button
                        type="button"
                        className={`btn btn--small${tahan ? " btn--primary" : ""}`}
                        onClick={() => void ganti()}
                    >
                        {tahan ? t.release : t.hold}
                    </button>
                </div>
            ) : (
                <p className="small">{t.onlyMaster}</p>
            )}
        </section>
    );
}

function Waktu({ lang, v, s, refresh, now }: P & { now: number }) {
    const t = RG[lang].con,
        d = t.drawer,
        k = useKontrol(v, now);
    const [menit, setMenit] = useState<number | null>(null);
    const isi = { act: "seat-time" as const, seatId: s.seatId, deltaMs: (menit ?? 1) * MENIT },
        tolak = k.bisa(isi);
    async function beri() {
        setMenit(null);
        await kirimAksi(lang, v, isi, d.gave(depan(s.nama), menit!));
        refresh();
    }
    if (tolak === "tahap_salah") return null;
    return (
        <section>
            <h5>{d.timeFor}</h5>
            <p className="small">{d.timeHint}</p>
            <div className="pan-saring">
                {v.atur.kursiMenit.map((m) => (
                    <button
                        key={m}
                        type="button"
                        className="chipbtn"
                        aria-pressed={m === menit}
                        onClick={() => setMenit(m === menit ? null : m)}
                    >
                        +{m} {t.ctl.min}
                    </button>
                ))}
            </div>
            {/* It cannot be taken back, so choosing and giving are two steps. */}
            {menit !== null && (
                <div className="acts">
                    <button
                        type="button"
                        className="btn btn--small btn--primary"
                        disabled={!!tolak}
                        onClick={() => void beri()}
                    >
                        {KO[lang].lembar.beri(menit)}
                    </button>
                </div>
            )}
            {tolak && <p className="small">{t.guard[tolak] ?? t.fail}</p>}
        </section>
    );
}

function Masuk({ lang, v, s, refresh }: P) {
    const g = RG[lang].con.drawer.sign;
    const [alasan, setAlasan] = useState("");
    async function tandai(batal: boolean) {
        const r = await kirim(
            lang,
            "attend-manual",
            {
                id: s.candidateId,
                event: v.room.eventId,
                ...(batal ? { undo: true } : { reason: alasan.trim() }),
            },
            batal ? g.undone : g.marked(depan(s.nama)),
        );
        if (r) setAlasan("");
        refresh();
    }
    return (
        <section className="pan-masuk">
            <h5>{g.title}</h5>
            {s.present ? (
                <ul className="pan-baris">
                    <li>
                        <span>
                            {g.done}
                            <small>
                                {g.viaManual(s.present.by)}
                                {s.present.reason && ` · ${s.present.reason}`}
                            </small>
                        </span>
                        {/* A proctor takes back their own mark; a colleague's is for who keeps the attendance. */}
                        {(s.present.aku || v.me.canHadir) && (
                            <button type="button" className="btn btn--small" onClick={() => void tandai(true)}>
                                {g.undo}
                            </button>
                        )}
                    </li>
                </ul>
            ) : (
                <>
                    <p className="small">{g.none}</p>
                    <Field label={KO[lang].lembar.alasan}>
                        <input maxLength={60} value={alasan} onChange={(e) => setAlasan(e.target.value)} />
                    </Field>
                    <div className="acts">
                        <button type="button" className="btn btn--small" onClick={() => void tandai(false)}>
                            {g.button}
                        </button>
                    </div>
                </>
            )}
        </section>
    );
}

/** Live Coding: the Master deals this seat another hand. */
function Undi({ lang, v, s, refresh }: P) {
    const d = RG[lang].con.drawer;
    const [alasan, setAlasan] = useState<string | null>(null);
    const pilihan = v.atur.alasan ?? ["topik_terlalu_mirip", "lainnya"];
    const [tanya, setTanya] = useState(false);
    async function undi() {
        setTanya(false);
        if (await kirimAksi(lang, v, { act: "reroll", what: "topic", seatId: s.seatId, reason: alasan }, d.redrawDone))
            setAlasan(null);
        refresh();
    }
    return (
        <section>
            <h5>{d.redrawTopic}</h5>
            <p className="small">{d.redrawHint}</p>
            <div className="pan-saring" role="group" aria-label={d.redrawAsk}>
                {pilihan.map((x) => (
                    <button
                        key={x}
                        type="button"
                        className="chipbtn"
                        aria-pressed={alasan === x}
                        onClick={() => setAlasan(x)}
                    >
                        {d.reasons[x as RerollReason] ?? x}
                    </button>
                ))}
            </div>
            <div className="acts">
                <button type="button" className="btn btn--small" disabled={!alasan} onClick={() => setTanya(true)}>
                    {d.redraw}
                </button>
            </div>
            {tanya && (
                <Confirm
                    lang={lang}
                    title={d.redrawTopic}
                    body={d.redrawConfirm(depan(s.nama))}
                    no={RG[lang].con.cancel}
                    yes={d.redraw}
                    onNo={() => setTanya(false)}
                    onYes={() => void undi()}
                />
            )}
        </section>
    );
}

function Reset({ lang, v, s, refresh }: P) {
    const r = RB[lang];
    const [tanya, setTanya] = useState(false);
    async function reset() {
        setTanya(false);
        await kirim(lang, "room-seat-reset", { id: v.room.id, candidateId: s.candidateId }, r.seat.done);
        refresh();
    }
    return (
        <section>
            <h5>{r.seat.button}</h5>
            <p className="small">{r.seat.body}</p>
            <div className="acts">
                <button type="button" className="btn btn--small btn--text-danger" onClick={() => setTanya(true)}>
                    {r.seat.button}
                </button>
            </div>
            {tanya && (
                <Confirm
                    lang={lang}
                    danger
                    title={r.seat.title}
                    body={r.seat.body}
                    no={RG[lang].con.cancel}
                    yes={r.seat.run}
                    onNo={() => setTanya(false)}
                    onYes={() => void reset()}
                />
            )}
        </section>
    );
}

export default function LembarKursi({ lang, v, now, s, online, refresh }: LembarProps) {
    const t = RG[lang].con,
        d = t.drawer,
        { cur } = v.state,
        run = cur ? v.state.runs[cur] : undefined,
        { view } = roomView(v.state, now);
    const usai = view === "finished",
        siap = view === "setup" || view === "persiapan",
        duduk = s.seatId !== null,
        p = { lang, v, s, refresh };
    const bisaMasuk = v.room.eventId !== null && (v.me.isPengawas || v.me.canHadir);
    const bisaUndi =
        v.me.isMaster && duduk && (view === "livecode-spin" || (cur === "livecode" && !!run && run.state !== "ended"));
    const bisaReset = v.me.canReset && duduk && (siap || usai);
    return (
        <>
            <dl className="pan-dl">
                {run && !usai && (
                    <>
                        <div>
                            <dt>{d.part}</dt>
                            <dd>{cur && s.done[cur] !== undefined ? d.handed : d.answered(s.answered, s.total)}</dd>
                        </div>
                        {duduk && (
                            <div>
                                <dt>{d.timeLeft}</dt>
                                <dd className="num">
                                    {lama(seatLeft(run, s.seatId!, now), true)}
                                    {s.extraMs > 0 && ` (${d.withExtra(Math.round(s.extraMs / MENIT))})`}
                                </dd>
                            </div>
                        )}
                    </>
                )}
                {!usai && (
                    <div>
                        <dt>{d.connection}</dt>
                        <dd>
                            {!s.checkedIn
                                ? t.grid.notIn
                                : online === null
                                  ? "-"
                                  : online
                                    ? t.grid.online
                                    : t.grid.offline}
                        </dd>
                    </div>
                )}
                {s.present?.via === "qr" && (
                    <div>
                        <dt>{d.sign.title}</dt>
                        <dd>{d.sign.viaQr}</dd>
                    </div>
                )}
            </dl>
            {bisaMasuk && s.present?.via !== "qr" && <Masuk {...p} />}
            {duduk && s.checkedIn && !usai && (
                <>
                    <Pesan {...p} />
                    <Tahan {...p} />
                </>
            )}
            {v.me.isMaster && duduk && !siap && !usai && <Waktu {...p} now={now} />}
            {(bisaUndi || bisaReset || (v.me.canMove && siap)) && (
                <details className="pan-lipat">
                    <summary>{KO[lang].lembar.lainnya}</summary>
                    <div className="pan-lembar__isi">
                        {bisaUndi && <Undi {...p} />}
                        {bisaReset && <Reset {...p} />}
                        {v.me.canMove && siap && <p className="small">{d.moveHint}</p>}
                    </div>
                </details>
            )}
        </>
    );
}
