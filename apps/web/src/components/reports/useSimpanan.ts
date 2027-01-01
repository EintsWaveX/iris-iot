/**
 * Saves what is typed (the session's note, a draft report): one save at a time, each naming the version it was written over
 * (`dasar`). When another version is stored by then, the server refuses, saving stops, and `lain` holds what stands there
 * until the writer chooses. Leaving saves at once; closing the page asks first. What could not be stored on leaving waits in
 * this browser tab (sessionStorage) and is there again when the same text is opened: saved then, or put beside the other one.
 */
import { useCallback, useEffect, useRef, useState } from "react";

type Jawab<V> = { ok: true; pada: string } | { ok: false; kode?: string; lain?: V };

const JEDA_MS = 900;
const ULANG_MS = 10_000;

/** What was typed under this key and is not stored yet. */
export function sisaTulisan<T>(kunci: string): { isi: T; dasar: string | null } | null {
    try {
        return JSON.parse(sessionStorage.getItem(kunci) ?? "null");
    } catch {
        return null;
    }
}
const taruhSisa = (kunci: string, isi: unknown, dasar: string | null) => {
    try {
        sessionStorage.setItem(kunci, JSON.stringify({ isi, dasar }));
    } catch {
        // Storage full or closed: the save on its way is what is left.
    }
};
const lepasSisa = (kunci: string) => {
    try {
        sessionStorage.removeItem(kunci);
    } catch {
        // Nothing was kept either.
    }
};

export function useSimpanan<T, V extends { pada: string }>(o: {
    awal: T;
    dasar: string | null;
    kirim(isi: T, dasar: string | null): Promise<Jawab<V>>;
    /** The stored version is this very save of mine, whose answer never came. */
    punyaku(v: V, terkirim: T): boolean;
    /** Where unsaved text waits after leaving; one per person and text. */
    kunci: string;
    /** Said when a save is refused while the writer is no longer looking at the text. */
    tertinggal: string;
    /** False while the text stands on a tab that is not shown. */
    terlihat?: boolean;
}) {
    const [sisa] = useState(() => sisaTulisan<T>(o.kunci));
    const awal = sisa ?? { isi: o.awal, dasar: o.dasar };
    const [isi, setIsi] = useState(awal.isi);
    const [pada, setPada] = useState(awal.dasar);
    const [st, setSt] = useState<"diam" | "menyimpan" | "gagal">("diam");
    const [kode, setKode] = useState<string>();
    const [lain, setLain] = useState<V | null>(null);
    const cara = useRef(o);
    cara.current = o;
    const k = useRef({
        ...awal,
        terkirim: null as T | null,
        kotor: !!sisa,
        hidup: true,
        dikabari: false,
        bentrok: false,
        jalan: null as Promise<boolean> | null,
        timer: undefined as number | undefined,
    });

    /** True once everything typed so far is stored. */
    const simpan = useCallback((): Promise<boolean> => {
        const s = k.current;
        window.clearTimeout(s.timer);
        if (s.jalan) return s.jalan;
        if (s.bentrok || !s.kotor) return Promise.resolve(!s.bentrok);
        // After leaving, this save speaks only for text that still waits: opened again, the new editor has taken it over.
        const { kunci } = cara.current;
        const menunggu = () => s.hidup || JSON.stringify(sisaTulisan(kunci)?.isi) === JSON.stringify(s.isi);
        const kabari = () => {
            if (s.dikabari || (s.hidup && cara.current.terlihat !== false) || !menunggu()) return;
            s.dikabari = true;
            window.Toast?.show(cara.current.tertinggal, "warn");
        };
        if (!menunggu()) return Promise.resolve(false);
        s.jalan = (async () => {
            setSt("menyimpan");
            while (s.kotor) {
                s.kotor = false;
                const kini = s.isi;
                const sebelumnya = s.terkirim;
                s.terkirim = kini;
                const r = await cara.current.kirim(kini, s.dasar);
                if (r.ok) {
                    s.dasar = r.pada;
                    s.dikabari = false;
                    setPada(r.pada);
                    continue;
                }
                s.kotor = true;
                const { lain: v } = r;
                if (
                    v &&
                    (cara.current.punyaku(v, kini) || (sebelumnya !== null && cara.current.punyaku(v, sebelumnya)))
                ) {
                    s.dasar = v.pada;
                    continue;
                }
                if (v) {
                    s.bentrok = true;
                    setSt("diam");
                    setLain(v);
                    kabari();
                    return false;
                }
                setKode(r.kode);
                setSt("gagal");
                kabari();
                s.timer = window.setTimeout(() => void simpan(), ULANG_MS);
                return false;
            }
            if (menunggu()) lepasSisa(kunci);
            setSt("diam");
            return true;
        })().finally(() => (s.jalan = null));
        return s.jalan;
    }, []);

    useEffect(() => {
        const sembunyi = () => document.hidden && void simpan();
        const tutup = (e: BeforeUnloadEvent) => (k.current.kotor || k.current.jalan) && e.preventDefault();
        document.addEventListener("visibilitychange", sembunyi);
        window.addEventListener("beforeunload", tutup);
        k.current.hidup = true;
        void simpan(); // what an earlier visit left unsaved
        return () => {
            document.removeEventListener("visibilitychange", sembunyi);
            window.removeEventListener("beforeunload", tutup);
            const s = k.current;
            s.hidup = false;
            if (s.kotor || s.jalan) taruhSisa(cara.current.kunci, s.isi, s.dasar);
            void simpan();
        };
    }, [simpan]);

    const ubah = useCallback(
        (fn: (x: T) => T) => {
            const s = k.current;
            s.isi = fn(s.isi);
            s.kotor = true;
            setIsi(s.isi);
            if (s.bentrok) return;
            setSt("menyimpan");
            window.clearTimeout(s.timer);
            s.timer = window.setTimeout(() => void simpan(), JEDA_MS);
        },
        [simpan],
    );
    /** Everything typed is stored and nothing is on its way. */
    const bersih = useCallback(() => !k.current.kotor && !k.current.jalan, []);
    /** Takes a stored version over: always when chosen (`paksa`), by itself only when it is newer and nothing of mine waits. */
    const ambil = useCallback(
        (v: T, versi: string, paksa = false) => {
            const s = k.current;
            if (!paksa && (!bersih() || (s.dasar && versi <= s.dasar))) return;
            window.clearTimeout(s.timer);
            lepasSisa(cara.current.kunci);
            Object.assign(s, { isi: v, dasar: versi, kotor: false, bentrok: false });
            setIsi(v);
            setPada(versi);
            setLain(null);
            setSt("diam");
        },
        [bersih],
    );
    /** Ends the disagreement: `v` is saved over the version now stored. */
    const timpa = useCallback(
        (v: T, versi: string) => {
            Object.assign(k.current, { dasar: versi, bentrok: false });
            setLain(null);
            ubah(() => v);
            void simpan();
        },
        [ubah, simpan],
    );
    /** Nothing more is saved from here: the draft is deleted, sent elsewhere, or given up. */
    const buang = useCallback(() => {
        window.clearTimeout(k.current.timer);
        lepasSisa(cara.current.kunci);
        Object.assign(k.current, { kotor: false, bentrok: false });
    }, []);
    /** The stored version the text on the screen stands on. */
    const versi = useCallback(() => k.current.dasar, []);
    return { isi, pada, st, kode, lain, ubah, simpan, ambil, timpa, buang, bersih, versi };
}
