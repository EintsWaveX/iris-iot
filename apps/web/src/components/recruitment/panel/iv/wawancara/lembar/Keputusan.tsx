/** Step 3 of the sheet: the verdict, the special notes, the berita acara, who has sent, and what is still missing. */
import { useState } from "react";
import { CheckCircleIcon, QuestionIcon, WarningIcon, XCircleIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../../lib/language";
import { SHEET_TEXT_MAX } from "../../../../../../lib/recruitment/interview/interview";
import { isFail, recPost } from "../../../../../../lib/recruitment/client";
import Badge from "../../../../../ui/Badge";
import Confirm from "../../../../../ui/Confirm";
import { RB } from "../../../rollback/rollbackStrings";
import { bilang } from "../../../jadwal/bantu";
import CatatanKhusus from "../../CatatanKhusus";
import ResetSheet from "../../ResetSheet";
import { IV, bi, kasusText } from "../../ivStrings";
import { LM } from "../../lembarStrings";
import Kasus from "./Kasus";
import { LB } from "./lembarKata";
import type { LembarKu } from "./useLembar";

const W = "wawancara";
const VONIS = [
    ["lolos", CheckCircleIcon],
    ["ragu", QuestionIcon],
    ["cut", XCircleIcon],
] as const;

export default function Keputusan({
    lang,
    s,
    tulis,
    baca,
    menilai,
    kosong,
    kurang,
    batalKasus,
}: {
    lang: Lang;
    s: LembarKu;
    tulis: boolean;
    baca: boolean;
    menilai: boolean;
    /** Questions without an answer or a skip mark */ kosong: number;
    /** Gaps in Kesimpulan */ kurang: number;
    batalKasus(): void;
}) {
    const L = LM[lang],
        t = LB[lang],
        d = s.d!,
        R = RB[lang].sheet,
        w = IV(lang),
        kasus = d.shared?.case;
    const [catat, setCatat] = useState(false),
        [lagi, setLagi] = useState<{ nim: string; kode: string } | null>(null);
    const bukaLagi = async () => {
        const r = await recPost<{ ok: true }>("iv-sheet-reopen", {
            stage: W,
            id: d.candidate.id,
            grader: lagi!.nim,
        });
        setLagi(null);
        s.muat();
        bilang(isFail(r) ? (w.err[r.kode] ?? t.gagal) : R.done, isFail(r) ? "danger" : "ok");
    };
    const cek = (ok: boolean | "awas", teks: string) => (
        <li key={teks} data-ok={ok}>
            {ok === true ? (
                <CheckCircleIcon aria-hidden="true" />
            ) : ok ? (
                <WarningIcon aria-hidden="true" />
            ) : (
                <XCircleIcon aria-hidden="true" />
            )}
            {teks}
        </li>
    );
    return (
        <div className="pan-lwputus">
            <div className="pan-lwkol">
                <section className="card" data-key="verdict">
                    <div className="card__head">
                        <h3>{L.verdictTitle}</h3>
                    </div>
                    <div className="pan-lwvonis" role="group" aria-label={L.verdictTitle}>
                        {VONIS.map(([v, Ikon]) => (
                            <button
                                key={v}
                                type="button"
                                data-v={v}
                                aria-pressed={s.isi.verdict === v}
                                disabled={!tulis}
                                onClick={() => s.ubah((x) => ({ ...x, verdict: v }))}
                            >
                                <Ikon aria-hidden="true" />
                                {w.mine.verdict[v]}
                            </button>
                        ))}
                    </div>
                </section>
                {d.template.tags && (
                    <CatatanKhusus stage={W} id={d.candidate.id} lang={lang} locked={!tulis} readOnly={baca} />
                )}
            </div>
            <div className="pan-lwkol">
                <section className="card" data-key="ba">
                    <div className="card__head">
                        <h3>{L.ba}</h3>
                    </div>
                    {tulis && d.template.baChips.length > 0 && (
                        <div className="pan-lwchip">
                            {d.template.baChips
                                .map((c) => bi(c, lang))
                                .map((x) => (
                                    <button
                                        key={x}
                                        type="button"
                                        className="chipbtn"
                                        onClick={() => s.ubah((y) => ({ ...y, ba: `${y.ba && `${y.ba}\n`}${x}.` }))}
                                    >
                                        {x}
                                    </button>
                                ))}
                        </div>
                    )}
                    <textarea
                        aria-label={L.ba}
                        maxLength={SHEET_TEXT_MAX}
                        value={s.isi.ba}
                        readOnly={!tulis}
                        placeholder={tulis ? L.baPh : undefined}
                        onChange={(e) => {
                            const v = e.target.value;
                            s.ubah((x) => ({ ...x, ba: v }), v);
                        }}
                    />
                    {kasus && !kasus.status && (
                        <div
                            className="flex flex-wrap items-center justify-between gap-3 py-2.5 px-3.5 rounded-ctl border border-hairline bg-surface-2"
                            data-key="kasus"
                        >
                            <span>
                                <b>{t.kasusTercatat}</b>{" "}
                                {kasusText(w.kasus.kinds[kasus.kind as "telat"], W, lang, null)}
                                {kasus.kind === "telat" && kasus.minutes ? `, ${t.kasusTelat(kasus.minutes)}` : ""}
                            </span>
                            {tulis && (
                                <button type="button" className="btn btn--small" onClick={batalKasus}>
                                    {L.caseUndo}
                                </button>
                            )}
                        </div>
                    )}
                    {tulis && (
                        <button type="button" className="btn justify-self-start" onClick={() => setCatat(true)}>
                            <WarningIcon aria-hidden="true" />
                            {L.caseBtn}
                        </button>
                    )}
                </section>
                <section className="card pan-lwuji">
                    <div className="card__head">
                        <h3>{t.penguji}</h3>
                    </div>
                    <ul className="pan-baris">
                        {d.pair.map((p) => (
                            <li key={p.nim}>
                                <span>
                                    <b className="mono">{p.kode}</b>
                                </span>
                                <Badge tone={p.sent ? "ok" : "muted"}>{p.sent ? t.sudahKirim : t.belumKirim}</Badge>
                                {tulis && d.penuh && p.sent && p.nim !== d.me && (
                                    <button type="button" className="btn btn--small" onClick={() => setLagi(p)}>
                                        {R.button(p.kode)}
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
                {tulis && menilai && (
                    <section className="card">
                        <div className="card__head">
                            <h3>{L.before}</h3>
                        </div>
                        <ul className="pan-lwcek">
                            {cek(kosong ? "awas" : true, kosong ? L.chkQ(kosong) : L.chkAll)}
                            {cek(!kurang, kurang ? L.chkConcl(kurang) : L.chkConclOk)}
                            {cek(
                                !!s.isi.verdict,
                                s.isi.verdict ? L.chkVerdict(w.mine.verdict[s.isi.verdict]) : L.chkNoVerdict,
                            )}
                            {!s.isi.recording && cek("awas", L.chkRecOff)}
                        </ul>
                    </section>
                )}
                {tulis && d.penuh && (
                    <div className="acts flex-wrap justify-end">
                        {d.shared?.startedAt && (
                            <ResetSheet lang={lang} stage={W} id={d.candidate.id} scope="start" onDone={s.muat} />
                        )}
                        <ResetSheet lang={lang} stage={W} id={d.candidate.id} scope="all" onDone={s.muat} />
                    </div>
                )}
            </div>
            {catat && <Kasus lang={lang} d={d} onClose={() => setCatat(false)} selesai={s.muat} />}
            {lagi && (
                <Confirm
                    title={R.title}
                    body={R.body(lagi.kode)}
                    no={t.tetap}
                    yes={R.run}
                    onYes={() => void bukaLagi()}
                    onNo={() => setLagi(null)}
                    lang={lang}
                />
            )}
        </div>
    );
}
