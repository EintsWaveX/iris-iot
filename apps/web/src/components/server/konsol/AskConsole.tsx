/** Asking for the PC console: the form with its reason, joining somebody else's, waiting for the answer, and taking the request back. */
import { useState, type FormEvent, type ReactNode } from "react";
import {
    CircleNotchIcon,
    ClockCountdownIcon,
    LockKeyIcon,
    PaperPlaneTiltIcon,
    SignInIcon,
    TerminalWindowIcon,
    UserCheckIcon,
    UsersIcon,
} from "@phosphor-icons/react";
import Field from "../../ui/Field";
import PasswordField from "../../ui/PasswordField";
import type { Lang } from "../../../lib/language";
import { KONSOL_BUKA } from "../../../lib/pc/pc-console";
import { aksiKonsol, type KonsolData, type KonsolRow, type PesertaRow } from "./data";
import { pesanK, type KStrings } from "./strings";
import { TARGET_IKON, ALASAN_MIN, waktu, sesiTeks, Facts } from "./parts";

/** Takes back my request to open or to join. */
export function Batal({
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
export function Join({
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

export function Ask({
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

export function Req({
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
