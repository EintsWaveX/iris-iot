/** Mode TOT, Sesi: the switch, and beside it the session: its start form, or the one that runs with a line per group. */
import { useState } from "react";
import { ClockIcon, LockSimpleIcon, PlayIcon, StopIcon } from "@phosphor-icons/react";
import { href, HttpError, jamMenit, menitBerjalan, MODUL_NAMA, postJson, useTick } from "../../lib/app";
import { SESI_CAP_MENIT, SESI_MIN_MENIT } from "../../lib/jadwal";
import type { Lang } from "../../lib/kelas";
import { menitLabel, modulLabel } from "../../lib/labels";
import { durasiPalingPendek } from "../../lib/sesi-mulai";
import { ModulPick } from "../console/home/Luncur";
import { useMulai } from "../console/home/useMulai";
import { pesan, S } from "../console/strings";
import { tglWib } from "../team/data";
import Badge from "../v2/Badge";
import Confirm from "../v2/Confirm";
import Dialog from "../v2/Dialog";
import StateView from "../v2/StateView";
import Stepper from "../v2/Stepper";
import type { Berjalan, CTot } from "./data";
import Switch from "../v2/Switch";

const SEMUA_MODUL = [1, 2, 3, 4];
const CEPAT = [60, 90, 120, 150];
const DURASI = 120;
const TAMBAH = 15;

function Saklar({ c, lang }: { c: CTot; lang: Lang }) {
    const { d, k } = c;
    const [mau, setMau] = useState<boolean | null>(null);
    const [busy, setBusy] = useState(false);
    async function ubah() {
        setBusy(true);
        const ok = await c.kirim({ aktif: mau }, mau ? k.turnedOn : k.turnedOff);
        setBusy(false);
        if (ok) setMau(null);
    }
    return (
        <section className="card" aria-labelledby="tot-sw">
            <div className="card__head">
                <h2 id="tot-sw">{k.swTitle}</h2>
            </div>
            <Switch
                aria-label={k.sw}
                checked={d.aktif}
                disabled={!c.boleh || d.adaSesi}
                onChange={setMau}
                end
                className="tot17-sw"
            >
                <span>
                    <b>{d.aktif ? k.on : k.off}</b>
                    <span className="small">
                        {!d.aktif
                            ? k.offFine
                            : d.sejak && k.since(`${tglWib(d.sejak, lang)} ${jamMenit(d.sejak, lang)}`, d.olehKode)}
                    </span>
                </span>
            </Switch>
            {c.boleh && d.adaSesi && (
                <p className="small tot17-why">
                    <LockSimpleIcon aria-hidden="true" />
                    {k.running}
                </p>
            )}
            <p>{k.intro}</p>
            <p className="small">{k.keep}</p>
            {mau !== null && (
                <Confirm
                    title={mau ? k.onTitle : k.offTitle}
                    body={mau ? k.onBody : k.offBody}
                    no={k.cancel}
                    yes={mau ? k.onOk : k.offOk}
                    danger={!mau}
                    busy={busy}
                    lang={lang}
                    onNo={() => setMau(null)}
                    onYes={() => void ubah()}
                />
            )}
        </section>
    );
}

function Mulai({ c, lang }: { c: CTot; lang: Lang }) {
    const { k } = c;
    const [modul, setModul] = useState(1);
    const [durasi, setDurasi] = useState(DURASI);
    const m = useMulai({
        t: S[lang],
        lang,
        berjalan: [],
        onStarted: () => location.assign(href(lang, "/session")),
        onRefused: c.muat,
    });
    return (
        <>
            <p className="small">{k.startHint(c.d.atur.divisi.length)}</p>
            <ModulPick lang={lang} terbuka={SEMUA_MODUL} modul={modul} onModul={setModul} />
            <div className="fld" role="group" aria-label={k.length}>
                <span>{k.length}</span>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                    <Stepper
                        value={durasi}
                        min={SESI_MIN_MENIT}
                        max={SESI_CAP_MENIT}
                        step={15}
                        fmt={(n) => menitLabel(n, lang)}
                        onChange={setDurasi}
                        lang={lang}
                    />
                    <div className="seg" role="group" aria-label={k.quick}>
                        {CEPAT.map((n) => (
                            <button
                                key={n}
                                type="button"
                                aria-pressed={durasi === n}
                                aria-label={menitLabel(n, lang)}
                                onClick={() => setDurasi(n)}
                            >
                                {n}
                            </button>
                        ))}
                    </div>
                </div>
            </div>
            <button
                type="button"
                className="btn btn--primary btn--lg"
                disabled={m.busy}
                aria-busy={m.busy || undefined}
                onClick={() => m.mulai({ jenis: "tot", modul, durasiMenit: durasi })}
            >
                <PlayIcon weight="fill" aria-hidden="true" />
                {k.start(modulLabel(modul, lang))}
            </button>
            {m.tanya}
        </>
    );
}

function Jalan({ c, b, lang }: { c: CTot; b: Berjalan; lang: Lang }) {
    const { k } = c;
    const [tanya, setTanya] = useState<"akhiri" | "tambah" | number | null>(null);
    const [tambah, setTambah] = useState(TAMBAH);
    const [busy, setBusy] = useState(false);
    const lewat = menitBerjalan(b.mulaiPada, useTick(15_000));
    const sisa = Math.max(0, Math.round(b.durasiMenit - lewat));
    const ruang = SESI_CAP_MENIT - b.durasiMenit;
    /** The fewest minutes the server takes now, in steps of five. */
    const paling = Math.min(ruang, Math.max(5, Math.ceil((durasiPalingPendek(lewat) - b.durasiMenit) / 5) * 5));
    const tambahKini = Math.min(ruang, Math.max(paling, tambah));

    /** An order about this very session: the server refuses it when another one runs by now. */
    async function perintah(jalur: string, body: Record<string, unknown>, ok: (r: { durasiMenit?: number }) => string) {
        setBusy(true);
        const r = await postJson<{ ok: boolean; kode?: string; durasiMenit?: number }>(jalur, {
            ...body,
            sesiId: b.id,
        }).catch((e): { ok: boolean; kode?: string; durasiMenit?: number } => ({
            ok: false,
            kode: e instanceof HttpError ? e.kode : undefined,
        }));
        setBusy(false);
        window.Toast?.show(r.ok ? ok(r) : pesan(S[lang], r.kode), r.ok ? "ok" : "danger");
        if (r.ok) setTanya(null);
        c.muat();
    }
    async function kosongkan(nomor: number) {
        setBusy(true);
        const ok = await c.kirim({ resetKelompok: nomor, sesiId: b.id }, k.resetDone(nomor));
        setBusy(false);
        if (ok) setTanya(null);
    }

    return (
        <>
            <div className="tot17-now">
                <Badge tone="accent">{modulLabel(b.modul, lang)}</Badge>
                <div>
                    <b>
                        {k.runningSince(MODUL_NAMA[b.modul] ?? modulLabel(b.modul, lang), jamMenit(b.mulaiPada, lang))}
                    </b>
                    <span className="small">{k.left(sisa, b.durasiMenit)}</span>
                </div>
            </div>
            <h3 className="h3">{k.progress}</h3>
            <ul className="tot17-prog">
                {b.kelompok.map((g) => (
                    <li key={g.id}>
                        <b>{k.groupOf(g.nomor, g.divisi ?? "")}</b>
                        <span className="small">{k.hadir(g.hadir)}</span>
                        <span className="small">{k.benar(g.benar)}</span>
                        <span className="small">{k.tangkap(g.tangkap)}</span>
                        {c.boleh && (
                            <button
                                type="button"
                                className="btn btn--small"
                                aria-label={`${k.reset} ${k.groupOf(g.nomor, g.divisi ?? "")}`}
                                onClick={() => setTanya(g.nomor)}
                            >
                                {k.reset}
                            </button>
                        )}
                    </li>
                ))}
            </ul>
            <div className="acts">
                <a className="btn btn--primary" href={href(lang, "/session")}>
                    {k.openKonsol}
                </a>
                {c.boleh && (
                    <>
                        <button
                            type="button"
                            className="btn"
                            disabled={ruang <= 0}
                            onClick={() => (setTambah(TAMBAH), setTanya("tambah"))}
                        >
                            <ClockIcon aria-hidden="true" />
                            {k.extend}
                        </button>
                        <button type="button" className="btn btn--danger" onClick={() => setTanya("akhiri")}>
                            <StopIcon weight="fill" aria-hidden="true" />
                            {k.end}
                        </button>
                    </>
                )}
            </div>
            {c.boleh && ruang <= 0 && <p className="small">{k.extendMax(SESI_CAP_MENIT)}</p>}
            {tanya === "akhiri" && (
                <Confirm
                    title={k.endTitle}
                    body={k.endBody}
                    no={k.cancel}
                    yes={k.end}
                    danger
                    busy={busy}
                    lang={lang}
                    onNo={() => setTanya(null)}
                    onYes={() => void perintah("/api/session/end", {}, () => k.ended)}
                />
            )}
            {typeof tanya === "number" && (
                <Confirm
                    title={k.resetTitle(tanya)}
                    body={k.resetBody}
                    no={k.cancel}
                    yes={k.reset}
                    danger
                    busy={busy}
                    lang={lang}
                    onNo={() => setTanya(null)}
                    onYes={() => void kosongkan(tanya)}
                />
            )}
            {tanya === "tambah" && (
                <Dialog
                    open
                    onClose={() => setTanya(null)}
                    title={k.extendTitle}
                    sub={k.extendSub}
                    lang={lang}
                    actions={
                        <>
                            <button type="button" className="btn dlg__left" onClick={() => setTanya(null)}>
                                {k.cancel}
                            </button>
                            <button
                                type="button"
                                className="btn btn--primary"
                                disabled={busy}
                                aria-busy={busy || undefined}
                                onClick={() =>
                                    void perintah(
                                        "/api/session/durasi",
                                        { menit: b.durasiMenit + tambahKini, dari: b.durasiMenit },
                                        (r) => k.extended(r.durasiMenit ?? b.durasiMenit + tambahKini),
                                    )
                                }
                            >
                                {k.extend}
                            </button>
                        </>
                    }
                >
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                        <Stepper
                            value={tambahKini}
                            min={paling}
                            max={ruang}
                            step={5}
                            fmt={(n) => menitLabel(n, lang)}
                            onChange={setTambah}
                            lang={lang}
                        />
                        <span className="small">{k.extendTo(b.durasiMenit + tambahKini)}</span>
                    </div>
                </Dialog>
            )}
        </>
    );
}

export default function Sesi({ c, lang }: { c: CTot; lang: Lang }) {
    const { d, k } = c;
    return (
        <div className="tot17-dua" data-jalan={!!d.berjalan || undefined}>
            <Saklar c={c} lang={lang} />
            <section className="card tot17-sesi" aria-labelledby="tot-ss">
                <div className="card__head">
                    <h2 id="tot-ss">{k.sesiTitle}</h2>
                </div>
                {d.berjalan ? (
                    <Jalan c={c} b={d.berjalan} lang={lang} />
                ) : d.adaSesi ? (
                    <StateView kind="forbidden" title={k.otherH} body={k.otherRunning} />
                ) : !c.boleh ? (
                    <StateView kind="empty" title={k.noneH} body={k.noneSub} />
                ) : !d.aktif ? (
                    <StateView kind="forbidden" title={k.sesiOffH} body={k.sesiOff} />
                ) : (
                    <Mulai c={c} lang={lang} />
                )}
            </section>
        </div>
    );
}
