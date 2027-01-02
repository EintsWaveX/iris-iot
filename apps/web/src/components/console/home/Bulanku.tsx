/** My week, my pay this month and what the students said: seen by this person only. */
import { useState, type CSSProperties, type ReactNode } from "react";
import { getJson, href, localeOf, tanggalPanjang } from "../../../lib/app";
import { rupiahSingkat } from "../../../lib/team/teaching-attendance";
import { usePoll } from "../../../lib/hooks";
import { SLOT_MULAI } from "../../../lib/schedule/timetable";
import type { Lang } from "../../../lib/language";
import { bulanSaya, type Beranda } from "../../../lib/console/home";
import { hariLabel, kelasLabel, modulLabel, nomorKlp } from "../../../lib/labels";
import { LABEL_CHIP, type Ringkasan } from "../../../lib/session/feedback";
import { useBayar } from "../../bayar/data";
import { kursiLabel } from "../../ui/PillGanti";
import Badge from "../../ui/Badge";
import { HV } from "./homeV2Strings";

/** "Desember" for "2026-12". */
const bulanNama = (periode: string, lang: Lang) =>
    new Date(`${periode}-01T00:00:00Z`).toLocaleDateString(localeOf(lang), {
        month: "long",
        timeZone: "UTC",
    });

function Kartu({
    id,
    judul,
    link,
    ke,
    children,
}: {
    id: string;
    judul: string;
    link: string;
    ke: string;
    children: ReactNode;
}) {
    return (
        <section className="card" aria-labelledby={id}>
            <div className="card__head">
                <h2 id={id}>{judul}</h2>
                <a className="btn btn--small" href={ke}>
                    {link}
                </a>
            </div>
            {children}
        </section>
    );
}

/** Rows of a name, a bar and a value. */
function Batang({ rows }: { rows: { k: string; n: number; teks: string }[] }) {
    const max = Math.max(1, ...rows.map((r) => r.n));
    return (
        <ul className="bars kbars">
            {rows.map((r) => (
                <li key={r.k}>
                    <span>{r.k}</span>
                    <span className="bars__t" aria-hidden="true">
                        <i style={{ width: `${(r.n / max) * 100}%` } as CSSProperties} />
                    </span>
                    <span className="mono">{r.teks}</span>
                </li>
            ))}
        </ul>
    );
}

/** My slots this week, today's marked, with every cover and hand over. `minggu` is null until it is read. */
export function MingguKu({
    minggu,
    hari,
    lagi,
    lang,
}: {
    minggu: Beranda["mingguSaya"] | null;
    hari?: number;
    /** The load failed: tries it again. */ lagi?: () => void;
    lang: Lang;
}) {
    const v = HV[lang];
    return (
        <Kartu id="h-minggu" judul={v.week} link={v.schedule} ke={href(lang, "/schedule")}>
            {!minggu ? (
                lagi ? (
                    <Gagal teks={v.weekFail} lagi={v.retry} onLagi={lagi} />
                ) : (
                    <Muat />
                )
            ) : minggu.length ? (
                <ul className="rows kweek">
                    {minggu.map((w) => {
                        const kursi = (w.kursi ?? []).flatMap((k) => {
                            const l = kursiLabel(k, lang);
                            return l ? [{ nomor: k.nomor, l, ganti: !!k.ganti }] : [];
                        });
                        return (
                            <li key={`${w.hari}-${w.slot}`} data-today={w.hari === hari || undefined}>
                                <a href={href(lang, `/schedule?sorot=1&slot=${w.hari}-${w.slot}`)}>
                                    <b>{hariLabel(w.hari, lang)}</b> <span className="mono">{SLOT_MULAI[w.slot]}</span>
                                </a>
                                {w.status === "libur" && <span className="tag">{v.weekOff}</span>}
                                <span className="small">
                                    {!w.kelompok.length
                                        ? w.ganti
                                            ? v.weekHelp
                                            : v.weekSeatless
                                        : v.weekGroups(
                                              w.kelompok.length,
                                              w.kelompok.map((n, i) => nomorKlp(n, w.klp?.[i])).join(", "),
                                          )}
                                </span>
                                {w.kelas === "internasional" && (
                                    <span className="tag">{kelasLabel("internasional", lang)}</span>
                                )}
                                {kursi.map((k) => (
                                    <span key={k.nomor} className={`tag${k.ganti ? "" : " tag--warn"}`}>
                                        {kursi.length > 1 ? `${k.nomor}: ${k.l}` : k.l}
                                    </span>
                                ))}
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <p className="small">{v.weekNone}</p>
            )}
        </Kartu>
    );
}

/** What the students said, anonymous, one comment at a time. `lengkap` (Akun) adds the words they picked. */
export function UmpanKu({ lang, lengkap }: { lang: Lang; lengkap?: boolean }) {
    const v = HV[lang];
    const umpan = usePoll(
        () =>
            getJson<{ ok: boolean; ringkasan: Ringkasan }>("/api/session/feedback?scope=mine").then((d) =>
                d.ok ? d : Promise.reject(new Error("feedback")),
            ),
        300_000,
        true,
        ["umpan"],
    );
    const [q, setQ] = useState(0);
    const fb = umpan.data?.ringkasan ?? null;
    const kutip = fb?.komentar.length ? fb.komentar[q % fb.komentar.length]! : null;
    const angka = (n: number) => n.toLocaleString(localeOf(lang));
    return (
        <Kartu id="h-umpan" judul={v.fb} link={v.fbAll} ke={href(lang, "/reports?tab=ring")}>
            {fb ? (
                fb.jumlah === 0 ? (
                    <p className="small">{v.fbNone}</p>
                ) : (
                    <>
                        <p className="kbig">
                            <b className="mono">
                                {angka(fb.rataRata ?? 0)}
                                <small>/5</small>
                            </b>
                            <span className="small">
                                {v.fbCount(fb.jumlah)}{" "}
                                {!!fb.sejakBulanLalu &&
                                    (fb.sejakBulanLalu > 0 ? v.fbUp : v.fbDown)(angka(Math.abs(fb.sejakBulanLalu)))}
                            </span>
                        </p>
                        <Batang
                            rows={[5, 4, 3, 2, 1].map((n) => ({
                                k: v.fbStar(n),
                                n: fb.sebaran[n - 1]!,
                                teks: String(fb.sebaran[n - 1]),
                            }))}
                        />
                        {lengkap && fb.chips.length > 0 && (
                            <p className="mchips">
                                {fb.chips.slice(0, 5).map((c) => (
                                    <Badge key={c.chip} tone="muted">
                                        {LABEL_CHIP[c.chip]?.[lang] ?? c.chip} · {c.n}
                                    </Badge>
                                ))}
                            </p>
                        )}
                        {kutip && (
                            <figure className="kquote">
                                <blockquote aria-live="polite">{kutip.teks}</blockquote>
                                <figcaption className="small">
                                    {[kutip.modul && modulLabel(kutip.modul, lang), tanggalPanjang(kutip.pada, lang)]
                                        .filter(Boolean)
                                        .join(" · ")}
                                    {fb.komentar.length > 1 && (
                                        <button type="button" className="linkbtn" onClick={() => setQ(q + 1)}>
                                            {v.fbNext}
                                        </button>
                                    )}
                                </figcaption>
                            </figure>
                        )}
                    </>
                )
            ) : umpan.errors > 0 ? (
                <Gagal teks={v.fbFail} lagi={v.retry} onLagi={umpan.refresh} />
            ) : (
                <Muat />
            )}
            {lengkap && <p className="small">{v.fbPrivate}</p>}
        </Kartu>
    );
}

export default function Bulanku({ b, nim, lang }: { b: Beranda; nim: string; lang: Lang }) {
    const v = HV[lang];
    const bayar = useBayar();
    const uang = bayar.data ? bulanSaya(bayar.data, nim, b.tanggal) : null;
    const lalu = uang ? bulanNama(uang.lalu, lang) : "";

    return (
        <div className="kmonth">
            <MingguKu minggu={b.mingguSaya} hari={b.hari} lang={lang} />
            <Kartu
                id="h-uang"
                judul={v.earn(bulanNama(b.tanggal.slice(0, 7), lang))}
                link={v.details}
                ke={href(lang, "/account")}
            >
                {uang ? (
                    <>
                        <p className="kbig">
                            <b className="mono">{rupiahSingkat(uang.bersih)}</b>
                            <span className="small">
                                {uang.beda === 0
                                    ? v.earnSame(lalu)
                                    : (uang.beda > 0 ? v.earnMore : v.earnLess)(
                                          rupiahSingkat(Math.abs(uang.beda)),
                                          lalu,
                                      )}
                            </span>
                        </p>
                        <Batang
                            rows={uang.minggu.map((w, i) => ({
                                k: v.weekN(i + 1),
                                n: w.rp,
                                teks: rupiahSingkat(w.rp),
                            }))}
                        />
                        <p className="small">
                            {v.earnSplit(uang.reguler, uang.internasional)}{" "}
                            {v.kas(uang.kasPersen, rupiahSingkat(uang.kas))} {v.paid}
                        </p>
                    </>
                ) : bayar.fail ? (
                    <Gagal teks={v.earnFail} lagi={v.retry} onLagi={() => void bayar.load()} />
                ) : (
                    <Muat />
                )}
            </Kartu>
            <UmpanKu lang={lang} />
        </div>
    );
}

const Muat = () => (
    <span className="block h-40 rounded-ctl bg-surface-2 motion-safe:animate-pulse" aria-hidden="true" />
);
const Gagal = ({ teks, lagi, onLagi }: { teks: string; lagi: string; onLagi: () => void }) => (
    <p className="small">
        {teks}{" "}
        <button type="button" className="linkbtn" onClick={onLagi}>
            {lagi}
        </button>
    </p>
);
