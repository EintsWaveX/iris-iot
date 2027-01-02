/**
 * Penilaian v2, Nilai TP's head: the module picker and the module's overview, in one of three states: open
 * (the countdown, Baru Masuk, Ingatkan yang Belum), closed with work left (the class as one bar, the hardest question,
 * Siapa Sudah dan Belum, Riwayat Pengumpulan) and graded through (one line).
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { BellIcon, CheckCircleIcon, CheckIcon, ClockCounterClockwiseIcon, UsersThreeIcon } from "@phosphor-icons/react";
import { MODUL_NAMA, getJson, href, postJson, useDetik } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/language";
import { modulLabel } from "../../lib/labels";
import type { JendelaTp } from "../../lib/tp/tp";
import { templatKabar } from "../../lib/tp/notices";
import Badge from "../ui/Badge";
import Lalu from "../ui/Lalu";
import { waktuPanjang } from "../tp/shared";
import { TPS } from "../tp/tpStrings";
import { countdown, moduleLine, overviewOf } from "./derive";
import { PEN } from "./penilaianStrings";
import type { DataJejak, DataKelompok } from "./types";
import { Paged } from "../ui/Pager";

export function ModulePicker(props: { lang: Lang; data: DataKelompok; modul: number; onPick(m: number): void }) {
    const t = TPS[props.lang];
    return (
        <div className="modpick" role="group" aria-label={t.pilihModul}>
            {props.data.modul.map((m) => {
                const l = moduleLine(m, props.lang);
                return (
                    <button
                        key={m.modul}
                        type="button"
                        aria-pressed={m.modul === props.modul}
                        data-tone={l.tone}
                        onClick={() => props.onPick(m.modul)}
                    >
                        <span className="modpick__n mono">{m.modul}</span>
                        <span>
                            <b>{modulLabel(m.modul, props.lang)}</b>
                            <span className="small">{[l.state, l.detail].filter(Boolean).join(" · ")}</span>
                        </span>
                    </button>
                );
            })}
        </div>
    );
}

const pct = (n: number, all: number) => `${all ? (100 * n) / all : 0}%`;

export function Overview(props: {
    lang: Lang;
    modul: number;
    data: DataKelompok;
    onWho(): void;
    onHistory(): void;
    /** Reads the groups again: the window opened or closed on the clock. */
    onFlip(): void;
}) {
    const { lang, modul, data, onFlip } = props;
    const t = TPS[lang];
    const p = PEN[lang];
    const o = overviewOf(data);
    const j = data.jendela;
    // The phase from the clock, so the view turns the second the window opens or closes; then the groups are read again, at
    // most every 15 s in case this clock and the server's disagree (v1 TpKini).
    const now = useDetik();
    const phase = !j ? data.keadaan : now < Date.parse(j.buka) ? "belum" : now < Date.parse(j.tutup) ? "buka" : "tutup";
    const read = useRef(0);
    useEffect(() => {
        if (!j || phase === data.keadaan || Date.now() - read.current < 15_000) return;
        read.current = Date.now();
        onFlip();
    });
    const settings = (
        <a className="btn btn--ghost" href={href(lang, `/tp?modul=${modul}#pengaturan`)}>
            {t.tabPengaturan}
        </a>
    );
    const historyBtn = (
        <button type="button" className="btn" onClick={props.onHistory}>
            <ClockCounterClockwiseIcon aria-hidden="true" />
            {t.riwayatKumpul}
        </button>
    );
    if (o.kind === "done")
        return (
            <div className="tpov tpov--done">
                <p>
                    <CheckCircleIcon aria-hidden="true" />
                    <b>{p.doneTitle(modul)}</b> <span className="small">{p.doneLine(o.peserta)}</span>
                </p>
                {historyBtn}
            </div>
        );
    const head = (
        <>
            <p className="small m-0 flex flex-wrap items-center gap-2">
                {data.keadaan && (
                    <Badge tone={data.keadaan === "buka" ? "ok" : "muted"}>{t.keadaan[data.keadaan]}</Badge>
                )}
                {j ? p.window(t.sampai(waktuPanjang(j.buka, lang), waktuPanjang(j.tutup, lang))) : t.tanpaJendela}
            </p>
            <h2>
                TP {modulLabel(modul, lang)} · {MODUL_NAMA[modul]}
            </h2>
        </>
    );
    if (o.kind === "none" || (o.kind === "soon" && j))
        return (
            <div className="tpov">
                <div className="tpov__main">
                    {head}
                    {o.kind === "soon" && j ? (
                        <Countdown label={p.opensIn} to={j.buka} lang={lang} />
                    ) : (
                        <p className="small">{t.kiniTanpaHint}</p>
                    )}
                </div>
                <div className="tpov__side">
                    <div className="flex flex-wrap gap-2">{settings}</div>
                </div>
            </div>
        );
    if (o.kind === "open" && j)
        return (
            <div className="tpov">
                <div className="tpov__main">
                    {head}
                    <Countdown label={p.closesIn} to={j.tutup} lang={lang} />
                    <div className="sbar" role="img" aria-label={p.handedIn(o.peserta - o.belum, o.peserta)}>
                        <i className="bg-ok" style={{ "--w": pct(o.peserta - o.belum, o.peserta) } as CSSProperties} />
                        <i className="bg-hairline-strong" style={{ "--w": pct(o.belum, o.peserta) } as CSSProperties} />
                    </div>
                    <ul className="legend">
                        <li>
                            <b className="mono">{o.peserta - o.belum}</b> {p.handedOf(o.peserta)}
                        </li>
                    </ul>
                </div>
                <div className="tpov__side">
                    <Feed lang={lang} modul={modul} />
                    <div className="flex flex-wrap gap-2">
                        {data.bolehKelola && o.belum > 0 && (
                            <Remind lang={lang} modul={modul} jendela={j} sent={data.reminded} />
                        )}
                        {settings}
                    </div>
                </div>
            </div>
        );
    return (
        <div className="tpov">
            <div className="tpov__main">
                {head}
                <div className="sbar" role="img" aria-label={p.stack(o.peserta, o.dinilai, o.menunggu, o.belum)}>
                    <i className="bg-ok" style={{ "--w": pct(o.dinilai, o.peserta) } as CSSProperties} />
                    <i className="bg-warn" style={{ "--w": pct(o.menunggu, o.peserta) } as CSSProperties} />
                    <i className="bg-hairline-strong" style={{ "--w": pct(o.belum, o.peserta) } as CSSProperties} />
                </div>
                <ul className="legend">
                    <li data-tone="ok">
                        <b className="mono">{o.dinilai}</b> {p.graded}
                    </li>
                    <li data-tone="warn">
                        <b className="mono">{o.menunggu}</b> {p.waiting}
                        {o.milikku > 0 && (
                            <>
                                {p.mineBefore}
                                <b className="mono">{o.milikku}</b>
                                {p.mineAfter}
                            </>
                        )}
                    </li>
                    <li>
                        <b className="mono">{o.belum}</b> {p.notIn}
                    </li>
                    <li className="before:hidden ml-auto max-tablet:ml-0">
                        <b className="mono">{o.peserta}</b> {p.registered}
                    </li>
                </ul>
            </div>
            <div className="tpov__side">
                <p className="small">
                    <b>{p.hardest}</b>
                    <br />
                    {data.sulit
                        ? p.hardestLine(
                              data.sulit.nomor,
                              data.sulit.rata.toLocaleString(lang === "id" ? "id-ID" : lang),
                              data.sulit.maks,
                              data.sulit.n,
                          )
                        : p.hardestNone}
                </p>
                <div className="flex flex-wrap gap-2">
                    <button type="button" className="btn" onClick={props.onWho}>
                        <UsersThreeIcon aria-hidden="true" />
                        {t.siapaSaja}
                    </button>
                    {historyBtn}
                    {settings}
                </div>
            </div>
        </div>
    );
}

function Countdown({ label, to, lang }: { label: string; to: string; lang: Lang }) {
    const now = useDetik();
    return (
        <p className="tpov__count">
            {label} <b className="mono">{countdown(Date.parse(to) - now, lang)}</b>
        </p>
    );
}

/** Baru Masuk: each Praktikan once, at their newest file. */
function Feed({ lang, modul }: { lang: Lang; modul: number }) {
    const poll = usePoll(() => getJson<DataJejak>(`/api/tp/jejak?modul=${modul}&n=40`), 60_000, true, ["tp"], 0, modul);
    const seen = new Set<string>();
    const rows = (poll.data?.ok ? poll.data.jejak : [])
        .filter((y) => y.jenis !== "tarik" && !seen.has(y.nim) && !!seen.add(y.nim))
        .slice(0, 4);
    return (
        <div className="tpov__feed">
            <p className="small">
                <b>{TPS[lang].baruMasuk}</b>
                {!rows.length && (
                    <>
                        <br />
                        {PEN[lang].feedEmpty}
                    </>
                )}
            </p>
            {rows.length > 0 && (
                <Paged items={rows} id="tp-siapa" size={10} lang={lang}>
                    {(hal) => (
                        <ul>
                            {hal.map((y) => (
                                <li key={y.id}>
                                    <b>{y.nama}</b>
                                    <span className="small">
                                        {[y.kursus, y.jenis === "ganti" ? PEN[lang].replaced : ""]
                                            .filter(Boolean)
                                            .join(" · ")}
                                    </span>
                                    <span className="small">
                                        <Lalu iso={y.dicatatPada} lang={lang} />
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </Paged>
            )}
        </div>
    );
}

/** Ingatkan yang Belum: Kelola TP's reminder template, to every Praktikan
 *  without a file, shown until the window closes; for the TP right and Admins, who write notices. */
function Remind(props: { lang: Lang; modul: number; jendela: JendelaTp; sent?: string | null }) {
    const p = PEN[props.lang];
    const [busy, setBusy] = useState(false);
    const [now, setNow] = useState<string | null>(null);
    const sent = props.sent ?? now;
    if (sent)
        return (
            <span className="fixline" role="status">
                <CheckIcon aria-hidden="true" />
                {p.reminded(waktuPanjang(sent, props.lang))}
            </span>
        );
    const send = async () => {
        setBusy(true);
        const x = templatKabar("ingat", props.modul, props.jendela);
        const r = await postJson<{ ok: boolean }>("/api/tp/kabar", {
            modul: props.modul,
            jenis: "ingat",
            sasaran: x.sasaran,
            judul: x.judul,
            isi: x.isi,
            sampai: props.jendela.tutup,
        }).catch(() => ({ ok: false }));
        setBusy(false);
        if (r.ok) setNow(new Date().toISOString());
        else window.Toast?.show(p.remindFail, "warn");
    };
    return (
        <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void send()}>
            <BellIcon aria-hidden="true" />
            {TPS[props.lang].ingatkan}
        </button>
    );
}
