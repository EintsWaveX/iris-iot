/** After sending: what was sent, the CaAs's video commitment to pass on, and where the examiner is needed next. */
import { useState } from "react";
import { CheckCircleIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../../lib/language";
import { sheetScore } from "../../../../../../lib/recruitment/interview/interview";
import type { IvMineSlot } from "../../../../../../lib/recruitment/interview/client";
import Field from "../../../../../ui/Field";
import { tgl } from "../../../../waktu";
import { bilang, depan, wib } from "../../../jadwal/bantu";
import { PN } from "../../penilaianStrings";
import { IV } from "../../ivStrings";
import { LM } from "../../lembarStrings";
import { WV } from "../wawancaraStrings";
import { LB } from "./lembarKata";
import type { LembarKu } from "./useLembar";
import DateInput from "../../../../../ui/DateInput";

export default function Terkirim({
    lang,
    s,
    slots,
    tulis,
    ubah,
    tutup,
}: {
    lang: Lang;
    s: LembarKu;
    slots: readonly IvMineSlot[];
    tulis: boolean;
    ubah(): void;
    tutup(): void;
}) {
    const L = LM[lang],
        d = s.d!,
        nama = depan(d.candidate.nama);
    const [kelas, setKelas] = useState<boolean | null>(null),
        [jam, setJam] = useState(
            () =>
                wib(
                    new Date(
                        (d.slot ? Date.parse(d.slot.endsAt) : Date.now()) + (d.template.video ?? 0) * 60_000,
                    ).toISOString(),
                ).jam,
        ),
        [dicatat, setDicatat] = useState(false);
    const berikut =
            d.slot &&
            slots
                .filter((x) => x.role === "penguji" && x.startsAt > d.slot!.startsAt && x.booths.some((b) => b.mine))
                .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0],
        caas = berikut?.booths.find((b) => b.mine);
    return (
        <div className="pan-lwusai">
            <section className="card">
                <div className="card__head">
                    <h3>
                        <CheckCircleIcon aria-hidden="true" />
                        {L.sentTitle(nama)}
                    </h3>
                </div>
                <p>
                    {L.sentBody(
                        s.isi.verdict ? IV(lang).mine.verdict[s.isi.verdict] : "-",
                        sheetScore(s.isi.levels, d.template.params, d.template.floor),
                        PN[lang].cuttingOf.wawancara,
                        d.cutting && tgl(d.cutting, lang),
                    )}
                </p>
                <div className="acts">
                    {tulis && (
                        <button type="button" className="btn" onClick={ubah}>
                            {LB[lang].ubah}
                        </button>
                    )}
                    <button type="button" className="btn btn--primary" onClick={tutup}>
                        {L.backSlots}
                    </button>
                </div>
            </section>
            {tulis && d.template.video !== null && (
                <section className="card">
                    <div className="card__head">
                        <h3>{L.vidTitle}</h3>
                    </div>
                    <p>{L.vidBody}</p>
                    <div className="pan-lwvid">
                        <div className="fld">
                            <span>{L.vidClass}</span>
                            <div className="seg" role="group" aria-label={L.vidClass}>
                                {[false, true].map((x) => (
                                    <button
                                        key={String(x)}
                                        type="button"
                                        aria-pressed={kelas === x}
                                        onClick={() => setKelas(x)}
                                    >
                                        {x ? L.yes : L.no}
                                    </button>
                                ))}
                            </div>
                        </div>
                        {kelas !== null && (
                            <>
                                <Field
                                    label={L.vidDeadline}
                                    hint={kelas ? L.vidAdjust : LB[lang].videoSetelah(d.template.video)}
                                >
                                    <DateInput type="time" value={jam} onChange={setJam} />
                                </Field>
                                <button
                                    type="button"
                                    className="btn"
                                    disabled={dicatat || !jam}
                                    onClick={() => {
                                        s.ubah((x) => ({ ...x, ba: `${x.ba && `${x.ba}\n`}${L.vidBa(jam)}` }));
                                        setDicatat(true);
                                        bilang(L.vidToast(jam, nama));
                                    }}
                                >
                                    {dicatat ? L.vidDone : L.vidTell}
                                </button>
                            </>
                        )}
                    </div>
                </section>
            )}
            {berikut && caas && (
                <section className="card">
                    <div className="card__head">
                        <h3>{L.nextEyebrow}</h3>
                    </div>
                    <p>
                        <b>{caas.candidate?.nama}</b>
                        <br />
                        {[
                            berikut.room,
                            tgl(wib(berikut.startsAt).tanggal, lang),
                            WV[lang].jam(wib(berikut.startsAt).jam, wib(berikut.endsAt).jam),
                        ].join(" · ")}
                    </p>
                </section>
            )}
        </div>
    );
}
