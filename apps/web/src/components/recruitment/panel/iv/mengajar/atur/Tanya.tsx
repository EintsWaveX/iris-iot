/** What Mengajar asks: the groups of Tahap Kedua with their rule, and the modules shown beside the sheet. */
import { useRef, useState, type ReactNode } from "react";
import { DownloadSimpleIcon, PlusIcon } from "@phosphor-icons/react";
import { useMinWidth } from "../../../../../../lib/hooks";
import type { Lang } from "../../../../../../lib/language";
import {
    idBaru,
    sortByGroups,
    type IvGroup,
    type IvQuestion,
    type IvTemplate,
} from "../../../../../../lib/recruitment/interview/interview";
import type { Ajar, IsiModul } from "../../../../../../lib/recruitment/interview/teaching";
import { useUrlText } from "../../../../../../lib/recruitment/url-state";
import StateView from "../../../../../ui/StateView";
import { bilang } from "../../../jadwal/bantu";
import { bi } from "../../ivStrings";
import { unduhTemplate } from "../../templateDocx";
import { TP } from "../../templateStrings";
import AturDialog from "../../wawancara/aturan/AturDialog";
import DwiBahasa, { tukar } from "../../wawancara/DwiBahasa";
import { sama, ubahForm, type Form } from "../../wawancara/form";
import { FK } from "../../wawancara/formKata";
import KelompokDialog from "../../wawancara/tanya/KelompokDialog";
import SoalDialog, { muncul } from "../../wawancara/tanya/SoalDialog";
import { LK } from "../lembar/lembarKata";
import { AK } from "./aturKata";
import GrupDialog from "./GrupDialog";
import IsiDialog from "./IsiDialog";
import OrderButtons from "../../../../../ui/OrderButtons";

const M = "mengajar";
type Modul = Ajar["modul"][number];
type Buka = "kelompok" | "modul" | "aturan" | "baru" | { soal: IvQuestion } | { isi: IsiModul };
/** The form with the lines of one module changed; null when that module is gone. */
const denganIsi = (t: IvTemplate, key: string, f: (isi: IsiModul[]) => IsiModul[] | null): IvTemplate | null => {
    const m = t.ajar!.modul.find((x) => x.key === key),
        isi = m && f(m.isi);
    return isi ? { ...t, ajar: { ...t.ajar!, modul: t.ajar!.modul.map((x) => (x === m ? { ...x, isi } : x)) } } : null;
};

export default function Tanya({ lang, form }: { lang: Lang; form: Form }) {
    const f = form.t!,
        modul = f.ajar!.modul,
        { bisa, segar } = form,
        t = FK[lang],
        s = t.tanya,
        a = AK[lang].tanya,
        lebar = useMinWidth(1100);
    const [pilih, setPilih] = useUrlText("kelompok"),
        [daftar, setDaftar] = useState(false),
        [dialog, setDialog] = useState<Buka | null>(null);
    const antre = useRef(Promise.resolve());
    // Without groups the first module; `m:` keeps a module apart from a group of the same key.
    const m = modul.find((x) => `m:${x.key}` === pilih) ?? (f.groups.length ? undefined : modul[0]),
        g = m ? undefined : (f.groups.find((x) => x.key === pilih) ?? f.groups[0]);
    const soal = f.questions.filter((q) => q.g === g?.key),
        tutup = () => setDialog(null);

    /** Quick presses wait for each other. */
    const ubah = (x: (k: IvTemplate) => IvTemplate | null) => {
        const r = antre.current.then(async () => {
            const r = await ubahForm(M, x);
            if (r !== "ok") bilang(r === "basi" ? t.basi : t.gagal, "danger");
            segar();
            return r === "ok";
        });
        antre.current = r.then(() => undefined);
        return r;
    };
    const geserSoal = (id: string, arah: -1 | 1) =>
        void ubah((k) => {
            const i = k.questions.findIndex((q) => q.id === id),
                j = i + arah;
            return i < 0 || k.questions[j]?.g !== k.questions[i]!.g
                ? null
                : { ...k, questions: tukar(k.questions, i, j) };
        });
    const geserIsi = (x: IsiModul, arah: -1 | 1) =>
        void ubah((k) =>
            denganIsi(k, m!.key, (isi) => {
                const i = isi.findIndex((y) => sama(y, x));
                return i < 0 || !isi[i + arah] ? null : tukar(isi, i, i + arah);
            }),
        );
    async function simpanIsi(lama: IsiModul | null, x: IsiModul): Promise<true | string> {
        const r = await ubahForm(M, (k) =>
            denganIsi(k, m!.key, (isi) => {
                const i = lama ? isi.findIndex((y) => sama(y, lama)) : isi.length;
                return i < 0 ? null : isi.toSpliced(i, 1, x);
            }),
        );
        if (r !== "ok") return r === "basi" ? t.basi : t.gagal;
        segar();
        bilang(t.disimpan);
        return true;
    }
    async function hapusIsi(x: IsiModul) {
        const key = m!.key;
        let di = 0;
        const jadi = await ubah((k) =>
            denganIsi(k, key, (isi) => {
                di = isi.findIndex((y) => sama(y, x));
                return di < 0 ? null : isi.toSpliced(di, 1);
            }),
        );
        if (!jadi) return;
        tutup();
        bilang(a.isiDihapus, "ok", () => void ubah((k) => denganIsi(k, key, (isi) => isi.toSpliced(di, 0, x))));
    }

    const tombol = (kunci: string, nama: string, n: number) => (
        <li key={kunci}>
            <button
                type="button"
                aria-current={kunci === (m ? `m:${m.key}` : g?.key) ? "step" : undefined}
                onClick={() => {
                    setDaftar(false);
                    setPilih(kunci);
                }}
            >
                <b>{nama}</b>
                <span className="small num">{n}</span>
            </button>
        </li>
    );
    const kelompok = (
        <>
            <h3>{a.kedua}</h3>
            <ul>
                {f.groups.map((x) => tombol(x.key, bi(x.label, lang), f.questions.filter((q) => q.g === x.key).length))}
            </ul>
            <h3>{a.modul}</h3>
            <ul>{modul.map((x) => tombol(`m:${x.key}`, bi(x.judul, lang), x.isi.length))}</ul>
        </>
    );
    const baris = (
        key: string | number,
        nama: string,
        isi: ReactNode,
        buka: () => void,
        geser: (arah: -1 | 1) => void,
        i: number,
        n: number,
    ) => (
        <li key={key} className="pan-tny__s">
            {bisa ? (
                <button type="button" className="row11" onClick={buka}>
                    {isi}
                </button>
            ) : (
                <span className="row11">{isi}</span>
            )}
            {bisa && (
                <span className="acts">
                    <OrderButtons lang={lang} name={nama} index={i} count={n} onMove={geser} />
                </span>
            )}
        </li>
    );
    const kini = m ? bi(m.judul, lang) : g && bi(g.label, lang),
        jumlah = m ? m.isi.length : soal.length;
    const aturan = (x: IvGroup) =>
        [
            x.aturan !== undefined && LK[lang].aturan(x.aturan),
            x.only && muncul(lang)[x.only],
            x.catatan && bi(x.catatan, lang),
        ]
            .filter(Boolean)
            .join(" · ");
    return (
        <div className="pan-tny">
            <div className="pan-tny__atas">
                <p className="small">{a.sub}</p>
                <span className="acts">
                    <button type="button" className="btn" onClick={() => unduhTemplate(f, M, lang)}>
                        <DownloadSimpleIcon aria-hidden="true" />
                        {s.docx}
                    </button>
                    {bisa && (
                        <>
                            <button type="button" className="btn" onClick={() => setDialog("kelompok")}>
                                {s.aturKelompok}
                            </button>
                            <button type="button" className="btn" onClick={() => setDialog("modul")}>
                                {a.aturModul}
                            </button>
                            {kini !== undefined && (
                                <button
                                    type="button"
                                    className="btn btn--primary"
                                    disabled={m ? m.isi.length >= 40 : f.questions.length >= 120}
                                    onClick={() => setDialog("baru")}
                                >
                                    <PlusIcon aria-hidden="true" />
                                    {m ? a.tambahIsi : s.tambah}
                                </button>
                            )}
                        </>
                    )}
                </span>
            </div>
            {kini === undefined ? (
                <div className="pan-kosong">
                    <StateView kind="empty" title={s.tanpa} body={s.tanpaIsi} />
                </div>
            ) : (
                <div className="grid gap-5 items-start desktop:grid-cols-[17rem_minmax(0,1fr)] wide:grid-cols-[20rem_minmax(0,1fr)]">
                    {lebar ? (
                        <nav className="card pan-lwdaf" aria-label={s.kelompok}>
                            {kelompok}
                        </nav>
                    ) : (
                        <details
                            className="card pan-lipat pan-lwdaf"
                            open={daftar}
                            onToggle={(e) => setDaftar(e.currentTarget.open)}
                        >
                            <summary>
                                {kini} <span className="small num">{jumlah}</span>
                            </summary>
                            {kelompok}
                        </details>
                    )}
                    <section className="card" aria-label={kini}>
                        <div className="card__head">
                            <h3>{kini}</h3>
                            {bisa && g && (
                                <button type="button" className="btn btn--small" onClick={() => setDialog("aturan")}>
                                    {a.ubahAturan}
                                </button>
                            )}
                        </div>
                        {g && <p className="small">{aturan(g)}</p>}
                        {!jumlah ? (
                            <StateView kind="empty" title={m ? a.kosongModul : s.kosong} />
                        ) : (
                            <ol className="m-0 p-0 list-none grid">
                                {m
                                    ? m.isi.map((x, i) => {
                                          const jenis = "kode" in x ? "kode" : "tanya" in x ? "tanya" : "teks",
                                              teks = "kode" in x ? x.kode : bi("tanya" in x ? x.tanya : x.teks, lang);
                                          return baris(
                                              i,
                                              `${a[jenis]} ${i + 1}`,
                                              <>
                                                  <b data-kode={jenis === "kode" || undefined}>{teks}</b>
                                                  <span className="small">{a[jenis]}</span>
                                              </>,
                                              () => setDialog({ isi: x }),
                                              (arah) => geserIsi(x, arah),
                                              i,
                                              jumlah,
                                          );
                                      })
                                    : soal.map((q, i) =>
                                          baris(
                                              q.id,
                                              bi(q.t, lang),
                                              <>
                                                  <b>{bi(q.t, lang)}</b>
                                                  {(q.prio || q.only || q.h) && (
                                                      <span className="small">
                                                          {[
                                                              q.prio && TP[lang].wb.prios[q.prio],
                                                              q.only && muncul(lang)[q.only],
                                                              q.h && bi(q.h, lang),
                                                          ]
                                                              .filter(Boolean)
                                                              .join(" · ")}
                                                      </span>
                                                  )}
                                              </>,
                                              () => setDialog({ soal: q }),
                                              (arah) => geserSoal(q.id, arah),
                                              i,
                                              jumlah,
                                          ),
                                      )}
                            </ol>
                        )}
                    </section>
                </div>
            )}
            {dialog === "kelompok" && <KelompokDialog lang={lang} t={f} segar={segar} tutup={tutup} />}
            {dialog === "modul" && (
                <AturDialog
                    lang={lang}
                    judul={a.aturModul}
                    sub={a.modulSub}
                    lebar
                    t={f}
                    kunci={["modul"]}
                    segar={segar}
                    tutup={tutup}
                >
                    {(x, set) => (
                        <DwiBahasa<Modul & { label: Modul["judul"] }>
                            lang={lang}
                            nama={a.aturModul}
                            nilai={x.modul.map((y) => ({ ...y, label: y.judul }))}
                            ubah={(n) => set({ modul: n.map(({ label, ...y }) => ({ ...y, judul: label })) })}
                            baru={() => ({
                                key: idBaru(
                                    "m",
                                    x.modul.map((y) => y.key),
                                ),
                                judul: { id: "", en: "" },
                                label: { id: "", en: "" },
                                isi: [],
                            })}
                            tambah={a.modulTambah}
                            panjang={160}
                            maks={12}
                            tahan={(y) => (y.isi.length ? a.modulIsi(y.isi.length) : undefined)}
                        />
                    )}
                </AturDialog>
            )}
            {dialog === "aturan" && g && <GrupDialog lang={lang} t={f} g={g} segar={segar} tutup={tutup} />}
            {m &&
                ((dialog === "baru" && (
                    <IsiDialog
                        lang={lang}
                        isi={null}
                        simpan={(x) => simpanIsi(null, x)}
                        hapus={async () => {}}
                        tutup={tutup}
                    />
                )) ||
                    (dialog && typeof dialog === "object" && "isi" in dialog && (
                        <IsiDialog
                            lang={lang}
                            isi={dialog.isi}
                            simpan={(x) => simpanIsi(dialog.isi, x)}
                            hapus={() => hapusIsi(dialog.isi)}
                            tutup={tutup}
                        />
                    )))}
            {g && (dialog === "baru" || (dialog && typeof dialog === "object" && "soal" in dialog)) && (
                <SoalDialog
                    lang={lang}
                    t={f}
                    q={dialog === "baru" ? null : dialog.soal}
                    g={g.key}
                    segar={segar}
                    tutup={tutup}
                    dihapus={(q, di) => {
                        tutup();
                        segar();
                        bilang(
                            s.dihapus,
                            "ok",
                            () =>
                                void ubah((k) =>
                                    k.questions.some((x) => x.id === q.id)
                                        ? k
                                        : sortByGroups({ ...k, questions: k.questions.toSpliced(di, 0, q) }),
                                ),
                        );
                    }}
                />
            )}
        </div>
    );
}
