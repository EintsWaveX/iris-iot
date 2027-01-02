/**
 * Profil Lab, Divisi: per division (and the Inti, saved as "INTI") its photo, one line and description, saved together; a photo per member,
 * saved at once; and the inactive people, each shown or not. Who belongs where comes from Tim.
 */
import { useEffect, useState } from "react";
import { ImageIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { href, postJson } from "../../lib/app";
import { DIVISI, isDivisi } from "../../lib/rights";
import type { Lang } from "../../lib/language";
import {
    INFO_DIVISI,
    KUNCI_INTI,
    TEKS_MAKS,
    bahasaKosong,
    type Foto,
    type IntiProfil,
    type NonaktifProfil,
    type OrangProfil,
    type ProfilData,
} from "../../lib/team/lab-profile";
import { P } from "../home/profil/profilStrings";
import Confirm from "../ui/Confirm";
import { useForm } from "./draf";
import { E } from "./editorStrings";
import { Daftar, Gambar, PilihFoto, FormSaveBar, Tri, type TabProps } from "./fields";
import { tulis } from "./tulis";
import { Paged } from "../ui/Pager";
import Switch from "../ui/Switch";

function Anggota({ lang, list, inti, muat }: { lang: Lang; list: OrangProfil[]; inti: boolean; muat: () => void }) {
    const t = E[lang];
    const [hapus, setHapus] = useState<OrangProfil | null>(null);
    const [busy, setBusy] = useState(false);
    async function ganti(o: OrangProfil, foto: Foto | null) {
        await tulis(
            lang,
            "foto-asisten",
            { kode: o.kode, foto },
            foto ? t.fotoTersimpan(o.nama) : t.fotoTerhapus(o.nama),
        );
        muat();
    }
    if (!list.length) return <p className="small">{t.belumAnggota}</p>;
    return (
        <ul className="prof-orang">
            {list.map((o) => (
                <li key={o.kode} data-kode={o.kode}>
                    {o.foto ? (
                        <img src={o.foto.kecil} alt="" loading="lazy" decoding="async" />
                    ) : (
                        <span className="prof-orang__k mono">{o.kode}</span>
                    )}
                    <span>
                        <b>{o.nama}</b>
                        <span className="small">
                            {[!(inti && o.peran === "anggota") && P[lang].peran[o.peran], o.kode]
                                .filter(Boolean)
                                .join(" · ")}
                        </span>
                    </span>
                    <span className="acts">
                        <PilihFoto
                            lang={lang}
                            nama={`asisten-${o.kode}`}
                            label={o.foto ? t.gantiFoto : t.tambahFoto}
                            untuk={o.nama}
                            ikon={o.foto ? undefined : <PlusIcon aria-hidden="true" />}
                            onFoto={(f) => ganti(o, f)}
                        />
                        {o.foto && (
                            <button
                                type="button"
                                className="icon-btn icon-btn--sm"
                                aria-label={`${t.hapusFoto}: ${o.nama}`}
                                title={t.hapusFoto}
                                onClick={() => setHapus(o)}
                            >
                                <TrashIcon aria-hidden="true" />
                            </button>
                        )}
                    </span>
                </li>
            ))}
            {hapus && (
                <Confirm
                    title={t.hapusFotoJ(hapus.nama)}
                    body={t.hapusFotoI}
                    no={t.batal}
                    yes={t.hapusFoto}
                    danger
                    busy={busy}
                    lang={lang}
                    onNo={() => setHapus(null)}
                    onYes={async () => {
                        setBusy(true);
                        await ganti(hapus, null);
                        setBusy(false);
                        setHapus(null);
                    }}
                />
            )}
        </ul>
    );
}

/** Shown on Beranda by choice; once on, they join the members above. */
function Nonaktif({ lang, list, muat }: { lang: Lang; list: NonaktifProfil[]; muat: () => void }) {
    const t = E[lang];
    const [sibuk, setSibuk] = useState(false);
    return (
        <section>
            <h3>{t.nonaktifJudul}</h3>
            <p className="small">{t.nonaktifHint}</p>
            <Paged items={list} id="profil-nonaktif" size={10} lang={lang}>
                {(hal) => (
                    <ul className="prof-nonaktif">
                        {hal.map((o) => (
                            <li key={o.kode}>
                                <Switch
                                    checked={o.tampil}
                                    disabled={sibuk}
                                    aria-label={`${t.tampilkan}: ${o.nama}`}
                                    onChange={async (on) => {
                                        const tampil = on;
                                        setSibuk(true);
                                        await tulis(
                                            lang,
                                            "tampil-asisten",
                                            { kode: o.kode, tampil },
                                            tampil ? t.ditampilkan(o.nama) : t.disembunyikan(o.nama),
                                        );
                                        setSibuk(false);
                                        muat();
                                    }}
                                >
                                    <span>
                                        <b>{o.nama}</b> <span className="small mono">{o.kode}</span>
                                    </span>
                                </Switch>
                            </li>
                        ))}
                    </ul>
                )}
            </Paged>
        </section>
    );
}

type Grup = IntiProfil & { kunci: string; judul: string; anggota: OrangProfil[] };

function Formulir({ lang, d, jaga, muat, nonaktif }: TabProps & { d: Grup; nonaktif: NonaktifProfil[] }) {
    const t = E[lang];
    const simpanan = { baris: d.baris, deskripsi: d.deskripsi, foto: d.foto };
    const f = useForm({
        lang,
        jaga,
        simpanan,
        awal: simpanan,
        periksa: (x) => bahasaKosong(x.baris).length + bahasaKosong(x.deskripsi).length > 0,
        kirim: async ({ foto, ...teks }, dasar) => {
            const r = await tulis(lang, "divisi-simpan", {
                divisi: d.kunci,
                ...teks,
                ...(foto?.besar !== dasar.foto?.besar ? { foto } : {}),
            });
            muat();
            return r;
        },
    });
    const { isi, set, dicoba } = f;
    return (
        <section className="card prof-form" ref={f.ref} aria-labelledby="prof-h">
            <div className="card__head">
                <h2 id="prof-h">{d.judul}</h2>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 items-start wide:grid-cols-2">
                <Gambar lang={lang} foto={isi.foto} alt={t.fotoDivisi}>
                    <PilihFoto
                        lang={lang}
                        nama={`divisi-${d.kunci}`}
                        label={isi.foto ? t.gantiFoto : t.pilihFoto}
                        untuk={t.fotoDivisi}
                        ikon={<ImageIcon aria-hidden="true" />}
                        onFoto={(foto) => set({ foto })}
                        onSibuk={f.setNaik}
                    />
                    {isi.foto && (
                        <button
                            type="button"
                            className="btn btn--small btn--danger"
                            onClick={() => set({ foto: null })}
                        >
                            {t.hapusFoto}
                        </button>
                    )}
                </Gambar>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
                    <Tri
                        lang={lang}
                        label={t.baris}
                        value={isi.baris}
                        onChange={(baris) => set({ baris })}
                        maks={TEKS_MAKS.baris}
                        dicoba={dicoba}
                    />
                    <Tri
                        lang={lang}
                        label={t.deskripsi}
                        value={isi.deskripsi}
                        onChange={(deskripsi) => set({ deskripsi })}
                        maks={TEKS_MAKS.deskripsi}
                        long
                        dicoba={dicoba}
                    />
                </div>
            </div>
            <section>
                <h3>{t.anggota}</h3>
                <p className="small">
                    {t.anggotaHint} <a href={href(lang, "/team")}>{t.bukaTim}</a>
                </p>
                <Anggota lang={lang} list={d.anggota} inti={d.kunci === KUNCI_INTI} muat={muat} />
            </section>
            {nonaktif.length > 0 && <Nonaktif lang={lang} list={nonaktif} muat={muat} />}
            <FormSaveBar lang={lang} form={f} />
        </section>
    );
}

export default function DivisiTab({ data, ...p }: TabProps & { data: ProfilData }) {
    const { lang } = p;
    const t = E[lang];
    const [sel, setSel] = useState<string>("ASO");
    const [nonaktif, setNonaktif] = useState<NonaktifProfil[]>([]);
    // Asked again with every refresh of the profile.
    useEffect(() => {
        let hidup = true;
        postJson<{ ok: boolean; nonaktif?: NonaktifProfil[] }>("/api/profil/nonaktif-daftar", {})
            .then((r) => hidup && r.nonaktif && setNonaktif(r.nonaktif))
            .catch(() => null);
        return () => {
            hidup = false;
        };
    }, [data]);
    const grup: Grup[] = [
        { ...data.intiGrup, kunci: KUNCI_INTI, judul: t.inti, anggota: data.inti },
        ...DIVISI.map((k) => ({
            ...data.divisi.find((x) => x.kode === k)!,
            kunci: k,
            judul: `${k} · ${INFO_DIVISI[k].nama}`,
        })),
    ];
    const d = grup.find((x) => x.kunci === sel)!;
    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 items-start desktop:grid-cols-[17rem_minmax(0,1fr)]">
            <Daftar
                label={t.tab.divisi}
                items={grup.map((x) => ({
                    id: x.kunci,
                    judul: x.kunci === KUNCI_INTI ? t.inti : x.kunci,
                    sub: t.nAsisten(x.anggota.length),
                }))}
                sel={sel}
                onPilih={(x) => x !== sel && p.pergi(() => setSel(x))}
            />
            <Formulir
                key={sel}
                {...p}
                d={d}
                nonaktif={nonaktif.filter((o) => (isDivisi(o.divisi) ? o.divisi : KUNCI_INTI) === sel)}
            />
        </div>
    );
}
