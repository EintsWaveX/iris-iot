/**
 * The Asisten's screens: what the projector shows, and the bar that runs the game. Who holds the quiz has the buttons; another Asisten
 * sees the same screens with Ambil Alih instead.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { EyeIcon, PauseIcon, PlayIcon, WarningIcon } from "@phosphor-icons/react";
import { type LihatHost } from "../../lib/quiz/engine";
import { type PengaturanKuis } from "../../lib/quiz/types";
import type { Lang } from "../../lib/language";
import Fade from "../ui/Fade";
import Confirm from "../ui/Confirm";
import { bunyi } from "./fx";
import type { KuisTeks } from "./kuisStrings";
import { Cincin, Hitung, Pilihan, useDetikSisa, useFokusFase } from "./parts";
import type { Aku, Kuis } from "./useKuis";
import { Lobi, Atur } from "./HostLobby";
import { Papan, Podium, NilaiTA, Akhiri, JEDA_TEKAN } from "./HostResults";

export interface Props {
    v: LihatHost;
    k: Kuis;
    aku: Aku;
    t: KuisTeks;
    lang: Lang;
    kodeSesi?: string;
}

export type Kirim = (t: string, x?: Record<string, unknown>) => void;

const sumberTeks = (t: KuisTeks, s: PengaturanKuis["sumber"]) => (s === "semua" ? t.semuaTipe : t.tipe(s));

// ---------- the lobby

function Soal({ v, k, t }: Pick<Props, "v" | "k" | "t">) {
    const sisa = useDetikSisa(v.akhir, v.sisa, k.sekarang, v.fase === "soal");
    const soal = v.soal!;
    const buka = v.buka;
    // Somebody who answered and then dropped still counts.
    const total = Math.max(v.jumlahOnline, v.terjawab);
    const lalu = useRef<number | null>(null);
    useEffect(() => {
        if (sisa !== null && sisa <= 5 && sisa > 0 && sisa !== lalu.current && !v.dijeda) bunyi("tik");
        lalu.current = sisa;
    }, [sisa, v.dijeda]);
    return (
        <section
            className={
                buka
                    ? "flex-1 grid gap-[clamp(0.6rem,1.7dvh,1.5rem)] py-[clamp(0.6rem,2dvh,2rem)] grid-rows-[auto_minmax(0,1fr)_auto] kz-play--buka"
                    : "flex-1 grid gap-[clamp(0.6rem,1.7dvh,1.5rem)] py-[clamp(0.6rem,2dvh,2rem)] grid-rows-[auto_minmax(0,1fr)_auto]"
            }
        >
            <div className="kz-qh">
                <div>
                    <h1>{soal.teks}</h1>
                    <p className="small">
                        {t.soalKe(v.nomor, v.total)} · {t.tipe(soal.tipe)}
                    </p>
                </div>
                {!buka && (
                    <Cincin
                        totalMs={v.detik * 1000}
                        sisaMs={sisa === null ? null : sisa * 1000}
                        dijeda={v.dijeda}
                        detik={sisa}
                        kunci={`${v.nomor}-${v.akhir ?? 0}`}
                        label={t.sisaWaktu}
                    />
                )}
            </div>
            <Pilihan soal={soal} t={t} benar={buka?.benar} sebaran={buka?.sebaran} />
            {buka ? (
                <div className="kz-why">
                    <h2>{t.penjelasan}</h2>
                    <p>{buka.penjelasan}</p>
                    <p className="small">
                        {t.hasilSoal(v.terjawab, v.terjawab + buka.kosong, buka.sebaran[buka.benar], buka.kosong)}
                    </p>
                </div>
            ) : (
                <div className="kz-got" aria-live="polite">
                    <div className="progress flex-1 h-1.5">
                        <i style={{ "--w": `${total ? (v.terjawab / total) * 100 : 0}%` } as CSSProperties} />
                    </div>
                    <span>
                        {v.dijeda ? (
                            <b className="kz-jeda">{t.dijeda}</b>
                        ) : (
                            <>
                                <b className="mono">{v.terjawab}</b> {t.sudahJawab(total)}
                            </>
                        )}
                    </span>
                </div>
            )}
        </section>
    );
}

// ---------- scoreboard, podium, TA

const ringkas = (t: KuisTeks, { jumlah, detik, sumber, acak }: PengaturanKuis) =>
    t.ringkas(jumlah, detik, sumberTeks(t, sumber), acak);

function Tonton({ v, aku, t, kirim }: Pick<Props, "v" | "aku" | "t"> & { kirim: Kirim }) {
    const [a, nama, b] = (aku.hostAda ? t.menonton : t.hostHilang)(aku.hostNama);
    const Ikon = aku.hostAda ? EyeIcon : WarningIcon;
    return (
        <div className="kz-act" data-tip-own data-warn={!aku.hostAda || undefined}>
            <p className="kz-act__info" role="status">
                <Ikon aria-hidden="true" />
                <span>
                    {a}
                    <b>{nama}</b>
                    {b}
                </span>
            </p>
            {v.fase === "lobi" && <span className="kz-act__sum">{ringkas(t, v.pengaturan)}</span>}
            <div className="kz-act__r">
                <button
                    type="button"
                    className={aku.hostAda ? "btn" : "btn btn--primary"}
                    onClick={() => kirim("ambil-alih")}
                >
                    {t.ambilAlih}
                </button>
            </div>
        </div>
    );
}

function Bilah({
    v,
    aku,
    t,
    lang,
    ta,
    setTa,
    kirim,
}: Pick<Props, "v" | "aku" | "t" | "lang"> & {
    ta: boolean;
    setTa(b: boolean): void;
    kirim: Kirim;
}) {
    const [dialog, setDialog] = useState<"atur" | "lagi" | null>(null);
    const f = v.fase;
    const p = v.pengaturan;
    const jalan = f === "hitung" || f === "soal";
    const sepi = v.jumlahOnline === 0;
    const belumTA = !aku.tot && !v.ta && v.dinilai > 0;
    const lagi = () => {
        setDialog(null);
        kirim("main-lagi");
        window.Toast?.show(t.keLobi, "info");
    };
    // The next step, also on Space so the projector needs no mouse. Not on the TA screen: from there the scores would be cleared.
    const utama =
        f === "lobi"
            ? { label: t.mulaiN(p.jumlah), mati: sepi, aksi: () => kirim("mulai") }
            : f === "buka" || f === "papan"
              ? { label: t.lanjut, aksi: () => kirim("lanjut") }
              : f === "podium" && !ta
                ? { label: t.lihatTA, aksi: () => setTa(true) }
                : null;
    const ref = useRef(utama);
    ref.current = utama;
    const layar = `${v.posisi}-${ta}-${!!v.ta}`;
    const ganti = useRef(0);
    useEffect(() => {
        ganti.current = performance.now();
    }, [layar]);
    const terlaluCepat = () => performance.now() - ganti.current < JEDA_TEKAN;
    useEffect(() => {
        const tekan = (e: KeyboardEvent) => {
            if (
                e.code !== "Space" ||
                e.repeat ||
                (e.target as HTMLElement).closest?.("button, input, a, dialog, [role='dialog']")
            )
                return;
            if (!ref.current || ref.current.mati) return;
            e.preventDefault();
            if (terlaluCepat()) return;
            ref.current.aksi();
        };
        window.addEventListener("keydown", tekan);
        return () => window.removeEventListener("keydown", tekan);
    }, []);
    return (
        <div
            className="kz-act"
            data-tip-own
            onClickCapture={(e) =>
                terlaluCepat() && !(e.target as HTMLElement).closest("[data-jeda]") && e.stopPropagation()
            }
        >
            {f === "lobi" && (
                <div className="kz-act__sum">
                    <span>{ringkas(t, p)}</span>
                    <button type="button" className="btn btn--small" onClick={() => setDialog("atur")}>
                        {t.aturKuis}
                    </button>
                </div>
            )}
            {f !== "lobi" && f !== "podium" && <Akhiri t={t} onYa={() => kirim("akhiri")} />}
            {f === "podium" && ta && (
                <button type="button" className="btn" onClick={() => setTa(false)}>
                    {t.kembaliSkor}
                </button>
            )}
            {f === "lobi" && sepi && <p className="small kz-act__ket">{t.perluPemain}</p>}
            {f === "podium" && ta && (aku.tot || v.ta) && (
                <p className="small kz-act__ket" role="status">
                    {aku.tot ? t.taTot : t.taMasuk(v.ta!.masuk, v.ta!.sudah)}
                </p>
            )}
            <div className="kz-act__r">
                {jalan && (
                    <>
                        <button
                            type="button"
                            className="btn"
                            data-jeda
                            onClick={() => kirim(v.dijeda ? "teruskan" : "jeda")}
                        >
                            {v.dijeda ? (
                                <PlayIcon weight="fill" aria-hidden="true" />
                            ) : (
                                <PauseIcon weight="fill" aria-hidden="true" />
                            )}
                            {v.dijeda ? t.lanjutkan : t.jeda}
                        </button>
                        <button type="button" className="btn" disabled={v.dijeda} onClick={() => kirim("lanjut")}>
                            {t.lewati}
                        </button>
                    </>
                )}
                {f === "podium" && ta && (
                    <button
                        type="button"
                        className={belumTA ? "btn btn--lg" : "btn btn--lg btn--primary"}
                        onClick={() => (belumTA ? setDialog("lagi") : lagi())}
                    >
                        {t.mainLagi}
                    </button>
                )}
                {f === "podium" && ta && belumTA && (
                    <button type="button" className="btn btn--lg btn--primary" onClick={() => kirim("isi-ta")}>
                        {t.isiTA}
                    </button>
                )}
                {utama && (
                    <button
                        type="button"
                        className="btn btn--lg btn--primary"
                        disabled={utama.mati}
                        onClick={utama.aksi}
                    >
                        {utama.label}
                    </button>
                )}
            </div>
            {dialog === "atur" && f === "lobi" && (
                <Atur p={p} isi={v.bank} t={t} lang={lang} kirim={kirim} onClose={() => setDialog(null)} />
            )}
            {dialog === "lagi" && (
                <Confirm
                    title={t.mainLagiTanya}
                    body={t.mainLagiIsi}
                    no={t.batal}
                    yes={t.mainLagi}
                    danger
                    onYes={lagi}
                    onNo={() => setDialog(null)}
                    lang={lang}
                />
            )}
        </div>
    );
}

export default function HostLayar({ v, k, aku, t, lang, kodeSesi }: Props) {
    const sisa = useDetikSisa(v.akhir, v.sisa, k.sekarang, v.fase === "hitung");
    const [ta, setTa] = useState(false);
    useEffect(() => {
        if (v.fase !== "podium") setTa(false);
    }, [v.fase]);
    const bisa = aku.peran === "host";
    const main = useFokusFase(`${v.posisi}-${ta}`);
    // A press names the screen it was made on (`di`), so one that arrives late does nothing; these mean the same on every screen.
    const kirim: Kirim = (jenis, x) =>
        k.kirim({
            t: jenis,
            ...(["ambil-alih", "akhiri", "tendang", "kembalikan"].includes(jenis) ? {} : { di: v.posisi }),
            ...x,
        });
    // Took the quiz over: say it once.
    const lalu = useRef(bisa);
    useEffect(() => {
        if (bisa && !lalu.current) window.Toast?.show(t.kamuHost, "ok");
        lalu.current = bisa;
    }, [bisa, t]);
    return (
        <>
            <main className="kz-main" data-fase={v.fase} ref={main} tabIndex={-1}>
                <Fade k={`${v.posisi}-${ta}`} className="kz-tahap">
                    {v.fase === "lobi" && <Lobi v={v} t={t} kodeSesi={kodeSesi} bisa={bisa} kirim={kirim} />}
                    {v.fase === "hitung" && (
                        <Hitung detik={sisa} judul={t.soalKe(v.nomor, v.total)} t={t} dijeda={v.dijeda} />
                    )}
                    {(v.fase === "soal" || v.fase === "buka") && v.soal && <Soal v={v} k={k} t={t} />}
                    {v.fase === "papan" && <Papan v={v} t={t} />}
                    {v.fase === "podium" && (ta ? <NilaiTA v={v} t={t} lang={lang} /> : <Podium v={v} t={t} />)}
                </Fade>
            </main>
            {bisa ? (
                <Bilah v={v} aku={aku} t={t} lang={lang} ta={ta} setTa={setTa} kirim={kirim} />
            ) : (
                <Tonton v={v} aku={aku} t={t} kirim={kirim} />
            )}
        </>
    );
}
