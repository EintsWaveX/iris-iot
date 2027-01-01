/**
 * A Praktikan's way through the module's steps in a running session
 * (2026-10-12): Modul, Ringkasan, Persiapan Alat, Kode, Live (and Module 4's
 * Perburuan, which keeps its own lock).
 *
 * - Kode opens once Persiapan Alat is finished, Live once Kode is. Modul and
 *   Ringkasan hold nothing: they are finished by going further (v2, 2026-12-22).
 * - Finished: Persiapan Alat when every checklist item is ticked, Kode when
 *   every blank is right, Live after one capture, Perburuan when the hunt is
 *   over.
 * - A finished step stays open for good, even if a tick is undone later,
 *   so a group never gets locked out mid-session.
 * - TP (Phase 13) is the week before's work: never locked, never a lock.
 *
 * What was visited and finished is kept per session in localStorage.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { getJson } from "../../lib/app";
import { useSiaran } from "../../lib/siaran";
import { readSetup, SETUP_BERUBAH } from "./SetupChecklist";
import { KODE_PROGRES } from "./BlankFile";
import { sudahLewat } from "../../lib/langkah-garis";

export type StepId = "modul" | "brief" | "tp" | "praktikum" | "setup" | "code" | "live" | "hunt";

interface Catatan {
    lihat: StepId[];
    selesai: StepId[];
}

const kunci = (sesiId: number, modul: number) => `iris-langkah-s${sesiId}-m${modul}`;

function baca(sesiId: number, modul: number): Catatan {
    try {
        const v = JSON.parse(localStorage.getItem(kunci(sesiId, modul)) || "null");
        if (v && Array.isArray(v.lihat) && Array.isArray(v.selesai)) return v;
    } catch {
        /* private mode */
    }
    return { lihat: [], selesai: [] };
}

function tulis(sesiId: number, modul: number, c: Catatan) {
    try {
        localStorage.setItem(kunci(sesiId, modul), JSON.stringify(c));
    } catch {
        /* private mode: this visit still follows it */
    }
}

interface Langkah {
    /** Is the step finished now? */
    selesai: (s: StepId) => boolean;
    /** May the step be opened? */
    terbuka: (s: StepId) => boolean;
    /** The first step not finished before `s` (why `s` is locked), if any */
    penghalang: (s: StepId) => StepId | null;
    /** Was the step on screen in this session? */
    dibaca: (s: StepId) => boolean;
    /** Ticked items and right blanks, for the cards */
    persiapan: { n: number; total: number };
    kode: { n: number; total: number };
    /** The step a session should open on: the first one not finished */
    awal: StepId;
    /** The saved visits and the drafts are read */
    siap: boolean;
}

export function useLangkah({
    aktif,
    sesiId,
    modul,
    steps,
    step,
    persiapan,
    berkas,
    tangkapan,
    huntSelesai,
}: {
    /** A Praktikan in this module's running session */
    aktif: boolean;
    sesiId: number | null;
    modul: number;
    steps: StepId[];
    /** The step on screen, null until the first one is chosen */
    step: StepId | null;
    /** The checklist's item count */
    persiapan: number;
    /** Each code file with its blank count */
    berkas: { slug: string; blanks: number }[];
    /** Captures saved for the group (null while unknown) */
    tangkapan: number | null;
    huntSelesai: boolean;
}): Langkah | null {
    const [cat, setCat] = useState<Catatan>({ lihat: [], selesai: [] });
    const [catSiap, setCatSiap] = useState(false);
    useEffect(() => {
        if (!aktif || !sesiId) return;
        setCat(baca(sesiId, modul));
        setCatSiap(true);
    }, [aktif, sesiId, modul]);

    const ubah = useCallback(
        (fn: (c: Catatan) => Catatan) =>
            setCat((c) => {
                const n = fn(c);
                if (n !== c && sesiId) tulis(sesiId, modul, n);
                return n;
            }),
        [sesiId, modul],
    );

    // The checklist, read again on every tick.
    const [setupN, setSetupN] = useState(0);
    useEffect(() => {
        if (!aktif) return;
        const muat = () => setSetupN(readSetup(modul).filter((i) => i < persiapan).length);
        muat();
        window.addEventListener(SETUP_BERUBAH, muat);
        return () => window.removeEventListener(SETUP_BERUBAH, muat);
    }, [aktif, modul, persiapan]);

    // Blanks right per file: the saved drafts at first, then each file's own
    // count as the Kode step checks answers.
    const [kode, setKode] = useState<Record<string, number>>({});
    const [kodeSiap, setKodeSiap] = useState(false);
    const [segarKode, setSegarKode] = useState(0);
    useSiaran(["jawaban", "jurnal"], () => setSegarKode((n) => n + 1), aktif);
    useEffect(() => {
        if (!aktif) return;
        let alive = true;
        void Promise.all(
            berkas.map((b) =>
                getJson<{ ok: boolean; jawaban?: Record<string, { benar: boolean }> }>(
                    `/api/modul/draft?modul=${modul}&berkas=${b.slug}`,
                )
                    .then((d) => [b.slug, Object.values(d.jawaban ?? {}).filter((x) => x.benar).length])
                    .catch(() => [b.slug, 0]),
            ),
        ).then((rows) => {
            if (!alive) return;
            setKode(Object.fromEntries(rows));
            setKodeSiap(true);
        });
        return () => {
            alive = false;
        };
    }, [aktif, modul, berkas.map((b) => b.slug).join(), segarKode]);
    const [total, setTotal] = useState<Record<string, number>>({});
    useEffect(() => {
        if (!aktif) return;
        const on = (e: Event) => {
            const d = (e as CustomEvent<{ slug: string; benar: number; total: number }>).detail;
            setKode((k) => (k[d.slug] === d.benar ? k : { ...k, [d.slug]: d.benar }));
            setTotal((t) => (t[d.slug] === d.total ? t : { ...t, [d.slug]: d.total }));
        };
        window.addEventListener(KODE_PROGRES, on);
        return () => window.removeEventListener(KODE_PROGRES, on);
    }, [aktif]);
    const kodeSelesai =
        berkas.length > 0 &&
        berkas.every((b) => {
            const t = total[b.slug] ?? b.blanks;
            return t === 0 || (kode[b.slug] ?? 0) >= t;
        });

    const sekarang = useCallback(
        (s: StepId): boolean => {
            if (s === "modul" || s === "brief") return cat.selesai.includes(s);
            if (s === "setup") return persiapan === 0 || setupN >= persiapan;
            if (s === "code") return kodeSelesai;
            if (s === "live") return (tangkapan ?? 0) > 0;
            if (s === "hunt") return huntSelesai;
            return true;
        },
        [cat.selesai, persiapan, setupN, kodeSelesai, tangkapan, huntSelesai],
    );

    // Once finished, a step stays open for good.
    useEffect(() => {
        if (!aktif || !catSiap) return;
        const baru = steps.filter((s) => sekarang(s) && !cat.selesai.includes(s));
        if (baru.length) ubah((c) => ({ ...c, selesai: [...c.selesai, ...baru] }));
    }, [aktif, catSiap, steps.join(), sekarang, cat.selesai, ubah]);

    // Visiting a step finishes the reading before it.
    useEffect(() => {
        if (!aktif || !catSiap || !step) return;
        const lewat = sudahLewat(steps, step).filter((s) => !cat.selesai.includes(s));
        if (cat.lihat.includes(step) && !lewat.length) return;
        ubah((c) => ({
            lihat: [...new Set([...c.lihat, step])],
            selesai: [...new Set([...c.selesai, ...lewat])],
        }));
    }, [aktif, catSiap, steps.join(), step, cat, ubah]);

    return useMemo(() => {
        if (!aktif) return null;
        const pernah = (s: StepId) => cat.selesai.includes(s) || sekarang(s);
        // The hunt keeps its own lock (it opens when the Asisten starts it).
        const sendiri = (x: StepId) => x === "hunt" || x === "tp";
        const penghalang = (s: StepId): StepId | null => {
            if (sendiri(s)) return null;
            const lalu = steps.slice(0, Math.max(0, steps.indexOf(s)));
            return lalu.find((x) => (x === "setup" || x === "code" || x === "live") && !pernah(x)) ?? null;
        };
        const jumlah = (n: (b: { slug: string; blanks: number }) => number) => berkas.reduce((a, b) => a + n(b), 0);
        return {
            selesai: sekarang,
            terbuka: (s) => penghalang(s) === null,
            penghalang,
            dibaca: (s) => cat.lihat.includes(s),
            persiapan: { n: Math.min(setupN, persiapan), total: persiapan },
            kode: {
                n: jumlah((b) => kode[b.slug] ?? 0),
                total: jumlah((b) => total[b.slug] ?? b.blanks),
            },
            awal: steps.find((s) => !sendiri(s) && !pernah(s)) ?? steps[steps.length - 1],
            siap: catSiap && kodeSiap && tangkapan !== null,
        };
    }, [aktif, cat, sekarang, steps.join(), setupN, persiapan, kode, total, catSiap, kodeSiap, tangkapan]);
}
