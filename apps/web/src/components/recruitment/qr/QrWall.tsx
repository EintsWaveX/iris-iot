/**
 * /recruitment/qr, the attendance screen for a projector: no menu, a QR the back row can scan, the code for a phone
 * whose camera will not, the count, and (for those who keep the attendance) who has come. The token is the server's and
 * lives twenty seconds. A QR that no longer counts is never left on the wall: its age is read against the server's
 * clock every second, so a lost request, a hanging one and a laptop that slept all end the same way.
 * An event keeps the wall until somebody picks another, also when the list changes or the event is over.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { qrSvg } from "../../../lib/qr";
import { GearSixIcon, XIcon } from "@phosphor-icons/react";
import { href, useTick } from "../../../lib/app";
import { selisihJam } from "../../../lib/clock";
import type { Lang } from "../../../lib/language";
import {
    isFail,
    recGet,
    ubahQr,
    useRecAttendance,
    useRecEdition,
    useRecQrEvents,
    useRecQrRecent,
} from "../../../lib/recruitment/client";
import { eventLive, tanggalWib } from "../../../lib/recruitment/gates";
import { useLatihanMode, useRecOrang } from "../../../lib/recruitment/practice-client";
import { GRACE_MS, PERIOD_MS } from "../../../lib/recruitment/qr";
import type { QrTokenResponse } from "../../../lib/recruitment/types";
import ErrorView from "../../ui/ErrorView";
import LoadView from "../../ui/LoadView";
import StateView from "../../ui/StateView";
import { judulAcara, tempatAcara } from "../judul";
import { REC } from "../recruitmentStrings";
import { LAT } from "../latihanStrings";
import { S2 } from "../s2Strings";
import { kapanAcara } from "../waktu";
import QrAtur from "./QrAtur";

/** How many names the wall has room for at 1920x1080: three rows of seven. */
const NAMA_MAKS = 21;

export default function QrWall({ lang }: { lang: Lang }) {
    const t = S2[lang].qr;
    const me = useRecOrang();
    const latihan = useLatihanMode();
    const edisi = useRecEdition(me?.role === "asisten");
    const penjaga = edisi.data?.rights?.attendance === true;
    // The attendance keepers, or the outside PJ of a shift (the server then lists only their own shifts).
    const izin = penjaga || edisi.data?.qrShift === true;
    const events = useRecQrEvents(izin);
    const [pilih, setPilih] = useState<number | null>(null);
    const [tok, setTok] = useState<(QrTokenResponse & { untuk: number }) | null>(null);
    const [gagal, setGagal] = useState(false);
    const [atur, setAtur] = useState(false);
    const [sibuk, setSibuk] = useState(false);
    const kini = useTick(1000) + selisihJam();

    const daftar = events.data?.events;
    useEffect(() => {
        if (pilih === null && daftar?.length) setPilih(daftar[0].id);
    }, [pilih, daftar]);
    const acara = daftar?.find((e) => e.id === pilih) ?? null;
    const id = acara?.id ?? null;
    const luar = acara?.qr.mode === "luar";
    const buka = !!acara?.live && acara.open;
    const adaSheet = luar && acara.qr.sheet !== "";
    const scan = useRecQrRecent(id, acara?.qr.sheet ?? "", izin && adaSheet);
    const hadir = useRecAttendance(id, penjaga && buka && !luar);

    // An event opens and ends on the clock, not on somebody's change: ask again as each server minute turns (two seconds after, so a small error of the clock does not ask too early).
    const menit = Math.floor((kini - 2000) / 60_000);
    // The edition too: it is what tells a sign-in that ended (three hours, no renewal) from a lost connection.
    const segarkan = events.refresh;
    useEffect(() => {
        if (!izin) return;
        segarkan();
        edisi.refresh();
    }, [menit, izin]);

    const pakaiToken = izin && id !== null && buka && !luar;
    useEffect(() => {
        if (!pakaiToken || id === null) return;
        let hidup = true;
        let timer = 0;
        setGagal(false);
        const ambil = async () => {
            const r = await recGet<QrTokenResponse>("qr-token", { event: String(id) });
            if (!hidup) return;
            setGagal(isFail(r));
            if (isFail(r)) {
                if (r.kode !== "offline") segarkan(); // closed or changed: the list says how
                timer = window.setTimeout(ambil, 2500);
                return;
            }
            setTok({ ...r, untuk: id });
            timer = window.setTimeout(
                ambil,
                Math.min(PERIOD_MS + 500, Math.max(250, Date.parse(r.until) - Date.parse(r.now) + 150)),
            );
        };
        void ambil();
        return () => {
            hidup = false;
            window.clearTimeout(timer);
        };
    }, [pakaiToken, id]);

    const token = pakaiToken && tok?.untuk === id && kini < Date.parse(tok.until) + GRACE_MS ? tok : null;
    const isi = luar ? acara.qr.link : token ? `${location.origin}/recruitment/hadir?t=${token.token}` : "";
    const svg = useMemo(() => (isi ? qrSvg(isi) : ""), [isi]);
    const datang = useMemo(
        () => (hadir.data?.rows ?? []).filter((r) => r.present).sort((a, b) => (b.at ?? "").localeCompare(a.at ?? "")),
        [hadir.data],
    );

    /** Opens the attendance before its hour, or hands it back to the schedule. */
    async function ubahBuka(v: boolean) {
        setSibuk(true);
        const r = await ubahQr(id!, ({ buka: _, ...q }) => (v ? { ...q, buka: true } : q));
        setSibuk(false);
        if (isFail(r)) return window.Toast?.show(t.openFail, "danger");
        segarkan();
    }

    const jam = tanggalWib(new Date(kini)).jam;
    // Once the real window is open the server counts a scan as real, also with the test mode left on.
    const sungguh =
        !!acara && eventLive(acara, new Date(kini)) && (acara.opensAt === null || acara.manual || jam >= acara.opensAt);
    const uji = acara?.test ? (luar ? t.luar.testBannerLuar : sungguh ? t.luar.testReal : t.luar.testBanner) : null;
    const kepala = (
        <header className="rkq__kepala">
            <img src="/brand/iris-logo-mark.png" alt={t.logoAlt} width="198" height="90" />
            <span className="mr-auto font-semibold text-muted">{REC[lang].eyebrow}</span>
            {daftar && daftar.length > 0 && (daftar.length > 1 || !acara) && (
                <span className="fld">
                    <select
                        aria-label={t.pick}
                        value={acara ? acara.id : ""}
                        onChange={(e) => (setAtur(false), setPilih(Number(e.target.value)))}
                    >
                        {!acara && <option value="">{t.pick}</option>}
                        {daftar.map((e) => (
                            <option key={e.id} value={e.id}>
                                {e.live ? judulAcara(e, lang) : `${judulAcara(e, lang)} · ${t.soon}`}
                            </option>
                        ))}
                    </select>
                </span>
            )}
            {me !== undefined && ( // not in the server's HTML, whose second would be another
                <b className="rkq__jam" role="timer">
                    {`${jam}:${String(new Date(kini).getSeconds()).padStart(2, "0")}`} <small>WIB</small>
                </b>
            )}
            {penjaga && acara && (
                <button
                    type="button"
                    className="icon-btn"
                    aria-label={t.luar.settings}
                    title={t.luar.settings}
                    onClick={() => setAtur(true)}
                >
                    <GearSixIcon aria-hidden="true" />
                </button>
            )}
            <a className="icon-btn" href={href(lang, "/recruitment/panel")} aria-label={t.close} title={t.close}>
                <XIcon aria-hidden="true" />
            </a>
        </header>
    );
    const layar = (isi: ReactNode) => (
        <div className="v2">
            <div className="rkq">
                {kepala}
                {isi}
            </div>
        </div>
    );
    const coba = (f: () => void) => (
        <button type="button" className="btn btn--primary" onClick={f}>
            {t.retry}
        </button>
    );

    const keluar = !!edisi.data && edisi.data.viewer !== "asisten" && edisi.data.viewer !== "panitia";
    if (me === null || (me && (me.role !== "asisten" || keluar)))
        return layar(
            <ErrorView
                code={me ? 403 : 401}
                lang={lang}
                role={me?.role ?? null}
                todo={t.signIn}
                actions={
                    <a className="btn btn--primary" href={href(lang, "/login?next=/recruitment/qr")}>
                        {t.signInBtn}
                    </a>
                }
            />,
        );
    if (me === undefined || (!edisi.data && !edisi.errors && edisi.updatedAt === null))
        return layar(<StateView kind="loading" title={t.loading} />);
    if (!edisi.data && edisi.errors)
        return layar(<StateView kind="error" title={t.listFail} action={coba(edisi.refresh)} />);
    if (!izin) return layar(<StateView kind="forbidden" title={t.noRight} />);
    if (!daftar) return layar(<LoadView lang={lang} poll={events} loading={t.loading} failed={t.listFail} />);
    if (!acara)
        return layar(
            pilih === null ? (
                <StateView kind="empty" title={t.none} body={t.noneHint} />
            ) : (
                <StateView kind="empty" title={t.ended} body={daftar.length ? t.endedNext : t.noneHint} />
            ),
        );

    const tunggu = !buka && acara.opensAt !== null;
    const petunjuk = buka
        ? null
        : tunggu
          ? acara.live
              ? t.waitHint(acara.opensAt)
              : t.soonHintAkhir(acara.opensAt)
          : luar
            ? t.soonHintLuar
            : t.soonHint;
    const tampilQr = luar ? !tunggu : !!token;
    return layar(
        <>
            {latihan && (
                <p className="rkq__uji" role="status">
                    <b>{LAT[lang].title}</b> {t.practice}
                </p>
            )}
            {uji && (
                <p className="rkq__uji" role="status">
                    <b>{t.luar.testPill}</b> {uji}
                </p>
            )}
            <div className="grid gap-8 items-stretch desktop:grid-cols-[auto_minmax(0,1fr)] desktop:gap-10">
                <div className="grid gap-3 content-start mx-auto">
                    {tampilQr ? (
                        <div
                            className="rkq__qr"
                            role="img"
                            aria-label={`${t.attendance} ${judulAcara(acara, lang)}`}
                            dangerouslySetInnerHTML={{ __html: svg }}
                        />
                    ) : (
                        <div className="rkq__qr grid place-items-center text-center bg-surface-1 text-muted text-[1.6rem] font-semibold">
                            <span role="status">
                                {tunggu
                                    ? t.waitBox(acara.opensAt!)
                                    : !buka
                                      ? t.soon
                                      : gagal || tok?.untuk === id
                                        ? t.tokenFail
                                        : t.loading}
                            </span>
                        </div>
                    )}
                    {token && (
                        <span className="progress rkq__sisa h-1.5" aria-hidden="true">
                            <i
                                key={token.token}
                                style={{
                                    animationDuration: `${Math.max(0, Date.parse(token.until) - Date.parse(token.now))}ms`,
                                }}
                            />
                        </span>
                    )}
                </div>
                <div className="rkq__info">
                    <span className="eyebrow">
                        {acara.stage ? `${t.attendance} · ${REC[lang].stage[acara.stage]}` : t.attendance}
                    </span>
                    <h1>{judulAcara(acara, lang)}</h1>
                    <p className="text-muted text-[clamp(1rem,1.3vw,1.5rem)]">
                        {kapanAcara(acara, lang)}
                        {acara.place ? ` · ${tempatAcara(acara.place, lang)}` : ""}
                    </p>
                    {buka && !luar && (
                        <p className="rkq__n">
                            <b>{acara.here}</b> {t.outOf(acara.expected)}
                        </p>
                    )}
                    {petunjuk && <p className="rkq__cara">{petunjuk}</p>}
                    {luar && !tunggu && <p className="rkq__cara">{t.luar.scanForm}</p>}
                    {token && (
                        <div className="rkq__cara">
                            <p>
                                {t.scanHow} <b>{`${location.host}/recruitment/hadir`}</b> {t.andType}
                            </p>
                            <b className="rkq__kode">{`${token.code.slice(0, 3)} ${token.code.slice(3)}`}</b>
                            <p className="small">{t.codeChanges}</p>
                        </div>
                    )}
                    {penjaga && acara.live && acara.opensAt !== null && (!acara.open || acara.manual) && (
                        <div className="acts">
                            {acara.open && <span className="small">{t.manualOn}</span>}
                            <button
                                type="button"
                                className={`btn ${acara.open ? "" : "btn--primary"}`}
                                disabled={sibuk}
                                onClick={() => void ubahBuka(!acara.open)}
                            >
                                {acara.open ? t.backToSchedule : t.openNow}
                            </button>
                        </div>
                    )}
                </div>
            </div>
            {luar && !tunggu ? (
                <Nama
                    judul={t.luar.recent}
                    kosong={
                        !adaSheet
                            ? t.luar.recentNoSheet
                            : scan.data
                              ? t.luar.recentNone
                              : scan.errors || scan.updatedAt !== null
                                ? t.luar.recentFail
                                : t.loading
                    }
                    nama={(scan.data?.scans ?? []).map((x, i) => ({
                        id: `${i} ${x.nama} ${x.jam}`,
                        nama: x.nama,
                        jam: x.jam,
                    }))}
                    lagi={t.more}
                />
            ) : (
                penjaga &&
                buka && (
                    <Nama
                        judul={t.lobby}
                        kosong={
                            hadir.data
                                ? t.lobbyEmpty
                                : hadir.errors || hadir.updatedAt !== null
                                  ? t.listFail
                                  : t.loading
                        }
                        nama={datang.map((r) => ({ id: r.id, nama: r.nama }))}
                        lagi={t.more}
                    />
                )
            )}
            {atur && <QrAtur lang={lang} acara={acara} onClose={() => setAtur(false)} onSaved={segarkan} />}
        </>,
    );
}

/** Who has come, the newest first; what does not fit is counted. */
function Nama({
    judul,
    kosong,
    nama,
    lagi,
}: {
    judul: string;
    kosong: string;
    nama: { id: number | string; nama: string; jam?: string }[];
    lagi(n: number): string;
}) {
    const muat = nama.length > NAMA_MAKS ? NAMA_MAKS - 1 : nama.length;
    return (
        <section className="rkq__nama" aria-label={judul}>
            <h2>{judul}</h2>
            {nama.length === 0 ? (
                <p>{kosong}</p>
            ) : (
                <ul>
                    {nama.slice(0, muat).map((x) => (
                        <li key={x.id}>
                            <span>{x.nama}</span>
                            {x.jam && <small> {x.jam}</small>}
                        </li>
                    ))}
                    {nama.length > muat && <li className="rkq__lagi">{lagi(nama.length - muat)}</li>}
                </ul>
            )}
        </section>
    );
}
