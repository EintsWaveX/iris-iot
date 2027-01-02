/**
 * The Konsol tab of one PC Server: ask (target, reason, password again), wait for the Pencipta, the Inti or a DEV (they
 * themselves open at once), then a terminal or a screen of the PC through the relay, and a summary when it closes.
 * Someone else's open console can be joined (at once for those three, else asked for); inside, one person controls and the
 * rest watch, and anyone can ask the controller for control (the prompt sits inside the pane, so it shows in full screen
 * too). What waits for my answer stands on top. A running session blocks opening unless forced with a reason.
 *
 * The data comes from ServerDetail's poll of GET ?aksi=konsol, so the page's banner and this tab read the same state.
 */
import { useState, type ReactNode } from "react";
import { CaretRightIcon, HourglassHighIcon, ShieldCheckIcon, UsersIcon } from "@phosphor-icons/react";
import Badge from "../../ui/Badge";
import StateView from "../../ui/StateView";
import { href, tanggalPanjang, useMe, useTick } from "../../../lib/app";
import type { Lang } from "../../../lib/language";
import { menitLabel } from "../../../lib/labels";
import { jamWib, tanggalWib } from "../../reports/data";
import { aksiKonsol, nomorKonsol, sisaMenit, TERBUKA, type KonsolData, type KonsolRow, type PesertaRow } from "./data";
import { K, pesanK, type KStrings } from "./strings";
import { waktuPendek } from "../data";
import { waktu, lamaMenit, Facts, Pesan } from "./parts";
import { Batal, Join, Ask, Req } from "./AskConsole";
import { JoinApprove, Approve } from "./ApproveConsole";
import { TulisDialog, EndButton, Open } from "./OpenConsole";

export default function KonsolPc({
    lang,
    serverId,
    serverNama,
    data,
    dibaca,
    refresh,
    badges,
    admin,
    onOverview,
}: {
    lang: Lang;
    serverId: number;
    serverNama: string;
    data: KonsolData | null;
    dibaca: number;
    refresh: () => void;
    /** My badges and whether I'm Inti: why a console opens at once for me. */
    badges: string[];
    admin: boolean;
    onOverview: () => void;
}) {
    const t = K[lang];
    // Data read since the last tick: no time has passed yet, not less than none ("61 minutes left").
    const now = Math.max(useTick(1_000), dibaca);
    // The closed console whose summary I left for a new form ("Ask Again").
    const [lewat, setLewat] = useState<number | null>(null);
    // Left a console I joined (the page shows the Join card again).
    const [keluar, setKeluar] = useState<number | null>(null);

    if (!data) return <StateView kind="loading" title={t.loading} />;

    const bebas = data.istimewa ?? data.dev;
    const mine = data.milikku ?? null;
    const open = mine && TERBUKA.includes(mine.status) ? mine : null;
    const ended = mine && !open && mine.id !== lewat ? mine : null;
    const untuk = data.untukku ?? [];
    const aktifLain = !open && data.aktif && data.aktif.oleh !== mine?.oleh ? data.aktif : null;
    const peran = data.saya?.peran ?? null;
    const ikut = aktifLain && peran === "peserta" && keluar !== aktifLain.id ? aktifLain : null;
    const tunggu = aktifLain && peran === "diminta" ? aktifLain : null;
    // Someone else's request is still waiting (one console per PC).
    const antre = !open && !aktifLain ? (untuk.find((r) => r.status === "diminta") ?? null) : null;
    const live = open && open.status !== "diminta" ? open : ikut;
    const ord = open ? (live ? 2 : 1) : ended ? 3 : 0;
    // A request that never opened skipped the steps between.
    const lewati = (i: number) => i < ord && (ord < 3 || i === 0 || !!ended?.mulai);

    let body: ReactNode;
    if (live) {
        body = (
            <Open
                key={live.id}
                t={t}
                lang={lang}
                row={live}
                pemilik={live === open}
                serverNama={serverNama}
                refresh={refresh}
                keberatan={(data.keberatan ?? []).filter((k) => k.konsolId === live.id)}
            />
        );
    } else if (open) {
        body = (
            <Pesan icon={<HourglassHighIcon aria-hidden="true" />} title={t.waitTitle} body={t.waitBody}>
                <Batal t={t} tipe="konsol_batal" id={open.id} refresh={refresh} />
            </Pesan>
        );
    } else if (tunggu) {
        body = (
            <Pesan
                icon={<HourglassHighIcon aria-hidden="true" />}
                title={t.joinWaitTitle}
                body={t.joinWaitBody(tunggu.olehNama)}
            >
                <Batal t={t} tipe="konsol_gabung_batal" id={tunggu.id} refresh={refresh} />
            </Pesan>
        );
    } else if (aktifLain) {
        body = (
            <Join
                t={t}
                lang={lang}
                row={aktifLain}
                bebas={bebas}
                peran={peran}
                refresh={() => {
                    setKeluar(null);
                    refresh();
                }}
            />
        );
    } else if (antre && !ended) {
        body = <Pesan icon={<UsersIcon aria-hidden="true" />} title={t.busyTitle} body={t.busyBody(antre.olehNama)} />;
    } else if (ended) {
        body = <Done t={t} lang={lang} row={ended} onAgain={() => setLewat(ended.id)} />;
    } else {
        const role = badges.includes("pencipta") ? "pencipta" : admin ? "inti" : "dev";
        body = (
            <Ask
                t={t}
                lang={lang}
                data={data}
                serverId={serverId}
                rule={bebas ? t.rulePencipta(t.role[role]) : null}
                refresh={refresh}
                onOverview={onOverview}
            />
        );
    }

    return (
        <div className="kpc">
            {untuk.map((r) =>
                r.status === "diminta" ? (
                    <Approve key={r.id} t={t} lang={lang} row={r} serverNama={serverNama} refresh={refresh} />
                ) : (
                    <Notice key={r.id} t={t} lang={lang} row={r} serverNama={serverNama} refresh={refresh} />
                ),
            )}
            {(data.gabungUntukku ?? []).map((p) => (
                <JoinApprove key={`g${p.id}`} t={t} lang={lang} p={p} refresh={refresh} />
            ))}
            <section className="card kpc-main" data-live={live ? "yes" : undefined}>
                {!aktifLain && !antre && (
                    <ol className="kpc-steps" aria-label={t.stepsLabel}>
                        {(bebas ? t.stepsPencipta : t.steps).map((s, i) => (
                            <li
                                key={s}
                                data-done={lewati(i) ? "yes" : undefined}
                                aria-current={i === ord ? "step" : undefined}
                            >
                                <span className="mono">{i + 1}</span>
                                {s}
                            </li>
                        ))}
                    </ol>
                )}
                {live && (
                    <div className="kpc-head">
                        <div>
                            <h2>
                                {t.pick[live.target][0]} · {serverNama}
                            </h2>
                            <p className="small">
                                {t.openedBy(jamWib(live.mulai ?? live.dimintaPada), live.olehNama)} ·{" "}
                                <b>{t.left(sisaMenit(live, dibaca, now) ?? 0)}</b>
                            </p>
                        </div>
                        {live === open ? (
                            <EndButton t={t} lang={lang} row={live} refresh={refresh} />
                        ) : (
                            <button type="button" className="btn" onClick={() => setKeluar(live.id)}>
                                {t.leave}
                            </button>
                        )}
                    </div>
                )}
                {!data.siap && <p className="note note--warn">{t.notReady}</p>}
                {body}
                <details className="kpc-safe">
                    <summary>
                        <CaretRightIcon aria-hidden="true" />
                        {t.safeTitle}
                    </summary>
                    <ul>
                        {t.safe.map((s) => (
                            <li key={s}>{s}</li>
                        ))}
                    </ul>
                </details>
            </section>
            {!live && <Side t={t} lang={lang} data={data} />}
        </div>
    );
}

function Notice({
    t,
    lang,
    row,
    serverNama,
    refresh,
}: {
    t: KStrings;
    lang: Lang;
    row: KonsolRow;
    serverNama: string;
    refresh: () => void;
}) {
    const [dlg, setDlg] = useState<"tanya" | "tolak" | null>(null);
    const [busy, setBusy] = useState(false);
    async function kirim(jenis: "oke" | "tanya" | "tolak", teks = "") {
        setBusy(true);
        const r = await aksiKonsol("konsol_keberatan", { id: row.id, jenis, teks });
        setBusy(false);
        if (!r.ok) {
            window.Toast?.show(pesanK(t, r.kode), "danger");
            return;
        }
        setDlg(null);
        window.Toast?.show(jenis === "oke" ? t.okayed : jenis === "tanya" ? t.asked2 : t.cutDone, "ok");
        refresh();
    }
    return (
        <Req
            title={t.noticeTitle}
            badge={<Badge tone="muted">{t.noNeed}</Badge>}
            sub={t.noticeBody}
            rows={[
                [t.who, row.olehNama],
                [t.what, `${t.pick[row.target][0]} · ${serverNama}`],
                [t.reason, row.alasan],
                [t.opened, waktu(row.mulai ?? row.dimintaPada, lang)],
            ]}
        >
            <div className="acts">
                <button type="button" className="btn btn--danger" disabled={busy} onClick={() => setDlg("tolak")}>
                    {t.reject}
                </button>
                <button type="button" className="btn" disabled={busy} onClick={() => setDlg("tanya")}>
                    {t.ask}
                </button>
                <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void kirim("oke")}>
                    {t.okay}
                </button>
            </div>
            {dlg && (
                <TulisDialog
                    key={dlg}
                    t={t}
                    lang={lang}
                    title={dlg === "tanya" ? t.askTitleD : t.rejectTitleD}
                    sub={dlg === "tanya" ? t.askDesc : t.rejectDesc}
                    label={dlg === "tanya" ? t.question : t.rejectWhy}
                    yes={dlg === "tanya" ? t.sendQ : t.rejectCut}
                    danger={dlg === "tolak"}
                    busy={busy}
                    onYes={(teks) => void kirim(dlg, teks)}
                    onClose={() => setDlg(null)}
                />
            )}
        </Req>
    );
}

/** Why it ended, with the words of whoever cut it off or declined it. */
function sebab(t: KStrings, r: KonsolRow): string {
    const kata = r.alasanSelesai ?? "";
    const tambah = (s: string) => (kata && !t.because[kata] ? `${s}: ${kata}` : s);
    if (r.diputusOleh) return tambah(t.cutBy(r.diputusOleh));
    if (r.status === "ditolak") return tambah(r.disetujuiOleh ? t.declinedBy(r.disetujuiOleh) : t.because.ditolak);
    return r.status === "kedaluwarsa" ? t.because.kedaluwarsa : (t.because[kata] ?? kata);
}

function Done({ t, lang, row, onAgain }: { t: KStrings; lang: Lang; row: KonsolRow; onAgain: () => void }) {
    // The Audit tab is for the audit right (Admins).
    const audit = useMe()?.hak?.audit === true;
    const { mulai, selesai } = row;
    const lama = lamaMenit(row);
    const jalan: [string, string][] = [
        [t.openedAt, mulai ? jamWib(mulai) : ""],
        [t.closedAt, selesai ? jamWib(selesai) : "?"],
        [t.length, lama !== null ? menitLabel(lama, lang) : "?"],
        [t.data, row.transkripBytes !== null ? t.mb(row.transkripBytes) : t.dataWait],
    ];
    return (
        <div className="kpc-done">
            <div className="card__head">
                <h2>{mulai ? t.doneTitle : t.notOpened}</h2>
                <span className="small mono">{nomorKonsol(row.id)}</span>
            </div>
            {mulai && (
                <dl className="figs">
                    {jalan.map(([a, b]) => (
                        <div key={a}>
                            <dt>{a}</dt>
                            <dd>{b}</dd>
                        </div>
                    ))}
                </dl>
            )}
            <Facts
                rows={[
                    [t.what, t.pick[row.target][0]],
                    [t.date, tanggalPanjang(tanggalWib(row.dimintaPada), lang)],
                    ...(mulai
                        ? ([[t.approvedBy, row.tanpaPersetujuan ? t.noApprover : (row.disetujuiOleh ?? "?")]] as [
                              string,
                              string,
                          ][])
                        : []),
                    [t.reason, row.alasan],
                    [t.closedBecause, sebab(t, row)],
                ]}
            />
            <div className="acts">
                <button type="button" className="btn btn--primary" onClick={onAgain}>
                    {t.again}
                </button>
                {audit && (
                    <a className="btn" href={`${href(lang, "/reports")}?audit=konsol#audit`}>
                        {t.seeAudit}
                    </a>
                )}
            </div>
        </div>
    );
}

/* --------------------------------------------------------------- side */

/** Beside the card until a console is open: who is told, and the last five consoles closed on this PC (mine only for a
 *  plain asisten; Audit has them all). */
function Side({ t, lang, data }: { t: KStrings; lang: Lang; data: KonsolData }) {
    const audit = useMe()?.hak?.audit === true;
    const orang = data.pemeriksa ?? [];
    const lalu = (data.riwayat ?? []).slice(0, 5);
    return (
        <aside className="kpc-side">
            <section className="card">
                <div className="card__head">
                    <div>
                        <h2>{t.told}</h2>
                        <p className="small">{t.toldSub}</p>
                    </div>
                </div>
                {orang.length ? (
                    <ul className="kpc-told">
                        {orang.map((o) => (
                            <li key={o.nama}>
                                <span className="chip-a">{o.kode ?? "?"}</span>
                                {o.nama.replace(` (${o.kode})`, "")}
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="note">{t.toldNone}</p>
                )}
            </section>
            <section className="card">
                <div className="card__head">
                    <h2>{t.last}</h2>
                </div>
                {lalu.length ? (
                    <ul className="kpc-last">
                        {lalu.map((r) => {
                            const lama = lamaMenit(r);
                            return (
                                <li key={r.id}>
                                    <b>
                                        {t.pick[r.target][0]}
                                        {lama !== null ? ` · ${menitLabel(lama, lang)}` : ""}
                                    </b>
                                    <span className="small mono">{nomorKonsol(r.id)}</span>
                                    {t.ended[r.status] && <Badge tone="warn">{t.ended[r.status]}</Badge>}
                                    <p className="small">
                                        {r.olehNama} · {waktuPendek(r.mulai ?? r.dimintaPada, lang)}
                                    </p>
                                    <p className="small line-clamp-2">{r.alasan}</p>
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    <p className="note">{t.lastNone}</p>
                )}
                {audit && (
                    <a className="btn btn--small" href={`${href(lang, "/reports")}?audit=konsol#audit`}>
                        {t.toAudit}
                        <CaretRightIcon aria-hidden="true" />
                    </a>
                )}
            </section>
        </aside>
    );
}

/* ------------------------------------------------------------- banner */

/** For everyone with Server access while someone else's console is open. */
export function KonsolBanner({
    lang,
    row,
    dibaca,
    bisaPutus,
    refresh,
    onJoin,
}: {
    lang: Lang;
    row: KonsolRow & { peserta?: PesertaRow[] };
    dibaca: number;
    bisaPutus: boolean;
    refresh: () => void;
    /** Opens the Konsol tab, to watch or join. */
    onJoin?: () => void;
}) {
    const t = K[lang];
    const now = Math.max(useTick(5_000), dibaca);
    const [ask, setAsk] = useState(false);
    const [busy, setBusy] = useState(false);
    const m = sisaMenit(row, dibaca, now) ?? 0;
    const by = row.tanpaPersetujuan ? null : row.disetujuiOleh;
    return (
        <div className="gbanner gbanner--warn kpc-banner" role="status">
            <ShieldCheckIcon aria-hidden="true" />
            <span>{t.banner(row.olehNama, by, m, row.peserta?.length ?? 0)}</span>
            {onJoin && (
                <button type="button" className="btn btn--small" onClick={onJoin}>
                    {t.joinLink}
                </button>
            )}
            {bisaPutus && (
                <button type="button" className="btn btn--small btn--danger" onClick={() => setAsk(true)}>
                    {t.cutOff}
                </button>
            )}
            {ask && (
                <TulisDialog
                    t={t}
                    lang={lang}
                    title={t.cutTitle}
                    sub={t.cutDesc}
                    label={t.cutWhy}
                    yes={t.cutOff}
                    danger
                    busy={busy}
                    onClose={() => setAsk(false)}
                    onYes={async (alasan) => {
                        setBusy(true);
                        const r = await aksiKonsol("konsol_putus", { id: row.id, alasan });
                        setBusy(false);
                        setAsk(false);
                        window.Toast?.show(r.ok ? t.cutDone : pesanK(t, r.kode), r.ok ? "ok" : "danger");
                        refresh();
                    }}
                />
            )}
        </div>
    );
}
