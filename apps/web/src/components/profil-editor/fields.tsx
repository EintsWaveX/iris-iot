/** The editor's parts: a text in three languages, the photo button, the save bar, and the list beside each form. */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CircleNotchIcon, PlusIcon } from "@phosphor-icons/react";
import type { Lang } from "../../lib/kelas";
import { BAHASA_TEKS, FOTO_TIPE_MASUK, bahasaKosong, type Foto, type TeksTiga } from "../../lib/profil";
import type { Jaga } from "../schedule/v2/fokus";
import Badge from "../v2/Badge";
import SaveBar from "../v2/SaveBar";
import type { Form } from "./draf";
import { E } from "./editorStrings";
import { FotoGagal, unggahFoto, type GagalFoto } from "./fotoUnggah";

export const TEKS_KOSONG: TeksTiga = { id: "", en: "" };

/** What every tab gets from the page. */
export interface TabProps {
    lang: Lang;
    jaga: React.RefObject<Jaga | null>;
    /** Goes there, or asks first when something is not saved. */
    pergi: (ke: () => void) => void;
    muat: () => void;
}

/** One text, three languages: a language without a text is marked, and a refused save opens it. */
export function Tri(p: {
    lang: Lang;
    label: string;
    value: TeksTiga;
    onChange: (v: TeksTiga) => void;
    maks: number;
    long?: boolean;
    dicoba: number;
}) {
    const t = E[p.lang];
    const [b, setB] = useState<Lang>(p.lang);
    const id = useId();
    const kosong = bahasaKosong(p.value);
    const salah = p.dicoba > 0 && kosong.length > 0;
    useEffect(() => {
        if (p.dicoba && kosong.length && !kosong.includes(b)) setB(kosong[0]!);
    }, [p.dicoba]);
    const props = {
        id,
        value: p.value[b],
        maxLength: p.maks,
        lang: b,
        placeholder: kosong.includes(b) ? t.wajib : undefined,
        "aria-invalid": salah && kosong.includes(b) ? true : undefined,
        "aria-describedby": salah ? `${id}-e` : undefined,
        onChange: (e: { target: { value: string } }) => p.onChange({ ...p.value, [b]: e.target.value }),
    };
    return (
        <div className="fld prof-tri">
            <div className="flex items-center justify-between gap-3">
                <label htmlFor={id}>{p.label}</label>
                <div className="seg" role="group" aria-label={`${p.label}, ${t.bahasa}`}>
                    {BAHASA_TEKS.map((x) => (
                        <button
                            key={x}
                            type="button"
                            aria-pressed={b === x}
                            data-kosong={kosong.includes(x) || undefined}
                            onClick={() => setB(x)}
                        >
                            {x.toUpperCase()}
                            {kosong.includes(x) && <span className="sr"> {t.kosong}</span>}
                        </button>
                    ))}
                </div>
            </div>
            {p.long ? <textarea rows={5} {...props} /> : <input {...props} />}
            {salah && (
                <p className="fld__error" id={`${id}-e`} role="alert">
                    {t.kurang(
                        p.label,
                        kosong.map((x) => x.toUpperCase()),
                    )}
                </p>
            )}
        </div>
    );
}

/** Picks, shrinks and uploads photos, and hands each over as it lands; a file that fails is named, the others go on. */
export function PilihFoto(p: {
    lang: Lang;
    nama: string;
    label: string;
    untuk?: string;
    ikon?: ReactNode;
    maks?: number;
    onFoto: (f: Foto) => void | Promise<void>;
    onSibuk?: (b: boolean) => void;
}) {
    const t = E[p.lang];
    const input = useRef<HTMLInputElement | null>(null);
    const [naik, setNaik] = useState<[number, number] | null>(null);
    async function pilih(files: File[]) {
        if (!files.length) return;
        const list = files.slice(0, p.maks ?? 1);
        const gagal = new Map<GagalFoto, string[]>();
        p.onSibuk?.(true);
        for (const [i, f] of list.entries()) {
            setNaik([i + 1, list.length]);
            try {
                await p.onFoto(await unggahFoto(f, p.nama));
            } catch (err) {
                const kode = err instanceof FotoGagal ? err.kode : "gagalUnggah";
                gagal.set(kode, [...(gagal.get(kode) ?? []), f.name]);
            }
        }
        setNaik(null);
        p.onSibuk?.(false);
        for (const [kode, nama] of gagal) window.Toast?.show(`${nama.join(", ")}: ${t[kode]}`, "danger");
        if (files.length > list.length) window.Toast?.show(t.fotoBanyak(list.length), "danger");
    }
    return (
        <>
            <button
                type="button"
                className="btn btn--small"
                disabled={!!naik}
                aria-busy={!!naik || undefined}
                aria-label={p.untuk && !naik ? `${p.label}: ${p.untuk}` : undefined}
                onClick={() => input.current?.click()}
            >
                {naik ? (
                    <CircleNotchIcon className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                ) : (
                    p.ikon
                )}
                {naik ? (naik[1] > 1 ? `${t.mengunggah} ${naik[0]}/${naik[1]}` : t.mengunggah) : p.label}
            </button>
            <input
                ref={input}
                type="file"
                accept={FOTO_TIPE_MASUK.join(",")}
                multiple={(p.maks ?? 1) > 1}
                hidden
                onChange={(e) => {
                    const files = [...(e.target.files ?? [])];
                    e.target.value = "";
                    void pilih(files);
                }}
            />
        </>
    );
}

/** Comes up once something is not saved; a new entry can be dropped from it too. */
export function FormSaveBar<T>({ lang, form: f, onBatal }: { lang: Lang; form: Form<T>; onBatal?: () => void }) {
    const t = E[lang];
    if (!f.kotor && !onBatal) return null;
    return (
        <SaveBar
            busy={f.busy}
            blocked={!f.kotor || f.naik}
            discard={t.batal}
            onDiscard={() => (f.batal(), onBatal?.())}
            save={t.simpan}
            onSave={() => void f.simpan()}
        >
            <Badge tone="warn">{t.belum}</Badge>
        </SaveBar>
    );
}

export const BARU = "baru";
type Pilih<K> = K | typeof BARU | null;

/** Which entry is open: the newest at first, a new one once the data has it, and another when a colleague deleted it. */
export function usePilihan<T extends { id: number }>(list: T[], jaga: TabProps["jaga"]) {
    const [sel, setSel] = useState<Pilih<number>>(list[0]?.id ?? null);
    const [tunggu, setTunggu] = useState<number | null>(null);
    /** The form's key: a new entry getting its id is not another entry, so what I type meanwhile stays. */
    const [kunci, setKunci] = useState(0);
    const ke = (x: Pilih<number>) => {
        setSel(x);
        setKunci((n) => n + 1);
    };
    const kini = list.find((x) => x.id === sel) ?? null;
    const hilang = typeof sel === "number" && !kini;
    useEffect(() => {
        if (tunggu && list.some((x) => x.id === tunggu)) {
            setSel(tunggu);
            setTunggu(null);
        } else if (!tunggu && !jaga.current && (hilang || (sel === null && list.length))) ke(list[0]?.id ?? null);
    });
    return {
        sel,
        kini,
        hilang,
        pilih: (x: Pilih<number>) => {
            setTunggu(null);
            ke(x);
        },
        /** Saved, but not in the list yet. */
        tunggu,
        tersimpan: setTunggu,
        kunci,
    };
}

export function Daftar<K extends string | number>(p: {
    label: string;
    items: { id: K; judul: string; sub?: string }[];
    sel: Pilih<K>;
    onPilih: (x: K) => void;
    tambah?: { label: string; on: () => void };
}) {
    return (
        <nav className="card prof-daftar" aria-label={p.label}>
            <ul>
                {p.items.map((x) => (
                    <li key={x.id}>
                        <button type="button" aria-pressed={x.id === p.sel} onClick={() => p.onPilih(x.id)}>
                            <b>{x.judul}</b>
                            {x.sub && <span className="small">{x.sub}</span>}
                        </button>
                    </li>
                ))}
            </ul>
            {p.tambah && (
                <button
                    type="button"
                    className="btn btn--small prof-tambah"
                    aria-pressed={p.sel === BARU}
                    onClick={p.tambah.on}
                >
                    <PlusIcon aria-hidden="true" />
                    {p.tambah.label}
                </button>
            )}
        </nav>
    );
}

/** The large photo of a form with its buttons, or an empty frame that says what it takes. */
export function Gambar({
    lang,
    foto,
    alt,
    children,
}: {
    lang: Lang;
    foto: Foto | null;
    alt: string;
    children: ReactNode;
}) {
    return (
        <figure className="prof-gambar">
            {foto ? (
                <img
                    src={foto.kecil}
                    srcSet={`${foto.kecil} 480w, ${foto.besar} 1600w`}
                    sizes="(max-width: 1100px) 92vw, 720px"
                    alt={alt}
                    decoding="async"
                />
            ) : (
                <span className="small">{E[lang].jenisFoto}</span>
            )}
            <figcaption>{children}</figcaption>
        </figure>
    );
}
