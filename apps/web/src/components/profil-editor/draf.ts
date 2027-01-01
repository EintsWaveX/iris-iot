/** A form's draft on live data: what I typed stays, what I left alone follows a colleague's save. */
import { useEffect, useRef, useState } from "react";
import type { Lang } from "../../lib/kelas";
import { useTahanPergi } from "../../lib/belum-simpan";
import { useJaga, type Jaga } from "../schedule/v2/fokus";
import { E } from "./editorStrings";
import type { Hasil } from "./tulis";

const sama = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const objek = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** Photos are known by their address: it is theirs for good, while a new one has no id yet. */
type Berfoto = { besar: string };
function gabungFoto<T extends Berfoto>(dasar: T[], isi: T[], baru: T[]): T[] {
    const di = (l: T[], f: T) => l.find((x) => x.besar === f.besar);
    return [
        ...isi.flatMap((f) => {
            const kini = di(baru, f);
            return kini ? [kini] : di(dasar, f) ? [] : [f];
        }),
        ...baru.filter((f) => !di(dasar, f) && !di(isi, f)),
    ];
}

/** `dasar`: what my typing started from; `isi`: the form now; `baru`: the server now. */
export function gabung<T>(dasar: T, isi: T, baru: T): T {
    if (sama(isi, dasar)) return baru;
    if (Array.isArray(isi) && Array.isArray(dasar) && Array.isArray(baru)) return gabungFoto(dasar, isi, baru) as T;
    if (objek(isi) && objek(dasar) && objek(baru))
        return Object.fromEntries(Object.keys(isi).map((k) => [k, gabung(dasar[k], isi[k], baru[k])])) as T;
    return isi;
}

/** Every text trimmed, as the server stores it. */
export function rapi<T>(v: T): T {
    if (typeof v === "string") return v.trim() as T;
    if (Array.isArray(v)) return v.map(rapi) as T;
    return objek(v) ? (Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rapi(x)])) as T) : v;
}

export interface Form<T> {
    isi: T;
    dasar: T;
    set: (v: Partial<T>) => void;
    /** For something that lands later (an upload): built on what the form holds then. */
    ubah: (f: (isi: T) => Partial<T>) => void;
    kotor: boolean;
    busy: boolean;
    /** Photos are still going up: saving waits for them, and leaving asks. */
    naik: boolean;
    setNaik: (b: boolean) => void;
    /** Counts the refused saves: each one shows what is missing. */
    dicoba: number;
    galat: string | null;
    simpan: () => Promise<boolean>;
    batal: () => void;
    ref: React.RefObject<HTMLElement | null>;
}

/**
 * One form of the editor. `simpanan` is what the server has (null: a new one, or one a colleague just deleted, so the typing stays);
 * `periksa` says what keeps it from being saved: true for a text that marks itself, or a sentence.
 */
export function useForm<T extends object>(o: {
    lang: Lang;
    simpanan: T | null;
    awal: T;
    jaga: React.RefObject<Jaga | null>;
    periksa: (isi: T, dasar: T) => string | boolean;
    /** Sends it; a sentence is a refusal to show in the form. */
    kirim: (isi: T, dasar: T) => Promise<Hasil | string>;
}): Form<T> {
    const mula = o.simpanan ?? o.awal;
    const [s, setS] = useState({ lihat: o.simpanan, dasar: mula, isi: mula });
    const [busy, setBusy] = useState(false);
    const [naik, setNaik] = useState(false);
    const jalan = useRef<Promise<boolean> | null>(null);
    const [dicoba, setDicoba] = useState(0);
    const [galat, setGalat] = useState<string | null>(null);
    const ref = useRef<HTMLElement | null>(null);
    if (o.simpanan && !sama(o.simpanan, s.lihat))
        setS({ lihat: o.simpanan, dasar: o.simpanan, isi: gabung(s.dasar, s.isi, o.simpanan) });
    const kotor = !sama(s.isi, s.dasar);

    const mulai = () => (jalan.current = kirimkan().finally(() => (jalan.current = null)));
    const akhir = useRef({ kotor, mulai });
    const [, gambar] = useState({});
    const usai = useRef<(() => void) | null>(null);
    useEffect(() => {
        usai.current?.();
        usai.current = null;
    });
    akhir.current = { kotor, mulai };
    /** While a save is on its way: waits for it, then sends only what was typed since, never the same thing twice. */
    async function simpan(): Promise<boolean> {
        if (!jalan.current) return mulai();
        if (!(await jalan.current)) return false;
        await new Promise<void>((r) => ((usai.current = r), gambar({}))); // the form takes that save in first
        return akhir.current.kotor ? akhir.current.mulai() : true;
    }
    async function kirimkan(): Promise<boolean> {
        if (naik) {
            window.Toast?.show(E[o.lang].tungguFoto, "warn");
            return false;
        }
        const kurang = o.periksa(s.isi, s.dasar);
        setGalat(typeof kurang === "string" ? kurang : null);
        setDicoba(kurang ? dicoba + 1 : 0);
        if (kurang) {
            setTimeout(() => ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 60);
            return false;
        }
        setBusy(true);
        const terkirim = rapi(s.isi);
        const r = await o.kirim(terkirim, s.dasar);
        setBusy(false);
        if (typeof r === "string") setGalat(r);
        if (typeof r === "string" || !r.ok) return false;
        setS((x) => ({ ...x, dasar: terkirim, isi: gabung(s.isi, x.isi, terkirim) }));
        return true;
    }
    const batal = () => {
        setS((x) => ({ ...x, isi: x.dasar }));
        setDicoba(0);
        setGalat(null);
    };
    useTahanPergi(kotor || naik);
    useJaga(o.jaga, kotor || naik ? { body: E[o.lang].tanya, simpan, buang: batal } : null);
    const ubah: Form<T>["ubah"] = (f) => setS((x) => ({ ...x, isi: { ...x.isi, ...f(x.isi) } }));
    return {
        isi: s.isi,
        dasar: s.dasar,
        set: (v) => ubah(() => v),
        ubah,
        kotor,
        busy,
        naik,
        setNaik,
        dicoba,
        galat,
        simpan,
        batal,
        ref,
    };
}
