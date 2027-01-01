/** The SeeLabs card in Penilaian (DECISIONS 54), for every active Asisten: straight to SeeLabs on campus, through the
 *  lab PC off campus, one person at a time. The server holds the lock (api/_lib/seelabs-gerbang.ts); this shows it. */
import { useEffect, useState } from "react";
import {
    ArrowSquareOutIcon,
    BuildingsIcon,
    GearIcon,
    HouseLineIcon,
    ClockCounterClockwiseIcon,
} from "@phosphor-icons/react";
import { getJson, href, postJson } from "../../../lib/app";
import { HOST_ATHENA, SITE_HOSTS } from "../../../lib/hosts";
import { usePoll } from "../../../lib/hooks";
import type { Lang } from "../../../lib/kelas";
import { BATAS_GERBANG, type AngkaGerbang, type CaraSelesai, type SetGerbang } from "../../../lib/seelabs-gerbang";
import { jam, tanggalJamPendek } from "../../tp/shared";
import Badge from "../../v2/Badge";
import Confirm from "../../v2/Confirm";
import Dialog from "../../v2/Dialog";
import StateView from "../../v2/StateView";
import Stepper from "../../v2/Stepper";
import { GB } from "./gerbangStrings";
import { Paged } from "../../ui/Pager";
import Switch from "../../v2/Switch";

interface Keadaan {
    ok: boolean;
    nyala: boolean;
    giliran: { id: number; kode: string; nama: string; mulai: string; milikku: boolean } | null;
    sandiAwal: boolean;
    alamat: string;
    kampus: string;
    kelola: {
        set: SetGerbang;
        riwayat: {
            id: number;
            kode: string;
            nama: string;
            mulai: string;
            selesai: string | null;
            cara: CaraSelesai | null;
        }[];
    } | null;
}

const LANGKAH: Record<AngkaGerbang, number> = {
    diamMenit: 5,
    ingatMenit: 1,
    tutupDetik: 15,
    hilangMenit: 1,
};

export default function GerbangSeelabs({ lang }: { lang: Lang }) {
    const t = GB[lang];
    const { data, ditolak, refresh } = usePoll(() => getJson<Keadaan>("/api/session/gerbang"), 60_000, true, [
        "seelabs",
    ]);
    const [busy, setBusy] = useState(false);
    const [bingkai, setBingkai] = useState<string | null>(null);
    const [lepas, setLepas] = useState<Keadaan["giliran"]>(null);
    const [riwayat, setRiwayat] = useState(false);
    const [atur, setAtur] = useState<SetGerbang | null>(null);
    const g = data?.giliran ?? null;
    // The turn is over, however it ended: the frame goes with it.
    const milikku = g?.milikku === true;
    useEffect(() => {
        if (data && !milikku) setBingkai(null);
    }, [data, milikku]);

    if (ditolak) return <StateView kind="forbidden" title={t.judul} body={t.hanyaAktif} />;
    if (!data) return <StateView kind="loading" title={t.judul} />;

    async function kirim(isi: Record<string, unknown>, kabar?: string) {
        setBusy(true);
        const r = await postJson<{ ok: boolean; kode?: string; tiket?: string; alamat?: string }>(
            "/api/session/gerbang",
            isi,
        ).catch(() => ({ ok: false }) as { ok: boolean; tiket?: string; alamat?: string });
        setBusy(false);
        if (!r.ok) window.Toast?.show(t.gagal, "danger");
        else if (kabar) window.Toast?.show(kabar, "ok");
        refresh();
        return r;
    }
    /** The ticket goes behind the #, so no server on the way ever sees it in an address. */
    async function masuk(tab: Window | null) {
        const r = await kirim({ aksi: "masuk" });
        if (!r.ok) return void tab?.close();
        const url = `${r.alamat}?l=${lang}#t=${r.tiket}`;
        if (tab) tab.location.replace(url);
        else setBingkai(url);
    }
    const tabBaru = () => {
        // Opened by the click itself; a browser blocks one that opens after an answer.
        const tab = window.open("about:blank", "_blank");
        if (!tab) return void window.Toast?.show(t.gagal, "danger");
        tab.opener = null;
        void masuk(tab);
    };

    // The gate's cookie stays with its own site, so another address of IRIS opens it in a tab only.
    const bolehBingkai = location.hostname === SITE_HOSTS[0];
    const bebas = data.nyala && !data.sandiAwal && (!g || g.milikku);
    const k = data.kelola;

    return (
        <>
            <section className="card gate" aria-labelledby="gate-h">
                <header className="card__head">
                    <h2 id="gate-h">
                        {t.judul}{" "}
                        <Badge tone={!data.nyala ? "muted" : !g ? "ok" : g.milikku ? "accent" : "warn"}>
                            {!data.nyala ? t.mati : !g ? t.kosong : g.milikku ? t.milikku : t.dipakai(g.kode)}
                        </Badge>
                    </h2>
                    {k && (
                        <span className="acts">
                            <button type="button" className="btn" onClick={() => setRiwayat(true)}>
                                <ClockCounterClockwiseIcon aria-hidden="true" />
                                {t.riwayat}
                            </button>
                            <button type="button" className="btn" onClick={() => setAtur(k.set)}>
                                <GearIcon aria-hidden="true" />
                                {t.atur}
                            </button>
                        </span>
                    )}
                </header>
                <div className="gate__jalan">
                    <div>
                        <BuildingsIcon aria-hidden="true" />
                        <div>
                            <h3>{t.kampus}</h3>
                            <p className="small">{t.kampusIsi}</p>
                        </div>
                        <span className="acts">
                            <a className="btn" href={data.kampus} target="_blank" rel="noopener noreferrer">
                                <ArrowSquareOutIcon aria-hidden="true" />
                                {t.buka}
                            </a>
                        </span>
                    </div>
                    <div>
                        <HouseLineIcon aria-hidden="true" />
                        <div>
                            <h3>{t.luar}</h3>
                            <p className="small" aria-live="polite">
                                {!data.nyala
                                    ? t.luarMati
                                    : g?.milikku
                                      ? t.luarMilikku(jam(g.mulai))
                                      : g
                                        ? t.luarDipakai(g.nama, jam(g.mulai))
                                        : data.sandiAwal
                                          ? t.sandiAwal
                                          : t.luarKosong}
                            </p>
                        </div>
                        <span className="acts">
                            {data.nyala && data.sandiAwal && !g && (
                                <a className="btn" href={href(lang, "/account#sandi")}>
                                    {t.gantiSandi}
                                </a>
                            )}
                            {!data.nyala && k && (
                                <a
                                    className="btn"
                                    href={`https://${HOST_ATHENA}/`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    <ArrowSquareOutIcon aria-hidden="true" />
                                    {t.lama}
                                </a>
                            )}
                            {bebas && g && (
                                <button
                                    type="button"
                                    className="btn btn--primary"
                                    disabled={busy}
                                    onClick={() => void kirim({ aksi: "selesai" })}
                                >
                                    {t.selesai}
                                </button>
                            )}
                            {bebas && bolehBingkai && !bingkai && (
                                <button type="button" className="btn" disabled={busy} onClick={() => void masuk(null)}>
                                    {t.sini}
                                </button>
                            )}
                            {bebas && (
                                <button type="button" className="btn" disabled={busy} onClick={tabBaru}>
                                    <ArrowSquareOutIcon aria-hidden="true" />
                                    {t.tab}
                                </button>
                            )}
                            {k && g && !g.milikku && (
                                <button type="button" className="btn" disabled={busy} onClick={() => setLepas(g)}>
                                    {t.lepas}
                                </button>
                            )}
                        </span>
                    </div>
                </div>
                {bingkai && (
                    <iframe
                        src={bingkai}
                        title={t.judul}
                        sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads"
                    />
                )}
            </section>

            {lepas && (
                <Confirm
                    title={t.lepasJudul(lepas.kode)}
                    body={t.lepasIsi}
                    no={t.batal}
                    yes={t.lepas}
                    danger
                    busy={busy}
                    onNo={() => setLepas(null)}
                    onYes={() => void kirim({ aksi: "lepas", id: lepas.id }, t.dilepas).then(() => setLepas(null))}
                    lang={lang}
                />
            )}
            {k && (
                <Dialog
                    open={riwayat}
                    onClose={() => setRiwayat(false)}
                    title={t.riwayat}
                    sub={t.riwayatSub}
                    size="wide"
                    lang={lang}
                >
                    {k.riwayat.length === 0 ? (
                        <p className="small">{t.riwayatKosong}</p>
                    ) : (
                        <Paged items={k.riwayat} id="gerbang-riwayat" size={10} lang={lang}>
                            {(hal) => (
                                <ol className="gate__riwayat">
                                    {hal.map((r) => (
                                        <li key={r.id}>
                                            <span className="av size-10 text-[0.68rem] mono">{r.kode}</span>
                                            <b>{r.nama}</b>
                                            <span className="mono small">
                                                {tanggalJamPendek(r.mulai, lang)}
                                                {r.selesai && `-${jam(r.selesai)}`}
                                            </span>
                                            <span className="small">{t.cara[r.cara ?? "buka"]}</span>
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </Paged>
                    )}
                </Dialog>
            )}
            <Dialog
                open={atur !== null}
                onClose={() => setAtur(null)}
                title={t.aturJudul}
                lang={lang}
                actions={
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={busy}
                        onClick={async () => {
                            if ((await kirim({ aksi: "atur", ...atur }, t.tersimpan)).ok) setAtur(null);
                        }}
                    >
                        {t.simpan}
                    </button>
                }
            >
                {atur && (
                    <div className="gate__atur">
                        <Switch checked={atur.nyala} onChange={(on) => setAtur({ ...atur, nyala: on })}>
                            {t.nyala}
                        </Switch>
                        <p className="small">{t.nyalaIsi}</p>
                        {(Object.keys(LANGKAH) as AngkaGerbang[]).map((n) => {
                            const [min, maks] = BATAS_GERBANG[n];
                            return (
                                <div key={n}>
                                    <span>{t[n]}</span>
                                    <Stepper
                                        value={atur[n]}
                                        min={min}
                                        max={n === "ingatMenit" ? Math.min(maks, atur.diamMenit - 1) : maks}
                                        step={LANGKAH[n]}
                                        fmt={n === "tutupDetik" ? t.detik : t.menit}
                                        onChange={(v) => {
                                            const baru = { ...atur, [n]: Math.min(maks, Math.max(min, v)) };
                                            baru.ingatMenit = Math.min(baru.ingatMenit, baru.diamMenit - 1);
                                            setAtur(baru);
                                        }}
                                        lang={lang}
                                    />
                                </div>
                            );
                        })}
                    </div>
                )}
            </Dialog>
        </>
    );
}
