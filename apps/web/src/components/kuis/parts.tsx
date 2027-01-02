/**
 * Small pieces the projector and the phone share: shapes, the timer ring, counting numbers, the answer tiles, the ranked rows and
 * the podium. Motion follows the site's levels (`m`): full and ldm animate, reduce shows the end state at once.
 */
import gsap from "gsap";
import { calmMotion } from "../../lib/calm-motion";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowDownIcon, ArrowUpIcon, CheckCircleIcon, CrownSimpleIcon, FireIcon } from "@phosphor-icons/react";
import type { BarisPapan } from "../../lib/quiz/engine";
import type { SoalPublik } from "../../lib/quiz/types";
import { warnaUntuk, type WarnaPilihan } from "../../lib/quiz/colours";
import { bunyi } from "./fx";
import type { KuisTeks } from "./kuisStrings";

export function Bentuk({ w }: { w: WarnaPilihan }) {
    return (
        <svg className={`kz-sh kz-sh--${w.nada}`} viewBox="0 0 24 24" aria-hidden="true">
            {w.bentuk === "segitiga" && <path d="M12 3 22 20H2Z" />}
            {w.bentuk === "belah-ketupat" && <path d="M12 2 22 12 12 22 2 12Z" />}
            {w.bentuk === "lingkaran" && <circle cx="12" cy="12" r="9" />}
            {w.bentuk === "kotak" && <rect x="3" y="3" width="18" height="18" rx="2" />}
        </svg>
    );
}

// ---------- the clock

/** Whole seconds left on a timed phase, by the server's clock; frozen at `sisaJeda` while paused. */
export function useDetikSisa(
    akhir: number | null,
    sisaJeda: number | null,
    sekarang: () => number,
    aktif: boolean,
): number | null {
    const [ms, setMs] = useState<number | null>(null);
    useEffect(() => {
        if (!aktif) return setMs(null);
        if (akhir === null) return setMs(sisaJeda);
        const tik = () => setMs(Math.max(0, akhir - sekarang()));
        tik();
        const id = window.setInterval(tik, 100);
        return () => window.clearInterval(id);
    }, [akhir, sisaJeda, aktif, sekarang]);
    return ms === null ? null : Math.ceil(ms / 1000);
}

/**
 * A phase that changes takes the focused button with it, and the keyboard would start again at the top of the page: the new
 * phase's own area takes the focus then. Never from something that still has it.
 */
export function useFokusFase(kunci: string) {
    const ref = useRef<HTMLElement>(null);
    const awal = useRef(kunci);
    useEffect(() => {
        if (awal.current === kunci) return;
        awal.current = "";
        const id = window.setTimeout(
            () => document.activeElement === document.body && ref.current?.focus({ preventScroll: true }),
            200,
        ); // after Fade's way out
        return () => window.clearTimeout(id);
    }, [kunci]);
    return ref;
}

/** The 3, 2, 1 with its sound; the same on the projector and the phones. */
export function Hitung({
    detik,
    judul,
    t,
    dijeda,
}: {
    detik: number | null;
    judul: string;
    t: KuisTeks;
    dijeda: boolean;
}) {
    const lalu = useRef<number | null>(null);
    useEffect(() => {
        if (detik === null || detik === lalu.current) return;
        lalu.current = detik;
        bunyi(detik > 0 ? "tik" : "go");
    }, [detik]);
    return (
        <section className="flex-1 grid place-content-center justify-items-center gap-4 py-6 text-center">
            <h1 className="font-display font-bold text-[clamp(1.2rem,2vw,2.2rem)] text-muted">{judul}</h1>
            <p key={detik ?? "x"} className="kz-cd__n" aria-live="assertive">
                {detik === null ? "" : detik > 0 ? detik : t.go}
            </p>
            <p className="kz-cd__s">{dijeda ? t.dijeda : t.siap}</p>
        </section>
    );
}

/**
 * The countdown ring. The sweep is a CSS animation that starts part way in (a negative delay) when the page opens mid question, so it
 * is smooth and costs no re-render; it stands still while the clock is paused.
 */
export function Cincin({
    totalMs,
    sisaMs,
    dijeda,
    detik,
    kunci,
    label,
}: {
    totalMs: number;
    sisaMs: number | null;
    dijeda: boolean;
    detik: number | null;
    kunci: string;
    label: string;
}) {
    // How far into the phase the sweep starts, fixed per phase (and per pause or resume): fed back in on every tick, a running animation
    // jumped ahead by the time already elapsed, so the ring emptied before the number hit 0.
    const sudahTahu = sisaMs !== null;
    const lewat = useMemo(
        () => (sisaMs === null ? 0 : Math.max(0, totalMs - sisaMs)),
        [kunci, dijeda, totalMs, sudahTahu],
    );
    return (
        <div
            className="kz-ring"
            role="timer"
            aria-label={label}
            data-low={(detik !== null && detik <= 5 && !dijeda) || undefined}
            data-jeda={dijeda || undefined}
            style={{ "--kz-dur": `${totalMs}ms`, "--kz-tunda": `${-lewat}ms` } as CSSProperties}
        >
            <svg viewBox="0 0 44 44" aria-hidden="true">
                <circle cx="22" cy="22" r="19" />
                {/* drawn once the clock is known, so the sweep starts at the right point instead of at full */}
                {sudahTahu && (
                    <circle key={`${kunci}-${dijeda}`} className="kz-ring__v" cx="22" cy="22" r="19" pathLength="100" />
                )}
            </svg>
            <b className="mono">{detik ?? "·"}</b>
        </div>
    );
}

// ---------- numbers

/** A number that counts up to its value. */
export function Angka({
    nilai,
    t,
    durasi = 0.9,
    awal,
}: {
    nilai: number;
    t: KuisTeks;
    durasi?: number;
    awal?: number;
}) {
    const [tampil, setTampil] = useState(awal ?? nilai);
    const dari = useRef(awal ?? nilai);
    useEffect(() => {
        if (calmMotion()) {
            setTampil(nilai);
            dari.current = nilai;
            return;
        }
        const o = { v: dari.current };
        const tw = gsap.to(o, {
            v: nilai,
            duration: durasi,
            ease: "power2.out",
            onUpdate: () => setTampil(Math.round(o.v)),
        });
        return () => {
            tw.kill();
            dari.current = o.v;
        };
    }, [nilai, durasi]);
    return <>{tampil.toLocaleString(t.lokal)}</>;
}

// ---------- the answer tiles

/** The answers, the same for the projector and the phone: tap to answer (`onPilih`), or the reveal with the right one and how many chose each. */
export function Pilihan({
    soal,
    t,
    benar,
    sebaran,
    onPilih,
}: {
    soal: SoalPublik;
    t: KuisTeks;
    benar?: number;
    sebaran?: number[];
    onPilih?: (i: number) => void;
}) {
    const total = Math.max(1, ...(sebaran ? [sebaran.reduce((a, x) => a + x, 0)] : []));
    return (
        <ol className={onPilih ? "kz-ops kz-ops--hp" : "kz-ops"} aria-label={t.pilihan}>
            {soal.pilihan.map((teks, i) => {
                const w = warnaUntuk(soal.pilihan.length, i);
                const isi = (
                    <>
                        <Bentuk w={w} />
                        <span className="kz-op__t">
                            <span className="sr">{t.bentuk[w.bentuk]}: </span>
                            {teks}
                        </span>
                        {sebaran && (
                            <span className="kz-op__n mono">
                                {sebaran[i]}
                                <span className="sr"> {t.dipilihN(sebaran[i])}</span>
                            </span>
                        )}
                        {benar === i && (
                            <span className="kz-op__ok">
                                <CheckCircleIcon weight="fill" aria-hidden="true" />
                                <span className="sr">{t.jawabanIni}</span>
                            </span>
                        )}
                        {sebaran && (
                            <i
                                className="kz-op__bar"
                                style={{ "--w": `${(sebaran[i] / total) * 100}%` } as CSSProperties}
                                aria-hidden="true"
                            />
                        )}
                    </>
                );
                const kelas = `kz-op kz-op--${w.nada}${benar === undefined ? "" : benar === i ? " is-right" : " is-dim"}`;
                return (
                    <li key={i}>
                        {onPilih ? (
                            <button type="button" className={kelas} onClick={() => onPilih(i)}>
                                {isi}
                            </button>
                        ) : (
                            <div className={kelas}>{isi}</div>
                        )}
                    </li>
                );
            })}
        </ol>
    );
}

// ---------- people and places

const NADA = ["accent", "ok", "warn", "danger"] as const;

/** Initials in a tone that stays with the person the whole game. */
export function Avatar({ nim, nama, besar }: { nim: string; nama: string; besar?: boolean }) {
    let h = 0;
    for (const c of nim) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const k = nama.trim().split(/\s+/);
    return (
        <span className={`kz-av kz-av--${NADA[h % 4]}${besar ? " kz-av--lg" : ""}`} aria-hidden="true">
            {((k[0]?.[0] ?? "?") + (k.length > 1 ? (k.at(-1)?.[0] ?? "") : "")).toUpperCase()}
        </span>
    );
}

/** How many places somebody moved; nothing when they stayed. */
export function Pindah({ naik, t, kata }: { naik: number; t: KuisTeks; kata?: boolean }) {
    if (!naik) return <span className="kz-mv">{!kata && <span className="sr">{t.tetap}</span>}</span>;
    const Ikon = naik > 0 ? ArrowUpIcon : ArrowDownIcon;
    const teks = naik > 0 ? t.naik : t.turun;
    return (
        <span className={`kz-mv kz-mv--${naik > 0 ? "up" : "down"}`}>
            <Ikon weight="bold" aria-hidden="true" />
            {kata ? `${teks} ` : <span className="sr">{teks} </span>}
            {Math.abs(naik)}
        </span>
    );
}

/** The ranked rows. When the order changes the rows glide to their new places (FLIP). */
export function DaftarPapan({ baris, t, saya }: { baris: BarisPapan[]; t: KuisTeks; saya?: string }) {
    const ol = useRef<HTMLOListElement>(null);
    const posisi = useRef(new Map<string, number>());
    useLayoutEffect(() => {
        const anak = [...(ol.current?.children ?? [])] as HTMLElement[];
        const lama = posisi.current;
        posisi.current = new Map(anak.map((c) => [c.dataset.nim ?? "", c.offsetTop]));
        if (calmMotion()) return;
        anak.forEach((c, i) => {
            const y = lama.get(c.dataset.nim ?? "");
            if (y === undefined)
                gsap.fromTo(
                    c,
                    { opacity: 0, y: 10 },
                    { opacity: 1, y: 0, duration: 0.42, delay: i * 0.05, ease: "power3.out" },
                );
            else if (y !== c.offsetTop)
                gsap.fromTo(c, { y: y - c.offsetTop }, { y: 0, duration: 0.8, ease: "power3.out" });
        });
    });
    return (
        <ol className="kz-rks" ref={ol}>
            {baris.map((b) => (
                <li key={b.nim} data-nim={b.nim} className={b.nim === saya ? "kz-rk is-me" : "kz-rk"}>
                    <span className="kz-rk__n mono">{b.peringkat}</span>
                    <Avatar nim={b.nim} nama={b.nama} />
                    <span className="kz-rk__w">
                        <b>{b.nama}</b>
                        {b.kelompok !== null && <span className="small">{t.kelompokN(b.kelompok)}</span>}
                    </span>
                    {b.streak >= 2 ? (
                        <span className="kz-api mono">
                            <FireIcon weight="fill" aria-hidden="true" />
                            <span aria-hidden="true">{b.streak}</span>
                            <span className="sr">{t.berturut(b.streak)}</span>
                        </span>
                    ) : (
                        <span />
                    )}
                    <Pindah naik={b.naik} t={t} />
                    <b className="text-[1.15em] text-right min-w-16 mono">
                        <Angka nilai={b.skor} t={t} />
                    </b>
                </li>
            ))}
        </ol>
    );
}

/** First, second and third on their blocks. */
export function Panggung({ papan, t }: { papan: BarisPapan[]; t: KuisTeks }) {
    // In the order they are read; the blocks stand second, first, third (CSS).
    return (
        <ol className="kz-pds">
            {papan.slice(0, 3).map((b, i) => (
                <li key={b.nim} className={`kz-pd kz-pd--${i + 1}`}>
                    {i === 0 && <CrownSimpleIcon className="size-9 text-warn" weight="fill" aria-hidden="true" />}
                    <Avatar nim={b.nim} nama={b.nama} besar />
                    <b>{b.nama}</b>
                    {b.kelompok !== null && <span className="small">{t.kelompokN(b.kelompok)}</span>}
                    <div className="kz-pd__b">
                        <span className="kz-pd__r mono">{b.peringkat}</span>
                        <span className="mono">
                            <Angka nilai={b.skor} t={t} durasi={1.6} awal={0} /> {t.poin}
                        </span>
                    </div>
                </li>
            ))}
        </ol>
    );
}
