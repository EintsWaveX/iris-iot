/** One group's submission: every part to open or download, and the permission to send late. */
import { useState } from "react";
import { ArrowSquareOutIcon, DownloadSimpleIcon, PlayIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import { isFail } from "../../../../lib/recruitment/client";
import type { SubmissionStatus, TubesPart } from "../../../../lib/recruitment/tubes/tubes";
import type { TubesBoard, TubesBoardTeam, TubesFileView } from "../../../../lib/recruitment/tubes/api";
import { bacaFileTubes } from "../../../../lib/recruitment/tubes/client";
import Badge from "../../../ui/Badge";
import Drawer from "../../../ui/Drawer";
import { bilang } from "../jadwal/bantu";
import { kapan, pesanTb, useKirim } from "./bantu";
import IzinDialog from "./IzinDialog";
import { namaBagian } from "./BagianDialog";
import { TB } from "./tubesKata";

export const NADA = {
    complete: "ok",
    partial: "warn",
    none: "muted",
    late: "danger",
    over: "accent",
} as const;

/** "2,0 MB" */
export const besar = (byte: number, lang: Lang) =>
    `${(byte / 1048576).toLocaleString(lang === "id" ? "id-ID" : "en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} MB`;

export const Status = ({ lang, s }: { lang: Lang; s: SubmissionStatus }) => (
    <Badge tone={NADA[s]}>{TB[lang].kumpul.st[s]}</Badge>
);

export default function KumpulLaci({
    lang,
    b,
    t,
    refresh,
    tutup,
}: {
    lang: Lang;
    b: TubesBoard;
    t: TubesBoardTeam;
    refresh(): void;
    tutup(): void;
}) {
    const w = TB[lang].kumpul,
        o = t.override,
        { sibuk, tekan } = useKirim(lang, refresh),
        [izin, setIzin] = useState(false);
    const bisa = b.rights.override && (b.times.submit === "tutup" || b.times.submit === "izin");
    const cabut = () =>
        void tekan(
            "tubes-override-clear",
            { teamId: t.id },
            w.dicabut,
            () => void tekan("tubes-override", { teamId: t.id, note: o!.note, until: o!.until }),
        );
    return (
        <Drawer
            open
            onClose={tutup}
            title={t.name}
            sub={
                <span className="inline-flex flex-wrap items-center gap-1.5">
                    <Status lang={lang} s={t.status} /> {t.members.map((m) => m.nama).join(", ")}
                </span>
            }
            lang={lang}
            foot={
                bisa && (
                    <span className="acts">
                        {o && (
                            <button type="button" className="btn btn--text-danger" disabled={sibuk} onClick={cabut}>
                                {w.cabut}
                            </button>
                        )}
                        <button type="button" className="btn btn--primary" onClick={() => setIzin(true)}>
                            {o ? w.ubahIzin : w.beri}
                        </button>
                    </span>
                )
            }
        >
            <div className="pan-nilrinci">
                {o && (
                    <div className="gbanner">
                        <p>
                            <b>{`${w.izinDari(o.by)}${o.until ? w.izinSampai(kapan(o.until, lang)) : ""}`}</b>
                            <span className="small">{o.note}</span>
                        </p>
                    </div>
                )}
                <Berkas
                    lang={lang}
                    t={t}
                    parts={b.setting.parts}
                    nama={(nim) => b.candidates.find((c) => c.nim === nim)?.nama ?? nim}
                />
            </div>
            {izin && <IzinDialog lang={lang} t={t} refresh={refresh} tutup={() => setIzin(false)} />}
        </Drawer>
    );
}

type Kiriman = { id: number; files: TubesFileView[] };
/** What a group handed in, part by part. */
export function Berkas({
    lang,
    t,
    parts,
    nama,
}: {
    lang: Lang;
    t: Kiriman;
    parts: readonly TubesPart[];
    nama(nim: string): string;
}) {
    return (
        <ul className="pan-baris pan-tbberkas">
            {parts.map((p) => (
                <Bagian key={p.key} lang={lang} t={t} p={p} nama={nama} />
            ))}
        </ul>
    );
}

function Bagian({ lang, t, p, nama }: { lang: Lang; t: Kiriman; p: TubesPart; nama(nim: string): string }) {
    const w = TB[lang].kumpul,
        f = t.files.find((x) => x.part === p.key),
        [video, setVideo] = useState(""),
        [sibuk, setSibuk] = useState(false);
    const mp4 = f?.kind === "file" && f.name.toLowerCase().endsWith(".mp4");
    async function buka(diSini: boolean) {
        setSibuk(true);
        const r = await bacaFileTubes(t.id, p.key);
        setSibuk(false);
        if (isFail(r)) return bilang(pesanTb(r.kode, lang), "danger");
        if (diSini) setVideo(r.url);
        else window.open(r.url, "_blank", "noopener,noreferrer");
    }
    return (
        <li>
            <span>
                <b>{namaBagian(p, lang)}</b>
                {f ? (
                    <>
                        <small>{f.kind === "link" ? f.url : `${f.name}, ${besar(f.size, lang)}`}</small>
                        <small>{w.oleh(nama(f.by), kapan(f.at, lang))}</small>
                    </>
                ) : (
                    <small>{`${w.belum}. ${p.required ? w.wajib : w.boleh}.`}</small>
                )}
            </span>
            {f && (
                <span className="acts">
                    {mp4 && !video && (
                        <button
                            type="button"
                            className="btn btn--small"
                            disabled={sibuk}
                            onClick={() => void buka(true)}
                        >
                            <PlayIcon aria-hidden="true" />
                            {w.putar}
                        </button>
                    )}
                    {f.kind === "link" ? (
                        <a className="btn btn--small" href={f.url!} target="_blank" rel="noopener noreferrer">
                            <ArrowSquareOutIcon aria-hidden="true" />
                            {w.bukaLink}
                        </a>
                    ) : (
                        <button
                            type="button"
                            className="btn btn--small"
                            disabled={sibuk}
                            onClick={() => void buka(false)}
                        >
                            <DownloadSimpleIcon aria-hidden="true" />
                            {w.unduh}
                        </button>
                    )}
                </span>
            )}
            {video && (
                <video
                    src={video}
                    controls
                    preload="metadata"
                    onError={() => {
                        setVideo("");
                        bilang(pesanTb("lain", lang), "danger");
                    }}
                />
            )}
        </li>
    );
}
