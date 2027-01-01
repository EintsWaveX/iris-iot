/** Tubes for a CaAs (v1's cards, in mockup 13's look): the submission first, then the topic, the group and the turn. Panitia make the groups and the roulette hands out topics, so sending is all there is to do. The server decides every state. */
import { useState } from "react";
import { FileArchiveIcon, FilePptIcon, LinkIcon, PlayIcon } from "@phosphor-icons/react";
import { useTahanPergi } from "../../../lib/belum-simpan";
import type { Lang } from "../../../lib/kelas";
import { isFail, recPost } from "../../../lib/recruitment/client";
import { tanggalWib } from "../../../lib/recruitment/gates";
import { tutupTampil } from "../../../lib/recruitment/slots";
import type { TubesPart } from "../../../lib/recruitment/tubes";
import type { TubesFileView, TubesMine } from "../../../lib/recruitment/tubes-api";
import { bacaFileTubes, kirimFileTubes } from "../../../lib/recruitment/tubes-client";
import Badge from "../../v2/Badge";
import Confirm from "../../v2/Confirm";
import Dialog from "../../v2/Dialog";
import Field from "../../v2/Field";
import TechmeetRundown from "../TechmeetRundown";
import { TUBES } from "../tubes/tubesStrings";
import { tgl } from "../waktu";
import { CAAS } from "./caasStrings";

const jam = (d: Date) => tanggalWib(d).jam;
const kapan = (d: Date | string, lang: Lang) => {
    const w = tanggalWib(new Date(d));
    return `${tgl(w.tanggal, lang)}, ${w.jam}`;
};
const pesan = (kode: unknown, lang: Lang) =>
    (TUBES[lang].err as Record<string, string>)[String(kode)] ?? TUBES[lang].err.lain;
const label = (p: TubesPart, lang: Lang) => p.label[lang === "en" ? "en" : "id"];
const IKON: Record<string, typeof PlayIcon> = { ppt: FilePptIcon, demo: PlayIcon };

export const bisaKirim = (d: TubesMine) => !!d.team && (d.times.submit === "buka" || d.times.submit === "izin");
/** How many required parts the group still has to send. */
export const kurangTubes = (d: TubesMine) =>
    d.setting.parts.filter((p) => p.required && !d.team?.files.some((f) => f.part === p.key)).length;

function DialogKirim({
    lang,
    part,
    ada,
    onClose,
    onBerubah,
}: {
    lang: Lang;
    part: TubesPart;
    ada?: TubesFileView;
    onClose(): void;
    onBerubah(): void;
}) {
    const t = TUBES[lang].caas;
    const [cara, setCara] = useState<"file" | "link">(part.link && ada?.kind === "link" ? "link" : "file");
    const [link, setLink] = useState(ada?.url ?? "");
    const [persen, setPersen] = useState<number | null>(null);
    const [galat, setGalat] = useState<string>();
    const sibuk = persen !== null;
    useTahanPergi(sibuk);

    async function kirim(f?: File) {
        setGalat(undefined);
        setPersen(0);
        const r = f
            ? await kirimFileTubes(part, f, setPersen)
            : await recPost<{ ok: true }>("tubes-file-save", { part: part.key, link });
        setPersen(null);
        if (!r.ok) return setGalat(pesan(r.kode, lang));
        window.Toast?.show(t.sentOk, "ok");
        onBerubah();
        onClose();
    }
    const pilih = () => {
        const i = document.createElement("input");
        i.type = "file";
        i.accept = part.ext.join(",");
        i.onchange = () => i.files?.[0] && void kirim(i.files[0]);
        i.click();
    };
    return (
        <Dialog
            open
            onClose={onClose}
            tahan={() => sibuk}
            title={label(part, lang)}
            sub={t.limit(part.ext.join(", "), part.mb)}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" disabled={sibuk} onClick={onClose}>
                        {t.cancel}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={sibuk}
                        onClick={() => (cara === "file" ? pilih() : void kirim())}
                    >
                        {sibuk && cara === "file" ? t.uploading(persen) : cara === "file" ? t.pickFile : t.linkSave}
                    </button>
                </>
            }
        >
            {part.link && (
                <span className="seg" role="group" aria-label={label(part, lang)}>
                    {(["file", "link"] as const).map((x) => (
                        <button
                            key={x}
                            type="button"
                            aria-pressed={cara === x}
                            disabled={sibuk}
                            onClick={() => setCara(x)}
                        >
                            {x === "file" ? t.asFile : t.asLink}
                        </button>
                    ))}
                </span>
            )}
            {cara === "link" ? (
                <Field label={t.linkLabel} hint={t.linkHint} error={galat}>
                    <input
                        type="url"
                        value={link}
                        placeholder="https://"
                        onChange={(e) => setLink(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && !sibuk && void kirim()}
                    />
                </Field>
            ) : (
                galat && (
                    <p className="fld__error" role="alert">
                        {galat}
                    </p>
                )
            )}
        </Dialog>
    );
}

function Pengumpulan({ lang, d, onBerubah }: { lang: Lang; d: TubesMine; onBerubah(): void }) {
    const t = TUBES[lang].caas;
    const c = CAAS[lang].tubes;
    const team = d.team!;
    const [kirim, setKirim] = useState<TubesPart | null>(null);
    const [hapus, setHapus] = useState<{ part: TubesPart; nama: string; at: string } | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const boleh = bisaKirim(d);
    const izin = team.override;

    async function buka(part: string) {
        setSibuk(true);
        const r = await bacaFileTubes(team.id, part);
        setSibuk(false);
        if (isFail(r)) return window.Toast?.show(pesan(r.kode, lang), "danger");
        window.open(r.url, "_blank", "noopener,noreferrer");
    }
    async function buang(part: string, at: string) {
        setSibuk(true);
        const r = await recPost<{ ok: true }>("tubes-file-delete", { part, at });
        setSibuk(false);
        setHapus(null);
        if (isFail(r)) window.Toast?.show(pesan(r.kode, lang), "danger");
        else window.Toast?.show(t.removedOk, "ok");
        onBerubah();
    }
    const waktu =
        d.times.submit === "belum" && d.times.openAt
            ? t.submitNotYet(kapan(d.times.openAt, lang))
            : d.times.submit === "tutup"
              ? t.closedLate
              : d.times.submit === "buka" && d.times.closeAt
                ? c.tutupPada(kapan(tutupTampil(d.times.closeAt), lang))
                : null;
    return (
        <section className="card" id="tb-kumpul" aria-labelledby="tbk-h">
            <div className="card__head">
                <div>
                    <h2 id="tbk-h">{t.submitTitle}</h2>
                    {waktu && <p className="small">{waktu}</p>}
                </div>
                <Badge
                    tone={
                        team.status === "complete"
                            ? "ok"
                            : team.status === "late"
                              ? "danger"
                              : team.status === "over"
                                ? "warn"
                                : "muted"
                    }
                >
                    {t.status[team.status]}
                </Badge>
            </div>
            {izin && (
                <p className="rk-catat" data-nada="warn">
                    <b>{t.overridden(izin.until ? kapan(izin.until, lang) : "")}</b>{" "}
                    <span>{`${t.overrideNote}: ${izin.note}`}</span>
                </p>
            )}
            <ul className="rk-baris">
                {d.setting.parts.map((p) => {
                    const f = team.files.find((x) => x.part === p.key);
                    const Ikon = f?.kind === "link" ? LinkIcon : (IKON[p.key] ?? FileArchiveIcon);
                    return (
                        <li key={p.key}>
                            <span className="rk-baris__k" aria-hidden="true">
                                <Ikon />
                            </span>
                            <div className="grid gap-0.5 min-w-0">
                                <b>{label(p, lang)}</b>
                                <span className="small">
                                    {f
                                        ? [
                                              f.kind === "link"
                                                  ? f.url
                                                  : `${f.name} (${(f.size / 1048576).toFixed(1)} MB)`,
                                              t.by(team.members.find((m) => m.nim === f.by)?.nama ?? f.by),
                                          ].join(" · ")
                                        : `${p.required ? t.partNeeded : t.partOptional} · ${t.limit(p.ext.join(", "), p.mb)}`}
                                </span>
                            </div>
                            <span className="rk-baris__a">
                                {f && (
                                    <button
                                        type="button"
                                        className="btn btn--ghost btn--small"
                                        disabled={sibuk}
                                        aria-label={`${t.open} ${label(p, lang)}`}
                                        onClick={() => void buka(p.key)}
                                    >
                                        {t.open}
                                    </button>
                                )}
                                {boleh && (
                                    <button
                                        type="button"
                                        className={`btn btn--small${f ? "" : " btn--primary"}`}
                                        aria-label={`${f ? t.replace : t.sendFile} ${label(p, lang)}`}
                                        onClick={() => setKirim(p)}
                                    >
                                        {f ? t.replace : t.sendFile}
                                    </button>
                                )}
                                {boleh && f && (
                                    <button
                                        type="button"
                                        className="btn btn--text-danger btn--small"
                                        aria-label={`${t.remove} ${label(p, lang)}`}
                                        onClick={() =>
                                            setHapus({
                                                part: p,
                                                nama: f.kind === "link" ? (f.url ?? f.name) : f.name,
                                                at: f.at,
                                            })
                                        }
                                    >
                                        {t.remove}
                                    </button>
                                )}
                            </span>
                        </li>
                    );
                })}
            </ul>
            {kirim && (
                <DialogKirim
                    lang={lang}
                    part={kirim}
                    ada={team.files.find((x) => x.part === kirim.key)}
                    onClose={() => setKirim(null)}
                    onBerubah={onBerubah}
                />
            )}
            {hapus && (
                <Confirm
                    title={c.hapusTanya}
                    body={c.hapusIsi(hapus.nama)}
                    no={t.cancel}
                    yes={t.remove}
                    danger
                    busy={sibuk}
                    onYes={() => void buang(hapus.part.key, hapus.at)}
                    onNo={() => setHapus(null)}
                    lang={lang}
                />
            )}
        </section>
    );
}

export default function TubesCaas({ lang, d, onBerubah }: { lang: Lang; d: TubesMine; onBerubah(): void }) {
    const w = TUBES[lang];
    const t = w.caas;
    const [baca, setBaca] = useState<"aturan" | "rundown" | null>(null);
    const { team, times } = d;
    const topik = team?.topic;
    const c = CAAS[lang].tubes,
        desk = team?.deskripsi;
    return (
        <>
            {team && <Pengumpulan lang={lang} d={d} onBerubah={onBerubah} />}
            {desk && (
                <section className="card" id="tb-desk" aria-labelledby="tbd-h">
                    <div className="card__head">
                        <div>
                            <h2 id="tbd-h">{c.deskripsi}</h2>
                            <p className="small">{c.dariPenguji}</p>
                        </div>
                    </div>
                    {desk.deskripsi && (
                        <p className="m-0 max-w-[80ch] whitespace-pre-line [overflow-wrap:anywhere]">
                            {desk.deskripsi}
                        </p>
                    )}
                    <div className="rk-desk">
                        {(["usulan", "request", "qna"] as const).map(
                            (k) =>
                                desk[k].length > 0 && (
                                    <div key={k}>
                                        <h3>{c[k]}</h3>
                                        <ul>
                                            {desk[k].map((x, i) => (
                                                <li key={i}>{x}</li>
                                            ))}
                                        </ul>
                                    </div>
                                ),
                        )}
                    </div>
                </section>
            )}
            <div className="rk-tubes">
                <section className="card" id="tb-topik" aria-labelledby="tbt-h">
                    <div className="card__head">
                        <h2 id="tbt-h">{team ? t.step.topic : t.waitTitle}</h2>
                        <span className="acts">
                            <button type="button" className="btn btn--small" onClick={() => setBaca("aturan")}>
                                {t.rules.title}
                            </button>
                            {times.techmeetAt && (
                                <button type="button" className="btn btn--small" onClick={() => setBaca("rundown")}>
                                    {w.run.title}
                                </button>
                            )}
                        </span>
                    </div>
                    {topik ? (
                        <>
                            <h3>{topik.title}</h3>
                            <p className="m-0 mt-2 max-w-[70ch] text-muted whitespace-pre-line">{topik.brief}</p>
                        </>
                    ) : (
                        <p className="m-0 mt-2 max-w-[70ch] text-muted whitespace-pre-line">
                            {team ? t.topicWait : t.waitBody}
                        </p>
                    )}
                    {!team && times.techmeetAt && <p className="small">{t.topicSoon(kapan(times.techmeetAt, lang))}</p>}
                </section>
                {team && (
                    <>
                        <section className="card" id="tb-grup" aria-labelledby="tbg-h">
                            <div className="card__head">
                                <div>
                                    <h2 id="tbg-h">{team.name}</h2>
                                    {team.mentor && <p className="small">{t.mentor(team.mentor)}</p>}
                                </div>
                            </div>
                            <ul className="rk-orang">
                                {team.members.map((m) => (
                                    <li key={m.candidateId}>
                                        <b>{m.me ? `${m.nama} (${t.you})` : m.nama}</b>
                                        <span className="small">{`${m.nim} · ${m.kelas}`}</span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                        <section className="card" id="tb-giliran" aria-labelledby="tbp-h">
                            <div className="card__head">
                                <h2 id="tbp-h">{t.turnTitle}</h2>
                            </div>
                            {team.turn ? (
                                <p className="rk-giliran">
                                    <b>{team.turn.table}</b>
                                    <span>
                                        {t.turnBody(
                                            tgl(tanggalWib(new Date(team.turn.startsAt)).tanggal, lang),
                                            jam(new Date(team.turn.startsAt)),
                                        )}
                                    </span>
                                    {team.turn.place && <span className="small">{team.turn.place}</span>}
                                </p>
                            ) : (
                                <p className="m-0 mt-2 max-w-[70ch] text-muted whitespace-pre-line">{t.turnNone}</p>
                            )}
                        </section>
                    </>
                )}
            </div>
            <Dialog
                open={baca === "aturan"}
                onClose={() => setBaca(null)}
                title={t.rules.title}
                sub={t.rules.format}
                size="wide"
                lang={lang}
            >
                <div className="rk-aturan">
                    {[
                        { h: t.rules.iotTitle, x: t.rules.iot },
                        { h: t.rules.slidesTitle, x: t.rules.slides },
                    ].map((k) => (
                        <div key={k.h}>
                            <h3>{k.h}</h3>
                            <ul>
                                {k.x.map((x) => (
                                    <li key={x}>{x}</li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            </Dialog>
            {times.techmeetAt && (
                <Dialog
                    open={baca === "rundown"}
                    onClose={() => setBaca(null)}
                    title={w.run.title}
                    sub={kapan(times.techmeetAt, lang)}
                    size="wide"
                    lang={lang}
                >
                    <TechmeetRundown lang={lang} mulai={times.techmeetAt} />
                </Dialog>
            )}
        </>
    );
}
