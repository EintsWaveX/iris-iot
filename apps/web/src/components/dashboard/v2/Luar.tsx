/** Hari Ini outside a session: the TP leads, then the session that ended today; what comes next stands beside them. */
import { getJson, href, MODUL_NAMA } from "../../../lib/app";
import { usePoll } from "../../../lib/hooks";
import { jamServer } from "../../../lib/jam";
import { hariIniWib } from "../../../lib/jadwal";
import type { Lang } from "../../../lib/kelas";
import { modulLabel } from "../../../lib/labels";
import type { Acara } from "../../../lib/tp-kalender";
import { KAL } from "../../tp/kalenderStrings";
import { tanggalPanjang, type TpSaya } from "../../tp/shared";
import { modulKartu } from "../../tp/TpDash";
import Badge from "../../v2/Badge";
import StateView from "../../v2/StateView";
import { DS } from "../dashStrings";
import { DB } from "./dasborStrings";
import type { Hasil, Tampilan } from "./jenis";
import Kelompok from "./Kelompok";
import { TpKartu, TpSemester } from "./TpHariIni";

export default function Luar({
    lang,
    hasil,
    pro,
    tp,
    me,
    go,
    riwayat,
}: {
    lang: Lang;
    hasil: Hasil | null;
    /** The projector: nothing personal. */ pro: boolean;
    tp: TpSaya | null;
    me: string;
    go: (v: Tampilan) => void;
    /** Shown when nothing is ahead any more. */ riwayat: React.ReactNode;
}) {
    const t = DS[lang];
    const kal = usePoll(
        () =>
            getJson<{ ok: boolean; acara: Acara[] }>("/api/tp/kalender").then((d) =>
                d.ok ? d : Promise.reject(new Error("kalender")),
            ),
        300_000,
        true,
        ["tp", "jadwal"],
    );
    const kini = hariIniWib(jamServer());
    const usai = !pro && hasil?.sesi?.status === "selesai" && hasil.sesi.tanggal === kini ? hasil : null;
    // Today's own practicum still counts as next until it was held.
    const nanti = kal.data?.acara.find(
        (a) => a.jenis === "praktikum" && a.dari >= kini && !(a.dari === kini && a.modul === usai?.sesi?.modul),
    );
    if (!usai && !nanti && !modulKartu(tp) && (kal.data || kal.errors))
        return (
            riwayat ?? (
                <StateView
                    kind="empty"
                    title={t.waitH}
                    body={t.waitP}
                    action={
                        <a className="btn btn--primary" href={href(lang, "/modules")}>
                            {t.bacaDulu}
                        </a>
                    }
                />
            )
        );
    return (
        <div className="grid gap-5 items-start desktop:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] wide:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
            <div className="das-col">
                <TpKartu lang={lang} d={tp} />
                {usai && <Usai lang={lang} hasil={usai} go={go} />}
                {nanti && <Nanti lang={lang} a={nanti} hariIni={nanti.dari === kini} />}
            </div>
            <div className="das-col">
                <TpSemester lang={lang} d={tp} />
                <Kelompok lang={lang} hasil={hasil} me={me} />
            </div>
        </div>
    );
}

function Nanti({ lang, a, hariIni }: { lang: Lang; a: Acara; hariIni: boolean }) {
    const v = DB[lang];
    return (
        <section className="card das-nanti" aria-labelledby="das-nanti-h">
            <div className="card__head">
                <p className="eyebrow">{v.nanti}</p>
                {hariIni && <Badge tone="ok">{KAL[lang].hariIni}</Badge>}
            </div>
            <h2 id="das-nanti-h">
                {modulLabel(a.modul!, lang)} · {MODUL_NAMA[a.modul!]}
            </h2>
            <dl className="figs das-figs">
                <div>
                    <dt>{v.hari}</dt>
                    <dd>{tanggalPanjang(`${a.dari}T00:00:00+07:00`, lang)}</dd>
                </div>
                {a.jam && (
                    <div>
                        <dt>{v.mulai}</dt>
                        <dd>{a.jam}</dd>
                    </div>
                )}
            </dl>
            {(a.libur || hariIni) && <p className="small">{a.libur ? v.libur : DS[lang].waitP}</p>}
            <div className="acts">
                <a className="btn" href={href(lang, `/modules/${a.modul}`)}>
                    {DS[lang].bacaDulu}
                </a>
            </div>
        </section>
    );
}

function Usai({ lang, hasil, go }: { lang: Lang; hasil: Hasil; go: (v: Tampilan) => void }) {
    const t = DS[lang];
    const { id, modul } = hasil.sesi!;
    const angka: [string, React.ReactNode][] = [
        [
            t.blankBenar,
            <>
                {hasil.blank?.benar ?? 0} <small>/ {hasil.blank?.total ?? 0}</small>
            </>,
        ],
        [t.tangkapanSimpan, hasil.tangkapan ?? 0],
        [
            t.delayRata,
            hasil.delayRata == null ? (
                "-"
            ) : (
                <>
                    {hasil.delayRata} <small>ms</small>
                </>
            ),
        ],
        [t.nilaiDari, hasil.rataRata ?? t.menunggu],
    ];
    return (
        <section className="card das-usai" aria-labelledby="das-usai-h">
            <div className="card__head">
                <Badge tone="ok">{t.endedBadge}</Badge>
            </div>
            <h2 id="das-usai-h">{t.endedPath(modulLabel(modul, lang))}</h2>
            {!hasil.sudahUmpanBalik && <p>{t.endedAsk}</p>}
            <dl className="figs das-figs">
                {angka.map(([nama, x]) => (
                    <div key={nama}>
                        <dt>{nama}</dt>
                        <dd className={x === t.menunggu ? "figs__none" : undefined}>{x}</dd>
                    </div>
                ))}
            </dl>
            {hasil.rataRata == null && <p className="small">{t.nilaiNanti}</p>}
            <div className="acts">
                {!hasil.sudahUmpanBalik && (
                    <button type="button" className="btn btn--primary" onClick={() => go({ v: "feedback", sesi: id })}>
                        {t.beriUmpan}
                    </button>
                )}
                <button type="button" className="btn" onClick={() => go({ v: "summary", sesi: id })}>
                    {t.lihatRingkasan}
                </button>
            </div>
        </section>
    );
}
