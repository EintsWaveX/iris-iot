/** The parts of Beranda the lab edits at /lab-profile: its divisions, the team photos, the events and the prizes (GET /api/profil/baca). */
import { Paged } from "../../ui/Pager";
import { useEffect, useState, type ReactNode } from "react";
import { getJson, tanggalPanjang } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import {
    INFO_DIVISI,
    JENIS_ACARA,
    sampulAcara,
    teksDi,
    type Acara,
    type Foto,
    type OrangProfil,
    type ProfilData,
    type TeksTiga,
} from "../../../lib/profil";
import { useSegar } from "../../../lib/siaran";
import Badge from "../../v2/Badge";
import Dialog from "../../v2/Dialog";
import { P } from "../profil/profilStrings";
import Album, { type FotoAlbum } from "./Album";
import { BR } from "./berandaStrings";
import Kepala from "./Kepala";

/** undefined while it loads, null when it failed. Asked again, past the edge cache, when an editor saves. */
export function useProfil(): [ProfilData | null | undefined, () => void] {
    const segar = useSegar(["profil"]);
    const [ulang, setUlang] = useState(0);
    const [data, setData] = useState<ProfilData | null | undefined>(undefined);
    useEffect(() => {
        let hidup = true;
        getJson<ProfilData>(`/api/profil/baca${segar + ulang ? `?v=${Date.now()}` : ""}`)
            .then((d) => hidup && setData((x) => (d.ok ? d : (x ?? null))))
            .catch(() => hidup && setData((x) => x ?? null));
        return () => {
            hidup = false;
        };
    }, [segar, ulang]);
    return [data, () => (setData(undefined), setUlang((x) => x + 1))];
}

interface Grup {
    kode: string;
    nama: string;
    foto: Foto | null;
    baris: TeksTiga;
    deskripsi: TeksTiga;
    anggota: OrangProfil[];
}

/** `editor`: the path of the profile's editor, for who may change it. */
interface Bagian {
    lang: Lang;
    data: ProfilData;
    editor: string | null;
}

function Ubah({ ke, children }: { ke: string; children: ReactNode }) {
    return (
        <a className="btn btn--small" href={ke}>
            {children}
        </a>
    );
}

/* ---------- divisions ---------- */

export function Divisi({ lang, data, editor }: Bagian) {
    const t = P[lang];
    const [buka, setBuka] = useState<string | null>(null);
    const [foto, setFoto] = useState<number | null>(null);
    const grup: Grup[] = [
        { kode: t.inti, nama: t.intiNama, ...data.intiGrup, anggota: data.inti },
        ...data.divisi.map((d) => ({ ...d, nama: INFO_DIVISI[d.kode].nama })),
    ];
    const g = grup.find((x) => x.kode === buka);
    /** A former Inti member shown by choice holds no position to name. */
    const peran = (o: OrangProfil) => (g === grup[0] && o.peran === "anggota" ? "" : t.peran[o.peran]);
    // The group's own photo leads, then everyone who has one.
    const berfoto = g?.anggota.filter((o) => o.foto) ?? [];
    const pics: FotoAlbum[] = !g
        ? []
        : [
              ...(g.foto ? [{ ...g.foto, alt: t.divFoto(g.kode), cap: <b>{g.nama}</b> }] : []),
              ...berfoto.map((o) => ({
                  ...o.foto!,
                  alt: o.nama,
                  cap: (
                      <>
                          <b>{o.nama}</b>
                          <span className="small">
                              <span className="mono">{o.kode}</span>
                              {peran(o) && ` · ${peran(o)}`}
                          </span>
                      </>
                  ),
              })),
          ];
    return (
        <section className="mt-20 tablet:mt-28" aria-labelledby="ber-divisi">
            <Kepala
                id="ber-divisi"
                title={t.divTitle}
                lede={t.divLede}
                aksi={editor && <Ubah ke={`${editor}?tab=divisi`}>{t.ubah}</Ubah>}
            />
            <ul className="divs9">
                {grup.map((x, i) => (
                    <li key={x.kode} className={i ? undefined : "tablet:col-span-2 desktop:col-span-3"}>
                        <button
                            type="button"
                            className={`card div9${i ? "" : " div9--inti"}`}
                            onClick={() => setBuka(x.kode)}
                        >
                            <span className="div9__code mono">{x.kode}</span>
                            <span className="div9__t">
                                <b>{x.nama}</b>
                                <span className="small">{teksDi(x.baris, lang)}</span>
                                {!i && (
                                    <span className="text-muted mt-2 max-w-[60ch] max-desktop:hidden">
                                        {teksDi(x.deskripsi, lang)}
                                    </span>
                                )}
                            </span>
                            <span className="div9__foot">
                                <span className="mchips">
                                    {x.anggota.map((o) => (
                                        <span key={o.kode} className="chip-a">
                                            {o.kode}
                                        </span>
                                    ))}
                                </span>
                                <span className="small">{t.nAsisten(x.anggota.length)}</span>
                            </span>
                        </button>
                    </li>
                ))}
            </ul>
            {g && (
                <Dialog
                    open
                    onClose={() => setBuka(null)}
                    title={g.nama}
                    sub={`${g.kode} · ${t.nAsisten(g.anggota.length)}`}
                    size="side"
                    lang={lang}
                >
                    {g.foto && (
                        <button
                            type="button"
                            className="grup9"
                            aria-label={BR[lang].foto(g.nama)}
                            onClick={() => setFoto(0)}
                        >
                            <img
                                src={g.foto.kecil}
                                srcSet={`${g.foto.kecil} 480w, ${g.foto.besar} 1600w`}
                                sizes="(max-width: 700px) 94vw, 512px"
                                alt=""
                                decoding="async"
                            />
                        </button>
                    )}
                    <p>{teksDi(g.deskripsi, lang)}</p>
                    {g.anggota.length ? (
                        <ul className="ppl9">
                            {g.anggota.map((o) => {
                                const isi = (
                                    <>
                                        {o.foto ? (
                                            <img
                                                src={o.foto.kecil}
                                                alt=""
                                                width={52}
                                                height={52}
                                                loading="lazy"
                                                decoding="async"
                                            />
                                        ) : (
                                            <span className="chip-a">{o.kode}</span>
                                        )}
                                        <span>
                                            <b>{o.nama}</b>
                                            <span className="small">
                                                {[o.foto && o.kode, peran(o)].filter(Boolean).join(" · ")}
                                            </span>
                                        </span>
                                    </>
                                );
                                return (
                                    <li key={o.kode}>
                                        {o.foto ? (
                                            <button
                                                type="button"
                                                onClick={() => setFoto(berfoto.indexOf(o) + (g.foto ? 1 : 0))}
                                            >
                                                {isi}
                                            </button>
                                        ) : (
                                            <div>{isi}</div>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    ) : (
                        <p className="small">{t.belumAnggota}</p>
                    )}
                </Dialog>
            )}
            {g && foto !== null && (
                <Album lang={lang} title={g.nama} pics={pics} start={foto} onClose={() => setFoto(null)} />
            )}
        </section>
    );
}

/* ---------- team photos ---------- */

export function Bersama({ lang, data, editor }: Bagian) {
    const t = P[lang];
    const [pilih, setPilih] = useState(0);
    const [buka, setBuka] = useState(false);
    const list = data.bersama;
    if (!list.length)
        return editor ? (
            <Kosong
                id="ber-bersama"
                title={t.bersamaTitle}
                teks={t.bersamaKosong}
                ke={`${editor}?tab=bersama`}
                aksi={t.tambahFoto}
            />
        ) : null;
    const kini = Math.min(pilih, list.length - 1);
    const f = list[kini]!;
    return (
        <section className="mt-20 tablet:mt-28 bersama9" aria-labelledby="ber-bersama">
            <Kepala
                id="ber-bersama"
                title={t.bersamaTitle}
                aksi={editor && <Ubah ke={`${editor}?tab=bersama`}>{t.ubah}</Ubah>}
            />
            <div className="bersama9__bar">
                {list.length > 1 && (
                    <div className="seg" role="group" aria-label={t.tahunLabel}>
                        {list.map((x, i) => (
                            <button key={x.id} type="button" aria-pressed={i === kini} onClick={() => setPilih(i)}>
                                {x.tahun}
                            </button>
                        ))}
                    </div>
                )}
                <p>{teksDi(f.keterangan, lang)}</p>
            </div>
            <button
                type="button"
                className="bersama9__foto"
                aria-label={t.perbesarBersama}
                onClick={() => setBuka(true)}
            >
                <img
                    key={f.id}
                    src={f.foto.kecil}
                    srcSet={`${f.foto.kecil} 480w, ${f.foto.besar} 1600w`}
                    sizes="(max-width: 1920px) 90vw, 1700px"
                    alt={teksDi(f.keterangan, lang)}
                    loading="lazy"
                    decoding="async"
                />
            </button>
            {buka && (
                <Album
                    lang={lang}
                    title={t.bersamaTitle}
                    pics={list.map((x) => ({
                        ...x.foto,
                        alt: teksDi(x.keterangan, lang),
                        cap: (
                            <>
                                <b>{x.tahun}</b>
                                <span className="small">{teksDi(x.keterangan, lang)}</span>
                            </>
                        ),
                    }))}
                    start={kini}
                    onClose={() => setBuka(false)}
                />
            )}
        </section>
    );
}

/* ---------- events and prizes ---------- */

/** One row of cards, newest first, three to a page: the events (each with its kind), or the prizes. */
export function DaftarAcara({ lang, data, editor, prestasi }: Bagian & { prestasi?: boolean }) {
    const t = P[lang];
    const v = BR[lang];
    const [buka, setBuka] = useState<number | null>(null);
    const list = data.acara
        .filter((a) => (a.jenis === "prestasi") === !!prestasi)
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal));
    const id = prestasi ? "ber-prestasi" : "ber-acara";
    const title = prestasi ? t.prestasiTitle : t.acaraTitle;
    const ke = editor && `${editor}?tab=acara${prestasi ? "&jenis=prestasi" : ""}`;
    if (!list.length)
        return ke ? (
            <Kosong
                id={id}
                title={title}
                teks={prestasi ? t.prestasiKosong : v.acaraKosong}
                ke={ke}
                aksi={prestasi ? t.tambahPrestasi : t.tambahEdisi}
            />
        ) : null;
    const a = list.find((x) => x.id === buka);
    return (
        <section className="mt-20 tablet:mt-28" aria-labelledby={id}>
            <Kepala
                id={id}
                title={title}
                lede={prestasi ? t.prestasiLede : v.acaraLede}
                aksi={ke && <Ubah ke={ke}>{t.ubah}</Ubah>}
            />
            <Paged items={list} id={id} size={3} lang={lang}>
                {(hal) => (
                    <ul className="prs9">
                        {hal.map((x) => (
                            <li key={x.id}>
                                <Kartu lang={lang} a={x} onOpen={() => setBuka(x.id)} />
                            </li>
                        ))}
                    </ul>
                )}
            </Paged>
            {editor && !prestasi && (
                <p className="acts mt-5 mb-0 items-center">
                    <span className="small">{t.tambahEdisi}</span>
                    {JENIS_ACARA.filter((j) => j !== "prestasi").map((j) => (
                        <Ubah key={j} ke={`${editor}?tab=acara&jenis=${j}`}>
                            {t.jenis[j]}
                        </Ubah>
                    ))}
                </p>
            )}
            {a && (
                <Album
                    key={a.id}
                    lang={lang}
                    title={teksDi(a.judul, lang)}
                    sub={`${tanggalPanjang(a.tanggal, lang)} · ${teksDi(a.tempat, lang)}`}
                    teks={teksDi(a.ringkasan, lang)}
                    pics={a.foto.map((f, i) => ({
                        besar: f.besar,
                        kecil: f.kecil,
                        alt: f.alt ? teksDi(f.alt, lang) : t.fotoKe(teksDi(a.judul, lang), i + 1),
                    }))}
                    onClose={() => setBuka(null)}
                />
            )}
        </section>
    );
}

function Kartu({ lang, a, onOpen }: { lang: Lang; a: Acara; onOpen: () => void }) {
    const t = P[lang];
    const f = sampulAcara(a);
    return (
        <button type="button" className="card pr9" onClick={onOpen}>
            {f ? (
                <img
                    src={f.kecil}
                    srcSet={`${f.kecil} 480w, ${f.besar} 1600w`}
                    sizes="(max-width: 700px) 92vw, 32vw"
                    alt=""
                    loading="lazy"
                    decoding="async"
                />
            ) : (
                <span className="pr9__kosong" aria-hidden="true" />
            )}
            <span className="pr9__b">
                {a.jenis !== "prestasi" && <Badge tone="muted">{t.jenis[a.jenis]}</Badge>}
                <b>{teksDi(a.judul, lang)}</b>
                <span className="small">
                    {[
                        tanggalPanjang(a.tanggal, lang),
                        teksDi(a.tempat, lang),
                        a.foto.length > 0 && t.nFoto(a.foto.length),
                    ]
                        .filter(Boolean)
                        .join(" · ")}
                </span>
            </span>
        </button>
    );
}

/** What an editor sees where visitors see nothing yet. */
function Kosong({ id, title, teks, ke, aksi }: { id: string; title: string; teks: string; ke: string; aksi: string }) {
    return (
        <section className="mt-20 tablet:mt-28" aria-labelledby={id}>
            <Kepala id={id} title={title} lede={teks} aksi={<Ubah ke={ke}>{aksi}</Ubah>} />
        </section>
    );
}
