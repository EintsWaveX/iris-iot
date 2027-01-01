/** What every group handed in, until when it can, and everything of it in one zip. */
import { useState } from "react";
import {
    DownloadSimpleIcon,
    LockSimpleIcon,
    MagnifyingGlassIcon,
    SlidersHorizontalIcon,
    TimerIcon,
} from "@phosphor-icons/react";
import { useTick } from "../../../../lib/app";
import { jamServer } from "../../../../lib/jam";
import type { Lang } from "../../../../lib/kelas";
import type { SubmissionStatus, TubesPart } from "../../../../lib/recruitment/tubes";
import type { TubesFileView, TubesTimes } from "../../../../lib/recruitment/tubes-api";
import { zipSemuaTubes } from "../../../../lib/recruitment/tubes-client";
import { useUrlState, useUrlText } from "../../../../lib/recruitment/url-state";
import { simpanBlob } from "../../../../lib/zip";
import Pager, { NOUN, usePager } from "../../../ui/Pager";
import Badge from "../../../v2/Badge";
import StateView from "../../../v2/StateView";
import { bilang } from "../jadwal/bantu";
import BagianDialog from "./BagianDialog";
import { kapan, type HalTubes } from "./bantu";
import KumpulLaci from "./KumpulLaci";
import { TB } from "./tubesKata";

const STATUS = ["complete", "partial", "none", "late", "over"] as const satisfies readonly SubmissionStatus[];
const NADA = {
    complete: "ok",
    partial: "warn",
    none: "muted",
    late: "danger",
    over: "accent",
} as const;
/** "2,0 MB" */
export const besar = (byte: number, lang: Lang) =>
    `${(byte / 1048576).toLocaleString(lang === "id" ? "id-ID" : "en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;
export const namaBagian = (p: TubesPart, lang: Lang) => p.label[lang === "id" ? "id" : "en"];
export const Status = ({ lang, s }: { lang: Lang; s: SubmissionStatus }) => (
    <Badge tone={NADA[s]}>{TB[lang].kumpul.st[s]}</Badge>
);

export default function Kumpul({ lang, b, refresh, rinci, bukaRinci }: HalTubes) {
    const w = TB[lang],
        t = w.kumpul,
        [atur, setAtur] = useState(false),
        [zip, setZip] = useState<string | null>(null);
    const [cari, setCari] = useUrlText("tq"),
        [saring, setSaring] = useUrlState("tf", "semua", ["semua", ...STATUS]),
        kata = cari.trim().toLowerCase();
    const list = b.teams.filter(
        (x) =>
            (saring === "semua" || x.status === saring) &&
            (!kata ||
                [x.name, ...x.members.flatMap((m) => [m.nama, m.nim])].some((y) => y.toLowerCase().includes(kata))),
    );
    const pg = usePager(list, { id: "tubes-kumpul", size: 20, reset: [kata, saring] }),
        pilih = b.teams.find((x) => String(x.id) === rinci),
        n = (s: SubmissionStatus) => b.teams.filter((x) => x.status === s).length;
    async function unduhSemua() {
        setZip(t.mengunduh(0, b.teams.length));
        const r = await zipSemuaTubes(b.teams, (i, m) => setZip(t.mengunduh(i, m))).catch(() => null);
        setZip(null);
        if (!r) return bilang(w.galat.lain!, "danger");
        if (r.tooMany) return bilang(t.zipBanyak, "danger");
        if (r.blob) simpanBlob(r.blob, "Tubes-Pengumpulan.zip");
        else if (!r.failed) bilang(t.zipKosong, "warn");
        if (r.failed) bilang(t.zipGagal(r.failed), "warn");
        if (r.kept) bilang(t.zipUtuh(r.kept), "warn");
    }
    const sel = (p: TubesPart, f?: TubesFileView) =>
        f ? (
            f.kind === "link" ? (
                t.link
            ) : (
                besar(f.size, lang)
            )
        ) : (
            <span className="small">{p.required ? "–" : t.opsional}</span>
        );
    return (
        <>
            <Waktu lang={lang} times={b.times} />
            {b.teams.length ? (
                <>
                    <div className="fbar11">
                        <label className="field field--grow">
                            <MagnifyingGlassIcon aria-hidden="true" />
                            <input
                                type="search"
                                placeholder={w.cari}
                                aria-label={w.cari}
                                value={cari}
                                onChange={(e) => setCari(e.target.value)}
                            />
                        </label>
                        <div className="seg seg--wrap" role="group" aria-label={t.saring}>
                            <button type="button" aria-pressed={saring === "semua"} onClick={() => setSaring("semua")}>
                                {t.semua} <span className="n">{b.teams.length}</span>
                            </button>
                            {STATUS.filter((s) => n(s) > 0 || saring === s).map((s) => (
                                <button key={s} type="button" aria-pressed={saring === s} onClick={() => setSaring(s)}>
                                    {t.st[s]} <span className="n">{n(s)}</span>
                                </button>
                            ))}
                        </div>
                        <button
                            type="button"
                            className="btn"
                            disabled={zip !== null}
                            aria-busy={zip !== null || undefined}
                            onClick={() => void unduhSemua()}
                        >
                            <DownloadSimpleIcon aria-hidden="true" />
                            {zip ?? t.unduhSemua}
                        </button>
                        {b.rights.config && (
                            <button type="button" className="btn" onClick={() => setAtur(true)}>
                                <SlidersHorizontalIcon aria-hidden="true" />
                                {t.atur}
                            </button>
                        )}
                    </div>
                    {list.length ? (
                        <div className="tw11">
                            <table className="tbl t11 pan-tbl">
                                <thead>
                                    <tr>
                                        <th>{w.kelompok.jumlah}</th>
                                        {b.setting.parts.map((p) => (
                                            <th key={p.key}>{namaBagian(p, lang).split(" (")[0]}</th>
                                        ))}
                                        <th>{t.status}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pg.rows.map((x) => (
                                        <tr key={x.id}>
                                            <td className="who">
                                                <button
                                                    type="button"
                                                    className="row11"
                                                    onClick={() => bukaRinci(String(x.id))}
                                                >
                                                    <b>{x.name}</b>
                                                    <span className="small">
                                                        {b.topics.find((y) => y.id === x.topicId)?.title ??
                                                            w.tanpaTopik}
                                                    </span>
                                                </button>
                                            </td>
                                            {b.setting.parts.map((p) => (
                                                <td key={p.key}>
                                                    {sel(
                                                        p,
                                                        x.files.find((f) => f.part === p.key),
                                                    )}
                                                </td>
                                            ))}
                                            <td className="status">
                                                <Status lang={lang} s={x.status} />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="pan-kosong">
                            <StateView kind="empty" title={w.takCocok} body={w.takCocokIsi} />
                        </div>
                    )}
                    <Pager pg={pg} noun={NOUN[lang].tim} lang={lang} />
                </>
            ) : (
                <div className="pan-kosong">
                    <StateView
                        kind="empty"
                        title={w.kelompok.kosong}
                        action={
                            b.rights.config ? (
                                <button type="button" className="btn" onClick={() => setAtur(true)}>
                                    {t.atur}
                                </button>
                            ) : undefined
                        }
                    />
                </div>
            )}
            {pilih && (
                <KumpulLaci key={pilih.id} lang={lang} b={b} t={pilih} refresh={refresh} tutup={() => bukaRinci("")} />
            )}
            {atur && <BagianDialog lang={lang} b={b} refresh={refresh} tutup={() => setAtur(false)} />}
        </>
    );
}

/** Whether it is open, and how long still, by the server's clock. */
function Waktu({ lang, times }: { lang: Lang; times: TubesTimes }) {
    const t = TB[lang].kumpul;
    useTick(30_000);
    const { closeAt, openAt } = times,
        sisa = closeAt ? Math.max(0, Math.ceil((Date.parse(closeAt) - jamServer()) / 60_000)) : 0;
    const tutup = times.submit === "tutup" || (times.submit === "buka" && !!closeAt && !sisa);
    const [Ikon, judul, isi] = tutup
        ? [LockSimpleIcon, t.ditutup, closeAt ? t.ditutupPada(kapan(closeAt, lang)) : ""]
        : times.submit === "belum"
          ? [TimerIcon, t.belumBuka, openAt ? t.dibuka(kapan(openAt, lang).replace(/ \d\d:\d\d$/, "")) : ""]
          : closeAt
            ? [
                  TimerIcon,
                  t.tutupDalam(t.lama(Math.floor(sisa / 1440), Math.floor((sisa % 1440) / 60), sisa % 60)),
                  t.tutupPada(kapan(closeAt, lang)),
              ]
            : [TimerIcon, t.tanpaBatas, t.tanpaBatasIsi];
    return (
        <div className="gbanner">
            <Ikon aria-hidden="true" />
            <p>
                <b>{judul}</b> <span className="small">{isi}</span>
            </p>
        </div>
    );
}
