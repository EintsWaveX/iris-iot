/**
 * The Asisten's screens: what the projector shows, and the bar that runs the game. Who holds the quiz has the buttons; another Asisten
 * sees the same screens with Ambil Alih instead.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { EyeIcon, PauseIcon, PlayIcon, WarningIcon, XIcon } from "@phosphor-icons/react";
import type { IsiBank } from "../../lib/kuis/bank";
import { diPodium, type LihatHost } from "../../lib/kuis/engine";
import { TIPE_SOAL, type PengaturanKuis } from "../../lib/kuis/types";
import { qrSvg } from "../../lib/qr";
import type { Lang } from "../../lib/kelas";
import Fade from "../ui/Fade";
import Confirm from "../ui/Confirm";
import Dialog from "../ui/Dialog";
import { bunyi, rayakan } from "./fx";
import type { KuisTeks } from "./kuisStrings";
import { Angka, Avatar, Cincin, DaftarPapan, Hitung, Panggung, Pilihan, useDetikSisa, useFokusFase } from "./parts";
import type { Aku, Kuis } from "./useKuis";
import { Paged } from "../ui/Pager";
import Switch from "../ui/Switch";

interface Props {
    v: LihatHost;
    k: Kuis;
    aku: Aku;
    t: KuisTeks;
    lang: Lang;
    kodeSesi?: string;
}
type Kirim = (t: string, x?: Record<string, unknown>) => void;

/** A slow double click lands on the next screen's button, which stands in the same place: presses this soon after a change are dropped. */
const JEDA_TEKAN = 500;

/** The places the projector has room for at 1280x720. */
const BARIS = 8;

const sumberTeks = (t: KuisTeks, s: PengaturanKuis["sumber"]) => (s === "semua" ? t.semuaTipe : t.tipe(s));

// ---------- the lobby

function Lobi({ v, t, kodeSesi, bisa, kirim }: Pick<Props, "v" | "t" | "kodeSesi"> & { bisa: boolean; kirim: Kirim }) {
    const qr = useMemo(() => qrSvg(`${location.origin}/`), []);
    const grup = [...new Set(v.pemain.map((p) => p.kelompok))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
    const keluarkan = (nim: string, nama: string) => {
        kirim("tendang", { nim });
        window.Toast?.show(t.sudahKeluar(nama), "info", { undo: () => kirim("kembalikan", { nim }) });
    };
    return (
        <section className="flex-1 grid gap-5 py-6 content-start">
            <div className="kz-join">
                <div className="kz-qr" role="img" aria-label={location.host} dangerouslySetInnerHTML={{ __html: qr }} />
                <div className="kz-join__t">
                    <h1>{t.gabung}</h1>
                    <p>
                        {t.buka} <b className="mono">{location.host}</b> {t.diHp}
                    </p>
                </div>
                {kodeSesi && (
                    <p className="kz-join__kode mono">
                        <span className="sr">{t.kodeSesi} </span>
                        {kodeSesi}
                    </p>
                )}
            </div>
            <div className="p-6 rounded-card border border-hairline bg-surface-1">
                <div className="kz-pls">
                    <h2>{t.pemainN(v.jumlahPemain)}</h2>
                    <span className="small">{t.ruangIsi(grup.filter((g) => g !== null).length, v.maksPemain)}</span>
                </div>
                {v.pemain.length === 0 && <p className="py-8 text-center text-muted text-[1.15rem]">{t.belumAda}</p>}
                <ul className="kz-kgs">
                    {grup.map((g) => (
                        <li key={g ?? "tanpa"} className="kz-kg">
                            <h3>{g === null ? t.tanpaKelompok : t.kelompokN(g)}</h3>
                            <ul>
                                {v.pemain
                                    .filter((p) => p.kelompok === g)
                                    .map((p) => (
                                        <li key={p.nim} data-off={!p.online || undefined}>
                                            <Avatar nim={p.nim} nama={p.nama} />
                                            <span title={p.nama}>
                                                {p.nama}
                                                {!p.online && <span className="small"> {t.putusKecil}</span>}
                                            </span>
                                            {bisa && (
                                                <button
                                                    type="button"
                                                    className="icon-btn icon-btn--sm"
                                                    aria-label={t.keluarkan(p.nama)}
                                                    onClick={() => keluarkan(p.nim, p.nama)}
                                                >
                                                    <XIcon aria-hidden="true" />
                                                </button>
                                            )}
                                        </li>
                                    ))}
                            </ul>
                        </li>
                    ))}
                </ul>
                {bisa && v.dikeluarkan.length > 0 && (
                    <div className="kz-luar">
                        <h3>{t.daftarKeluar}</h3>
                        <ul>
                            {v.dikeluarkan.map((p) => (
                                <li key={p.nim}>
                                    {p.nama}
                                    <button
                                        type="button"
                                        className="linkbtn"
                                        onClick={() => kirim("kembalikan", { nim: p.nim })}
                                    >
                                        {t.masukkanLagi}
                                        <span className="sr"> {p.nama}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </section>
    );
}

/** One choice of the quiz: the usual ones, and the one in force when it is another. */
function Pilih<T extends string | number>({
    label,
    nilai,
    opsi,
    onPilih,
}: {
    label: string;
    nilai: T;
    opsi: [T, string][];
    onPilih(v: T): void;
}) {
    return (
        <div className="kz-fld">
            <span className="lbl">{label}</span>
            <div className="seg seg--wrap" role="group" aria-label={label}>
                {opsi.map(([x, l]) => (
                    <button key={x} type="button" aria-pressed={x === nilai} onClick={() => onPilih(x)}>
                        {l}
                    </button>
                ))}
            </div>
        </div>
    );
}

function Atur({
    p,
    isi,
    t,
    lang,
    kirim,
    onClose,
}: {
    p: PengaturanKuis;
    isi: IsiBank;
    t: KuisTeks;
    lang: Lang;
    kirim: Kirim;
    onClose(): void;
}) {
    const maks = isi[p.sumber];
    const angka = (biasa: number[], kini: number): [number, string][] =>
        [...new Set([...biasa, kini])].sort((a, b) => a - b).map((n) => [n, String(n)]);
    return (
        <Dialog
            open
            onClose={onClose}
            title={t.aturKuis}
            sub={t.aturSub}
            lang={lang}
            actions={
                <button type="button" className="btn btn--primary" onClick={onClose}>
                    {t.selesai}
                </button>
            }
        >
            <div className="kz-atur">
                <Pilih
                    label={t.soalDari}
                    nilai={p.sumber}
                    opsi={[
                        ["semua", t.semuaTipe],
                        ...TIPE_SOAL.filter((x) => isi[x]).map((x): [PengaturanKuis["sumber"], string] => [x, x]),
                    ]}
                    onPilih={(sumber) => kirim("atur", { sumber })}
                />
                <Pilih
                    label={t.jumlahSoal}
                    nilai={p.jumlah}
                    opsi={angka(
                        [5, 10, 15, maks].filter((n) => n <= maks),
                        p.jumlah,
                    )}
                    onPilih={(jumlah) => kirim("atur", { jumlah })}
                />
                <div>
                    <Pilih
                        label={t.waktuSoal}
                        nilai={p.detik}
                        opsi={angka([10, 15, 20, 30, 45, 60], p.detik)}
                        onPilih={(detik) => kirim("atur", { detik })}
                    />
                    <p className="small">{t.detikPerSoal}</p>
                </div>
                <Switch checked={p.acak} onChange={(on) => kirim("atur", { acak: on })}>
                    <span>{t.acak}</span>
                </Switch>
            </div>
        </Dialog>
    );
}

// ---------- question and reveal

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
                    <div className="tile__bar">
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

function Papan({ v, t }: Pick<Props, "v" | "t">) {
    const puncak = Math.max(1, ...v.kelompok.map((x) => x.rata));
    const lain = v.papan.length - BARIS;
    return (
        <section className="kz-sc">
            <div className="card">
                <div className="card__head">
                    <h1>{t.papan}</h1>
                    <span className="small">{t.setelah(v.nomor, v.total)}</span>
                </div>
                <DaftarPapan baris={v.papan.slice(0, BARIS)} t={t} />
                {lain > 0 && <p className="small">{t.lainN(lain)}</p>}
            </div>
            {v.kelompok.length > 0 && (
                <div className="card">
                    <div className="card__head">
                        <h2>{t.kelompok}</h2>
                        <span className="small">{t.rata}</span>
                    </div>
                    <ol className="kz-grp">
                        {v.kelompok.slice(0, 10).map((x) => (
                            <li key={x.kelompok}>
                                <span>{t.kelompokN(x.kelompok)}</span>
                                <i
                                    style={{ "--w": `${(x.rata / puncak) * 100}%` } as CSSProperties}
                                    aria-hidden="true"
                                />
                                <b className="mono">
                                    <Angka nilai={x.rata} t={t} />
                                </b>
                            </li>
                        ))}
                    </ol>
                </div>
            )}
        </section>
    );
}

function Podium({ v, t }: Pick<Props, "v" | "t">) {
    const papan = diPodium(v.papan, v.dinilai);
    useEffect(() => {
        bunyi("juara");
        void rayakan(true);
    }, []);
    return (
        <section className="kz-end" data-sisa={papan.length > 3 || undefined}>
            <h1>{t.juara}</h1>
            <Panggung papan={papan} t={t} />
            {papan.length > 3 && (
                <div className="kz-end__sisa">
                    <DaftarPapan baris={papan.slice(3, BARIS)} t={t} />
                    {papan.length > BARIS && <p className="small">{t.lainN(papan.length - BARIS)}</p>}
                </div>
            )}
        </section>
    );
}

/** Everyone's final TA score, 0 to 100: right answers first, speed a small bonus (lib/kuis/ta.ts). */
function NilaiTA({ v, t, lang }: Pick<Props, "v" | "t" | "lang">) {
    return (
        <section className="kz-ta card">
            <div>
                <h1>{t.taTitle}</h1>
                <p className="small">{v.dinilai ? t.taRumus(v.dinilai, v.taCepat) : t.taKosong}</p>
            </div>
            <Paged items={v.papan} id="kuis-papan" size={20} lang={lang}>
                {(hal) => (
                    <div className="tw11">
                        <table className="tbl t11">
                            <thead>
                                <tr>
                                    <th className="num">#</th>
                                    <th>{t.pemain}</th>
                                    <th className="num">{t.kolomPoin}</th>
                                    <th className="num">{t.kolomBenar}</th>
                                    <th className="num">{t.nilaiTA}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {hal.map((b) => (
                                    <tr key={b.nim}>
                                        <td className="num w-14">{b.peringkat}</td>
                                        <td className="who">
                                            <span className="kz-who">
                                                <Avatar nim={b.nim} nama={b.nama} />
                                                <span>
                                                    <b>{b.nama}</b>
                                                    {b.kelompok !== null && (
                                                        <span className="small">{t.kelompokN(b.kelompok)}</span>
                                                    )}
                                                </span>
                                            </span>
                                        </td>
                                        <td className="num">{b.skor.toLocaleString(t.lokal)}</td>
                                        <td className="num">{t.benarN(b.tepat, v.dinilai)}</td>
                                        <td className="num total">
                                            {b.ikut || !v.dinilai ? (
                                                <b>
                                                    <Angka nilai={b.ta} t={t} durasi={1.1} awal={0} />
                                                </b>
                                            ) : (
                                                <span className="small">{t.tidakIkut}</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Paged>
        </section>
    );
}

// ---------- the bar

/** Ends the game on a second press within 3 seconds. */
function Akhiri({ t, onYa }: { t: KuisTeks; onYa(): void }) {
    const [siap, setSiap] = useState(false);
    const sejak = useRef(0);
    useEffect(() => {
        if (!siap) return;
        const id = window.setTimeout(() => setSiap(false), 3000);
        return () => window.clearTimeout(id);
    }, [siap]);
    return (
        <button
            type="button"
            className={siap ? "btn btn--danger" : "btn btn--ghost"}
            onClick={(e) => {
                if (!siap) {
                    sejak.current = e.timeStamp;
                    setSiap(true);
                } else if (e.timeStamp - sejak.current > JEDA_TEKAN) onYa();
            }}
        >
            {t.akhiri}
            {siap && "?"}
        </button>
    );
}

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
