/** Hari Ini during my session: the next step leads, then my group's figures, the materials, the log and the group. */
import { useEffect, useState } from "react";
import {
    BookOpenTextIcon,
    CaretRightIcon,
    CircuitryIcon,
    ClockIcon,
    PresentationChartIcon,
} from "@phosphor-icons/react";
import { getJson, href, MODUL_NAMA, menitBerjalan, useDetik, type SesiNow } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import { jamServer } from "../../lib/clock";
import type { Lang } from "../../lib/language";
import { modulLabel } from "../../lib/labels";
import { useTelemetry } from "../live/useTelemetry";
import { readSetup } from "../module/SetupChecklist";
import { IOT_BOARD_URL, SessionLog, Trace } from "../shared/Instruments";
import { readings } from "../shared/Readings";
import { IN } from "../shared/instrumentStrings";
import SlidesDialog, { useSlides } from "../shell/SlidesDialog";
import Badge from "../ui/Badge";
import { DS, type DashT } from "./dashStrings";
import { DB } from "./dasborStrings";
import type { Hasil, ModulInfo } from "./jenis";
import Kelompok from "./Kelompok";

/**
 * The praktikan dashboard's "Langkah berikutnya" (next step). One
 * pure decision so the dashboard, the landing page's Continue card and the
 * mini-bar all agree on where "Continue" goes.
 */
export type Langkah =
    | { jenis: "tunggu" } // no session, or its module is not open yet
    | { jenis: "persiapan"; modul: number }
    | { jenis: "kode"; modul: number; sisa: number }
    | { jenis: "live"; modul: number }
    | { jenis: "umpan_balik"; modul: number }
    | { jenis: "selesai"; modul: number };

interface KeadaanPraktikan {
    sesi: { modul: number; selesai: boolean } | null;
    terbuka: readonly number[];
    progres: Readonly<Record<number, { benar: number; total: number }>>;
    persiapanSelesai: boolean;
    sudahUmpanBalik: boolean;
}

export function langkahBerikutnya(k: KeadaanPraktikan): Langkah {
    if (!k.sesi) return { jenis: "tunggu" };
    const modul = k.sesi.modul;
    if (k.sesi.selesai) {
        return k.sudahUmpanBalik ? { jenis: "selesai", modul } : { jenis: "umpan_balik", modul };
    }
    if (!k.terbuka.includes(modul)) return { jenis: "tunggu" };
    if (!k.persiapanSelesai) return { jenis: "persiapan", modul };
    const p = k.progres[modul];
    if (p && p.benar < p.total) return { jenis: "kode", modul, sisa: p.total - p.benar };
    return { jenis: "live", modul };
}

/** The module page's steps in a session, in order. */
const LANGKAH = ["modul", "brief", "tp", "setup", "code", "live"] as const;
const STEP: Partial<Record<Langkah["jenis"], (typeof LANGKAH)[number]>> = {
    persiapan: "setup",
    kode: "code",
    live: "live",
};

function kalimat(t: DashT, l: Langkah): string {
    if (l.jenis === "persiapan") return t.next.persiapan;
    return l.jenis === "kode" ? t.next.kode(l.sisa) : t.next.live;
}

export default function Berjalan({
    lang,
    sesi,
    hasil,
    modules,
    me,
    children,
}: {
    lang: Lang;
    sesi: SesiNow;
    hasil: Hasil | null;
    modules: ModulInfo[];
    me: string;
    /** The TP row. */ children?: React.ReactNode;
}) {
    const t = DS[lang];
    const v = DB[lang];
    const { modul } = sesi;
    const info = modules.find((m) => m.modul === modul);
    // The checklist lives in this browser: read it again when the page comes back into view.
    const [alat, setAlat] = useState(0);
    useEffect(() => {
        const baca = () => setAlat(Math.min(readSetup(modul).length, info?.persiapan ?? 0));
        baca();
        document.addEventListener("visibilitychange", baca);
        return () => document.removeEventListener("visibilitychange", baca);
    }, [modul, info?.persiapan]);

    const total = info?.persiapan ?? 0;
    const blank = hasil?.blank ?? {
        benar: 0,
        total: info?.berkas.reduce((a, b) => a + b.blanks, 0) ?? 0,
    };
    const target = modul === 4 ? 2 : 1;
    const jarak = modul === 4 && hasil?.linimasa?.some((x) => x.jenis === "jarak") ? 1 : 0;
    const tangkap = Math.min(target, (hasil?.tangkapan ?? 0) + jarak);
    // A running session's module is open to its own groups.
    const langkah = langkahBerikutnya({
        sesi: { modul, selesai: false },
        terbuka: [modul],
        progres: { [modul]: blank },
        persiapanSelesai: !!info && alat >= total,
        sudahUmpanBalik: false,
    });
    const step = STEP[langkah.jenis] ?? "modul";
    return (
        <>
            <Sisa lang={lang} sesi={sesi} />
            <div className="grid gap-5 items-start desktop:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] wide:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
                <div className="das-col">
                    <section className="card das-next" aria-labelledby="das-next-h">
                        <p className="eyebrow">{t.nextEyebrow}</p>
                        <h2 id="das-next-h">{kalimat(t, langkah)}</h2>
                        <dl className="das-prog">
                            {(
                                [
                                    [t.progSetup, alat, total],
                                    [t.progBlank, blank.benar, blank.total],
                                    [t.progTangkap, tangkap, target],
                                ] as const
                            ).map(([nama, a, b]) => (
                                <div key={nama}>
                                    <dt>{nama}</dt>
                                    <dd>
                                        <span className="progress flex-1" aria-hidden="true">
                                            <i style={{ width: `${b ? (a / b) * 100 : 0}%` }} />
                                        </span>
                                        <b className="mono">
                                            {a}/{b}
                                        </b>
                                    </dd>
                                </div>
                            ))}
                        </dl>
                        <div className="acts">
                            <a className="btn btn--primary btn--lg" href={href(lang, `/modules/${modul}?step=${step}`)}>
                                {t.lanjut}
                                <CaretRightIcon weight="bold" aria-hidden="true" />
                            </a>
                            <span className="small">
                                {modulLabel(modul, lang)} · {MODUL_NAMA[modul]} ·{" "}
                                {v.langkah(LANGKAH.indexOf(step) + 1, LANGKAH.length)}
                            </span>
                            <Jalan lang={lang} sesi={sesi} />
                        </div>
                    </section>
                    {children}
                    <section className="card das-log">
                        <div className="card__head">
                            <h2>{t.logH}</h2>
                            <span className="small">{t.logHint}</span>
                        </div>
                        <SessionLog items={hasil?.linimasa ?? []} lang={lang} />
                    </section>
                </div>
                <div className="das-col">
                    {hasil?.kelompok ? (
                        <Langsung lang={lang} modul={modul} sesiId={sesi.id ?? null} kelompok={hasil.kelompok.nomor} />
                    ) : (
                        <div className="das-skel" aria-hidden="true" />
                    )}
                    <Bahan lang={lang} modul={modul} />
                    <Kelompok lang={lang} hasil={hasil} me={me} />
                </div>
            </div>
        </>
    );
}

/** Asked for once a second, so on its own: the page around it stands still. */
function Jalan({ lang, sesi }: { lang: Lang; sesi: SesiNow }) {
    useDetik();
    const mulai = sesi.mulaiPada ? Date.parse(sesi.mulaiPada) : NaN;
    if (Number.isNaN(mulai)) return null;
    const s = Math.max(0, Math.floor((jamServer() - mulai) / 1000));
    const dua = (x: number) => String(x).padStart(2, "0");
    const menit = Math.floor(s / 60);
    return (
        <span
            className="mono ml-auto text-muted max-tablet:ml-0"
            role="timer"
            aria-label={IN[lang].clockAria(menit, Math.max(0, (sesi.durasiMenit ?? 120) - menit))}
        >
            {`T+${Math.floor(s / 3600)}:${dua(menit % 60)}:${dua(s % 60)}`}
        </span>
    );
}

function Sisa({ lang, sesi }: { lang: Lang; sesi: SesiNow }) {
    useDetik();
    const sisa = (sesi.durasiMenit ?? 120) - menitBerjalan(sesi.mulaiPada);
    if (sisa > 30 || sisa <= 0) return null;
    return (
        <div className="gbanner gbanner--warn">
            <ClockIcon aria-hidden="true" />
            <p>
                <b>{DB[lang].warnB(Math.ceil(sisa))}</b> <span role="status">{DB[lang].warn}</span>
            </p>
        </div>
    );
}

function Langsung({
    lang,
    modul,
    sesiId,
    kelompok,
}: {
    lang: Lang;
    modul: number;
    sesiId: number | null;
    kelompok: number;
}) {
    const t = IN[lang];
    const tel = useTelemetry(modul, kelompok, false, 2000, null, true, sesiId);
    const r = readings(modul, tel.history.slice(-60), lang);
    // Module 4: the hunt's own link, with today's code.
    const buru = usePoll(
        () => getJson<{ url?: string }>("/api/session/perburuan"),
        60_000,
        modul === 4,
        ["sesi", "buru", "jurnal"],
        0,
        "perburuan-tautan-dasbor",
    );
    return (
        <section className="card das-live" style={{ "--m": `var(--mod-${modul})` } as React.CSSProperties}>
            <div className="card__head">
                <h2>{DS[lang].liveH}</h2>
                <Badge tone={tel.live ? "ok" : "muted"}>{tel.live ? t.langsung : t.simulasi}</Badge>
            </div>
            <div className="grid place-items-center min-w-0">{r.vis}</div>
            <dl className="figs das-figs">
                {r.angka.map((x) => (
                    <div key={x.label}>
                        <dt>{x.label}</dt>
                        <dd>
                            {x.v == null ? "-" : x.v.toFixed(x.digits ?? 0)}{" "}
                            {x.v != null && <small>{x.unit.trim()}</small>}
                        </dd>
                    </div>
                ))}
            </dl>
            <Trace
                values={r.trace.values}
                min={r.trace.min}
                max={r.trace.max}
                unit={r.trace.unit}
                color={`--mod-${modul}`}
                label={t.trace[modul]}
            />
            <div className="acts">
                <a className="btn" href={href(lang, `/modules/${modul}?step=live`)}>
                    {t.bukaLive}
                    <CaretRightIcon weight="bold" aria-hidden="true" />
                </a>
                {modul === 4 && (
                    <a className="btn" href={buru.data?.url ?? IOT_BOARD_URL} target="_blank" rel="noopener noreferrer">
                        {t.papanSkor}
                    </a>
                )}
            </div>
        </section>
    );
}

function Bahan({ lang, modul }: { lang: Lang; modul: number }) {
    const t = DS[lang];
    const { list, loaded } = useSlides(modul);
    const [buka, setBuka] = useState(false);
    return (
        <section className="card">
            <div className="card__head">
                <h2>{t.bahanH(modulLabel(modul, lang))}</h2>
            </div>
            <ul className="das-links">
                <li>
                    <button type="button" disabled={!list.length} onClick={() => setBuka(true)}>
                        <PresentationChartIcon aria-hidden="true" />
                        <span>
                            <b>{t.bahanSlides}</b>
                            <span className="small">{loaded && !list.length ? t.slidesKosong : t.bahanSlidesSub}</span>
                        </span>
                    </button>
                </li>
                <li>
                    <a href={href(lang, `/modules/${modul}`)}>
                        <BookOpenTextIcon aria-hidden="true" />
                        <span>
                            <b>{t.bahanModul}</b>
                            <span className="small">{t.bahanModulSub}</span>
                        </span>
                    </a>
                </li>
                <li>
                    <a href={href(lang, `/modules/${modul}?step=setup`)}>
                        <CircuitryIcon aria-hidden="true" />
                        <span>
                            <b>{t.bahanSkema}</b>
                            <span className="small">{t.bahanSkemaSub}</span>
                        </span>
                    </a>
                </li>
            </ul>
            <SlidesDialog open={buka} onOpenChange={setBuka} list={list} modul={modul} lang={lang} />
        </section>
    );
}
