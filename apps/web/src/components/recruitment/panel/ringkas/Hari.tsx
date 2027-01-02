/** Beside the step: what comes next in the calendar with its countdown, and today's events with their attendance. */
import { useState } from "react";
import { CalendarBlankIcon, QrCodeIcon } from "@phosphor-icons/react";
import { href, useTick } from "../../../../lib/app";
import { jamServer } from "../../../../lib/clock";
import type { Lang } from "../../../../lib/language";
import { revealAtFor } from "../../../../lib/recruitment/admission/cutting";
import {
    eventHadir,
    eventLive,
    eventSegera,
    eventsToday,
    gateClosesAt,
    gateOpen,
} from "../../../../lib/recruitment/gates";
import { bukaBagian } from "../../../../lib/recruitment/panel-tab";
import type { RecEvent, StageKey } from "../../../../lib/recruitment/types";
import { judulAcara, tempatAcara } from "../../judul";
import { REC } from "../../recruitmentStrings";
import { jamAcara, saat, tgl, wibMs, kapanAcara } from "../../waktu";
import { LK } from "./langkahKata";
import Drawer from "../../../ui/Drawer";
import { S2 } from "../../s2Strings";
import Kehadiran from "../../qr/Kehadiran";

/** Kehadiran of the event that runs now, beside Ringkasan. */
function AttendanceDrawer({ lang, event, onClose }: { lang: Lang; event: RecEvent; onClose: () => void }) {
    return (
        <div className="v2">
            <Drawer
                open
                onClose={onClose}
                lang={lang}
                title={S2[lang].attend.title(judulAcara(event, lang))}
                sub={[kapanAcara(event, lang), event.place].filter(Boolean).join(" · ")}
            >
                <Kehadiran lang={lang} event={event} />
            </Drawer>
        </div>
    );
}

const p2 = (n: number) => String(n).padStart(2, "0");

/** "1 hari 03:18:00", by the server's clock. */
function Sisa({ ke, lang, label }: { ke: number; lang: Lang; label: string }) {
    useTick(1000);
    const s = Math.max(0, Math.floor((ke - jamServer()) / 1000)),
        d = Math.floor(s / 86_400),
        t = REC[lang].count;
    return (
        <span
            className="font-mono font-semibold tabular-nums text-[1.6rem] leading-tight"
            role="timer"
            aria-label={label}
        >
            {d > 0 && `${d} ${d === 1 ? t.day : t.days} `}
            {`${p2(Math.floor((s % 86_400) / 3600))}:${p2(Math.floor((s % 3600) / 60))}:${p2(s % 60)}`}
        </span>
    );
}

/** When an event begins: an announcement opens at noon unless it has its own hour. */
const mulaiPada = (e: RecEvent) =>
    e.kind === "announcement" && e.stage
        ? revealAtFor([e], e.stage)!.getTime()
        : wibMs(e.startsOn, e.dayStart ?? "00:00");

export function Berikut({
    lang,
    events,
    terkunci,
}: {
    lang: Lang;
    events: readonly RecEvent[];
    terkunci: Partial<Record<StageKey, unknown>>;
}) {
    const t = LK[lang];
    useTick(30_000);
    const kini = jamServer(),
        now = new Date(kini);
    const tutup = gateOpen(events, "daftar", now) ? gateClosesAt(events, "daftar", now) : null;
    // The acceptance day is the announcement's own day.
    const e = tutup
        ? null
        : (events
              .filter((x) => x.kind !== "acceptance" && mulaiPada(x) > kini)
              .sort((a, b) => mulaiPada(a) - mulaiPada(b) || a.sort - b.sort)[0] ?? null);
    if (!tutup && !e) return null;
    const umum = e?.kind === "announcement",
        ke = tutup ? Date.parse(tutup) : mulaiPada(e!),
        judul = tutup ? t.tutup : judulAcara(e!, lang);
    return (
        <section className="card" data-kartu="berikut">
            <h2>{judul}</h2>
            <p className="small" data-kapan="">
                {tutup
                    ? `${saat(new Date(ke - 60_000).toISOString(), lang)} WIB`
                    : umum || e!.dayStart
                      ? `${saat(new Date(ke).toISOString(), lang)} WIB`
                      : tgl(e!.startsOn, lang)}
            </p>
            <Sisa ke={ke} lang={lang} label={judul} />
            {umum && (
                <p className="small" data-kunci="">
                    {e!.stage && terkunci[e!.stage] ? t.amplopSiap : e!.stage === "penerimaan" ? t.terima : t.amplop}
                </p>
            )}
            <div className="acts">
                <button type="button" className="btn" onClick={() => bukaBagian("kalender")}>
                    <CalendarBlankIcon aria-hidden="true" />
                    {t.buka(REC[lang].nav.kalender)}
                </button>
            </div>
        </section>
    );
}

export function HariIni({
    lang,
    events,
    hariIni,
    absen,
}: {
    lang: Lang;
    events: readonly RecEvent[];
    hariIni: string;
    /** May keep attendance */ absen: boolean;
}) {
    const t = LK[lang];
    const [buka, setBuka] = useState<number | null>(null);
    const now = new Date(jamServer()),
        kini = eventsToday(events, now);
    const hidup = absen ? kini.find((e) => eventHadir(e) && eventLive(e, now)) : undefined;
    // Not running yet, but near: its QR can be set up now.
    const siap =
        !absen || hidup
            ? undefined
            : events.filter((e) => eventHadir(e) && eventSegera(e, now)).sort((a, b) => mulaiPada(a) - mulaiPada(b))[0];
    const dibuka = events.find((e) => e.id === buka);
    if (!kini.length && !siap) return null;
    return (
        <section className="card" data-kartu="hari">
            <div className="card__head">
                <h2>{t.acara}</h2>
                <span className="small">{tgl(hariIni, lang)}</span>
            </div>
            {kini.length > 0 && (
                <ul className="pan-rgacara">
                    {kini.map((e) => (
                        <li key={e.id}>
                            <b>{judulAcara(e, lang)}</b>
                            <span className="small">
                                {[
                                    e.dayStart && jamAcara(e, lang),
                                    e.endsOn !== hariIni && REC[lang].time.until(tgl(e.endsOn, lang)),
                                    tempatAcara(e.place, lang),
                                    e.dayStart && eventLive(e, now) && t.jalan,
                                ]
                                    .filter(Boolean)
                                    .join(" · ")}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
            {hidup && (
                <div className="acts">
                    <button type="button" className="btn" onClick={() => setBuka(hidup.id)}>
                        <QrCodeIcon aria-hidden="true" />
                        {t.absen}
                    </button>
                </div>
            )}
            {siap && (
                <>
                    <p className="small">{t.siapIsi(judulAcara(siap, lang), tgl(siap.startsOn, lang))}</p>
                    <div className="acts">
                        <a className="btn" href={href(lang, "/recruitment/qr")}>
                            <QrCodeIcon aria-hidden="true" />
                            {t.siapQr}
                        </a>
                    </div>
                </>
            )}
            {dibuka && <AttendanceDrawer lang={lang} event={dibuka} onClose={() => setBuka(null)} />}
        </section>
    );
}
