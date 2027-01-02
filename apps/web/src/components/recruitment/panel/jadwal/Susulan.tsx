/**
 * Susulan of a stage: who missed their evening, where each stands in the offer (the server works it out, src/lib/recruitment/interview/makeup.ts),
 * and what the committee does: offer, write down an answer that came by chat, seat them on the Susulan day, or take it back.
 */
import { useState } from "react";
import type { Lang } from "../../../../lib/language";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import { ANSWER_VIA, NOTE_MIN, type AnswerVia, type MakeupStage } from "../../../../lib/recruitment/interview/makeup";
import type { MakeupListResponse, MakeupRow, useMakeupList } from "../../../../lib/recruitment/interview/makeup-client";
import { bukaBagian } from "../../../../lib/recruitment/panel-tab";
import Pager, { NOUN, usePager } from "../../../ui/Pager";
import Badge from "../../../ui/Badge";
import Confirm from "../../../ui/Confirm";
import Dialog from "../../../ui/Dialog";
import Field from "../../../ui/Field";
import LoadView from "../../../ui/LoadView";
import StateView from "../../../ui/StateView";
import { MK } from "../../makeupStrings";
import { saat, tgl } from "../../waktu";
import SetelanDialog from "../SetelanDialog";
import { bilang, depan, hariSingkat } from "./bantu";
import { PL } from "./plotStrings";

const NADA = {
    tunggu: "warn",
    tawar: "accent",
    ya: "warn",
    ditempatkan: "ok",
    mundur: "danger",
} as const;
type Mode = "catat" | "ubah" | "pulihkan";
const pesan = (lang: Lang, kode: string) => MK(lang).papan.toast.err[kode] ?? MK(lang).papan.toast.fail;

/** How the answer came in, and what was written with it. */
function jejak(r: MakeupRow, d: MakeupListResponse, lang: Lang): string {
    const m = MK(lang),
        w = m.papan;
    if (r.unanswered && d.deadline) return w.trailUnanswered(saat(d.deadline, lang));
    if (r.via && r.via !== "web")
        return [w.trailRecorded(m.via[r.via as AnswerVia], r.by ?? ""), r.note].filter(Boolean).join(" ");
    if (r.via === "web" && r.answeredAt) return r.state === "mundur" ? w.trailDeclinedWeb : w.trailAnsweredWeb;
    return "";
}

export default function Susulan({
    lang,
    stage,
    list,
}: {
    lang: Lang;
    stage: MakeupStage;
    list: ReturnType<typeof useMakeupList>;
}) {
    const t = PL[lang],
        m = MK(lang),
        w = m.papan,
        d = list.data;
    const [dlg, setDlg] = useState<{ row: MakeupRow; mode: Mode } | null>(null);
    const [taruh, setTaruh] = useState<MakeupRow | null>(null);
    const [tarik, setTarik] = useState<MakeupRow | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const pg = usePager(d?.rows ?? [], { id: "susulan", size: 10, reset: [stage] });
    if (!d)
        return (
            <div className="pan-kosong">
                <LoadView lang={lang} poll={list} loading={t.muat} failed={t.gagalMuat} body={t.gagalMuatIsi} />
            </div>
        );
    const keKalender = (
        <button type="button" className="btn" onClick={() => bukaBagian("kalender")}>
            {t.kalender}
        </button>
    );
    if (!d.day && !d.rows.length)
        return (
            <div className="pan-kosong">
                <StateView kind="empty" title={t.susulan.tanpaHari} body={t.susulan.tanpaHariIsi} action={keKalender} />
            </div>
        );

    /** `from` is where this screen shows them: whoever moved them since is not undone. */
    async function kirim(aksi: string, r0: MakeupRow, ok: string, body: Record<string, unknown> = { id: r0.id }) {
        setSibuk(true);
        const r = await recPost<{ ok: true }>(aksi, { stage, from: r0.slotId, ...body });
        setSibuk(false);
        if (isFail(r))
            bilang(
                r.kode === "berubah"
                    ? t.papan.didahului(depan(r0.nama))
                    : r.kode === "slot_salah" || r.kode === "tidak_ditemukan"
                      ? t.papan.ruangHilang
                      : pesan(lang, r.kode),
                "danger",
            );
        else bilang(ok);
        list.refresh();
    }
    const tombol = (r: MakeupRow) => {
        const b = (label: string, onClick: () => void, utama = false, mati = false) => (
            <button
                key={label}
                type="button"
                className={`btn btn--small${utama ? " btn--primary" : ""}`}
                disabled={sibuk || mati}
                onClick={onClick}
            >
                {label}
            </button>
        );
        const n = depan(r.nama),
            catat = (mode: Mode) => () => setDlg({ row: r, mode });
        if (r.state === "tunggu") return b(w.offer, () => void kirim("ms-offer", r, w.toast.offered(n)), true, !d.day);
        // Whoever was offered it can be taken back, whatever the answer.
        const akhir = b(w.retract, () => setTarik(r));
        if (r.state === "tawar") return [b(w.record, catat("catat"), true), b(w.place, () => setTaruh(r)), akhir];
        if (r.state === "ya") return [b(w.place, () => setTaruh(r), true), b(w.edit, catat("ubah")), akhir];
        if (r.state === "ditempatkan")
            return [
                b(w.release, () => void kirim("ms-release", r, w.toast.released(n))),
                b(w.edit, catat("ubah")),
                akhir,
            ];
        return [b(w.reinstate, catat("pulihkan")), akhir];
    };
    return (
        <section className="card pan-susul">
            {!d.day && (
                <div className="pan-susul__atas">
                    <p className="small">{w.noDay}</p>
                    {keKalender}
                </div>
            )}
            {d.day && (
                <p className="small">
                    {[
                        t.susulan.line(tgl(d.day, lang), d.from ?? "", d.to ?? ""),
                        d.deadline && t.susulan.batas(saat(d.deadline, lang)),
                    ]
                        .filter(Boolean)
                        .join(" · ")}
                </p>
            )}
            {d.rows.length ? (
                <ul className="pan-baris">
                    {pg.rows.map((r) => {
                        const di = r.room && r.startsAt,
                            teks = jejak(r, d, lang);
                        return (
                            <li key={r.id}>
                                <span>
                                    <b>{r.nama}</b>
                                    <small>
                                        {[
                                            di &&
                                                (r.state === "ditempatkan"
                                                    ? `${r.room}, ${saat(r.startsAt!, lang)}`
                                                    : w.absentIn(r.room!, hariSingkat(r.startsAt!, lang))),
                                            r.why && (w.why[r.why] ?? r.why),
                                        ]
                                            .filter(Boolean)
                                            .join(" · ")}
                                    </small>
                                    {teks && <small>{teks}</small>}
                                </span>
                                <Badge tone={NADA[r.state]}>{m.state[r.state]}</Badge>
                                <span className="acts">{tombol(r)}</span>
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <StateView kind="empty" title={w.empty} body={stage === "tes_tulis" ? w.emptyHintTulis : w.emptyHint} />
            )}
            <Pager pg={pg} noun={NOUN[lang].baris} lang={lang} />
            {dlg && <Jawaban lang={lang} stage={stage} {...dlg} refresh={list.refresh} onClose={() => setDlg(null)} />}
            {tarik && (
                <Confirm
                    lang={lang}
                    danger
                    busy={sibuk}
                    title={w.retractTitle(tarik.nama)}
                    body={w.retractBody}
                    no={t.batal}
                    yes={w.retractYes}
                    onNo={() => setTarik(null)}
                    onYes={async () => {
                        await kirim("ms-retract", tarik, w.toast.retracted(depan(tarik.nama)));
                        setTarik(null);
                    }}
                />
            )}
            {taruh && (
                <Dialog
                    open
                    lang={lang}
                    title={w.placeTitle}
                    sub={w.placeDesc(taruh.nama)}
                    onClose={() => setTaruh(null)}
                    actions={
                        <button type="button" className="btn dlg__left" onClick={() => setTaruh(null)}>
                            {t.batal}
                        </button>
                    }
                >
                    {d.slots.length ? (
                        <div className="pan-pilihruang">
                            {d.slots.map((s) => (
                                <button
                                    key={s.id}
                                    type="button"
                                    className="btn"
                                    disabled={sibuk || s.id === taruh.slotId || s.taken >= s.capacity}
                                    onClick={async () => {
                                        await kirim("slot-set", taruh, w.toast.placed(depan(taruh.nama)), {
                                            op: "move",
                                            candidateId: taruh.id,
                                            toSlot: s.id,
                                        });
                                        setTaruh(null);
                                    }}
                                >
                                    {w.slotLine(s.room, saat(s.startsAt, lang), s.taken, s.capacity)}
                                </button>
                            ))}
                        </div>
                    ) : (
                        <p className="small">{w.noSlots}</p>
                    )}
                </Dialog>
            )}
        </section>
    );
}

/** An answer that did not come through the CaAs's own page, or bringing back somebody who withdrew. */
function Jawaban({
    lang,
    stage,
    row,
    mode,
    refresh,
    onClose,
}: {
    lang: Lang;
    stage: MakeupStage;
    row: MakeupRow;
    mode: Mode;
    refresh(): void;
    onClose(): void;
}) {
    const m = MK(lang),
        w = m.papan,
        d = w.dlg,
        pulih = mode === "pulihkan";
    const [awal] = useState(() => ({
        ans: "ikut" as "ikut" | "tidak",
        via: ANSWER_VIA.includes(row.via as AnswerVia) ? (row.via as AnswerVia) : ("line" as AnswerVia),
        note: pulih ? "" : row.note,
    }));
    const [isi, setIsi] = useState(awal);
    const wajib = pulih || isi.ans === "tidak";
    async function kirim() {
        if (wajib && isi.note.trim().length < NOTE_MIN) return d.noteMin;
        const r = await recPost<{ ok: true }>("ms-record", {
            id: row.id,
            stage,
            from: row.slotId,
            ans: pulih ? "pulihkan" : isi.ans,
            via: isi.via,
            note: isi.note.trim(),
        });
        refresh();
        if (isFail(r)) return r.kode === "berubah" ? PL[lang].papan.didahului(depan(row.nama)) : pesan(lang, r.kode);
        bilang((pulih ? w.toast.reinstated : w.toast.recorded)(depan(row.nama)));
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={d[mode]}
            sub={pulih ? d.descReinstate(row.nama, row.unanswered) : d.descRecord(depan(row.nama))}
            selalu
            kotor={JSON.stringify(isi) !== JSON.stringify(awal)}
            simpan={pulih ? d.reinstateBtn : d.save}
            kirim={kirim}
            onClose={onClose}
        >
            {!pulih && (
                <div className="pan-grup">
                    <span className="lbl">{d.answer}</span>
                    <div className="seg" role="group" aria-label={d.answer}>
                        {(["ikut", "tidak"] as const).map((x) => (
                            <button
                                key={x}
                                type="button"
                                aria-pressed={isi.ans === x}
                                onClick={() => setIsi({ ...isi, ans: x })}
                            >
                                {x === "ikut" ? d.join : d.cant}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            <Field label={d.viaLabel}>
                <select value={isi.via} onChange={(e) => setIsi({ ...isi, via: e.target.value as AnswerVia })}>
                    {ANSWER_VIA.map((v) => (
                        <option key={v} value={v}>
                            {m.via[v]}
                        </option>
                    ))}
                </select>
            </Field>
            <Field label={pulih ? d.noteReinstate : wajib ? d.noteReq : d.noteOpt} hint={d.logged}>
                <textarea
                    rows={3}
                    maxLength={500}
                    value={isi.note}
                    onChange={(e) => setIsi({ ...isi, note: e.target.value })}
                />
            </Field>
        </SetelanDialog>
    );
}
