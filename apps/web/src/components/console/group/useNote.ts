import { useEffect, useRef, useState } from "react";
import { postJson } from "../../../lib/app";

const TUNGGU = 800;
/** Text typed in this page, by session and group. It outlives the part being closed: until it is saved, and then until the
 *  report has caught up (`dasar` is what the report still said when it was saved). */
const naskah = new Map<string, { teks: string; dasar?: string | null }>();
/** The unsaved ones also survive a reload, in this tab. */
const simpanan = {
    baca: (k: string) => {
        try {
            return sessionStorage.getItem(k);
        } catch {
            return null;
        }
    },
    tulis: (k: string, teks: string | null) => {
        try {
            if (teks === null) sessionStorage.removeItem(k);
            else sessionStorage.setItem(k, teks);
        } catch {
            /* private mode: it lasts until the page closes */
        }
    },
};

/** Catatan Kelompok: saves itself a moment after typing stops, or when the box is left. `onLost`: the save failed after the part was closed. */
export function useNote(
    nim: string,
    sesiId: number,
    kelompokId: number,
    laporan: string | null,
    onSaved: () => void,
    onLost: () => void,
) {
    const key = `iris.konsol.catatan.${nim}.${sesiId}.${kelompokId}`;
    const [teks, setTeks] = useState(() => {
        const n = naskah.get(key);
        if (n && n.dasar !== undefined && n.dasar !== laporan) naskah.delete(key);
        const lama = n ? null : simpanan.baca(key);
        if (lama !== null) naskah.set(key, { teks: lama });
        return naskah.get(key)?.teks ?? laporan ?? "";
    });
    const [status, setStatus] = useState<"" | "simpan" | "beres" | "gagal">(() =>
        naskah.has(key) && naskah.get(key)!.dasar === undefined ? "gagal" : "",
    );
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    const dasar = useRef(laporan);
    const terbuka = useRef(true);

    useEffect(() => {
        if (dasar.current === laporan) return;
        dasar.current = laporan;
        // the report moved: take its text, unless something here is still unsaved
        const n = naskah.get(key);
        if (n && n.dasar === undefined) return;
        naskah.delete(key);
        // the server trims: its copy of this text must not take away a space just typed
        setTeks((x) => (x.trim() === (laporan ?? "") ? x : (laporan ?? "")));
    }, [key, laporan]);

    async function simpan() {
        clearTimeout(timer.current);
        const n = naskah.get(key);
        if (!n || n.dasar !== undefined) return;
        setStatus("simpan");
        const r = await postJson<{ ok: boolean }>("/api/session/catatan", {
            sesiId,
            kelompokId,
            catatan: n.teks,
        }).catch(() => ({ ok: false }));
        if (naskah.get(key) !== n) return; // typed on meanwhile: the next save has it
        if (r.ok) {
            n.dasar = dasar.current;
            simpanan.tulis(key, null);
            onSaved();
        } else if (!terbuka.current) onLost();
        setStatus(r.ok ? "beres" : "gagal");
    }
    function ketik(v: string) {
        setTeks(v);
        setStatus("");
        naskah.set(key, { teks: v });
        simpanan.tulis(key, v);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => void simpan(), TUNGGU);
    }
    // leaving the part saves what is there
    const akhir = useRef(simpan);
    akhir.current = simpan;
    useEffect(() => {
        terbuka.current = true;
        return () => {
            terbuka.current = false;
            void akhir.current();
        };
    }, []);
    return { teks, status, ketik, simpan };
}
