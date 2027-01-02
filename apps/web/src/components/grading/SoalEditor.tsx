/** Kelola TP's question editor: the variant and the language, the ten questions as a list, and one of them open with its parts, key and images. */
import { useRef, useState } from "react";
import { ImageIcon, PlusIcon, TrashIcon, XIcon } from "@phosphor-icons/react";
import type { Lang } from "../../lib/language";
import {
    BAHASA_TP,
    KODE_VARIAN,
    MAKS_VARIAN,
    sasaranNomor,
    type BahasaTp,
    type IsiSoal,
    type SoalTp,
} from "../../lib/tp/tp";
import { buangGambar, pasangGambar, tambahVarian, type DrafTp } from "../../lib/tp/editor";
import { TeksTp } from "../tp/shared";
import { TPS } from "../tp/tpStrings";
import Badge from "../ui/Badge";
import Field from "../ui/Field";
import { KT } from "./kelolaStrings";
import Switch from "../ui/Switch";

const HURUF = "abcdefgh";
const GAMBAR_MAKS = 6;
const GAMBAR_BYTE = 4 * 1024 * 1024;
const baris = (v: string, min: number, max: number) => Math.min(max, Math.max(min, v.split("\n").length + 1));

/** A picked image, made small enough for the bank: about 1200 px wide, less when it is still too heavy. The server takes 900,000 characters a picture (BATAS.gambarB in api/_lib/tp/tp.ts). */
async function gambarDariBerkas(f: File): Promise<string> {
    if (f.size > GAMBAR_BYTE) throw new Error("big");
    const bmp = await createImageBitmap(f);
    const c = document.createElement("canvas");
    const g = c.getContext("2d")!;
    for (const [lebar, mutu] of [[1200], [1200, 0.85], [1200, 0.6], [900, 0.6], [600, 0.6]] as const) {
        const k = Math.min(1, lebar / bmp.width);
        c.width = Math.round(bmp.width * k);
        c.height = Math.round(bmp.height * k);
        g.fillStyle = "#fff";
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(bmp, 0, 0, c.width, c.height);
        const x = mutu ? c.toDataURL("image/jpeg", mutu) : c.toDataURL("image/png");
        if (x.length < 850_000) return x;
    }
    throw new Error("big");
}

export default function SoalEditor(p: {
    lang: Lang;
    draf: DrafTp;
    /** Numbers that differ between the variants. */
    beda: number[];
    ubah: (f: (d: DrafTp) => DrafTp) => void;
    vi: number;
    onVi: (i: number) => void;
    no: number;
    onNo: (n: number) => void;
    bahasa: BahasaTp;
    onBahasa: (b: BahasaTp) => void;
    onHapusVarian: () => void;
}) {
    const { lang, draf, ubah, vi, no, bahasa } = p;
    const t = TPS[lang];
    const k = KT[lang];
    const [kunciOn, setKunciOn] = useState(true);
    const v = draf.varian[vi]!;
    const banyak = draf.varian.length > 1;
    const penuh = draf.varian.length >= MAKS_VARIAN;
    const kosong = (b: BahasaTp) => v.soal.filter((s) => !s[b].teks.trim()).length;
    const ubahVarian = (f: (x: typeof v) => typeof v) =>
        ubah((d) => ({ ...d, varian: d.varian.map((x, i) => (i === vi ? f(x) : x)) }));

    return (
        <>
            <div className="ktp18__bar">
                <div className="ktp18__var" role="group" aria-label={t.varian}>
                    {draf.varian.map((x, i) => (
                        <button key={i} type="button" aria-pressed={i === vi} onClick={() => p.onVi(i)}>
                            <i>{KODE_VARIAN[i]}</i>
                            {x.nama || t.varianNama(KODE_VARIAN[i]!, "")}
                        </button>
                    ))}
                    <button
                        type="button"
                        className="btn btn--ghost btn--small"
                        disabled={penuh}
                        title={penuh ? t.maksVarian(MAKS_VARIAN) : t.tambahVarianHint(MAKS_VARIAN)}
                        onClick={() => {
                            ubah((d) => tambahVarian(d, vi));
                            p.onVi(draf.varian.length);
                        }}
                    >
                        <PlusIcon aria-hidden="true" />
                        {t.tambahVarian}
                    </button>
                    {banyak && (
                        <button type="button" className="btn btn--ghost btn--small" onClick={p.onHapusVarian}>
                            <TrashIcon aria-hidden="true" />
                            {t.hapusVarian}
                        </button>
                    )}
                </div>
                <div className="seg" role="group" aria-label={t.bahasa}>
                    {BAHASA_TP.map((b) => (
                        <button key={b} type="button" aria-pressed={b === bahasa} onClick={() => p.onBahasa(b)}>
                            {t.bahasaNama[b]}
                            {kosong(b) > 0 && <span className="small">{t.kosongN(kosong(b))}</span>}
                        </button>
                    ))}
                </div>
                <Switch checked={kunciOn} onChange={setKunciOn} end>
                    <span>{t.tampilkanKunci}</span>
                </Switch>
            </div>
            <div className="grid gap-4 items-start desktop:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                <Field label={t.namaVarian}>
                    <input
                        value={v.nama}
                        maxLength={40}
                        placeholder={t.namaVarianPh}
                        onChange={(e) => ubahVarian((x) => ({ ...x, nama: e.target.value }))}
                    />
                </Field>
                <Field label={t.petunjukH} hint={t.petunjukHint}>
                    <textarea
                        rows={baris(draf.petunjuk[bahasa], 3, 8)}
                        maxLength={3000}
                        value={draf.petunjuk[bahasa]}
                        onChange={(e) => ubah((d) => ({ ...d, petunjuk: { ...d.petunjuk, [bahasa]: e.target.value } }))}
                    />
                </Field>
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 items-start pt-5 border-t border-hairline-faint desktop:grid-cols-[19rem_minmax(0,1fr)]">
                <ol className="ktp18__list" aria-labelledby="ktp-ed">
                    {v.soal.map((s, i) => {
                        const status = !s[bahasa].teks.trim()
                            ? k.soalKosong
                            : !s[bahasa].kunci.trim()
                              ? k.kunciKosong
                              : k.lengkap;
                        return (
                            <li key={i}>
                                <button type="button" aria-pressed={i + 1 === no} onClick={() => p.onNo(i + 1)}>
                                    <b className="mono">{i + 1}</b>
                                    <span className="small">{t.sasaran[sasaranNomor(i + 1)]}</span>
                                    <span className="small" data-tone={status === k.lengkap ? undefined : "warn"}>
                                        {status}
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ol>
                <SatuSoal
                    key={`${vi}-${no}`}
                    lang={lang}
                    no={no}
                    s={v.soal[no - 1]!}
                    bahasa={bahasa}
                    beda={banyak ? p.beda.includes(no) : null}
                    kunciOn={kunciOn}
                    ubah={(f) => ubahVarian((x) => ({ ...x, soal: x.soal.map((s, i) => (i === no - 1 ? f(s) : s)) }))}
                />
            </div>
        </>
    );
}

function SatuSoal(p: {
    lang: Lang;
    no: number;
    s: SoalTp;
    bahasa: BahasaTp;
    /** null: one variant only. */ beda: boolean | null;
    kunciOn: boolean;
    ubah: (f: (s: SoalTp) => SoalTp) => void;
}) {
    const { lang, no, s, bahasa, ubah } = p;
    const t = TPS[lang];
    const k = KT[lang];
    const x = s[bahasa];
    const bagian = x.bagian ?? [];
    const gambar = s.gambar ?? [];
    const [lihat, setLihat] = useState(false);
    const [muat, setMuat] = useState(false);
    const berkas = useRef<HTMLInputElement>(null);
    const ubahIsi = (f: (i: IsiSoal) => Partial<IsiSoal>) =>
        ubah((q) => ({ ...q, [bahasa]: { ...q[bahasa], ...f(q[bahasa]) } }));
    const ubahBagian = (f: (b: string[]) => string[]) =>
        ubahIsi((i) => {
            const b = f(i.bagian ?? []);
            return { bagian: b.length ? b : undefined };
        });

    async function pilih(f: File | undefined) {
        if (!f) return;
        setMuat(true);
        try {
            const url = await gambarDariBerkas(f);
            ubah((q) => pasangGambar(q, bahasa, url));
        } catch {
            window.Toast?.show(t.gambarBesar, "warn");
        }
        setMuat(false);
    }

    return (
        <div className="ktp18__ed">
            <div className="ktp18__edh">
                <h3>{k.soalKe(no)}</h3>
                <Badge tone="muted">{t.sasaran[sasaranNomor(no)]}</Badge>
                {p.beda !== null && <span className="small">{p.beda ? t.bedaVarian : t.samaVarian}</span>}
            </div>
            <Field label={t.teksSoal}>
                <textarea
                    rows={baris(x.teks, 3, 8)}
                    maxLength={3000}
                    value={x.teks}
                    onChange={(e) => ubahIsi(() => ({ teks: e.target.value }))}
                />
            </Field>
            {bagian.length > 0 && (
                <ol className="ktp18__parts">
                    {bagian.map((b, i) => (
                        <li key={i}>
                            <span className="mono">{HURUF[i]}.</span>
                            <textarea
                                rows={1}
                                maxLength={3000}
                                value={b}
                                aria-label={t.bagianNo(HURUF[i]!)}
                                onChange={(e) => ubahBagian((y) => y.map((z, j) => (j === i ? e.target.value : z)))}
                            />
                            <button
                                type="button"
                                className="icon-btn"
                                aria-label={t.hapusBagian(HURUF[i]!)}
                                onClick={() => ubahBagian((y) => y.filter((_, j) => j !== i))}
                            >
                                <XIcon aria-hidden="true" />
                            </button>
                        </li>
                    ))}
                </ol>
            )}
            {bagian.length < HURUF.length && (
                <button type="button" className="btn btn--small" onClick={() => ubahBagian((y) => [...y, ""])}>
                    <PlusIcon aria-hidden="true" />
                    {t.tambahBagian}
                </button>
            )}
            {p.kunciOn && (
                <div className="ktp18__key">
                    <div className="ktp18__keyh">
                        <span className="lbl">{t.kunciSoal}</span>
                        <div className="seg" role="group" aria-label={k.kunciLihat}>
                            <button type="button" aria-pressed={!lihat} onClick={() => setLihat(false)}>
                                {t.tulisKunci}
                            </button>
                            <button type="button" aria-pressed={lihat} onClick={() => setLihat(true)}>
                                {t.pratinjau}
                            </button>
                        </div>
                    </div>
                    {!lihat ? (
                        <>
                            <textarea
                                className="mono"
                                rows={baris(x.kunci, 4, 18)}
                                maxLength={30000}
                                value={x.kunci}
                                aria-label={t.kunciSoal}
                                spellCheck={false}
                                onChange={(e) => ubahIsi(() => ({ kunci: e.target.value }))}
                            />
                            <p className="small">{t.kunciHint}</p>
                        </>
                    ) : x.kunci.trim() ? (
                        <TeksTp md={x.kunci} gambar={gambar} lang={lang} />
                    ) : (
                        <p className="small">{t.kunciKosong}</p>
                    )}
                    {gambar.length > 0 && (
                        <ul className="ktp18__imgs">
                            {gambar.map((g, i) => (
                                <li key={i}>
                                    <img src={g} alt={t.gambarNo(i + 1)} />
                                    <span className="small mono">[[gambar {i + 1}]]</span>
                                    <button
                                        type="button"
                                        className="icon-btn icon-btn--sm"
                                        aria-label={t.hapusGambar(i + 1)}
                                        onClick={() => ubah((q) => buangGambar(q, i))}
                                    >
                                        <XIcon aria-hidden="true" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {gambar.length < GAMBAR_MAKS && (
                        <div className="flex flex-wrap items-center gap-3">
                            <button
                                type="button"
                                className="btn btn--small"
                                disabled={muat}
                                aria-busy={muat || undefined}
                                onClick={() => berkas.current?.click()}
                            >
                                <ImageIcon aria-hidden="true" />
                                {muat ? k.memuatGambar : k.pilihGambar}
                            </button>
                            <input
                                ref={berkas}
                                type="file"
                                accept="image/png,image/jpeg"
                                hidden
                                onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    e.target.value = "";
                                    void pilih(f);
                                }}
                            />
                            <span className="small">{k.gambarBatas}</span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
