/**
 * What is being written beside its stored copy. Nothing typed is lost: letters typed while a save is on its way stay on top
 * of the version it made, and a version somebody else saved is taken in only while nothing here was touched.
 */
import { useEffect, useRef, useState } from "react";
import { useTahanPergi } from "../../../../../lib/belum-simpan";
import { canon } from "../../../../../lib/recruitment/bank-rules";

interface Tersimpan<D> {
    version: number;
    draft: D;
}

export function useNaskah<D>(awal: D | null, ada: Tersimpan<D> | null) {
    const [asal, setAsal] = useState(awal);
    const [d, setD] = useState(awal);
    /** The stored version this text was written on: what a save says it replaces */
    const versi = useRef(0);
    const [lama, setLama] = useState(false);
    /** The newest stored version seen, and whether this editor is still on the page: an answer can come late for both */
    const terbaru = useRef(0),
        hidup = useRef(true);
    terbaru.current = ada?.version ?? 0;
    useEffect(() => {
        hidup.current = true;
        return () => void (hidup.current = false);
    }, []);
    const kotor = !!d && !!asal && d !== asal && canon(d) !== canon(asal);
    useTahanPergi(kotor);

    const muat = (x: Tersimpan<D>) => {
        versi.current = x.version;
        setAsal(x.draft);
        setD(x.draft);
        setLama(false);
    };
    useEffect(() => {
        if (!ada || ada.version <= versi.current) return;
        if (kotor && canon(ada.draft) !== canon(d)) setLama(true);
        else muat(ada);
    }, [ada?.version]);

    return {
        asal,
        d,
        kotor,
        versi,
        hidup,
        /** Somebody else saved it: a save from here would be refused */
        lama,
        tandaiLama: () => setLama(true),
        muat,
        ubah: (f: (d: D) => D) => setD((x) => x && f(x)),
        /** Our own save went through: `kirim` is what was sent, `x` what is stored now. */
        tersimpan(kirim: D, x: Tersimpan<D>) {
            versi.current = x.version;
            setLama(terbaru.current > x.version);
            setAsal(x.draft);
            setD((kini) => (kini === kirim ? x.draft : kini));
        },
    };
}
