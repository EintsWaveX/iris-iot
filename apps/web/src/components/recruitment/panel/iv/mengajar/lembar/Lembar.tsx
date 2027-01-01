/**
 * The Mengajar sheet of one CaAs (the committee's Laporan Teaching), a page of the panel. Its pair writes one document
 * together: everything saves itself, whoever presses first sends it for both, and only a control seat opens it again. What
 * was not asked is listed once and never blocks; only the outcome (and the scores, where the form asks for them) does.
 */
import { useRef, useState } from "react";
import { ArrowLeftIcon, ArrowRightIcon, CheckCircleIcon, PencilSimpleIcon, WarningIcon } from "@phosphor-icons/react";
import { adaBelumSimpan, useTahanPergi } from "../../../../../../lib/belum-simpan";
import { useMinWidth } from "../../../../../../lib/hooks";
import { isFail, recPost } from "../../../../../../lib/recruitment/client";
import type { AturanDatang, IvSheetResponse } from "../../../../../../lib/recruitment/iv-client";
import { keduaKurang, skorDari } from "../../../../../../lib/recruitment/mengajar";
import { bukaBagian } from "../../../../../../lib/recruitment/panel-tab";
import Badge from "../../../../../ui/Badge";
import Confirm from "../../../../../ui/Confirm";
import HoldButton from "../../../../../ui/HoldButton";
import Tabs from "../../../../../ui/Tabs";
import { tgl } from "../../../../waktu";
import { bilang, depan, wib } from "../../../jadwal/bantu";
import { ED, fmtEdit } from "../../editedStrings";
import { IV, bi } from "../../ivStrings";
import { LM } from "../../lembarStrings";
import { teksKasus } from "../../wawancara/lembar/Kasus";
import { LB } from "../../wawancara/lembar/lembarKata";
import { Berkas, Muat, statusSimpan } from "../../wawancara/lembar/Rangka";
import { useLembar } from "../../wawancara/lembar/useLembar";
import { WV } from "../../wawancara/wawancaraStrings";
import Datang from "../Datang";
import Ajar from "./Ajar";
import Hasil from "./Hasil";
import Kedua from "./Kedua";
import { LK } from "./lembarKata";
import { Jam } from "./Waktu";
import type { SheetProps } from "../../TahapIv";
import type { Lang } from "../../../../../../lib/kelas";

/** Beside the sheet while the CaAs teaches: their code variant, the questions of each module, and the rules. */
function Acuan({ lang, d }: { lang: Lang; d: IvSheetResponse }) {
    const t = LK[lang],
        { modul, aturan } = d.template.ajar!,
        [pilih, setPilih] = useState(modul[0]?.key),
        kini = modul.find((m) => m.key === pilih) ?? modul[0];
    return (
        <aside className="pan-lmacuan" aria-label={t.bagian.acuan}>
            {d.varian && (
                <section className="card">
                    <div className="card__head">
                        <h3>{`${t.varian} ${d.varian.huruf}`}</h3>
                    </div>
                    <p className={d.varian.isi ? "font-mono text-[0.92rem] whitespace-pre-wrap break-words" : "small"}>
                        {d.varian.isi || t.varianKosong}
                    </p>
                </section>
            )}
            {kini && (
                <section className="card">
                    <div className="card__head">
                        <h3>{t.modul}</h3>
                    </div>
                    <p className="small">{t.modulSub}</p>
                    {modul.length > 1 && (
                        <div className="seg" role="group" aria-label={t.modul}>
                            {modul.map((m, i) => (
                                <button
                                    key={m.key}
                                    type="button"
                                    aria-pressed={m === kini}
                                    onClick={() => setPilih(m.key)}
                                >
                                    {t.modulKe(i + 1)}
                                </button>
                            ))}
                        </div>
                    )}
                    <h4>{bi(kini.judul, lang)}</h4>
                    <ol className="pan-lmtanya">
                        {kini.isi.map((x, i) =>
                            "tanya" in x ? (
                                <li key={i}>{bi(x.tanya, lang)}</li>
                            ) : "kode" in x ? (
                                // Not a question: it takes no number.
                                <div key={i} role="presentation">
                                    <pre>{x.kode}</pre>
                                </div>
                            ) : (
                                <div key={i} role="presentation" className="small">
                                    {bi(x.teks, lang)}
                                </div>
                            ),
                        )}
                    </ol>
                </section>
            )}
            {aturan.length > 0 && (
                <details className="card pan-lipat">
                    <summary>{t.ajaran}</summary>
                    <ul className="m-0 pl-5 list-disc grid gap-2">
                        {aturan.map((x, i) => (
                            <li key={i}>{bi(x, lang)}</li>
                        ))}
                    </ul>
                </details>
            )}
        </aside>
    );
}

const M = "mengajar";
const BAGIAN = ["ajar", "kedua", "hasil"] as const;

export default function Lembar({
    lang,
    buka,
    hariIni,
    geser,
    langkah: pindah,
    kembali,
    tutup,
    bolehkan,
}: SheetProps & {
    hariIni: string;
    /** May place a CaAs in the Susulan */ geser: boolean;
}) {
    const { id, lihat } = buka,
        t = LK[lang],
        L = LM[lang],
        umum = LB[lang],
        w = IV(lang);
    const s = useLembar(M, id, lihat),
        { d, isi } = s,
        lebar = useMinWidth(1280);
    const [tanya, setTanya] = useState(false),
        [galat, setGalat] = useState<string | null>(null),
        [dilihat, setDilihat] = useState<string | null>(null),
        [draf, setDraf] = useState("");
    useTahanPergi(!!draf.trim());
    const akar = useRef<HTMLDivElement>(null);

    const keluar = async () => ((await s.simpan()) && !adaBelumSimpan() ? tutup() : setTanya(true));
    const balik = (
        <button type="button" className="btn btn--ghost pan-ivbalik" onClick={() => void keluar()}>
            <ArrowLeftIcon aria-hidden="true" />
            {kembali}
        </button>
    );
    if (!d)
        return (
            <div className="pan-lw">
                {balik}
                <Muat lang={lang} s={s} />
            </div>
        );

    const tpl = d.template,
        ajar = tpl.ajar!,
        nama = depan(d.candidate.nama),
        kasus = d.shared?.case;
    const bebas = !lihat && !d.locked && !d.tahap,
        tulis = bebas && !d.sent && s.keadaan !== "ditolak";
    // An Izin closes the sheet until the CaAs sits in the Susulan; there it is written like any other.
    const tutupKasus = !!kasus && (kasus.status === "gugur" || (kasus.status === "susulan" && !d.susulan));
    const bagian = lebar ? BAGIAN : ([...BAGIAN, "acuan"] as const),
        kini = bagian.find((b) => b === buka.langkah) ?? "ajar",
        ke = BAGIAN.findIndex((b) => b === kini);
    const skor = skorDari(isi.answers, tpl.params),
        kosong = ajar.wajibNilai ? tpl.params.filter((p) => !(p.key in skor)) : [];
    const terbuka = keduaKurang(tpl, isi.answers, d.cond);
    const daftar = terbuka.map((k) => {
        const n = bi(tpl.groups.find((g) => g.key === k.key)!.label, lang);
        return k.nomor.length ? t.kurangNomor(n, k.nomor.join(", ")) : t.kurangJumlah(n, k.ditanya, k.perlu);
    });
    const tanda = daftar.join("|"),
        sudahDilihat = dilihat === tanda;

    const gagal = (kode: string) => bilang(t.errKirim[kode] ?? w.err[kode] ?? umum.gagal, "danger");
    const kePada = (b: string, kunci: string) => {
        pindah(b);
        setTimeout(() => akar.current?.querySelector<HTMLElement>(`[data-key="${kunci}"] button`)?.focus(), 80);
    };
    const kirim = async () => {
        if (kosong.length) {
            bilang(t.skorKurang(kosong.length), "warn");
            return kePada("ajar", kosong[0]!.key);
        }
        if (!isi.verdict) {
            setGalat(t.pilihHasil);
            return kePada("hasil", "verdict");
        }
        if (daftar.length && !sudahDilihat) return setDilihat(tanda);
        if (!(await s.simpan())) return bilang(w.sheet.saveFail, "warn");
        const r = await recPost<{ ok: true }>("iv-sheet-send", { stage: M, id });
        if (isFail(r)) gagal(r.kode);
        else bilang(t.terkirim);
        s.muat();
    };
    const post = async (aksi: string, isiPost: object, teks?: string) => {
        const r = await recPost<{ ok: true }>(aksi, { stage: M, id, ...isiPost });
        if (isFail(r))
            bilang(
                r.kode === ("sudah_susulan" as string)
                    ? umum.kasusSudahSusulan
                    : (t.errKirim[r.kode] ?? w.err[r.kode] ?? umum.gagal),
                "danger",
            );
        else if (teks) bilang(teks);
        s.muat();
    };

    const alasan =
        kasus?.kind === "telat"
            ? t.telat(kasus.minutes ?? 0, tpl.late)
            : kasus?.kind !== "absen"
              ? kasus && teksKasus(lang, kasus.note, d.makeup, M)
              : kasus.status === "gugur"
                ? t.absen
                : t.izin(
                      bi(ajar.alasan.find((x) => x.key === kasus.why)?.label ?? { id: "-", en: "-" }, lang),
                      d.makeup && tgl(d.makeup, lang),
                  );
    const status = lihat
        ? L.viewOnly
        : d.sent
          ? L.sentAt(wib(d.sent.at).jam)
          : d.locked || d.tahap
            ? w.sheet.locked
            : (statusSimpan(lang, s) ?? (d.shared ? umum.sendiri : L.empty));

    return (
        <div className="pan-lw" ref={akar}>
            {balik}
            <header className="pan-lw__kepala">
                <div>
                    <h2>{d.candidate.nama}</h2>
                    <p className="small pan-lw__siapa">
                        {[
                            d.candidate.kode ?? d.candidate.nim,
                            d.candidate.kelas,
                            ...(d.slot
                                ? [
                                      d.slot.room,
                                      `${tgl(wib(d.slot.startsAt).tanggal, lang)}, ${WV[lang].jam(wib(d.slot.startsAt).jam, wib(d.slot.endsAt).jam)}`,
                                  ]
                                : [umum.tanpaJadwal]),
                        ].join(" · ")}
                    </p>
                    <p className="flex flex-wrap items-center gap-2 mt-1">
                        {d.varian && (
                            <span className="pan-mghuruf" title={`${t.varian} ${d.varian.huruf}`}>
                                {d.varian.huruf}
                            </span>
                        )}
                        {d.slot && (
                            <Datang
                                lang={lang}
                                c={{
                                    id,
                                    nama: d.candidate.nama,
                                    here: d.here,
                                    case: tutupKasus || kasus?.status !== "susulan" ? kasus : null,
                                }}
                                mulai={d.slot.startsAt}
                                eventId={d.slot.eventId}
                                aturan={tpl as AturanDatang}
                                boleh={tulis && wib(d.slot.startsAt).tanggal === hariIni}
                                hadir
                                refresh={s.muat}
                            />
                        )}
                        {d.pair.map((p) => (
                            <Badge key={p.nim} tone={p.nim === d.me ? "accent" : "muted"}>
                                {p.kode}
                            </Badge>
                        ))}
                        {d.mine.editedAt && (
                            <span className="small">
                                {ED[lang].mark(fmtEdit(d.mine.editedAt, lang), d.mine.edits || 1)}
                            </span>
                        )}
                    </p>
                </div>
                <div className="flex flex-wrap items-start gap-3">
                    <Berkas lang={lang} files={d.files} />
                    {lihat && d.penuh && !d.locked && !d.tahap && !d.sent && (
                        <button type="button" className="btn" onClick={bolehkan}>
                            <PencilSimpleIcon aria-hidden="true" />
                            {umum.ubah}
                        </button>
                    )}
                    {!tutupKasus &&
                        !d.sent &&
                        (d.shared?.startedAt ? (
                            <Jam lang={lang} s={s} tulis={tulis} />
                        ) : (
                            tulis && (
                                <button
                                    type="button"
                                    className="btn btn--primary"
                                    onClick={() => void post("iv-sheet-save", { shared: { start: true } })}
                                >
                                    {t.mulai}
                                </button>
                            )
                        ))}
                </div>
            </header>
            {s.keadaan === "ditolak" && (
                <div className="pan-catat" role="alert">
                    <WarningIcon aria-hidden="true" />
                    <span>
                        {umum.ditolak(
                            t.kenapa[s.alasan ?? ""] ?? umum.kenapa[s.alasan as "tanpa_hak"] ?? umum.kenapa.lain,
                        )}
                    </span>
                </div>
            )}
            {d.sent && (
                <div className="pan-catat pan-lmterkirim" data-nada="baru">
                    <CheckCircleIcon aria-hidden="true" />
                    <span>
                        <b>{t.dikirim(d.sent.by, tgl(wib(d.sent.at).tanggal, lang), wib(d.sent.at).jam)}</b>{" "}
                        {!d.locked && !d.tahap && t.siapaBuka}
                    </span>
                    {bebas && d.penuh && (
                        <button
                            type="button"
                            className="btn btn--small"
                            onClick={() => void post("iv-sheet-reopen", {}, t.terbuka)}
                        >
                            {t.bukaLagi}
                        </button>
                    )}
                </div>
            )}
            {(d.locked || d.tahap) && (
                <div className="pan-catat">
                    <WarningIcon aria-hidden="true" />
                    <span>{d.locked ? t.terkunci : t.tahap}</span>
                </div>
            )}
            {tutupKasus ? (
                <section className="card pan-lmkasus" data-nada={kasus.status}>
                    <h3>
                        <WarningIcon aria-hidden="true" />
                        {kasus.status === "gugur" ? t.gugur(nama) : t.susulan(nama)}
                    </h3>
                    <p>{alasan}</p>
                    {bebas && (
                        <div className="acts">
                            {kasus.status === "susulan" && geser && (
                                <button
                                    type="button"
                                    className="btn btn--primary"
                                    onClick={() =>
                                        bukaBagian("plotting", null, {
                                            plt: M,
                                            pl: "susulan",
                                            lembar: null,
                                            langkah: null,
                                            lihat: null,
                                            dari: null,
                                        })
                                    }
                                >
                                    {t.aturSusulan}
                                </button>
                            )}
                            <button type="button" className="btn" onClick={() => void post("iv-case-clear", {})}>
                                {t.bukaLembar}
                            </button>
                        </div>
                    )}
                </section>
            ) : (
                <>
                    <div className="pan-lmdua" data-acuan={lebar || undefined}>
                        <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
                            <Tabs
                                label={t.bagianAria}
                                value={kini}
                                onChange={pindah}
                                tabs={bagian.map((b) => {
                                    const n =
                                        lihat || d.sent
                                            ? 0
                                            : b === "ajar"
                                              ? kosong.length
                                              : b === "kedua"
                                                ? terbuka.length
                                                : b === "hasil" && !isi.verdict
                                                  ? 1
                                                  : 0;
                                    return { id: b, label: t.bagian[b], ...(n > 0 && { n }) };
                                })}
                            />
                            {kini === "ajar" ? (
                                <Ajar lang={lang} s={s} tulis={tulis} draf={draf} setDraf={setDraf} />
                            ) : kini === "kedua" ? (
                                <Kedua lang={lang} s={s} tulis={tulis} />
                            ) : kini === "hasil" ? (
                                <Hasil
                                    lang={lang}
                                    s={s}
                                    tulis={tulis}
                                    galat={isi.verdict ? null : galat}
                                    kurang={tulis && daftar.length > 0 && sudahDilihat ? daftar : null}
                                />
                            ) : (
                                <Acuan lang={lang} d={d} />
                            )}
                        </div>
                        {lebar && <Acuan lang={lang} d={d} />}
                    </div>
                    <div className="savebar pan-lwbar">
                        <span role="status">{status}</span>
                        <span className="acts">
                            {ke > 0 && (
                                <button type="button" className="btn" onClick={() => pindah(BAGIAN[ke - 1]!)}>
                                    <ArrowLeftIcon aria-hidden="true" />
                                    {t.bagian[BAGIAN[ke - 1]!]}
                                </button>
                            )}
                            {ke >= 0 && ke < BAGIAN.length - 1 && (
                                <button
                                    type="button"
                                    className="btn btn--primary"
                                    onClick={() => pindah(BAGIAN[ke + 1]!)}
                                >
                                    {t.bagian[BAGIAN[ke + 1]!]}
                                    <ArrowRightIcon aria-hidden="true" />
                                </button>
                            )}
                            {kini === "hasil" &&
                                tulis &&
                                d.penguji &&
                                (!kosong.length && isi.verdict && !daftar.length ? (
                                    <HoldButton label={L.sendHold} utama onHeld={() => void kirim()} />
                                ) : (
                                    <button type="button" className="btn btn--primary" onClick={() => void kirim()}>
                                        {isi.verdict && !kosong.length && sudahDilihat ? t.kirimCatatan : t.kirim}
                                    </button>
                                ))}
                        </span>
                    </div>
                </>
            )}
            {tanya && (
                <Confirm
                    title={L.unsavedTitle}
                    body={L.unsavedBody}
                    no={umum.tetap}
                    yes={L.closeAnyway}
                    danger
                    onYes={tutup}
                    onNo={() => setTanya(false)}
                    lang={lang}
                />
            )}
        </div>
    );
}
