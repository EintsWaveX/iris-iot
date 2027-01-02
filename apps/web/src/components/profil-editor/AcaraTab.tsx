/**
 * Profil Lab, Acara: a kind, its editions newest first, and one form: title, date, place and story, and the photos in Beranda's order with one
 * as the cover. An edition and its photos are saved together.
 */
import { useEffect, useState } from "react";
import { CaretLeftIcon, CaretRightIcon, PlusIcon, StarIcon, TrashIcon } from "@phosphor-icons/react";
import { tanggalPanjang } from "../../lib/app";
import {
    FOTO_PER_ACARA,
    JENIS_ACARA,
    TEKS_MAKS,
    bahasaKosong,
    isJenisAcara,
    sampulAcara,
    teksDi,
    type Acara,
    type FotoAcara,
    type JenisAcara,
    type ProfilData,
    type TeksTiga,
} from "../../lib/team/lab-profile";
import Confirm from "../ui/Confirm";
import Field from "../ui/Field";
import StateView from "../ui/StateView";
import { useForm } from "./draf";
import { E } from "./editorStrings";
import { BARU, Daftar, PilihFoto, FormSaveBar, TEKS_KOSONG, Tri, usePilihan, type TabProps } from "./fields";
import { tulis } from "./tulis";
import DateInput from "../ui/DateInput";

/** A photo not saved yet has no id. */
type FotoDraf = Omit<FotoAcara, "id"> & { id: number | null };
interface Isi {
    judul: TeksTiga;
    tempat: TeksTiga;
    ringkasan: TeksTiga;
    tanggal: string;
    foto: FotoDraf[];
    /** The cover, by its photo's address: it stays the cover wherever it moves. */
    sampul: string | null;
}
const KOSONG: Isi = {
    judul: TEKS_KOSONG,
    tempat: TEKS_KOSONG,
    ringkasan: TEKS_KOSONG,
    tanggal: "",
    foto: [],
    sampul: null,
};
const dari = (a: Acara): Isi => ({
    judul: a.judul,
    tempat: a.tempat,
    ringkasan: a.ringkasan,
    tanggal: a.tanggal,
    foto: a.foto,
    sampul: sampulAcara(a)?.besar ?? null,
});

/** The photos: moved by dragging or the arrows, one starred as the cover. */
function Album({
    lang,
    judul,
    foto,
    sampul,
    onFoto,
    onSampul,
}: {
    lang: TabProps["lang"];
    judul: string;
    foto: FotoDraf[];
    sampul: number;
    onFoto: (f: FotoDraf[]) => void;
    onSampul: (besar: string) => void;
}) {
    const t = E[lang];
    const [seret, setSeret] = useState<number | null>(null);
    const [di, setDi] = useState<number | null>(null);
    const [kabar, setKabar] = useState("");
    function pindah(a: number, b: number) {
        if (b < 0 || b >= foto.length || a === b) return;
        const x = foto.filter((_, i) => i !== a);
        x.splice(b, 0, foto[a]!);
        onFoto(x);
        setKabar(t.posisi(b + 1, foto.length));
    }
    const tutup = () => {
        setSeret(null);
        setDi(null);
    };
    return (
        <>
            <ul className="prof-foto">
                {foto.map((f, i) => (
                    <li
                        key={f.besar}
                        draggable
                        data-di={(di === i && seret !== i) || undefined}
                        onDragStart={(e) => {
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("text/plain", String(i));
                            setSeret(i);
                        }}
                        onDragOver={(e) => {
                            if (seret === null) return;
                            e.preventDefault();
                            if (di !== i) setDi(i);
                        }}
                        onDrop={(e) => {
                            e.preventDefault();
                            if (seret !== null) pindah(seret, i);
                            tutup();
                        }}
                        onDragEnd={tutup}
                    >
                        <img
                            src={f.kecil}
                            alt={`${judul} ${i + 1}`}
                            loading="lazy"
                            decoding="async"
                            draggable={false}
                        />
                        <span className="flex justify-between">
                            <button
                                type="button"
                                className="icon-btn icon-btn--sm"
                                aria-label={t.geserKiri}
                                title={t.geserKiri}
                                aria-disabled={i === 0 || undefined}
                                onClick={() => pindah(i, i - 1)}
                            >
                                <CaretLeftIcon aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                className="icon-btn icon-btn--sm"
                                aria-label={t.geserKanan}
                                title={t.geserKanan}
                                aria-disabled={i === foto.length - 1 || undefined}
                                onClick={() => pindah(i, i + 1)}
                            >
                                <CaretRightIcon aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                className="icon-btn icon-btn--sm"
                                aria-label={t.jadikanSampul}
                                title={i === sampul ? t.sampul : t.jadikanSampul}
                                aria-pressed={i === sampul}
                                onClick={() => onSampul(f.besar)}
                            >
                                <StarIcon weight={i === sampul ? "fill" : "regular"} aria-hidden="true" />
                            </button>
                            <button
                                type="button"
                                className="icon-btn icon-btn--sm"
                                aria-label={t.hapusFoto}
                                title={t.hapusFoto}
                                onClick={() => onFoto(foto.filter((_, j) => j !== i))}
                            >
                                <TrashIcon aria-hidden="true" />
                            </button>
                        </span>
                    </li>
                ))}
            </ul>
            <p className="sr" role="status">
                {kabar}
            </p>
        </>
    );
}

function Formulir(
    p: TabProps & {
        jenis: JenisAcara;
        x: Acara | null;
        hilang: boolean;
        tunggu: number | null;
        onBaru: (id: number) => void;
        onTutup: () => void;
    },
) {
    const { lang, jenis, x, jaga, muat } = p;
    const t = E[lang];
    const [hapus, setHapus] = useState(false);
    /** A deleted edition took its stored photos with it; only the ones not saved yet are left. */
    const ada = (i: Isi) => (p.hilang ? i.foto.filter((f) => f.id === null) : i.foto);
    const f = useForm<Isi>({
        lang,
        jaga,
        simpanan: x && dari(x),
        awal: KOSONG,
        periksa: (i) =>
            !i.tanggal ? t.tanggalWajib : [i.judul, i.tempat, i.ringkasan].some((b) => bahasaKosong(b).length),
        kirim: async ({ sampul, ...i }, dasar) => {
            const foto = ada({ ...i, sampul });
            const r = await tulis(lang, "acara-simpan", {
                ...(x ? { id: x.id, kenal: dasar.foto.flatMap((a) => a.id ?? []) } : p.tunggu ? { id: p.tunggu } : {}),
                ...i,
                jenis,
                sampul: Math.max(
                    0,
                    foto.findIndex((a) => a.besar === sampul),
                ),
                foto: foto.map(({ id, besar, kecil, alt }) => ({ id, besar, kecil, alt })),
            });
            if (r.ok && !x && r.id) p.onBaru(r.id);
            muat();
            return r;
        },
    });
    const { isi, set, dicoba } = f;
    const foto = ada(isi);
    const judul = teksDi(isi.judul, lang) || (jenis === "prestasi" ? t.prestasiBaru : t.edisiBaru);
    return (
        <section className="card prof-form" ref={f.ref} aria-labelledby="prof-h">
            <div className="card__head">
                <h2 id="prof-h">{judul}</h2>
                {x && (
                    <button
                        type="button"
                        className="btn btn--small btn--danger prof-hapus"
                        onClick={() => setHapus(true)}
                    >
                        {t.hapusEdisi}
                    </button>
                )}
            </div>
            {p.hilang && <p className="gbanner">{t.hilangE}</p>}
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 items-start wide:grid-cols-2">
                <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
                    <Tri
                        lang={lang}
                        label={t.judulAcara}
                        value={isi.judul}
                        onChange={(v) => set({ judul: v })}
                        maks={TEKS_MAKS.judul}
                        dicoba={dicoba}
                    />
                    <Field label={t.tanggal} error={f.galat && !isi.tanggal ? f.galat : undefined}>
                        <DateInput type="date" value={isi.tanggal} onChange={(v) => set({ tanggal: v })} />
                    </Field>
                    <Tri
                        lang={lang}
                        label={t.tempat}
                        value={isi.tempat}
                        onChange={(tempat) => set({ tempat })}
                        maks={TEKS_MAKS.tempat}
                        dicoba={dicoba}
                    />
                    <Tri
                        lang={lang}
                        label={t.ringkasan}
                        value={isi.ringkasan}
                        onChange={(ringkasan) => set({ ringkasan })}
                        maks={TEKS_MAKS.ringkasan}
                        long
                        dicoba={dicoba}
                    />
                </div>
                <section className="prof-album" aria-labelledby="prof-f">
                    <div className="card__head">
                        <h3 id="prof-f">{t.foto(foto.length)}</h3>
                        {foto.length < FOTO_PER_ACARA && (
                            <PilihFoto
                                lang={lang}
                                nama={`acara-${jenis}`}
                                label={t.tambahFoto}
                                ikon={<PlusIcon aria-hidden="true" />}
                                maks={FOTO_PER_ACARA - foto.length}
                                onFoto={(b) => f.ubah((i) => ({ foto: [...i.foto, { id: null, ...b, alt: null }] }))}
                                onSibuk={f.setNaik}
                            />
                        )}
                    </div>
                    <p className="small">{t.fotoHint}</p>
                    <Album
                        lang={lang}
                        judul={judul}
                        foto={foto}
                        sampul={Math.max(
                            0,
                            foto.findIndex((a) => a.besar === isi.sampul),
                        )}
                        onFoto={(v) => set({ foto: v })}
                        onSampul={(sampul) => set({ sampul })}
                    />
                </section>
            </div>
            <FormSaveBar lang={lang} form={f} onBatal={x || p.hilang ? undefined : p.onTutup} />
            {hapus && x && (
                <Confirm
                    title={t.hapusEdisiJudul(teksDi(x.judul, lang))}
                    body={t.hapusEdisiIsi}
                    no={t.batal}
                    yes={t.hapusEdisi}
                    danger
                    lang={lang}
                    onNo={() => setHapus(false)}
                    onYes={async () => {
                        f.batal();
                        setHapus(false);
                        await tulis(lang, "acara-hapus", { id: x.id }, t.terhapus);
                        muat();
                    }}
                />
            )}
        </section>
    );
}

function Edisi({ data, jenis, ...p }: TabProps & { data: ProfilData; jenis: JenisAcara }) {
    const t = E[p.lang];
    const list = data.acara.filter((a) => a.jenis === jenis).reverse();
    const { sel, kini, hilang, pilih, tunggu, tersimpan, kunci } = usePilihan(list, p.jaga);
    const prestasi = jenis === "prestasi";
    const tambah = {
        label: prestasi ? t.tambahPrestasi : t.tambahEdisi,
        on: () => sel !== BARU && p.pergi(() => pilih(BARU)),
    };
    if (sel === null)
        return (
            <StateView
                kind="empty"
                title={prestasi ? t.belumPrestasi : t.belumEdisi}
                action={
                    <button type="button" className="btn btn--primary" onClick={tambah.on}>
                        {tambah.label}
                    </button>
                }
            />
        );
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 items-start desktop:grid-cols-[17rem_minmax(0,1fr)]">
            <Daftar
                label={t.jenis[jenis]}
                items={list.map((a) => ({
                    id: a.id,
                    judul: teksDi(a.judul, p.lang),
                    sub: tanggalPanjang(a.tanggal, p.lang),
                }))}
                sel={sel}
                onPilih={(x) => x !== sel && p.pergi(() => pilih(x))}
                tambah={tambah}
            />
            <Formulir
                key={kunci}
                {...p}
                tunggu={tunggu}
                jenis={jenis}
                x={kini}
                hilang={hilang}
                onBaru={tersimpan}
                onTutup={() => pilih(list[0]?.id ?? null)}
            />
        </div>
    );
}

export default function AcaraTab(p: TabProps & { data: ProfilData }) {
    const t = E[p.lang];
    const [jenis, setJenis] = useState<JenisAcara>(JENIS_ACARA[0]);
    useEffect(() => {
        const v = new URLSearchParams(location.search).get("jenis");
        if (isJenisAcara(v)) setJenis(v);
    }, []);
    return (
        <>
            <div className="seg prof-jenis" role="group" aria-label={t.jenisAcara}>
                {JENIS_ACARA.map((j) => (
                    <button
                        key={j}
                        type="button"
                        aria-pressed={j === jenis}
                        onClick={() =>
                            j !== jenis &&
                            p.pergi(() => {
                                setJenis(j);
                                history.replaceState(history.state, "", `${location.pathname}?tab=acara&jenis=${j}`);
                            })
                        }
                    >
                        {t.jenis[j]}
                    </button>
                ))}
            </div>
            <Edisi key={jenis} {...p} jenis={jenis} />
        </>
    );
}
