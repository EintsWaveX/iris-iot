/** Akun's SeeLabs robot card: connect my own SeeLabs account once, so Kirim Nilai also saves to SeeLabs. The password is sealed in this
 *  browser to the robot PC's key (seelabs/seal.ts) and only that seal leaves the page. The Laboran's default password is the starting
 *  choice; an Asisten who changed theirs types it instead. */
import { useCallback, useEffect, useState } from "react";
import {
    CellSignalSlashIcon,
    CheckCircleIcon,
    KeyIcon,
    LockKeyIcon,
    ProhibitIcon,
    ShieldCheckIcon,
} from "@phosphor-icons/react";
import { getJson, jamMenit, postJson, tanggalPanjang } from "../../../lib/app";
import { usePoll } from "../../../lib/hooks";
import type { Lang } from "../../../lib/language";
import { sandiBawaanSeelabs, segelSandi, sidikKunci } from "../../../lib/seelabs/seal";
import { A } from "../../account/akunStrings";
import Badge from "../../ui/Badge";
import Confirm from "../../ui/Confirm";
import Dialog from "../../ui/Dialog";
import Field from "../../ui/Field";
import PasswordField from "../../ui/PasswordField";
import { RB } from "./robotStrings";
import Sidik from "./Sidik";
import Switch from "../../ui/Switch";

interface TugasRingkas {
    id: number;
    jenis: string;
    status: string;
    galat: string | null;
    jalanPada: string;
    selesai: string | null;
}

interface Saya {
    ok: boolean;
    nyala: boolean;
    kunci: { sidik: string; serverId: number } | null;
    pengguna: string;
    akses: {
        status: "menunggu_uji" | "aktif" | "ditolak" | "kunci_lain";
        bawaan: boolean;
        galat: string | null;
        kunciSama: boolean;
        diujiPada: string | null;
        berhasilPada: string | null;
    } | null;
    tugas: TugasRingkas[];
}

/** "Selasa, 13 Oktober 2026 · 14:05" for a moment, in Jakarta's calendar. */
export function kapanRobot(iso: string, lang: Lang): string {
    const hari = new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
    return `${tanggalPanjang(hari, lang)} · ${jamMenit(iso, lang)}`;
}

/** What the robot may do with my account, and what it never does. */
function Boleh({ rows }: { rows: [boolean, string][] }) {
    return (
        <ul className="akun-boleh">
            {rows.map(([ya, x]) => (
                <li key={x} data-ya={ya || undefined}>
                    {ya ? <CheckCircleIcon aria-hidden="true" /> : <ProhibitIcon aria-hidden="true" />}
                    <span>{x}</span>
                </li>
            ))}
        </ul>
    );
}

const Gagal = ({ teks, lang, onLagi }: { teks: string; lang: Lang; onLagi: () => void }) => (
    <p className="ed__row" role="alert">
        {teks}
        <button type="button" className="btn btn--small" onClick={onLagi}>
            {A[lang].coba}
        </button>
    </p>
);

function ConnectDialog({
    lang,
    nim,
    pengguna,
    pc,
    again,
    onClose,
}: {
    lang: Lang;
    nim: string;
    pengguna: string;
    pc: number;
    again: boolean;
    onClose: () => void;
}) {
    const t = RB[lang];
    const [bawaan, setBawaan] = useState(true);
    const [pw, setPw] = useState("");
    const [agree, setAgree] = useState(false);
    const [kunci, setKunci] = useState<{
        spki: string;
        sidik: string;
        lokal: string;
        sufiks: string;
    } | null>(null);
    const [tahap, setTahap] = useState<"form" | "kunci" | "tunggu" | "selesai" | "gagal">("form");
    const [tugasId, setTugasId] = useState<number | null>(null);
    const [galat, setGalat] = useState<string | null>(null);

    // The approved key, and its fingerprint worked out here from the key itself.
    const [kunciGagal, setKunciGagal] = useState(false);
    const muatKunci = useCallback(() => {
        setKunciGagal(false);
        getJson<{ ok: boolean; spki?: string; sidik?: string; sufiks?: string }>("/api/session/robot?kunci=1")
            .then(async (d) => {
                if (!d.ok || !d.spki || !d.sidik) throw new Error("kunci");
                setKunci({
                    spki: d.spki,
                    sidik: d.sidik,
                    lokal: await sidikKunci(d.spki),
                    sufiks: d.sufiks ?? "",
                });
            })
            .catch(() => setKunciGagal(true));
    }, []);
    useEffect(muatKunci, [muatKunci]);

    // Waiting on the PC's sign-in test: the job's own row says how it went.
    const poll = usePoll(() => getJson<Saya>("/api/session/robot"), 60_000, tahap === "tunggu", ["seelabs"]);
    useEffect(() => {
        const j = poll.data?.tugas.find((x) => x.id === tugasId);
        if (!j) return;
        if (j.status === "selesai") setTahap("selesai");
        else if (j.status === "gagal" || (j.status === "antre" && j.galat)) {
            setGalat(j.galat);
            if (j.status === "gagal" || j.galat !== "tak_terjangkau") setTahap("gagal");
        }
    }, [poll.data, tugasId]);

    const sufiks = kunci?.sufiks ?? "";
    const sandi = bawaan ? sandiBawaanSeelabs(nim, sufiks) : pw;
    const sibuk = tahap === "kunci" || tahap === "tunggu";
    const kunciBeda = !!kunci && kunci.lokal !== kunci.sidik;

    async function hubungkan() {
        if (!kunci) return;
        setTahap("kunci");
        setGalat(null);
        try {
            const { segel, sidik } = await segelSandi(kunci.spki, kunci.sidik, nim, sandi);
            const r = await postJson<{ ok: boolean; kode?: string; tugas?: number }>("/api/session/robot", {
                aksi: "hubung",
                segel,
                sidik,
                bawaan,
            });
            if (!r.ok || !r.tugas) throw new Error(r.kode ?? "gagal");
            setPw("");
            setTugasId(r.tugas);
            setTahap("tunggu");
        } catch (e) {
            setTahap("form");
            // The key this dialog holds is the old one: without a fresh one every retry fails too.
            if ((e as Error).message === "kunci_berubah") muatKunci();
            window.Toast?.show((e as Error).message === "kunci_berubah" ? t.keyMismatch : t.failed, "danger");
        }
    }

    const selesai = tahap === "selesai";
    const usai = selesai || tahap === "gagal";
    return (
        <Dialog
            open
            size={usai ? "default" : "wide"}
            onClose={onClose}
            // While the seal is made and sent; after that the PC Server goes on by itself and the card says how it went.
            tahan={() => tahap === "kunci"}
            title={selesai ? t.doneTitle : again ? t.dlgTitleAgain : t.dlgTitle}
            lang={lang}
            actions={
                usai ? (
                    <button type="button" className="btn btn--primary" onClick={onClose}>
                        {selesai ? t.done : t.close}
                    </button>
                ) : (
                    <>
                        <button type="button" className="btn dlg__left" onClick={onClose} disabled={tahap === "kunci"}>
                            {tahap === "tunggu" ? t.close : t.cancel}
                        </button>
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={sibuk || !agree || !sandi || !kunci || kunciBeda}
                            aria-busy={sibuk || undefined}
                            onClick={() => void hubungkan()}
                        >
                            {t.lockConnect}
                        </button>
                    </>
                )
            }
        >
            {selesai ? (
                <p>{t.doneBody}</p>
            ) : tahap === "gagal" ? (
                <p className="gbanner gbanner--warn" role="alert">
                    <LockKeyIcon aria-hidden="true" />
                    <span>{t.err[galat ?? "bentuk_berubah"] ?? t.failed}</span>
                </p>
            ) : (
                <div className="akun-hubung">
                    <Field label={t.dlgAccount} hint={t.dlgAccountHint}>
                        <input className="mono" value={pengguna} readOnly />
                    </Field>
                    <Switch checked={bawaan} disabled={sibuk} onChange={setBawaan} end>
                        <span>
                            <b>{t.useDefault(sufiks)}</b>
                            <span className="small">{t.useDefaultHint}</span>
                        </span>
                    </Switch>
                    {!bawaan && !sibuk && (
                        <PasswordField
                            label={t.dlgPw}
                            value={pw}
                            onChange={setPw}
                            autoComplete="current-password"
                            hint={t.dlgPwHint}
                            lang={lang}
                        />
                    )}
                    {kunciGagal ? (
                        <Gagal teks={A[lang].kunciGagal} lang={lang} onLagi={muatKunci} />
                    ) : kunciBeda ? (
                        <p className="gbanner gbanner--warn" role="alert">
                            <KeyIcon aria-hidden="true" />
                            <span>{t.keyMismatch}</span>
                        </p>
                    ) : (
                        <div className="gbanner">
                            <ShieldCheckIcon aria-hidden="true" />
                            <span>
                                {t.seal}
                                {kunci && (
                                    <span className="small block mt-1.5">
                                        {t.sealFp(`#${pc}`)} <Sidik nilai={kunci.lokal} />
                                    </span>
                                )}
                            </span>
                        </div>
                    )}
                    <details className="teks11">
                        <summary>{t.rightsHead}</summary>
                        <Boleh rows={t.rights} />
                    </details>
                    <label className="akun-setuju">
                        <input
                            type="checkbox"
                            checked={agree}
                            disabled={sibuk}
                            onChange={(e) => setAgree(e.target.checked)}
                        />
                        <span>{t.agree}</span>
                    </label>
                    {sibuk && (
                        <p className="small" role="status">
                            {tahap === "kunci"
                                ? t.locking
                                : galat === "tak_terjangkau"
                                  ? t.err.tak_terjangkau
                                  : t.waiting}
                        </p>
                    )}
                </div>
            )}
        </Dialog>
    );
}

/** How the connection stands, in the order it is judged. */
function keadaan(d: Saya): "none" | "key" | "denied" | "reach" | "wait" | "ok" {
    const a = d.akses;
    if (!a) return "none";
    if (a.status === "kunci_lain" || (!!d.kunci && !a.kunciSama)) return "key";
    if (a.status === "ditolak") return "denied";
    if (a.status === "menunggu_uji")
        return d.tugas.find((x) => x.jenis === "uji")?.galat === "tak_terjangkau" ? "reach" : "wait";
    return "ok";
}

export default function SeelabsRobotCard({ lang, nim }: { lang: Lang; nim: string }) {
    const t = RB[lang];
    const { data, errors, refresh } = usePoll(
        () => getJson<Saya>("/api/session/robot").then((d) => (d.ok ? d : Promise.reject(new Error("robot")))),
        60_000,
        true,
        ["seelabs", "tim"],
    );
    const [dlg, setDlg] = useState<null | "baru" | "ulang">(null);
    const [putus, setPutus] = useState(false);
    const [busy, setBusy] = useState(false);

    /** One write; the card is read again either way. */
    async function kirim(aksi: "uji" | "putus", berhasil: string) {
        setBusy(true);
        const r = await postJson<{ ok: boolean }>("/api/session/robot", { aksi }).catch(() => ({
            ok: false,
        }));
        setBusy(false);
        window.Toast?.show(r.ok ? berhasil : t.failed, r.ok ? "ok" : "danger");
        refresh();
        return r.ok;
    }

    if (!data)
        return (
            <section className="card akun-robot" aria-label={t.cardTitle}>
                <h2 className="h3">{t.cardTitle}</h2>
                {errors > 0 ? (
                    <Gagal teks={A[lang].robotGagal} lang={lang} onLagi={refresh} />
                ) : (
                    <div className="h-24 rounded-ctl bg-surface-1 motion-safe:animate-pulse" aria-busy="true" />
                )}
            </section>
        );

    const a = data.akses;
    const v = keadaan(data);
    const [judul, isi, tone, badge] = {
        none: [t.noneTitle, t.noneDesc, "muted", t.st.none],
        wait: [t.waitTitle, t.waitDesc, "accent", t.st.menunggu_uji],
        reach: [t.reachTitle, t.reachDesc, "warn", t.st.menunggu_uji],
        denied: [t.deniedTitle, t.deniedDesc, "danger", t.st.ditolak],
        key: [t.keyTitle, t.keyDesc, "warn", t.st.kunci_lain],
        ok: [t.okTitle, t.okDesc, "ok", t.st.aktif],
    }[v] as [string, string, "muted" | "accent" | "warn" | "danger" | "ok", string];
    // A test queued or running: the button says so until the PC Server answers.
    const ujiJalan = data.tugas.some((x) => x.jenis === "uji" && (x.status === "antre" || x.status === "diambil"));

    return (
        <section className="card akun-robot" aria-label={t.cardTitle}>
            <div className="card__head">
                <div>
                    <h2>{judul}</h2>
                    <p className="small">{isi}</p>
                </div>
                <Badge tone={tone}>{badge}</Badge>
            </div>
            {!data.nyala && (
                <p className="gbanner gbanner--warn">
                    <ProhibitIcon aria-hidden="true" />
                    <span>{t.robotOff}</span>
                </p>
            )}
            {v === "none" && (
                <>
                    <Boleh rows={t.rights.slice(0, 4)} />
                    {data.kunci ? (
                        <p className="small">{t.optional}</p>
                    ) : (
                        <p className="gbanner gbanner--warn">
                            <KeyIcon aria-hidden="true" />
                            <span>{t.noKey}</span>
                        </p>
                    )}
                </>
            )}
            {(v === "denied" || v === "key") && (
                <p className="gbanner gbanner--warn">
                    <CellSignalSlashIcon aria-hidden="true" />
                    <span>{t.untilBack}</span>
                </p>
            )}
            {v === "ok" && (
                <dl className="figs akun-fakta">
                    {[
                        [t.fAccount, data.pengguna],
                        [t.fPassword, a!.bawaan ? t.fPwDefault : t.fPwOwn],
                        [t.fTested, a!.diujiPada ? kapanRobot(a!.diujiPada, lang) : t.never],
                        [t.fLast, a!.berhasilPada ? kapanRobot(a!.berhasilPada, lang) : t.never],
                    ].map(([k, x]) => (
                        <div key={k}>
                            <dt>{k}</dt>
                            <dd>{x}</dd>
                        </div>
                    ))}
                </dl>
            )}
            <div className="acts">
                {v === "none" && (
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!data.kunci || !data.nyala}
                        onClick={() => setDlg("baru")}
                    >
                        {t.connect}
                    </button>
                )}
                {(v === "denied" || v === "key") && (
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!data.kunci}
                        onClick={() => setDlg("ulang")}
                    >
                        {t.enterAgain}
                    </button>
                )}
                {v === "ok" && (
                    <>
                        <button
                            type="button"
                            className="btn"
                            disabled={ujiJalan || busy}
                            aria-busy={ujiJalan || undefined}
                            onClick={() => void kirim("uji", t.queued)}
                        >
                            {ujiJalan ? t.testing : t.testAgain}
                        </button>
                        <button type="button" className="btn" disabled={!data.kunci} onClick={() => setDlg("ulang")}>
                            {t.changePw}
                        </button>
                    </>
                )}
                {v !== "none" && (
                    <button type="button" className="btn btn--danger" onClick={() => setPutus(true)}>
                        {v === "wait" || v === "reach" ? t.cancelTest : t.disconnect}
                    </button>
                )}
            </div>
            {dlg && (
                <ConnectDialog
                    lang={lang}
                    nim={nim}
                    pengguna={data.pengguna}
                    pc={data.kunci?.serverId ?? 0}
                    again={dlg === "ulang"}
                    onClose={() => {
                        setDlg(null);
                        refresh();
                    }}
                />
            )}
            {putus && (
                <Confirm
                    title={t.cutTitle}
                    body={t.cutBody}
                    no={t.cancel}
                    yes={t.disconnect}
                    danger
                    busy={busy}
                    lang={lang}
                    onNo={() => setPutus(false)}
                    onYes={() => void kirim("putus", t.cutDone).then((ok) => ok && setPutus(false))}
                />
            )}
        </section>
    );
}
