/**
 * Kelola TP › Soal Kuis: the questions of the Module 4 quiz with their right answers, by type and in the two languages a class reads. Edits are one draft over the bank
 * they started from, as in Buat Soal TP. A game that has started keeps the questions it started with.
 */
import { useRef, useState } from "react";
import { PlusIcon, TrashIcon, WarningIcon } from "@phosphor-icons/react";
import { getJson, postJson } from "../../lib/app";
import { useTahanPergi } from "../../lib/unsaved";
import { bahasaKonten, type BahasaKonten, type Lang } from "../../lib/language";
import { BATAS_TEKS, cekSoal, isiBank, MAKS_SOAL } from "../../lib/quiz/question-bank";
import { usePoll } from "../../lib/hooks";
import { TIPE_SOAL, type SoalKuis, type TipeSoal } from "../../lib/quiz/types";
import { useJaga, type Jaga } from "../schedule/fokus";
import { waktuPanjang } from "../tp/shared";
import { TPS } from "../tp/tpStrings";
import Field from "../ui/Field";
import StateView from "../ui/StateView";
import Bentrok from "./Bentrok";
import { KT } from "./kelolaStrings";
import LoadView from "../ui/LoadView";
import SaveBar from "../ui/SaveBar";
import { Paged } from "../ui/Pager";

interface Bank {
    soal: SoalKuis[];
    pada: string | null;
    oleh: string | null;
}
type Jawab = ({ ok: true } & Bank) | { ok: false; kode?: string; terbaru?: Bank };

const BAHASA = ["id", "en"] as const;
const BENAR_SALAH = { id: ["Benar", "Salah"], en: ["True", "False"] };
const EMPAT = { id: ["", "", "", ""], en: ["", "", "", ""] };
const soalBaru = (tipe: TipeSoal): SoalKuis => ({
    id: crypto.randomUUID(),
    tipe,
    nomor: 0,
    benar: 0,
    teks: { id: "", en: "" },
    pilihan: EMPAT,
    penjelasan: { id: "", en: "" },
});
const adaKosong = (s: SoalKuis, b: BahasaKonten) =>
    [s.teks[b], s.penjelasan[b], ...s.pilihan[b]].some((x) => !x.trim());

export default function KuisSoalTab({ lang, jaga }: { lang: Lang; jaga: React.RefObject<Jaga | null> }) {
    const t = TPS[lang];
    const k = KT[lang];
    const poll = usePoll(() => getJson<Bank>("/api/tp/kuis-soal"), 120_000, true, ["tp"]);
    /** My unsaved bank and the save it started from; null follows the server. */
    const [kerja, setKerja] = useState<{ pada: string | null; soal: SoalKuis[] } | null>(null);
    const [tipe, setTipe] = useState<TipeSoal>("A");
    const [buka, setBuka] = useState<string | null>(null);
    const [bahasa, setBahasa] = useState<BahasaKonten>(bahasaKonten(lang));
    const [sibuk, setSibuk] = useState(false);
    const [bentrok, setBentrok] = useState<Bank | null>(null);

    const bank = poll.data;
    const semua = kerja?.soal ?? bank?.soal ?? [];
    const isi = isiBank(semua);
    const daftar = semua.filter((s) => s.tipe === tipe);
    const kini = daftar.find((s) => s.id === buka) ?? daftar[0];

    const ubah = (f: (s: SoalKuis[]) => SoalKuis[]) =>
        setKerja((x) => {
            const dasar = x ?? bank!;
            const soal = f(dasar.soal);
            return dasar.pada === bank!.pada && JSON.stringify(soal) === JSON.stringify(bank!.soal)
                ? null
                : { pada: dasar.pada, soal };
        });

    async function simpan(pada = kerja?.pada ?? null): Promise<boolean> {
        if (!kerja) return true;
        const kurang = kerja.soal.find((s) => !cekSoal(s));
        if (kurang) {
            const nama = `${kurang.tipe}${kerja.soal.filter((s) => s.tipe === kurang.tipe).indexOf(kurang) + 1}`;
            const b = BAHASA.find((x) => adaKosong(kurang, x));
            setTipe(kurang.tipe);
            setBuka(kurang.id);
            if (b) setBahasa(b);
            window.Toast?.show(b ? k.kuis.kurang(nama, t.bahasaNama[b]) : k.kuis.kembar(nama), "warn");
            return false;
        }
        setSibuk(true);
        const r = await postJson<Jawab>("/api/tp/kuis-soal", { soal: kerja.soal, pada }).catch((): Jawab => ({
            ok: false,
        }));
        setSibuk(false);
        if (r.ok) {
            const dikirim = kerja.soal;
            poll.ubah(() => r);
            // What was typed while it was on its way stays, over the saved bank.
            setKerja((x) => (x && x.soal !== dikirim ? { pada: r.pada, soal: x.soal } : null));
            window.Toast?.show(t.disimpan, "ok");
            return true;
        }
        if (r.terbaru) setBentrok(r.terbaru);
        else window.Toast?.show(r.kode === "tidak_berhak" ? k.tanpaHak : t.gagal, "warn");
        return false;
    }

    useTahanPergi(kerja !== null);
    useJaga(jaga, kerja ? { body: k.kuis.belum, simpan: () => simpan() } : null);

    if (!bank) return <LoadView lang={lang} poll={poll} loading={KT[lang].memuat} failed={KT[lang].gagalMuat} />;
    const muatTerbaru = (b: Bank) => {
        poll.ubah(() => b);
        setKerja(null);
        setBentrok(null);
    };

    return (
        <>
            {kerja && bank.pada !== kerja.pada && (
                <div className="gbanner gbanner--warn">
                    <WarningIcon aria-hidden="true" />
                    <span>{t.adaBaru(bank.oleh ?? "-")}</span>
                    <button type="button" className="btn btn--small" onClick={() => setBentrok(bank)}>
                        {t.muat}
                    </button>
                </div>
            )}
            <section className="card" aria-labelledby="ktp-kuis-soal">
                <div className="card__head">
                    <div>
                        <h2 id="ktp-kuis-soal">{k.kuis.judul}</h2>
                        <p className="small">
                            {bank.pada
                                ? t.tersimpanOleh(bank.oleh ?? "-", waktuPanjang(bank.pada, lang))
                                : k.kuis.bawaan}{" "}
                            · {k.kuis.kapan}
                        </p>
                    </div>
                </div>
                <div className="ktp18__bar">
                    <div className="seg" role="group" aria-label={k.kuis.tipeSoal}>
                        {TIPE_SOAL.map((x) => (
                            <button key={x} type="button" aria-pressed={x === tipe} onClick={() => setTipe(x)}>
                                {k.kuis.tipe(x)} <span className="small mono">{isi[x]}</span>
                            </button>
                        ))}
                    </div>
                    <div className="seg" role="group" aria-label={t.bahasa}>
                        {BAHASA.map((b) => (
                            <button key={b} type="button" aria-pressed={b === bahasa} onClick={() => setBahasa(b)}>
                                {t.bahasaNama[b]}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-6 items-start pt-5 border-t border-hairline-faint desktop:grid-cols-[19rem_minmax(0,1fr)]">
                    <div className="ktp18__kiri">
                        <Paged items={daftar} id="kuis-soal" reset={[tipe]} size={10} lang={lang}>
                            {(hal, awal) => (
                                <ol className="ktp18__list" aria-label={k.kuis.tipe(tipe)}>
                                    {hal.map((s, i) => (
                                        <li key={s.id}>
                                            <button
                                                type="button"
                                                aria-pressed={s === kini}
                                                onClick={() => setBuka(s.id)}
                                            >
                                                <b className="mono">{awal + i + 1}</b>
                                                <span className="small truncate">{s.teks[bahasa]}</span>
                                                {!cekSoal(s) && (
                                                    <span className="small" data-tone="warn">
                                                        {k.kuis.belumLengkap}
                                                    </span>
                                                )}
                                            </button>
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </Paged>
                        <button
                            type="button"
                            className="btn btn--small"
                            disabled={semua.length >= MAKS_SOAL}
                            onClick={() => {
                                const s = soalBaru(tipe);
                                ubah((x) => [...x, s]);
                                setBuka(s.id);
                            }}
                        >
                            <PlusIcon aria-hidden="true" />
                            {k.kuis.tambah}
                        </button>
                    </div>
                    {kini ? (
                        <SatuSoal
                            key={kini.id}
                            lang={lang}
                            no={daftar.indexOf(kini) + 1}
                            s={kini}
                            bahasa={bahasa}
                            ubah={(x) => ubah((y) => y.map((s) => (s.id === kini.id ? { ...s, ...x } : s)))}
                            onHapus={
                                semua.length > 1 ? () => ubah((x) => x.filter((s) => s.id !== kini.id)) : undefined
                            }
                        />
                    ) : (
                        <StateView kind="empty" title={k.kuis.kosong(tipe)} />
                    )}
                </div>
            </section>
            {kerja && (
                <SaveBar
                    busy={sibuk}
                    discard={t.batalkan}
                    onDiscard={() => setKerja(null)}
                    save={t.simpan}
                    onSave={() => void simpan()}
                >
                    {t.belumDisimpan}
                </SaveBar>
            )}
            {bentrok && (
                <Bentrok
                    lang={lang}
                    oleh={bentrok.oleh ?? "-"}
                    onBatal={() => setBentrok(null)}
                    onMuat={() => muatTerbaru(bentrok)}
                    onTimpa={() => {
                        setBentrok(null);
                        void simpan(bentrok.pada);
                    }}
                />
            )}
        </>
    );
}

function SatuSoal(p: {
    lang: Lang;
    no: number;
    s: SoalKuis;
    bahasa: BahasaKonten;
    ubah: (x: Partial<SoalKuis>) => void;
    onHapus?: () => void;
}) {
    const { lang, no, s, bahasa, ubah } = p;
    const t = TPS[lang];
    const k = KT[lang];
    const dua = s.pilihan.id.length === 2;
    /** The four choices, kept while it is a true or false question. */
    const empat = useRef(dua ? { pilihan: EMPAT, benar: 0 } : s);
    const gantiJenis = (keDua: boolean) => {
        if (keDua === dua) return;
        if (keDua) empat.current = s;
        ubah(
            keDua ? { pilihan: BENAR_SALAH, benar: 0 } : { pilihan: empat.current.pilihan, benar: empat.current.benar },
        );
    };
    return (
        <div className="ktp18__ed">
            <div className="ktp18__edh">
                <h3>{`${k.kuis.tipe(s.tipe)} · ${k.soalKe(no)}`}</h3>
                <div className="seg" role="group" aria-label={k.kuis.jenis}>
                    <button type="button" aria-pressed={!dua} onClick={() => gantiJenis(false)}>
                        {k.kuis.empat}
                    </button>
                    <button type="button" aria-pressed={dua} onClick={() => gantiJenis(true)}>
                        {k.kuis.dua}
                    </button>
                </div>
                <button
                    type="button"
                    className="btn btn--ghost btn--small ml-auto"
                    disabled={!p.onHapus}
                    onClick={p.onHapus}
                >
                    <TrashIcon aria-hidden="true" />
                    {k.kuis.hapus}
                </button>
            </div>
            <Field label={t.teksSoal}>
                <textarea
                    rows={2}
                    maxLength={BATAS_TEKS.teks}
                    value={s.teks[bahasa]}
                    onChange={(e) => ubah({ teks: { ...s.teks, [bahasa]: e.target.value } })}
                />
            </Field>
            <fieldset className="ktp18__pil">
                <legend>{k.kuis.pilihan}</legend>
                <ol className="ktp18__parts">
                    {s.pilihan[bahasa].map((x, i) => (
                        <li key={i} data-benar={i === s.benar || undefined}>
                            <input
                                type="radio"
                                name="kuis-benar"
                                aria-label={k.kuis.benarKe(i + 1)}
                                checked={i === s.benar}
                                onChange={() => ubah({ benar: i })}
                            />
                            {dua ? (
                                <span>{x}</span>
                            ) : (
                                <textarea
                                    rows={1}
                                    maxLength={BATAS_TEKS.pilihan}
                                    value={x}
                                    aria-label={k.kuis.pilihanKe(i + 1)}
                                    onChange={(e) =>
                                        ubah({
                                            pilihan: {
                                                ...s.pilihan,
                                                [bahasa]: s.pilihan[bahasa].map((y, j) =>
                                                    j === i ? e.target.value : y,
                                                ),
                                            },
                                        })
                                    }
                                />
                            )}
                        </li>
                    ))}
                </ol>
            </fieldset>
            <Field label={k.kuis.penjelasan} hint={k.kuis.penjelasanHint}>
                <textarea
                    rows={3}
                    maxLength={BATAS_TEKS.penjelasan}
                    value={s.penjelasan[bahasa]}
                    onChange={(e) => ubah({ penjelasan: { ...s.penjelasan, [bahasa]: e.target.value } })}
                />
            </Field>
        </div>
    );
}
