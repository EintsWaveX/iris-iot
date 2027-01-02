/**
 * The PC in detail, from diag.rinci: every core, memory and mount, the interfaces with the hotspot, NTP and DNS, the
 * services, the top processes, the journal, the hotspot's configuration and the timers. Opening it asks the PC for a fresh
 * report when the last one is older than five minutes, and again whenever a newer heartbeat shows a service in another
 * state than the report does.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowClockwiseIcon, DownloadSimpleIcon, PlayIcon } from "@phosphor-icons/react";
import Badge from "../ui/Badge";
import StateView from "../ui/StateView";
import Lalu from "../ui/Lalu";
import Nil from "../ui/Nil";
import { useTick } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { durasiLabel, nil } from "../../lib/labels";
import { bacaBundel, bacaRinci, JOURNAL_UNIT, tanpaKeluaran, type Rinci } from "../../lib/pc/server-facts";
import {
    angka,
    kirim,
    laju,
    rinciUsang,
    sedangBerjalan,
    svcTone,
    terakhirDari,
    TONE_BADGE,
    ukuran,
    waktuPendek,
    type Detail,
} from "./data";
import { S } from "./strings";
import { simpanTeks } from "../../lib/save-file";

interface Props {
    lang: Lang;
    id: number;
    data: Detail;
    refresh: () => void;
}

const SEGAR_MS = 5 * 60_000;
/** An answer comes with the next heartbeat; after this long the PC is not answering. */
const LAMA_MS = 60_000;
const pct = (u: number, t: number) => (t > 0 ? Math.round((u / t) * 100) : 0);

function Meter({ l, p, txt, tone }: { l: ReactNode; p: number; txt: string; tone?: string }) {
    return (
        <div className="ukurbar">
            <span>{l}</span>
            <span className="progress" style={tone ? ({ "--c": `var(--${tone})` } as CSSProperties) : undefined}>
                <i style={{ width: `${Math.max(0, Math.min(100, p))}%` }} />
            </span>
            <b>{txt}</b>
        </div>
    );
}

function Tabel({ kepala, children }: { kepala: string[]; children: ReactNode }) {
    return (
        <div className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-focus" tabIndex={0}>
            <table className="tab10">
                <thead>
                    <tr>
                        {kepala.map((k) => (
                            <th key={k}>{k}</th>
                        ))}
                    </tr>
                </thead>
                <tbody>{children}</tbody>
            </table>
        </div>
    );
}

function Journal({ lang, id, data, refresh, galat }: Props & { galat: number | null }) {
    const t = S[lang];
    const [unit, setUnit] = useState("semua");
    const [lvl, setLvl] = useState("semua");
    const last = terakhirDari(data, "diag.journal");
    const sama =
        last && (last.argumen?.unit ?? "semua") === unit && (last.argumen?.tingkat ?? "semua") === lvl ? last : null;
    const jalan = sedangBerjalan(data, "diag.journal");
    return (
        <section>
            <h3 className="h3">{t.journal}</h3>
            {galat !== null && (
                <p className="small">
                    {galat} {t.journalErr}
                </p>
            )}
            <div className="acts">
                <select aria-label={t.cUnit} value={unit} onChange={(e) => setUnit(e.target.value)}>
                    {JOURNAL_UNIT.map((u) => (
                        <option key={u} value={u}>
                            {u === "semua" ? t.allUnits : u === "kernel" ? t.kernel : u}
                        </option>
                    ))}
                </select>
                <div className="seg" role="group" aria-label={t.cState}>
                    {(
                        [
                            ["semua", t.lvlAll],
                            ["galat", t.lvlErr],
                        ] as const
                    ).map(([v, l]) => (
                        <button key={v} type="button" aria-pressed={lvl === v} onClick={() => setLvl(v)}>
                            {l}
                        </button>
                    ))}
                </div>
                <button
                    type="button"
                    className="btn btn--small"
                    disabled={jalan}
                    aria-busy={jalan || undefined}
                    onClick={() => void kirim(id, "diag.journal", { unit, tingkat: lvl }, lang, false).then(refresh)}
                >
                    <PlayIcon aria-hidden="true" />
                    {t.run}
                </button>
                <button
                    type="button"
                    className="btn btn--small"
                    disabled={!sama?.keluaran}
                    onClick={() => simpanTeks(`journal-${data.server.nama}-24jam.txt`, sama?.keluaran ?? "")}
                >
                    <DownloadSimpleIcon aria-hidden="true" />
                    {t.journal24}
                </button>
            </div>
            <p className="small" role="status">
                {jalan ? (
                    t.journalWait
                ) : sama ? (
                    <Lalu iso={sama.selesaiPada ?? sama.dimintaPada} lang={lang} fmt={t.logAt} />
                ) : (
                    t.neverRun
                )}
            </p>
            {sama && (
                <pre className="out10 mono" tabIndex={0}>
                    {tanpaKeluaran(sama.keluaran) ? t.journalNone : sama.keluaran}
                </pre>
            )}
        </section>
    );
}

/** systemd's "Sat 2026-10-03 09:20:00" (the PC's local time, WIB) in the page's language. */
function waktuTimer(raw: string, lang: Lang): string {
    const m = /(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})/.exec(raw);
    return m ? waktuPendek(new Date(`${m[1]}T${m[2]}:00+07:00`).toISOString(), lang) : raw;
}

/** Everything the site knows about this PC as one text file, without secrets, to hand to whoever helps. */
function unduhPaket(data: Detail, r: Rinci | null) {
    const s = data.server;
    const blok = (judul: string, isi: string) => [`## ${judul}`, isi, ""];
    simpanTeks(
        `diagnosis-${s.nama}.txt`,
        [
            `# ${s.nama} (${s.kode})`,
            `waktu: ${new Date().toISOString()}`,
            `agenVersi: ${s.agenVersi ?? ""}`,
            `alamatLan: ${s.alamatLan ?? ""}`,
            "",
            ...blok("infoSistem", JSON.stringify(s.infoSistem ?? {}, null, 2)),
            ...blok("kondisi", JSON.stringify(s.kondisi ?? {}, null, 2)),
            ...blok("rinci (konfigurasi tanpa rahasia)", JSON.stringify(r ?? {}, null, 2)),
            ...data.terakhir
                .filter((p) => p.aksi !== "diag.rinci")
                .flatMap((p) =>
                    blok(`${p.aksi} ${JSON.stringify(p.argumen ?? {})} ${p.selesaiPada ?? ""}`, p.keluaran ?? ""),
                ),
        ].join("\n"),
    );
}

export default function PcFull({ lang, id, data, refresh }: Props) {
    const t = S[lang];
    const now = useTick(5_000);
    const last = terakhirDari(data, "diag.rinci");
    const pada = last ? (last.selesaiPada ?? last.dimintaPada) : null;
    const r = bacaRinci(last?.keluaran);
    const jalan = sedangBerjalan(data, "diag.rinci");
    const diminta1 = data.perintah.find((p) => p.aksi === "diag.rinci")?.dimintaPada;
    const lama = jalan && !!diminta1 && now - Date.parse(diminta1) > LAMA_MS;
    const [ditolak, setDitolak] = useState(false);
    const minta = () =>
        void kirim(id, "diag.rinci", {}, lang, false).then((ok) => {
            setDitolak(!ok);
            refresh();
        });

    const diminta = useRef(false);
    useEffect(() => {
        if (diminta.current || jalan || (pada && Date.now() - Date.parse(pada) < SEGAR_MS)) return;
        diminta.current = true;
        minta();
        // Once each time it is opened; the button asks again.
    }, []);
    const usang = !!r && !!pada && rinciUsang(data.denyutTerakhir, r.layanan, pada, t.unit);
    useEffect(() => {
        if (usang && !jalan) minta();
    }, [usang, jalan]);

    const kabar = (
        <div className="acts rinci10__kabar">
            <span className="small" role="status">
                {jalan || !last ? (
                    t.fullWait
                ) : !r && last.status === "gagal" ? (
                    t.fullOld
                ) : (
                    <Lalu iso={pada} lang={lang} fmt={t.fullAt} />
                )}
            </span>
            <button
                type="button"
                className="btn btn--small"
                onClick={() => {
                    unduhPaket(data, r);
                    window.Toast?.show(t.bundleDone, "ok");
                }}
            >
                <DownloadSimpleIcon aria-hidden="true" />
                {t.bundleDl}
            </button>
            <button
                type="button"
                className="btn btn--small"
                disabled={jalan}
                aria-busy={jalan || undefined}
                onClick={minta}
            >
                <ArrowClockwiseIcon aria-hidden="true" />
                {t.refresh}
            </button>
        </div>
    );
    if (!r)
        return (
            <>
                {kabar}
                {lama || (ditolak && !jalan) ? (
                    <StateView kind="error" title={t.fullLate} body={lama ? t.fullLateBody : t.notSent} />
                ) : (
                    (jalan || !last) && <StateView kind="loading" title={t.loading} />
                )}
                <Journal lang={lang} id={id} data={data} refresh={refresh} galat={null} />
            </>
        );

    const protokol = data.server.infoSistem?.protokol;
    const versi = [
        [t.vSystem, r.paket.os],
        [t.vKernel, r.paket.kernel],
        [t.vAgent, typeof protokol === "number" ? String(protokol) : null],
        [t.vBundle, bacaBundel(data.server.agenVersi).aso?.slice(0, 7)],
        [t.vPython, r.paket.python],
    ] as const;
    const selisih =
        r.ntp.selisihMs === null ? "" : `${r.ntp.selisihMs >= 0 ? "+" : ""}${angka(r.ntp.selisihMs, lang, 1)}`;
    const pakai = (l: ReactNode, [u, total]: [number, number], tone?: string) => (
        <Meter l={l} p={pct(u, total)} tone={tone} txt={`${ukuran(u, lang)} / ${ukuran(total, lang)}`} />
    );

    return (
        <>
            {kabar}
            <div className="rinci10__g">
                <section>
                    <h3 className="h3">{t.cpuMemDisk}</h3>
                    {r.inti.map((v, i) => (
                        <Meter key={i} l={`${t.core} ${i}`} p={v ?? 0} txt={v === null ? nil(lang) : `${v} %`} />
                    ))}
                    {r.beban && (
                        <p className="small">
                            {t.loadLine(
                                r.beban.map((v) => angka(v, lang, 2)).join(" · "),
                                r.inti.length,
                                r.frekuensiMhz ? `${angka(r.frekuensiMhz, lang)} MHz` : "",
                            )}
                        </p>
                    )}
                    {r.memori && pakai(t.mem, r.memori)}
                    {r.swap && r.swap[1] > 0 && pakai(t.swap, r.swap)}
                    {r.mount.map((m) => (
                        <div key={m.m}>
                            {pakai(
                                <span className="mono">{m.m}</span>,
                                [m.pakai, m.total],
                                pct(m.pakai, m.total) >= 90
                                    ? "danger"
                                    : pct(m.pakai, m.total) >= 60 && m.m === "/var/log"
                                      ? "warn"
                                      : undefined,
                            )}
                        </div>
                    ))}
                </section>

                <section>
                    <h3 className="h3">{t.network}</h3>
                    <Tabel kepala={[t.cIface, t.cAddr, t.cIn, t.cOut, t.cState]}>
                        {r.antarmuka.map((a) => (
                            <tr key={a.nama}>
                                <td className="mono">{a.nama}</td>
                                <td className="mono">{a.alamat.find((x) => !x.includes(":")) ?? <Nil dot />}</td>
                                <td>{laju(a.masuk, lang)}</td>
                                <td>{laju(a.keluar, lang)}</td>
                                <td>
                                    <Badge tone={a.uplink ? "ok" : "muted"}>
                                        {a.uplink ? t.uplink : a.keadaan === "up" ? t.ifUp : t.ifDown}
                                    </Badge>
                                </td>
                            </tr>
                        ))}
                    </Tabel>
                    <ul className="rows">
                        <li>
                            <span>{t.hsLine(r.hotspot.menyala, r.hotspot.klien)}</span>
                            <Badge tone={r.hotspot.menyala ? "ok" : "muted"}>Hotspot</Badge>
                        </li>
                        <li>
                            <span>
                                {t.ntpLine(
                                    r.ntp.tersinkron,
                                    r.ntp.stratum === null ? "" : String(r.ntp.stratum),
                                    selisih,
                                    r.ntp.sumber,
                                )}
                            </span>
                            <Badge tone={r.ntp.tersinkron ? "ok" : "warn"}>NTP</Badge>
                        </li>
                        {r.dns && (
                            <li>
                                <span>{t.dnsLine(r.dns.server, r.dns.ms)}</span>
                                <Badge tone={r.dns.ms === null ? "danger" : "ok"}>DNS</Badge>
                            </li>
                        )}
                    </ul>
                </section>

                <section>
                    <h3 className="h3">{t.svcDetail}</h3>
                    <Tabel kepala={[t.cUnit, t.cState, t.cUp, t.cRestarts, t.cMem]}>
                        {r.layanan.map((x) => {
                            const tone = svcTone(x.keadaan);
                            const sejak = Date.parse(
                                x.sejak.replace(/^\w+ /, "").replace(" WIB", "+07:00").replace(" ", "T"),
                            );
                            return (
                                <tr key={x.unit}>
                                    <td className="mono">{x.unit}</td>
                                    <td>
                                        <Badge tone={TONE_BADGE[tone]}>{t.st[tone]}</Badge>
                                    </td>
                                    <td>
                                        {tone === "ok" && Number.isFinite(sejak) ? (
                                            durasiLabel(Math.floor((now - sejak) / 60_000), lang)
                                        ) : (
                                            <Nil dot />
                                        )}
                                    </td>
                                    <td>{x.mulaiUlang ?? <Nil dot />}</td>
                                    <td>{x.memori ? ukuran(x.memori, lang) : <Nil dot />}</td>
                                </tr>
                            );
                        })}
                    </Tabel>
                </section>

                <section>
                    <h3 className="h3">{t.procs}</h3>
                    <Tabel kepala={["PID", t.cProc, "CPU", t.cMem]}>
                        {r.proses.map((p) => (
                            <tr key={p.pid}>
                                <td>{p.pid}</td>
                                <td className="mono">{p.nama}</td>
                                <td>{angka(p.cpu, lang, 1)} %</td>
                                <td>{ukuran(p.memori, lang)}</td>
                            </tr>
                        ))}
                    </Tabel>
                    <dl className="versi10">
                        {versi.map(([l, v]) => (
                            <div key={l}>
                                <dt>{l}</dt>
                                <dd className="mono">{v ?? nil(lang)}</dd>
                            </div>
                        ))}
                    </dl>
                </section>

                <Journal lang={lang} id={id} data={data} refresh={refresh} galat={r.galatJurnal24j} />

                <section>
                    <h3 className="h3">{t.netConf}</h3>
                    <p className="small mono">/etc/default/iris-ap</p>
                    <dl className="versi10">
                        {(r.konfigAp ?? []).map(([k, v, rahasia]) => (
                            <div key={k}>
                                <dt className="mono">{k}</dt>
                                <dd className="mono">{rahasia ? t.secretTip : v || "·"}</dd>
                            </div>
                        ))}
                    </dl>
                    {!r.konfigAp && <p className="note">{t.noData}</p>}
                    <h3 className="h3">{t.timers}</h3>
                    {r.timer.length ? (
                        <dl className="versi10">
                            {r.timer.slice(0, 8).map((x) => (
                                <div key={x.unit}>
                                    <dt className="mono">{x.unit}</dt>
                                    <dd>{x.berikut ? t.timerNext(waktuTimer(x.berikut, lang)) : t.timerNone}</dd>
                                </div>
                            ))}
                        </dl>
                    ) : (
                        <p className="note">{t.noData}</p>
                    )}
                </section>
            </div>
        </>
    );
}
