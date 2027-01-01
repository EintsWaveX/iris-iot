/**
 * Kelola TP › Buat Soal TP: one module's bank (one to five variants of ten questions with parts and keys, in three languages) and its final set, each number drawn from
 * a variant. The edits live here as one draft over the bank they started from: a newer save by somebody else is caught and offered, never overwritten unseen, and what
 * Praktikan may already have read asks first.
 */
import { useMemo, useRef, useState } from "react";
import { ArrowCounterClockwiseIcon, FileTextIcon, PencilSimpleIcon, WarningIcon } from "@phosphor-icons/react";
import { postJson, useMe } from "../../lib/app";
import { useTahanPergi } from "../../lib/belum-simpan";
import { jamServer } from "../../lib/jam";
import type { Lang } from "../../lib/kelas";
import { acakPilih, KODE_VARIAN, nomorBeda, type BahasaTp } from "../../lib/tp";
import { BATAS_SIMPAN, buangVarian, kosongPertama, sama, type DrafTp } from "../../lib/tp-editor";
import { ModulPick } from "../console/home/Luncur";
import { useJaga, type Jaga } from "../schedule/v2/fokus";
import { usePaket, waktuPanjang, type PaketData } from "../tp/shared";
import { TPS } from "../tp/tpStrings";
import Confirm from "../v2/Confirm";
import StateView from "../v2/StateView";
import Tabs from "../v2/Tabs";
import Bentrok from "./Bentrok";
import { KT } from "./kelolaStrings";
import LoadView from "../v2/LoadView";
import SaveBar from "../v2/SaveBar";
import SoalAkhir from "./SoalAkhir";
import SoalEditor from "./SoalEditor";

type Paket = PaketData["paket"];
interface Jawab {
    ok: boolean;
    versi?: number;
    kode?: string;
    terbaru?: Paket;
}

const SEMUA_MODUL = [1, 2, 3, 4];
const drafDari = ({ varian, pilih, petunjuk }: Paket): DrafTp => ({ varian, pilih, petunjuk });
const kirimTp = (aksi: string, body: unknown) =>
    postJson<Jawab>(`/api/tp/${aksi}`, body).catch((): Jawab => ({ ok: false }));

export default function SoalTab({
    lang,
    modul,
    onModul,
    jaga,
}: {
    lang: Lang;
    modul: number;
    onModul: (m: number) => void;
    jaga: React.RefObject<Jaga | null>;
}) {
    const t = TPS[lang];
    const k = KT[lang];
    const me = useMe();
    const pk = usePaket(modul);
    const paket = pk.data?.paket.modul === modul ? pk.data.paket : null;
    /** The bank as it is now: a picture may finish loading after a save, or after another module was picked. */
    const kini = useRef(paket);
    kini.current = paket;
    /** My unsaved bank and the one it started from; null follows the server. */
    const [kerja, setKerja] = useState<{ dasar: Paket; draf: DrafTp } | null>(null);
    const [bagian, setBagian] = useState("editor");
    const [vi, setVi] = useState(0);
    const [no, setNo] = useState(1);
    const [bahasa, setBahasa] = useState<BahasaTp>(lang);
    const [sibuk, setSibuk] = useState(false);
    /** "Praktikan may have read this set": answered with yes or no. */
    const [dibuka, setDibuka] = useState<((ya: boolean) => void) | null>(null);
    /** Somebody saved first. `timpa`: how mine goes over theirs; "simpan" still has every check of a save before it. */
    const [bentrok, setBentrok] = useState<{
        terbaru: Paket;
        timpa: false | "kirim" | "simpan";
    } | null>(null);
    const [tanya, setTanya] = useState<"varian" | { bawaanDari: number } | null>(null);

    const draf = kerja?.draf ?? (paket && drafDari(paket));
    const beda = useMemo(() => (draf ? nomorBeda(draf.varian) : []), [draf?.varian]);

    const ubah = (f: (d: DrafTp) => DrafTp) =>
        setKerja((x) => {
            const dasar = x?.dasar ?? kini.current;
            if (dasar?.modul !== modul) return x;
            const baru = f(x?.draf ?? drafDari(dasar));
            return sama(baru, drafDari(dasar)) ? null : { dasar, draf: baru };
        });

    /** The bank as saved just now, before the next read brings it. */
    const tersimpan = (isi: DrafTp, versi: number) => {
        const baru: Paket = {
            ...paket!,
            ...isi,
            versi,
            bawaan: false,
            diubahOleh: { kode: me?.kode ?? "", nama: me?.nama ?? "" },
            diubahPada: new Date(jamServer()).toISOString(),
        };
        pk.ubah((d) => d && { ...d, paket: baru });
        pk.refresh();
        return baru;
    };

    const sudahDibaca = pk.data?.keadaan === "buka" || pk.data?.keadaan === "tutup";
    const bolehGantiSet = () => (sudahDibaca ? new Promise<boolean>((r) => setDibuka(() => r)) : Promise.resolve(true));

    async function kirim(versi: number): Promise<boolean> {
        if (!kerja) return true;
        const isi = kerja.draf;
        setSibuk(true);
        const r = await kirimTp("paket", { modul, versi, ...isi });
        setSibuk(false);
        if (r.ok) {
            const dasar = tersimpan(isi, r.versi!);
            // What was typed while it was on its way stays, over the saved bank.
            setKerja((x) => (x && !sama(x.draf, isi) ? { dasar, draf: x.draf } : null));
            window.Toast?.show(t.disimpan, "ok");
            return true;
        }
        if (r.terbaru) setBentrok({ terbaru: r.terbaru, timpa: "kirim" });
        else window.Toast?.show(r.kode === "tidak_berhak" ? t.hanyaLihatSoal : t.gagal, "warn");
        return false;
    }

    async function simpan(versi = kerja?.dasar.versi): Promise<boolean> {
        if (!kerja) return true;
        const kosong = kosongPertama(kerja.draf.varian);
        if (kosong) {
            setBagian("editor");
            setVi(kosong.varian);
            setBahasa(kosong.bahasa);
            setNo(kosong.no);
            window.Toast?.show(t.wajibIsi(kosong.no, t.bahasaNama[kosong.bahasa]), "warn");
            return false;
        }
        if (JSON.stringify(kerja.draf).length > BATAS_SIMPAN) {
            window.Toast?.show(k.terlaluBesar, "warn");
            return false;
        }
        return (await bolehGantiSet()) && kirim(versi!);
    }

    /** Another choice of variants: part of the draft when there is one, else saved at once. */
    async function gantiPilih(pilih: number[], pesan: string) {
        if (kerja) return ubah((d) => ({ ...d, pilih }));
        if (!paket || !(await bolehGantiSet())) return;
        setSibuk(true);
        const r = await kirimTp("pilih", { modul, versi: paket.versi, pilih });
        setSibuk(false);
        if (r.ok) {
            const dasar = tersimpan({ ...drafDari(paket), pilih }, r.versi!);
            setKerja((x) => x && { dasar, draf: { ...x.draf, pilih } });
            window.Toast?.show(pesan, "ok");
        } else if (r.terbaru) setBentrok({ terbaru: r.terbaru, timpa: false });
        else window.Toast?.show(t.gagal, "warn");
    }

    async function keBawaan(versi: number) {
        setSibuk(true);
        const r = await kirimTp("bawaan", { modul, versi });
        setSibuk(false);
        setTanya(null);
        if (r.ok) {
            setKerja(null);
            setVi(0);
            pk.refresh();
            window.Toast?.show(t.dikembalikan, "ok");
        } else if (r.terbaru) setBentrok({ terbaru: r.terbaru, timpa: false });
        else window.Toast?.show(t.gagal, "warn");
    }

    const muatTerbaru = (terbaru: Paket) => {
        pk.ubah((d) => d && { ...d, paket: terbaru });
        setKerja(null);
        setBentrok(null);
    };

    useTahanPergi(kerja !== null);
    useJaga(jaga, kerja ? { body: k.soalBelum(modul), simpan } : null);

    const pilihModul = <ModulPick lang={lang} terbuka={SEMUA_MODUL} modul={modul} onModul={onModul} />;
    if (!draf || !paket || !pk.data)
        return (
            <>
                {pilihModul}
                <LoadView lang={lang} poll={pk} loading={KT[lang].memuat} failed={KT[lang].gagalMuat} />
            </>
        );
    if (!pk.data.bolehUbah) return <StateView kind="forbidden" title={k.tanpaHak} />;

    const v = Math.min(vi, draf.varian.length - 1);
    return (
        <>
            {pilihModul}
            <div className="ktp18__sub">
                <Tabs
                    label={t.bagian}
                    tabs={[
                        { id: "editor", label: t.tabEditor, icon: <PencilSimpleIcon aria-hidden="true" /> },
                        { id: "akhir", label: t.tabHasil, icon: <FileTextIcon aria-hidden="true" /> },
                    ]}
                    value={bagian}
                    onChange={setBagian}
                    panels
                />
            </div>
            {kerja && paket.versi !== kerja.dasar.versi && (
                <div className="gbanner gbanner--warn">
                    <WarningIcon aria-hidden="true" />
                    <span>{t.adaBaru(paket.diubahOleh?.kode ?? "-")}</span>
                    <button
                        type="button"
                        className="btn btn--small"
                        onClick={() => setBentrok({ terbaru: paket, timpa: "simpan" })}
                    >
                        {t.muat}
                    </button>
                </div>
            )}
            <div
                className="grid grid-cols-[minmax(0,1fr)]"
                id={`p-${bagian}`}
                role="tabpanel"
                aria-labelledby={`t-${bagian}`}
            >
                {bagian === "editor" ? (
                    <section className="card" aria-labelledby="ktp-ed">
                        <div className="card__head">
                            <div>
                                <h2 id="ktp-ed">{t.soalTpH(modul)}</h2>
                                <p className="small">
                                    {paket.bawaan
                                        ? t.bawaanBelumDiubah
                                        : t.tersimpanOleh(
                                              paket.diubahOleh?.kode ?? "-",
                                              paket.diubahPada ? waktuPanjang(paket.diubahPada, lang) : "",
                                          )}
                                </p>
                            </div>
                            {!paket.bawaan && (
                                <button
                                    type="button"
                                    className="btn btn--ghost"
                                    disabled={sibuk}
                                    onClick={() => setTanya({ bawaanDari: paket.versi })}
                                >
                                    <ArrowCounterClockwiseIcon aria-hidden="true" />
                                    {t.kembalikan}
                                </button>
                            )}
                        </div>
                        <SoalEditor
                            lang={lang}
                            draf={draf}
                            beda={beda}
                            ubah={ubah}
                            vi={v}
                            onVi={setVi}
                            no={no}
                            onNo={setNo}
                            bahasa={bahasa}
                            onBahasa={setBahasa}
                            onHapusVarian={() => setTanya("varian")}
                        />
                    </section>
                ) : (
                    <SoalAkhir
                        lang={lang}
                        modul={modul}
                        draf={draf}
                        beda={beda}
                        bahasa={bahasa}
                        data={pk.data}
                        kotor={kerja !== null}
                        sibuk={sibuk}
                        onAcak={() => void gantiPilih(acakPilih(draf.varian, draf.pilih), t.diacak)}
                        onPilih={(n, i) =>
                            void gantiPilih(
                                draf.pilih.map((x, j) => (j === n - 1 ? i : x)),
                                t.disimpan,
                            )
                        }
                    />
                )}
            </div>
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
            {dibuka && (
                <Confirm
                    title={t.sudahDibukaH}
                    body={t.sudahDibukaBody}
                    no={t.batal}
                    yes={t.tetapUbah}
                    lang={lang}
                    onNo={() => (dibuka(false), setDibuka(null))}
                    onYes={() => (dibuka(true), setDibuka(null))}
                />
            )}
            {tanya === "varian" && (
                <Confirm
                    title={t.hapusVarianH(KODE_VARIAN[v]!)}
                    body={t.hapusVarianBody}
                    no={t.batal}
                    yes={t.hapus}
                    danger
                    lang={lang}
                    onNo={() => setTanya(null)}
                    onYes={() => {
                        ubah((d) => buangVarian(d, v));
                        setVi(0);
                        setTanya(null);
                    }}
                />
            )}
            {typeof tanya === "object" && tanya && (
                <Confirm
                    title={t.kembalikanH}
                    body={sudahDibaca ? `${t.kembalikanBody} ${t.sudahDibukaBody}` : t.kembalikanBody}
                    no={t.batal}
                    yes={t.kembalikan}
                    danger
                    busy={sibuk}
                    lang={lang}
                    onNo={() => setTanya(null)}
                    onYes={() => void keBawaan(tanya.bawaanDari)}
                />
            )}
            {bentrok && (
                <Bentrok
                    lang={lang}
                    oleh={bentrok.terbaru.diubahOleh?.kode ?? "-"}
                    onBatal={() => setBentrok(null)}
                    onMuat={() => muatTerbaru(bentrok.terbaru)}
                    onTimpa={
                        bentrok.timpa
                            ? () => {
                                  setBentrok(null);
                                  void (bentrok.timpa === "simpan" ? simpan : kirim)(bentrok.terbaru.versi);
                              }
                            : undefined
                    }
                />
            )}
        </>
    );
}
