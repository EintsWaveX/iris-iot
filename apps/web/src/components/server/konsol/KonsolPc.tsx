/**
 * The Konsol tab of one PC Server: ask (target, reason, password again), wait for the Pencipta, the Inti or a DEV (they
 * themselves open at once), then a terminal or a screen of the PC through the relay, and a summary when it closes.
 * Someone else's open console can be joined (at once for those three, else asked for); inside, one person controls and the
 * rest watch, and anyone can ask the controller for control (the prompt sits inside the pane, so it shows in full screen
 * too). What waits for my answer stands on top. A running session blocks opening unless forced with a reason.
 *
 * The data comes from ServerDetail's poll of GET ?aksi=konsol, so the page's banner and this tab read the same state.
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
    CaretRightIcon,
    CircleNotchIcon,
    ClockCountdownIcon,
    EyeIcon,
    HandIcon,
    HourglassHighIcon,
    LockKeyIcon,
    MonitorIcon,
    PaperPlaneTiltIcon,
    PowerIcon,
    ShieldCheckIcon,
    SignInIcon,
    TerminalWindowIcon,
    UserCheckIcon,
    UsersIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import Badge from "../../ui/Badge";
import Confirm from "../../ui/Confirm";
import Dialog from "../../ui/Dialog";
import Field from "../../ui/Field";
import PasswordField from "../../ui/PasswordField";
import StateView from "../../ui/StateView";
import { href, tanggalPanjang, useMe, useTick } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { DIAM_MENIT, KONSOL_BUKA, type KonsolTarget } from "../../../lib/konsol";
import { hariLabel, menitLabel, modulLabel, nil, slotLabel } from "../../../lib/labels";
import { jamWib, tanggalWib } from "../../reports/data";
import Layar, { type LayarApi } from "./Layar";
import { useFullscreenEl } from "../../ui/fullscreen";
import Terminal, { type TermApi } from "./Terminal";
import {
    aksiKonsol,
    nomorKonsol,
    sisaMenit,
    TERBUKA,
    useSambung,
    type KonsolData,
    type KonsolRow,
    type PesertaRow,
    type Ruang,
} from "./data";
import { K, pesanK, type KStrings } from "./strings";
import { waktuPendek } from "../data";
import "./konsol.css";

const TARGET_IKON = { terminal: TerminalWindowIcon, ":0": MonitorIcon };
/** The shortest reason the server takes. */
const ALASAN_MIN = 5;

const waktu = (iso: string, lang: Lang) => `${tanggalPanjang(tanggalWib(iso), lang)} · ${jamWib(iso)}`;

const lamaMenit = (r: KonsolRow) =>
    r.mulai && r.selesai ? Math.max(1, Math.round((Date.parse(r.selesai) - Date.parse(r.mulai)) / 60_000)) : null;

function sesiTeks(s: NonNullable<KonsolData["sesi"]>, lang: Lang) {
    const d = new Date(`${s.tanggal}T00:00:00+07:00`).getUTCDay();
    const hari = hariLabel(d === 0 ? 7 : d, lang);
    return `${hari}${s.slot ? ` ${slotLabel(s.slot)}` : ""}, ${modulLabel(s.modul, lang)}`;
}

function Facts({ rows }: { rows: [string, string][] }) {
    return (
        <dl className="kpc-facts">
            {rows.map(([a, b]) => (
                <div key={a}>
                    <dt>{a}</dt>
                    <dd>{b}</dd>
                </div>
            ))}
        </dl>
    );
}

/** One message in the card, for the states where there is only waiting. */
function Pesan({
    icon,
    title,
    body,
    children,
}: {
    icon: ReactNode;
    title: string;
    body: string;
    children?: ReactNode;
}) {
    return (
        <div className="kpc-pesan" role="status">
            {icon}
            <h2>{title}</h2>
            <p>{body}</p>
            {children}
        </div>
    );
}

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

/** Takes back my request to open or to join. */
function Batal({
    t,
    tipe,
    id,
    refresh,
}: {
    t: KStrings;
    tipe: "konsol_batal" | "konsol_gabung_batal";
    id: number;
    refresh: () => void;
}) {
    const [busy, setBusy] = useState(false);
    return (
        <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={async () => {
                setBusy(true);
                const r = await aksiKonsol(tipe, { id });
                setBusy(false);
                if (!r.ok) window.Toast?.show(pesanK(t, r.kode), "danger");
                refresh();
            }}
        >
            {t.cancel}
        </button>
    );
}

/* --------------------------------------------------------- ask and join */

/** A reason and the password again, for asking and for joining. `onKirim` answers with the server's refusal, or null. */
function Formulir({
    t,
    lang,
    alasan,
    rules,
    tombol,
    icon,
    mati,
    onKirim,
    children,
}: {
    t: KStrings;
    lang: Lang;
    /** The reason's field; null where none is asked. */
    alasan: { ph: string; hint?: string } | null;
    rules: [typeof UsersIcon, string][];
    tombol: string;
    icon: ReactNode;
    mati?: boolean;
    onKirim: (alasan: string, sandi: string) => Promise<string | null>;
    children: ReactNode;
}) {
    const [teks, setTeks] = useState("");
    const [sandi, setSandi] = useState("");
    const [busy, setBusy] = useState(false);
    const [salah, setSalah] = useState<{ teks?: string; sandi?: string; lain?: string }>({});
    async function kirim(e: FormEvent) {
        e.preventDefault();
        if (busy || mati) return;
        const kurang = {
            teks: alasan && teks.trim().length < ALASAN_MIN ? t.codes.alasan_kosong : undefined,
            sandi: sandi ? undefined : t.passwordFirst,
        };
        setSalah(kurang);
        if (kurang.teks || kurang.sandi) return;
        setBusy(true);
        const kode = await onKirim(teks.trim(), sandi);
        setBusy(false);
        setSandi("");
        if (kode !== null) setSalah({ [kode === "sandi_salah" ? "sandi" : "lain"]: pesanK(t, kode) });
    }
    return (
        <form className="kpc-form" noValidate onSubmit={(e) => void kirim(e)}>
            {children}
            <div className="grid grid-cols-[minmax(0,1fr)] content-start items-start gap-5 wide:has-[textarea]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
                {alasan && (
                    <Field label={t.reason} hint={alasan.hint} error={salah.teks}>
                        <textarea
                            rows={3}
                            maxLength={500}
                            value={teks}
                            placeholder={alasan.ph}
                            onChange={(e) => setTeks(e.target.value)}
                        />
                    </Field>
                )}
                <PasswordField
                    label={t.password}
                    value={sandi}
                    onChange={setSandi}
                    autoComplete="current-password"
                    hint={t.passwordHint}
                    error={salah.sandi}
                    lang={lang}
                />
            </div>
            <ul className="kpc-rules">
                {rules.map(([Ic, s]) => (
                    <li key={s}>
                        <Ic aria-hidden="true" />
                        {s}
                    </li>
                ))}
            </ul>
            {salah.lain && (
                <p className="fld__error" role="alert">
                    {salah.lain}
                </p>
            )}
            <button className="btn btn--primary btn--lg" disabled={mati || busy} aria-busy={busy || undefined}>
                {busy ? (
                    <CircleNotchIcon className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                ) : (
                    icon
                )}
                {tombol}
            </button>
        </form>
    );
}

/** Someone else's console is open: who is in it, and Join (or Ask to Join with a reason, for anyone but the Pencipta,
 *  the Inti and DEV). */
function Join({
    t,
    lang,
    row,
    bebas,
    peran,
    refresh,
}: {
    t: KStrings;
    lang: Lang;
    row: KonsolRow & { peserta?: PesertaRow[] };
    bebas: boolean;
    peran: NonNullable<KonsolData["saya"]>["peran"];
    refresh: () => void;
}) {
    const peserta = row.peserta ?? [];
    const what = t.pick[row.target][0];
    return (
        <Formulir
            t={t}
            lang={lang}
            alasan={bebas ? null : { ph: t.joinReasonPh }}
            rules={[bebas ? [UserCheckIcon, t.joinRuleBebas] : [UsersIcon, t.joinRuleAsk]]}
            tombol={bebas ? t.joinNow : t.joinAsk}
            icon={<SignInIcon aria-hidden="true" />}
            onKirim={async (alasan, sandi) => {
                const r = await aksiKonsol("konsol_gabung", { id: row.id, alasan, sandi });
                if (!r.ok) return r.kode ?? "";
                // Someone already let in comes straight back.
                window.Toast?.show(r.masuk || peran === "peserta" ? t.joinIn : t.joinSent, "ok");
                refresh();
                return null;
            }}
        >
            <div>
                <h2>{t.joinTitle}</h2>
                <p>{t.joinBody(row.olehNama, what)}</p>
            </div>
            <Facts
                rows={[
                    [t.owner, row.olehNama],
                    [t.reason, row.alasan],
                    ...(peserta.length
                        ? ([[t.inRoom, peserta.map((p) => p.nama).join(", ")]] as [string, string][])
                        : []),
                    [t.opened, waktu(row.mulai ?? row.dimintaPada, lang)],
                ]}
            />
            {peran === "ditolak" && (
                <p className="note note--warn" role="status">
                    {t.joinDeclined}
                </p>
            )}
        </Formulir>
    );
}

function Ask({
    t,
    lang,
    data,
    serverId,
    rule,
    refresh,
    onOverview,
}: {
    t: KStrings;
    lang: Lang;
    data: KonsolData;
    serverId: number;
    /** Why it opens without an approver for me; null when someone must approve. */
    rule: string | null;
    refresh: () => void;
    onOverview: () => void;
}) {
    const [target, setTarget] = useState<(typeof KONSOL_BUKA)[number]>("terminal");
    const [paksa, setPaksa] = useState("");
    const [paksaOk, setPaksaOk] = useState(false);
    const sesi = data.sesi ?? null;

    const tahan = !!sesi && !paksaOk;
    return (
        <>
            {tahan && (
                <div className="kpc-form">
                    <div>
                        <h2>{t.blockedTitle}</h2>
                        <p>{t.blockedBody(sesiTeks(sesi!, lang))}</p>
                    </div>
                    <Field label={t.forceWhy} hint={`${t.min5} ${t.blockedHint}`}>
                        <input
                            value={paksa}
                            placeholder={t.forcePh}
                            maxLength={500}
                            onChange={(e) => setPaksa(e.target.value)}
                        />
                    </Field>
                    <div className="acts">
                        <button type="button" className="btn btn--primary" onClick={onOverview}>
                            {t.wait}
                        </button>
                        <button
                            type="button"
                            className="btn btn--danger"
                            disabled={paksa.trim().length < ALASAN_MIN}
                            onClick={() => setPaksaOk(true)}
                        >
                            {t.openAnyway}
                        </button>
                    </div>
                </div>
            )}
            {/* Kept while the question shows: a session that starts must not throw away a typed reason. */}
            <div style={{ display: tahan ? "none" : "contents" }}>
                <Formulir
                    t={t}
                    lang={lang}
                    alasan={{ ph: t.reasonPh, hint: t.reasonHint }}
                    rules={[
                        rule ? [UserCheckIcon, rule] : [UsersIcon, t.ruleApprove],
                        [ClockCountdownIcon, t.ruleIdle],
                        [LockKeyIcon, t.ruleSession],
                    ]}
                    tombol={rule ? t.openNow : t.send}
                    icon={rule ? <TerminalWindowIcon aria-hidden="true" /> : <PaperPlaneTiltIcon aria-hidden="true" />}
                    mati={!data.siap}
                    onKirim={async (alasan, sandi) => {
                        const r = await aksiKonsol("konsol_minta", {
                            serverId,
                            target,
                            alasan,
                            sandi,
                            paksa: sesi ? paksa.trim() : undefined,
                        });
                        if (r.ok) window.Toast?.show(rule ? t.sentPencipta : t.sent, "ok");
                        // A session that started meanwhile: the fresh data brings its question.
                        if (r.ok || r.kode === "ada_sesi") refresh();
                        return r.ok ? null : (r.kode ?? "");
                    }}
                >
                    <h2>{t.askTitle}</h2>
                    {sesi && <p className="note note--warn">{t.forcing(paksa.trim())}</p>}
                    <div className="fld">
                        <span id="kpc-what">{t.what}</span>
                        <div className="seg kpc-what" role="group" aria-labelledby="kpc-what">
                            {KONSOL_BUKA.map((x) => {
                                const Ic = TARGET_IKON[x];
                                // The PC said it has no screen to show (no desktop, no x11vnc).
                                const tidak = x === ":0" && !!data.layar && data.layar !== "siap" ? data.layar : null;
                                return (
                                    <button
                                        key={x}
                                        type="button"
                                        aria-pressed={target === x}
                                        disabled={!!tidak}
                                        onClick={() => setTarget(x)}
                                    >
                                        <Ic aria-hidden="true" />
                                        {t.pick[x][0]}
                                        <span className="small">{tidak ? t.layarNo[tidak] : t.pick[x][1]}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </Formulir>
            </div>
        </>
    );
}

/* ----------------------------------------------- what waits for my answer */

function Req({
    title,
    badge,
    sub,
    rows,
    children,
}: {
    title: string;
    badge: ReactNode;
    sub?: string;
    rows: [string, string][];
    children: ReactNode;
}) {
    return (
        <section className="card kpc-req">
            <div className="card__head">
                <div>
                    <h2>{title}</h2>
                    {sub && <p className="small">{sub}</p>}
                </div>
                {badge}
            </div>
            <Facts rows={rows} />
            <div className="kpc-req__do">{children}</div>
        </section>
    );
}

/** Decline and Approve, for a console and for joining one. */
function Jawab({ t, onJawab }: { t: KStrings; onJawab: (setuju: boolean) => Promise<void> }) {
    const [busy, setBusy] = useState(false);
    const jawab = (setuju: boolean) => {
        setBusy(true);
        void onJawab(setuju).finally(() => setBusy(false));
    };
    return (
        <div className="acts">
            <button type="button" className="btn" disabled={busy} onClick={() => jawab(false)}>
                {t.decline}
            </button>
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => jawab(true)}>
                {t.approve}
            </button>
        </div>
    );
}

/** A request to join a console I own (or, for the Pencipta, the Inti and DEV, any console). */
function JoinApprove({
    t,
    lang,
    p,
    refresh,
}: {
    t: KStrings;
    lang: Lang;
    p: PesertaRow & { target: KonsolTarget; pemilikNama: string };
    refresh: () => void;
}) {
    return (
        <Req
            title={t.joinReqTitle}
            badge={<Badge tone="warn">{t.needsYou}</Badge>}
            sub={t.joinReqBody(p.nama)}
            rows={[
                [t.what, `${t.pick[p.target][0]} · ${p.pemilikNama}`],
                [t.reason, p.alasan ?? nil(lang)],
                [t.asked, waktu(p.dimintaPada, lang)],
            ]}
        >
            <Jawab
                t={t}
                onJawab={async (setuju) => {
                    const r = await aksiKonsol("konsol_gabung_jawab", { pesertaId: p.id, setuju });
                    if (!r.ok) window.Toast?.show(pesanK(t, r.kode), "danger");
                    else window.Toast?.show(setuju ? t.joinOk(p.nama) : t.joinNo(p.nama), "ok");
                    refresh();
                }}
            />
        </Req>
    );
}

function Approve({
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
    const [catatan, setCatatan] = useState("");
    return (
        <Req
            title={t.reqTitle}
            badge={<Badge tone="warn">{t.needsYou}</Badge>}
            rows={[
                [t.who, row.olehNama],
                [t.what, `${t.pick[row.target][0]} · ${serverNama}`],
                [t.reason, row.alasan],
                [t.asked, waktu(row.dimintaPada, lang)],
                ...(row.paksa ? ([[t.forcedTag, row.paksa.alasan ?? ""]] as [string, string][]) : []),
            ]}
        >
            <Field label={t.note}>
                <input value={catatan} maxLength={500} onChange={(e) => setCatatan(e.target.value)} />
            </Field>
            <Jawab
                t={t}
                onJawab={async (setuju) => {
                    const r = await aksiKonsol(setuju ? "konsol_setujui" : "konsol_tolak", {
                        id: row.id,
                        catatan: catatan.trim(),
                    });
                    if (!r.ok) window.Toast?.show(pesanK(t, r.kode), "danger");
                    else window.Toast?.show(setuju ? t.approved(row.olehNama) : t.declined(row.olehNama), "ok");
                    refresh();
                }}
            />
        </Req>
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

/** A question that needs a few words first: ask, reject, cut off. */
function TulisDialog({
    t,
    lang,
    title,
    sub,
    label,
    yes,
    danger,
    busy,
    onYes,
    onClose,
}: {
    t: KStrings;
    lang: Lang;
    title: string;
    sub: string;
    label: string;
    yes: string;
    danger: boolean;
    busy: boolean;
    onYes: (teks: string) => void;
    onClose: () => void;
}) {
    const [teks, setTeks] = useState("");
    return (
        <Dialog
            open
            onClose={onClose}
            title={title}
            sub={sub}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onClose}>
                        {t.cancel}
                    </button>
                    <button
                        type="button"
                        className={danger ? "btn btn--danger" : "btn btn--primary"}
                        disabled={busy || teks.trim().length < ALASAN_MIN}
                        onClick={() => onYes(teks.trim())}
                    >
                        {danger ? <PowerIcon aria-hidden="true" /> : <PaperPlaneTiltIcon aria-hidden="true" />}
                        {yes}
                    </button>
                </>
            }
        >
            <Field label={label} hint={t.min5}>
                <textarea rows={3} maxLength={500} value={teks} onChange={(e) => setTeks(e.target.value)} />
            </Field>
        </Dialog>
    );
}

/* --------------------------------------------------------------- open */

function EndButton({ t, lang, row, refresh }: { t: KStrings; lang: Lang; row: KonsolRow; refresh: () => void }) {
    const [ask, setAsk] = useState(false);
    const [busy, setBusy] = useState(false);
    return (
        <>
            <button type="button" className="btn btn--danger" onClick={() => setAsk(true)}>
                <PowerIcon aria-hidden="true" />
                {t.end}
            </button>
            {ask && (
                <Confirm
                    title={t.endTitle}
                    body={t.endBody}
                    no={t.cancel}
                    yes={t.end}
                    danger
                    busy={busy}
                    lang={lang}
                    onNo={() => setAsk(false)}
                    onYes={async () => {
                        setBusy(true);
                        const r = await aksiKonsol("konsol_putus", { id: row.id, alasan: "diakhiri" });
                        setBusy(false);
                        setAsk(false);
                        if (!r.ok) window.Toast?.show(pesanK(t, r.kode), "danger");
                        refresh();
                    }}
                />
            )}
        </>
    );
}

function Open({
    t,
    lang,
    row,
    pemilik,
    serverNama,
    refresh,
    keberatan,
}: {
    t: KStrings;
    lang: Lang;
    row: KonsolRow;
    /** I asked for this console (else I joined it). */
    pemilik: boolean;
    serverNama: string;
    refresh: () => void;
    keberatan: NonNullable<KonsolData["keberatan"]>;
}) {
    const now = useTick(1_000);
    const term = useRef<TermApi | null>(null);
    const layar = useRef<LayarApi | null>(null);
    const pane = useRef<HTMLDivElement | null>(null);
    const terakhir = useRef(Date.now());
    // Output that arrives before xterm.js has loaded waits here.
    const tunda = useRef<ArrayBuffer[]>([]);
    // RFB bytes that arrive after a ready frame but before noVNC has mounted
    // wait here. Every ready frame empties it first: what came before belongs
    // to an earlier x11vnc connection.
    const tundaLayar = useRef<ArrayBuffer[]>([]);
    const [sandi, setSandi] = useState<string | undefined>();
    const [protokol, setProtokol] = useState<"rfb" | "guac">("rfb");
    const [sesiLayar, setSesiLayar] = useState(0);
    const [kendaliLayar, setKendaliLayar] = useState(false);
    // A short note shown inside the pane, so it is seen in full screen too.
    const [kabar, setKabar] = useState<{ teks: string; sampai: number } | null>(null);
    const terminal = row.target === "terminal";
    const ketik = () => (terakhir.current = Date.now());
    const umumkan = (teks: string, tone: "ok" | "warn" = "ok") => {
        setKabar({ teks, sampai: Date.now() + 4_000 });
        if (!document.fullscreenElement) window.Toast?.show(teks, tone);
    };

    const { keadaan, sambung, kirim, ws, ruang, kontrol } = useSambung({
        id: row.id,
        onData: (d) => {
            if (!terminal) {
                if (layar.current) layar.current.terima(d);
                else tundaLayar.current.push(d);
            } else if (term.current) term.current.tulis(d);
            else tunda.current.push(d);
        },
        onSiap: (o) => {
            ketik();
            if (terminal) {
                term.current?.ukur();
                term.current?.fokus();
            } else {
                // A new x11vnc or guacd connection: its bytes wait for the new
                // viewer, never for the one being replaced.
                layar.current = null;
                tundaLayar.current = [];
                setProtokol(o.protokol === "guac" ? "guac" : "rfb");
                setSesiLayar((n) => n + 1);
                setSandi(typeof o.sandi === "string" ? o.sandi : undefined);
                setKendaliLayar(o.kendali === true);
            }
        },
        onTutup: (why) => {
            // The relay closed the room (idle, the cap, cut off). The owner closes
            // the row now rather than wait for the PC's report; the others only
            // read it again.
            if (pemilik) void aksiKonsol("konsol_putus", { id: row.id, alasan: why || "diam" }).then(refresh);
            else refresh();
        },
        onDitolak: () => umumkan(t.ctlDeclined, "warn"),
    });

    const pegang = !!ruang && ruang.pengendali === ruang.aku;
    const namaDari = (id: number | null) => ruang?.orang.find((o) => o.id === id)?.nama ?? "";
    const nimDari = (id: number | null) => ruang?.orang.find((o) => o.id === id)?.nim ?? "";

    // Control moved: say so, and the new controller's terminal sends its size.
    const pengendaliLama = useRef<number | null | undefined>(undefined);
    useEffect(() => {
        if (!ruang) return;
        const lama = pengendaliLama.current;
        pengendaliLama.current = ruang.pengendali;
        if (lama === undefined || lama === ruang.pengendali) return;
        if (pegang) {
            umumkan(t.ctlYours);
            if (terminal) {
                term.current?.ukur();
                term.current?.fokus();
            }
        } else if (ruang.pengendali !== null) umumkan(t.ctlMoved(namaDari(ruang.pengendali)));
    }, [ruang?.pengendali]);

    useEffect(() => {
        if (!kabar) return;
        const h = setTimeout(() => setKabar(null), Math.max(0, kabar.sampai - Date.now()));
        return () => clearTimeout(h);
    }, [kabar]);

    const sayaMinta = !!ruang && ruang.minta.includes(ruang.aku);
    const peminta = pegang && ruang ? (ruang.minta[0] ?? null) : null;

    function beri(id: number) {
        kontrol(`beri:${id}`);
        const ke = nimDari(id);
        if (ke) void aksiKonsol("konsol_kendali", { id: row.id, ke });
    }

    // Idle: a warning at 9 minutes without input, closed at 10. Only the one
    // in control is timed; the others are only watching.
    const diam = (now - terakhir.current) / 1000;
    const batas = DIAM_MENIT * 60;
    const peringatan = keadaan.k === "siap" && pegang && diam >= batas - 60;
    const tutupDiam = useRef(false);
    useEffect(() => {
        if (!pegang) terakhir.current = Date.now();
    }, [pegang]);
    useEffect(() => {
        if (keadaan.k === "siap" && pegang && diam >= batas && !tutupDiam.current) {
            tutupDiam.current = true;
            void aksiKonsol("konsol_putus", { id: row.id, alasan: "diam" }).then(refresh);
        }
    }, [diam, batas, keadaan.k, pegang, row.id, refresh]);

    // The pane's full screen button toggles (2026-10-06: inside full screen
    // it did nothing, so only the Esc key got out). While full screen and in
    // control, the keyboard is locked to the page where the browser allows
    // it, so Esc and Alt+Tab reach the PC; holding Esc still leaves.
    const fsEl = useFullscreenEl();
    const full = !!fsEl && fsEl === pane.current;
    const penuh = () => {
        if (document.fullscreenElement) void document.exitFullscreen?.();
        else void pane.current?.requestFullscreen?.();
    };
    useEffect(() => {
        const kb = (navigator as Navigator & { keyboard?: { lock?: () => Promise<void>; unlock?: () => void } })
            .keyboard;
        if (!full || !pegang || !kb?.lock) return;
        kb.lock().catch(() => {});
        return () => kb.unlock?.();
    }, [full, pegang]);

    // The status layer (connecting, dropped) starts under the pane's toolbar,
    // so the screen and control badges and the full screen button stay
    // readable and clickable while it shows (2026-10-09).
    useEffect(() => {
        const el = pane.current;
        const box = el?.querySelector<HTMLElement>(".vnc__frame, .term__xterm");
        if (!el || !box) return;
        const ukur = () =>
            el.style.setProperty(
                "--pk-bar",
                `${Math.max(0, box.getBoundingClientRect().top - el.getBoundingClientRect().top)}px`,
            );
        ukur();
        const ro = new ResizeObserver(ukur);
        ro.observe(el);
        return () => ro.disconnect();
    }, [terminal, full]);

    const overlay = (() => {
        if (keadaan.k === "siap") return null;
        if (keadaan.k === "tiket")
            return (
                <Status
                    icon={<CircleNotchIcon className="animate-spin motion-reduce:animate-none" />}
                    text={t.connTicket}
                />
            );
        if (keadaan.k === "pc") {
            const lambat = now - keadaan.sejak > 45_000;
            return (
                <Status
                    icon={<CircleNotchIcon className="animate-spin motion-reduce:animate-none" />}
                    text={lambat ? t.connSlow : t.connPc}
                    action={
                        lambat ? (
                            <button type="button" className="btn btn--small" onClick={() => void sambung(true)}>
                                {t.callPc}
                            </button>
                        ) : null
                    }
                />
            );
        }
        if (keadaan.k === "galat") {
            return (
                <Status
                    icon={<WarningIcon />}
                    text={t.galat[keadaan.kode] ?? (t.codes[keadaan.kode] || t.galatLain)}
                    action={
                        <button type="button" className="btn btn--small" onClick={() => void sambung(false)}>
                            {t.reconnect}
                        </button>
                    }
                />
            );
        }
        return (
            <Status
                icon={<WarningIcon />}
                text={keadaan.kode === 4000 ? t.replaced : t.lost}
                action={
                    <button
                        type="button"
                        className="btn btn--small"
                        onClick={() => void sambung(keadaan.kode === 4001)}
                    >
                        {keadaan.kode === 4001 ? t.callPc : t.reconnect}
                    </button>
                }
            />
        );
    })();

    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
            {keberatan.length > 0 && (
                <section className="kpc-notes">
                    <h3>{t.notes}</h3>
                    {keberatan.map((k) => (
                        <p key={`${k.olehNama}-${k.pada}`}>
                            <b>{k.olehNama}</b> {k.jenis === "oke" ? t.nOke : k.jenis === "tanya" ? t.nTanya : t.nTolak}
                            {k.teks ? `: ${k.teks}` : ""}
                        </p>
                    ))}
                </section>
            )}
            {ruang && (
                <RuangBar
                    t={t}
                    ruang={ruang}
                    pegang={pegang}
                    sayaMinta={sayaMinta}
                    onMinta={() => {
                        kontrol("minta");
                        umumkan(t.askedControl);
                    }}
                    onBatal={() => kontrol("batal")}
                />
            )}
            {peringatan && (
                <div className="gbanner gbanner--warn kpc-idle" role="alert">
                    <ClockCountdownIcon aria-hidden="true" />
                    <span>{t.idle(Math.max(0, Math.ceil(batas - diam)))}</span>
                    <button
                        type="button"
                        className="btn btn--small"
                        onClick={() => {
                            ketik();
                            kirim(JSON.stringify({ t: "hidup" }));
                            window.Toast?.show(t.kept, "ok");
                        }}
                    >
                        {t.stillHere}
                    </button>
                    <i style={{ width: `${(Math.max(0, batas - diam) / 60) * 100}%` }} />
                </div>
            )}
            <div className="pkpane" ref={pane}>
                {terminal ? (
                    <Terminal
                        t={t}
                        host={serverNama}
                        kirim={kirim}
                        onKetik={ketik}
                        apiRef={term}
                        bisaKetik={pegang}
                        onFull={penuh}
                        full={full}
                        onSiap={() => {
                            for (const d of tunda.current.splice(0)) term.current?.tulis(d);
                            term.current?.ukur();
                        }}
                    />
                ) : (
                    <Layar
                        t={t}
                        lang={lang}
                        target={row.target}
                        ws={keadaan.k === "siap" ? ws.current : null}
                        protokol={protokol}
                        sesi={sesiLayar}
                        sandi={sandi}
                        kendali={kendaliLayar && pegang}
                        kirim={kirim}
                        onGerak={ketik}
                        onFull={penuh}
                        full={full}
                        onKabar={(teks) => umumkan(teks)}
                        apiRef={layar}
                        tunda={tundaLayar}
                    />
                )}
                {overlay && <div className="pkpane__over">{overlay}</div>}
                {peminta !== null && (
                    <div className="pkctl" role="alertdialog" aria-label={t.ctlReq(namaDari(peminta))}>
                        <b>{t.ctlReq(namaDari(peminta))}</b>
                        <span className="small">{t.ctlReqBody}</span>
                        <span className="acts pkctl__act">
                            <button
                                type="button"
                                className="btn btn--small"
                                onClick={() => kontrol(`tolak:${peminta}`)}
                            >
                                {t.keep}
                            </button>
                            <button type="button" className="btn btn--small btn--primary" onClick={() => beri(peminta)}>
                                {t.give}
                            </button>
                        </span>
                    </div>
                )}
                {kabar && (
                    <div className="pkkabar" role="status">
                        {kabar.teks}
                    </div>
                )}
            </div>
        </div>
    );
}

/** Who is in the console, who controls it, and Ask for Control. */
function RuangBar({
    t,
    ruang,
    pegang,
    sayaMinta,
    onMinta,
    onBatal,
}: {
    t: KStrings;
    ruang: Ruang;
    pegang: boolean;
    sayaMinta: boolean;
    onMinta: () => void;
    onBatal: () => void;
}) {
    return (
        <div className="kpc-room">
            <b>{t.people}</b>
            <ul>
                {ruang.orang.map((o) => {
                    const kendali = o.id === ruang.pengendali;
                    return (
                        <li key={o.id}>
                            <Badge tone={kendali ? "ok" : "muted"}>
                                {kendali ? <HandIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />}
                                {o.nama}
                                {o.id === ruang.aku ? ` (${t.you})` : ""}
                                {o.pemilik ? ` · ${t.owner}` : ""}
                                {kendali ? ` · ${t.controls}` : <span className="sr">{t.watching}</span>}
                            </Badge>
                        </li>
                    );
                })}
                {!ruang.pc && (
                    <li>
                        <Badge tone="warn">{t.waitingPc}</Badge>
                    </li>
                )}
            </ul>
            {!pegang && (
                <button type="button" className="btn btn--small" onClick={sayaMinta ? onBatal : onMinta}>
                    {sayaMinta ? t.cancelAsk : t.askControl}
                </button>
            )}
        </div>
    );
}

function Status({ icon, text, action }: { icon: ReactNode; text: string; action?: ReactNode }) {
    return (
        <div className="pkstatus" role="status">
            {icon}
            <span>{text}</span>
            {action}
        </div>
    );
}

/* --------------------------------------------------------------- done */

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
