/** Profil Lab, Foto Bersama: one photo and caption per kepengurusan, newest first. The caption is also what a screen reader says for the photo. */
import { useState } from "react";
import { ImageIcon } from "@phosphor-icons/react";
import {
    TEKS_MAKS,
    bahasaKosong,
    tahunValid,
    type Foto,
    type FotoBersama,
    type ProfilData,
} from "../../lib/team/lab-profile";
import { hariIni } from "../schedule/tanggal";
import Confirm from "../ui/Confirm";
import Field from "../ui/Field";
import StateView from "../ui/StateView";
import { useForm } from "./draf";
import { E } from "./editorStrings";
import { BARU, Daftar, Gambar, PilihFoto, FormSaveBar, TEKS_KOSONG, Tri, usePilihan, type TabProps } from "./fields";
import { tulis } from "./tulis";

/** The year after the newest one; this year's when there is none. */
function tahunBerikut(list: FotoBersama[]): string {
    const a = list[0] ? Number(list[0].tahun.slice(0, 4)) + 1 : Number(hariIni().slice(0, 4));
    return `${a}/${a + 1}`;
}

interface Isi {
    tahun: string;
    keterangan: FotoBersama["keterangan"];
    foto: Foto | null;
}

function Formulir(
    p: TabProps & {
        x: FotoBersama | null;
        hilang: boolean;
        tunggu: number | null;
        usul: string;
        onBaru: (id: number) => void;
        onTutup: () => void;
    },
) {
    const { lang, x, jaga, muat } = p;
    const t = E[lang];
    const [hapus, setHapus] = useState(false);
    /** An entry a colleague deleted took its stored photo with it. */
    const ada = (i: Isi, dasar: Isi) => (p.hilang && i.foto?.besar === dasar.foto?.besar ? null : i.foto);
    const f = useForm<Isi>({
        lang,
        jaga,
        simpanan: x && { tahun: x.tahun, keterangan: x.keterangan, foto: x.foto },
        awal: { tahun: p.usul, keterangan: TEKS_KOSONG, foto: null },
        periksa: (i, dasar) =>
            !tahunValid(i.tahun.trim())
                ? t.tahunSalah
                : !ada(i, dasar)
                  ? t.fotoWajib
                  : bahasaKosong(i.keterangan).length > 0,
        kirim: async (i, dasar) => {
            const foto = ada(i, dasar);
            const r = await tulis(
                lang,
                "bersama-simpan",
                {
                    ...(x || p.tunggu ? { id: x?.id ?? p.tunggu } : {}),
                    tahun: i.tahun,
                    keterangan: i.keterangan,
                    ...(!x || foto?.besar !== dasar.foto?.besar ? { foto } : {}),
                },
                undefined,
                "tahun_ada",
            );
            if (r.kode === "tahun_ada") return t.tahunAda;
            if (r.ok && !x && r.id) p.onBaru(r.id);
            muat();
            return r;
        },
    });
    const { isi, set, dicoba } = f;
    const foto = ada(isi, f.dasar);
    const salahTahun = f.galat === t.tahunSalah || f.galat === t.tahunAda ? f.galat : undefined;
    return (
        <section className="card prof-form" ref={f.ref} aria-labelledby="prof-h">
            <div className="card__head">
                <h2 id="prof-h">{x?.tahun ?? t.tahunBaru}</h2>
                {x && (
                    <button
                        type="button"
                        className="btn btn--small btn--danger prof-hapus"
                        onClick={() => setHapus(true)}
                    >
                        {t.hapus}
                    </button>
                )}
            </div>
            {p.hilang && <p className="gbanner">{t.hilangT}</p>}
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 items-start wide:grid-cols-2">
                <div>
                    <Gambar lang={lang} foto={foto} alt={t.tab.bersama}>
                        <PilihFoto
                            lang={lang}
                            nama={`bersama-${isi.tahun.replace("/", "-")}`}
                            label={foto ? t.gantiFoto : t.pilihFoto}
                            untuk={t.tab.bersama}
                            ikon={<ImageIcon aria-hidden="true" />}
                            onFoto={(b) => set({ foto: b })}
                            onSibuk={f.setNaik}
                        />
                    </Gambar>
                    {f.galat === t.fotoWajib && !foto && (
                        <p className="fld__error" role="alert">
                            {f.galat}
                        </p>
                    )}
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
                    <Field label={t.tahun} hint={t.tahunHint} error={salahTahun}>
                        <input
                            className="mono"
                            value={isi.tahun}
                            inputMode="numeric"
                            maxLength={9}
                            onChange={(e) => set({ tahun: e.target.value })}
                        />
                    </Field>
                    <Tri
                        lang={lang}
                        label={t.keterangan}
                        value={isi.keterangan}
                        onChange={(keterangan) => set({ keterangan })}
                        maks={TEKS_MAKS.keterangan}
                        long
                        dicoba={dicoba}
                    />
                </div>
            </div>
            <FormSaveBar lang={lang} form={f} onBatal={x || p.hilang ? undefined : p.onTutup} />
            {hapus && x && (
                <Confirm
                    title={t.hapusTahunJudul(x.tahun)}
                    body={t.hapusTahunIsi}
                    no={t.batal}
                    yes={t.hapus}
                    danger
                    lang={lang}
                    onNo={() => setHapus(false)}
                    onYes={async () => {
                        f.batal();
                        setHapus(false);
                        await tulis(lang, "bersama-hapus", { id: x.id }, t.terhapus);
                        muat();
                    }}
                />
            )}
        </section>
    );
}

export default function BersamaTab({ data, ...p }: TabProps & { data: ProfilData }) {
    const t = E[p.lang];
    const { sel, kini, hilang, pilih, tunggu, tersimpan, kunci } = usePilihan(data.bersama, p.jaga);
    const tambah = () => sel !== BARU && p.pergi(() => pilih(BARU));
    if (sel === null)
        return (
            <StateView
                kind="empty"
                title={t.belumBersama}
                action={
                    <button type="button" className="btn btn--primary" onClick={tambah}>
                        {t.tambahTahun}
                    </button>
                }
            />
        );
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 items-start desktop:grid-cols-[17rem_minmax(0,1fr)]">
            <Daftar
                label={t.bersamaJudul}
                items={data.bersama.map((b) => ({ id: b.id, judul: b.tahun }))}
                sel={sel}
                onPilih={(x) => x !== sel && p.pergi(() => pilih(x))}
                tambah={{ label: t.tambahTahun, on: tambah }}
            />
            <Formulir
                key={kunci}
                {...p}
                tunggu={tunggu}
                x={kini}
                hilang={hilang}
                usul={tahunBerikut(data.bersama)}
                onBaru={tersimpan}
                onTutup={() => pilih(data.bersama[0]?.id ?? null)}
            />
        </div>
    );
}
