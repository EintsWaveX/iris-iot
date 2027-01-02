/** What happened in the room, newest first. What was there when the console opened counts as read. */
import { useMemo, useState } from "react";
import type { Lang } from "../../../../../lib/language";
import { aktivitas, type Baris } from "../../../../../lib/recruitment/exam/console";
import type { ConsoleView, RoomLogLine } from "../../../../../lib/recruitment/exam/room-api";
import { RG } from "../ruang/ruangStrings";
import { MENIT, depan, lama, pukul } from "./bantu";
import { KO } from "./konsolStrings";
import { Paged } from "../../../../ui/Pager";

function kalimat(lang: Lang, v: ConsoleView, b: Baris): string {
    const { baris, lain } = KO[lang].akt,
        d = b.data,
        ms = (d.deltaMs ?? d.addMs ?? d.creditedMs ?? d.ms ?? null) as number | null;
    const s = v.seats.find((x) => x.candidateId === b.candidateId),
        jenis = RG[lang].con.drawer.kinds;
    const tulis = baris[b.jenis];
    if (!tulis) return lain(b.nama);
    return tulis(b.nama, {
        caas: s ? depan(s.nama) : "CaAs",
        part: b.part ? RG[lang].part[b.part].l : "",
        ms,
        masih: d.masih === true,
        menit: Math.round((ms ?? 0) / MENIT),
        lama: lama(Math.abs(ms ?? 0)),
        pct: Number(d.pct ?? 0),
        putusan: d.state,
        ya: d.excuse === true,
        jenis: ((d.kinds as string[] | undefined) ?? []).map((x) => jenis[x] ?? x).join(", "),
        tingkat: Number(d.level ?? 0),
    });
}

export default function Aktivitas({
    lang,
    v,
    log,
    now,
}: {
    lang: Lang;
    v: ConsoleView;
    log: RoomLogLine[];
    now: number;
}) {
    const t = KO[lang].akt;
    const [dibaca, setDibaca] = useState(now);
    const baris = useMemo(() => aktivitas(log, v.seats), [log, v.seats]);
    const baru = baris.filter((b) => b.at > dibaca).length;
    return (
        <section className="pan-akt" aria-label={t.judul}>
            <div className="card__head">
                <h4>{t.judul}</h4>
                {baru > 0 && (
                    <button
                        type="button"
                        className="btn btn--small"
                        onClick={() => setDibaca(Math.max(now, baris[0]!.at))}
                    >
                        {t.dibaca} ({baru})
                    </button>
                )}
            </div>
            {baris.length === 0 ? (
                <p className="small">{t.kosong}</p>
            ) : (
                <Paged items={baris} id="aktivitas" size={10} lang={lang}>
                    {(hal) => (
                        <ol>
                            {hal.map((b) => (
                                <li key={b.id} data-nada={b.tone || undefined} data-baru={b.at > dibaca || undefined}>
                                    <time>{pukul(b.at)}</time>
                                    <span>
                                        {kalimat(lang, v, b)}
                                        {b.at > dibaca && <span className="sr"> ({t.baru})</span>}
                                    </span>
                                </li>
                            ))}
                        </ol>
                    )}
                </Paged>
            )}
        </section>
    );
}
