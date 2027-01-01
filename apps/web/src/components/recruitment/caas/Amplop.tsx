/** Amplop (mockup 13): the results as envelopes. A sealed one says nothing about what is in it; only holding the button opens it, and an opened one can be seen again. */
import { calmMotion } from "../../../lib/calm-motion";
import { useEffect, useRef, useState } from "react";
import {
    CheckCircleIcon,
    CheckIcon,
    ClockIcon,
    EnvelopeOpenIcon,
    EnvelopeSimpleIcon,
    SpeakerHighIcon,
    SpeakerSlashIcon,
    StarIcon,
} from "@phosphor-icons/react";
import { jamServer } from "../../../lib/jam";
import type { Lang } from "../../../lib/kelas";
import { setSound, usePrefs } from "../../../lib/prefs";
import { isFail, recPost } from "../../../lib/recruitment/client";
import { tanggalWib } from "../../../lib/recruitment/gates";
import { pickEvent, pickWindow } from "../../../lib/recruitment/slots";
import { isiNama, wordsFor } from "../../../lib/recruitment/settings";
import type {
    CandidateSlotsStage,
    CutStage,
    EnvelopeOpenResponse,
    EnvelopeView,
    EventLite,
    FinalResult,
    MeResponse,
    StageKey,
    RecEvent,
} from "../../../lib/recruitment/types";
import Badge from "../../v2/Badge";
import Dialog from "../../v2/Dialog";
import HoldButton from "../../v2/HoldButton";
import { judulAcara, tempatAcara } from "../judul";
import { burst, chime, makeShooter } from "../reveal/fx";
import { S2 } from "../s2Strings";
import { kapanAcara, tgl } from "../waktu";
import { CAAS } from "./caasStrings";
import { hariSlot, jamSlot } from "./DialogJadwal";

const wib = (iso: string) => tanggalWib(new Date(iso));
const LANJUT_PILIH: Partial<Record<CutStage, StageKey>> = {
    berkas: "tes_tulis",
    tes_tulis: "wawancara",
    tubes: "mengajar",
};

/** The results on their way: locked ones with their hour, then the announcements the calendar already shows. */
function datang(rec: MeResponse, events: RecEvent[], hariIni: string): { stage: CutStage; at: string }[] {
    const ada = new Set<string>(rec.envelopes.map((e) => e.stage));
    const umum = events
        .filter((e) => e.kind === "announcement" && e.stage && e.stage in S2.id.inbox.stage && e.startsOn >= hariIni)
        .map((e) => ({
            stage: e.stage as CutStage,
            at: `${e.startsOn}T${e.dayStart ?? "12:00"}:00+07:00`,
        }));
    return [...rec.pending.map((p) => ({ stage: p.stage, at: p.revealAt })), ...umum].filter(
        (x) => !ada.has(x.stage) && ada.add(x.stage),
    );
}

export function DaftarAmplop({
    lang,
    rec,
    events,
    hariIni,
    onBuka,
}: {
    lang: Lang;
    rec: MeResponse;
    events: RecEvent[];
    hariIni: string;
    onBuka(e: EnvelopeView): void;
}) {
    const t = CAAS[lang].amplop;
    const x = S2[lang].inbox;
    const jalan = !["out", "withdrawn", "accepted"].includes(rec.candidate?.status ?? "");
    const nanti = jalan ? datang(rec, events, hariIni) : [];
    const urut = [...rec.envelopes].sort((a, b) => Number(a.opened) - Number(b.opened));
    return (
        <section className="card" aria-labelledby="am-h">
            <div className="card__head">
                <div>
                    <h2 id="am-h">{CAAS[lang].tab.amplop}</h2>
                    <p className="small">{t.isi}</p>
                </div>
            </div>
            {!urut.length && !nanti.length ? (
                <p className="small">{t.kosong}</p>
            ) : (
                <ul className="rk-baris">
                    {urut.map((e) => (
                        <li key={e.stage} data-segel={e.opened ? undefined : ""}>
                            <span className="rk-baris__k" aria-hidden="true">
                                {e.opened ? <EnvelopeOpenIcon /> : <EnvelopeSimpleIcon />}
                            </span>
                            <div className="grid gap-0.5 min-w-0">
                                <b>{x.stage[e.stage]}</b>
                                <span className="small">
                                    {e.opened ? t.dibuka(tgl(wib(e.openedAt ?? e.revealAt).tanggal, lang)) : t.tersegel}
                                </span>
                            </div>
                            <span className="rk-baris__a">
                                {e.opened && (
                                    <Badge tone={e.result === "lolos" ? "ok" : "muted"}>
                                        {e.result === "lolos" ? x.lolos : x.gagal}
                                    </Badge>
                                )}
                                <button
                                    type="button"
                                    className={`btn btn--small ${e.opened ? "btn--ghost" : "btn--primary"}`}
                                    onClick={() => onBuka(e)}
                                >
                                    {e.opened ? t.ulang : t.buka}
                                </button>
                            </span>
                        </li>
                    ))}
                    {nanti.map((e) => (
                        <li key={e.stage}>
                            <span className="rk-baris__k" aria-hidden="true">
                                <ClockIcon />
                            </span>
                            <div className="grid gap-0.5 min-w-0">
                                <b>{x.stage[e.stage]}</b>
                                <span className="small">{x.comingAt(tgl(wib(e.at).tanggal, lang), wib(e.at).jam)}</span>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

/** One envelope: held open the first time, shown at once when seen again. `onDibuka` lets the page read its new state behind the dialog. */
export function DialogAmplop({
    lang,
    env,
    nama,
    words,
    tahap,
    events,
    onDibuka,
    onClose,
    onPerjalanan,
}: {
    lang: Lang;
    env: EnvelopeView;
    nama: string;
    words: MeResponse["words"];
    tahap: CandidateSlotsStage[];
    events: RecEvent[];
    onDibuka(): void;
    onClose(): void;
    onPerjalanan(): void;
}) {
    const t = CAAS[lang].amplop;
    const r = S2[lang].reveal;
    const { sound } = usePrefs();
    const [hasil, setHasil] = useState<FinalResult | null>(env.opened ? env.result : null);
    const [next, setNext] = useState<EventLite | null>(null);
    const [st, setSt] = useState<"" | "buka" | "gagal">("");
    const kanvas = useRef<HTMLCanvasElement>(null);
    const judul = useRef<HTMLHeadingElement>(null);
    const lolos = hasil === "lolos";

    // Only a pass is celebrated; reduced motion and Suara off are the effects' own business.
    useEffect(() => {
        if (!hasil) return;
        judul.current?.focus({ preventScroll: true });
        if (!lolos || !kanvas.current) return;
        chime("lolos");
        if (calmMotion()) return;
        const timers: number[] = [];
        let tembak: Awaited<ReturnType<typeof makeShooter>> | null = null;
        let usai = false;
        makeShooter(kanvas.current).then(
            (x) => {
                tembak = x;
                if (usai) x.shoot.reset();
                else burst(x, "lolos", timers);
            },
            () => {}, // no confetti: the words are the result
        );
        return () => {
            usai = true;
            timers.forEach(clearTimeout);
            tembak?.shoot.reset();
        };
    }, [hasil]);

    async function buka() {
        setSt("buka");
        const x = await recPost<EnvelopeOpenResponse>("envelope-open", { stage: env.stage });
        if (isFail(x)) return setSt("gagal");
        setSt("");
        setNext(x.next);
        setHasil(x.result);
        onDibuka();
    }
    const kata = wordsFor(words, env.stage, lang === "id" ? "id" : "en");
    const baris = lolos ? kata.lolosLine : kata.gagalLine;
    const bawaan = (env.stage === "penerimaan" ? r.terima : r)[lolos ? "lolosLine" : "gagalLine"];
    const lewat = env.through.map((k) => r.passed[k]).filter(Boolean);
    const kursi = next && tahap.find((x) => x.stage === next.stage && x.mine);
    // Picking the next session is an event of its own, which the server leaves out of `next`.
    const pe = LANJUT_PILIH[env.stage] && pickEvent(events, LANJUT_PILIH[env.stage]!);
    const w = pe && !kursi ? pickWindow(pe) : null;
    const milik = kursi?.slots.find((s) => s.id === kursi.mine!.slotId);
    return (
        <Dialog
            open
            onClose={onClose}
            title={r.eyebrow[env.stage]}
            lang={lang}
            headActs={
                <button
                    type="button"
                    className="icon-btn icon-btn--sm"
                    aria-label={t.suara}
                    aria-pressed={sound}
                    onClick={() => setSound(!sound)}
                >
                    {sound ? <SpeakerHighIcon aria-hidden="true" /> : <SpeakerSlashIcon aria-hidden="true" />}
                </button>
            }
            actions={
                hasil && (
                    <button type="button" className="btn btn--primary" onClick={onPerjalanan}>
                        {t.lihat}
                    </button>
                )
            }
        >
            {!hasil ? (
                <div className="rk-amplop">
                    <span className="rk-amplop__ik" aria-hidden="true">
                        <EnvelopeSimpleIcon />
                    </span>
                    <p className="small">{t.petunjuk}</p>
                    <HoldButton
                        utama
                        label={st === "buka" ? t.membuka : t.tahan}
                        disabled={st === "buka"}
                        onHeld={buka}
                    />
                    {st === "gagal" && (
                        <p className="fld__error" role="alert">
                            {t.gagal}
                        </p>
                    )}
                </div>
            ) : (
                <div className="rk-amplop">
                    <span className="rk-amplop__ik" data-nada={lolos ? "ok" : "tenang"} aria-hidden="true">
                        {lolos ? <CheckCircleIcon /> : <StarIcon />}
                    </span>
                    <h3 ref={judul} tabIndex={-1}>
                        {(lolos ? kata.lolosTitle : kata.gagalTitle) ?? (lolos ? r.lolosTitle : r.gagalTitle)}
                    </h3>
                    <p>{baris ? isiNama(baris, nama) : bawaan(nama)}</p>
                    {lolos && next && (
                        <dl className="figs">
                            <div>
                                <dt>{r.next}</dt>
                                <dd>{judulAcara(next, lang)}</dd>
                                <dd className="small">
                                    {milik
                                        ? `${hariSlot(milik, lang)} · ${jamSlot(milik, lang)} · ${milik.room}`
                                        : [kapanAcara(next, lang), tempatAcara(next.place, lang)]
                                              .filter(Boolean)
                                              .join(" · ")}
                                </dd>
                            </div>
                        </dl>
                    )}
                    {lolos && w && w.closesAt.getTime() > jamServer() && (
                        <p className="small">
                            {r.pickOpens(
                                `${tgl(tanggalWib(w.opensAt).tanggal, lang)}, ${tanggalWib(w.opensAt).jam}`,
                                tgl(tanggalWib(new Date(w.closesAt.getTime() - 1)).tanggal, lang),
                            )}
                        </p>
                    )}
                    {!lolos && lewat.length > 0 && (
                        <div>
                            <p className="lbl">{r.got}</p>
                            <ul>
                                {lewat.map((x) => (
                                    <li key={x}>
                                        <CheckIcon aria-hidden="true" />
                                        {x}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    {lolos && (
                        <canvas
                            ref={kanvas}
                            className="fixed inset-0 size-full pointer-events-none"
                            aria-hidden="true"
                        />
                    )}
                </div>
            )}
        </Dialog>
    );
}
