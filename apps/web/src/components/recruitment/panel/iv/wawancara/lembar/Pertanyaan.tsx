/** Step 1 of the sheet: one group of questions at a time, all of its cards in sight, the groups with what is left beside them. */
import { useEffect, useRef, useState } from "react";
import { CheckIcon, EyeIcon, PlusIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../../lib/language";
import { useMinWidth } from "../../../../../../lib/hooks";
import { isFail } from "../../../../../../lib/recruitment/client";
import { SHEET_TEXT_MAX, type IvQuestion } from "../../../../../../lib/recruitment/interview/interview";
import { fetchIvTes, type IvSheetResponse } from "../../../../../../lib/recruitment/interview/client";
import type { TesDetail } from "../../../../../../lib/recruitment/exam/score-api";
import Badge from "../../../../../ui/Badge";
import TesResult from "../../../cutting/TesResult";
import { bilang } from "../../../jadwal/bantu";
import { bi } from "../../ivStrings";
import { LM } from "../../lembarStrings";
import { SAYA, tukar, type Grup, type Kartuku } from "./kartu";
import { LB } from "./lembarKata";
import type { LembarKu } from "./useLembar";
import Switch from "../../../../../ui/Switch";

/** The real scores, asked for by a press: only this card shows them, so the rest of the interview is not coloured by them. */
function Nilai({ lang, d }: { lang: Lang; d: IvSheetResponse }) {
    const L = LM[lang],
        [tes, setTes] = useState<TesDetail | null>(),
        [sibuk, setSibuk] = useState(false);
    const tampil = async () => {
        setSibuk(true);
        const r = await fetchIvTes(d.candidate.id);
        setSibuk(false);
        if (isFail(r)) bilang(LB[lang].gagal, "danger");
        else setTes(r.tes);
    };
    return (
        <div className="pan-lwnilai">
            {tes === undefined ? (
                <button
                    type="button"
                    className="btn"
                    disabled={sibuk}
                    aria-busy={sibuk || undefined}
                    onClick={() => void tampil()}
                >
                    <EyeIcon aria-hidden="true" />
                    {L.revealBtn}
                </button>
            ) : (
                <>
                    <TesResult lang={lang} tes={tes} compact />
                    {d.scores?.rank != null && <p>{LB[lang].peringkat(d.scores.rank, d.scores.of)}</p>}
                </>
            )}
            <p className="small">{L.revealHint}</p>
        </div>
    );
}

export default function Pertanyaan({
    lang,
    s,
    grup,
    kini,
    pilih,
    kartuku,
    tulis,
}: {
    lang: Lang;
    s: LembarKu;
    grup: Grup[];
    kini: Grup;
    pilih(key: string): void;
    kartuku: Kartuku;
    tulis: boolean;
}) {
    const L = LM[lang],
        t = LB[lang],
        d = s.d!,
        lebar = useMinWidth(1100);
    const [baru, setBaru] = useState(""),
        [buka, setBuka] = useState(false);
    const judul = useRef<HTMLHeadingElement>(null),
        awal = useRef(kini.key);
    // Another group starts at its top, for the eye and for a screen reader; not on the first showing.
    useEffect(() => {
        if (awal.current === kini.key) return;
        awal.current = "";
        judul.current?.focus({ preventScroll: true });
        judul.current?.scrollIntoView({ block: "center" });
    }, [kini.key]);
    const saya = kini.key === SAYA;

    const daftar = (
        <>
            <ul>
                {grup.map((g) => (
                    <li key={g.key}>
                        <button
                            type="button"
                            aria-current={g.key === kini.key ? "step" : undefined}
                            onClick={() => {
                                setBuka(false);
                                pilih(g.key);
                            }}
                        >
                            <b>{g.nama}</b>
                            <span className="small num">
                                {g.soal.length > 0 && `${g.selesai}/${g.soal.length}`}
                                {g.soal.length > 0 && g.selesai === g.soal.length && <CheckIcon aria-hidden="true" />}
                            </span>
                        </button>
                    </li>
                ))}
            </ul>
            {tulis && (
                <Switch
                    checked={s.isi.answers._lab === "1"}
                    onChange={(on) =>
                        s.ubah((x) => ({
                            ...x,
                            answers: { ...x.answers, _lab: on ? "1" : "" },
                        }))
                    }
                >
                    <span>
                        {L.labToggle}
                        <small>{t.labIsi}</small>
                    </span>
                </Switch>
            )}
        </>
    );

    const kartu = (q: IvQuestion) => {
        const isi = saya ? (kartuku.ans[q.id] ?? "") : (s.isi.answers[q.id] ?? ""),
            lewat = (saya ? kartuku.skip : s.isi.skipped).includes(q.id),
            teks = bi(q.t, lang);
        return (
            <section key={q.id} className="card pan-lwq" data-key={q.id} data-lewat={lewat || undefined}>
                <div className="card__head">
                    <h4>{teks}</h4>
                    <span className="flex flex-wrap gap-1.5">
                        {q.only && <Badge tone="warn">{L.special}</Badge>}
                        {q.prio && <Badge tone={q.prio === "wajib" ? "accent" : "muted"}>{L.prio[q.prio]}</Badge>}
                        {q.g === "inggris" && <Badge tone="muted">{L.en}</Badge>}
                    </span>
                </div>
                {q.h && <p>{bi(q.h, lang)}</p>}
                {q.only && (
                    <p className="small">
                        {L.shownBecause(L.cond[q.only])}{" "}
                        {(q.only === "a24" || q.only === "te") && d.cond[q.only] === null && L.checkData}
                    </p>
                )}
                {q.reveal && <Nilai lang={lang} d={d} />}
                <textarea
                    aria-label={`${L.answer}: ${teks}`}
                    maxLength={SHEET_TEXT_MAX}
                    value={isi}
                    readOnly={!tulis || lewat}
                    placeholder={lewat ? L.skippedPh : tulis ? L.answer : L.notYet}
                    onChange={(e) => {
                        const v = e.target.value;
                        if (saya) kartuku.jawab(q.id, v);
                        else s.ubah((x) => ({ ...x, answers: { ...x.answers, [q.id]: v } }), v);
                    }}
                />
                <div className="flex items-center justify-between gap-3">
                    <span className="small num">{q.m ? t.menit(q.m) : ""}</span>
                    {tulis && (
                        <button
                            type="button"
                            className="btn btn--small"
                            aria-pressed={lewat}
                            aria-label={`${lewat ? L.unskip : L.skip}: ${teks}`}
                            onClick={() =>
                                saya ? kartuku.lewati(q.id) : s.ubah((x) => ({ ...x, skipped: tukar(x.skipped, q.id) }))
                            }
                        >
                            {lewat ? L.unskip : L.skip}
                        </button>
                    )}
                </div>
            </section>
        );
    };

    return (
        <div className="grid gap-5 items-start desktop:grid-cols-[17rem_minmax(0,1fr)] wide:grid-cols-[20rem_minmax(0,1fr)]">
            {lebar ? (
                <nav className="card pan-lwdaf" aria-label={L.rail}>
                    {daftar}
                </nav>
            ) : (
                <details
                    className="card pan-lwdaf pan-lipat"
                    open={buka}
                    onToggle={(e) => setBuka(e.currentTarget.open)}
                >
                    <summary>
                        {kini.nama}
                        <span className="small">{t.bagian(grup.indexOf(kini) + 1, grup.length)}</span>
                    </summary>
                    <div>{daftar}</div>
                </details>
            )}
            <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
                <div className="pan-lwgrup__h">
                    <h3 ref={judul} tabIndex={-1}>
                        {kini.nama}
                    </h3>
                    <span className="small">
                        {[t.bagian(grup.indexOf(kini) + 1, grup.length), kini.menit > 0 && t.menit(kini.menit)]
                            .filter(Boolean)
                            .join(" · ")}
                    </span>
                </div>
                {saya && (
                    <form
                        className="card pan-lwku"
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (!baru.trim()) return;
                            kartuku.tambah(baru.trim());
                            setBaru("");
                        }}
                    >
                        <p className="small">{t.kartukuIsi}</p>
                        <div className="flex gap-3 max-tablet:flex-col">
                            <input
                                value={baru}
                                maxLength={300}
                                placeholder={L.own}
                                aria-label={L.ownAria}
                                onChange={(e) => setBaru(e.target.value)}
                            />
                            <button type="submit" className="btn" disabled={!baru.trim()}>
                                <PlusIcon aria-hidden="true" />
                                {t.tambah}
                            </button>
                        </div>
                    </form>
                )}
                <div className="grid gap-4 wide:grid-cols-2">{kini.soal.map(kartu)}</div>
            </div>
        </div>
    );
}
