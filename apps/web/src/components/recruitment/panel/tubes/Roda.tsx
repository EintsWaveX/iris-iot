/**
 * The screen of the Techmeet: one wheel picks a group, the next its topic. The server decided both before anything
 * turns; the members see it only when the second wheel stands still.
 */
import { useEffect, useRef, useState } from "react";
import { DiceFiveIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import type { TubesBoard } from "../../../../lib/recruitment/tubes/api";
import Confirm from "../../../ui/Confirm";
import Dialog from "../../../ui/Dialog";
import { bilang } from "../jadwal/bantu";
import { pesanTb, useKirim } from "./bantu";
import { TB } from "./tubesKata";

type Undian = { teamId: number; topicId: number };
/** diam: nothing turns. kelompok, topik: that wheel turns. gagal: both stand still, but the server did not take it. */
type Tahap = "diam" | "kelompok" | "topik" | "gagal" | "selesai";

export default function Roda({
    lang,
    b,
    refresh,
    tutup,
}: {
    lang: Lang;
    b: TubesBoard;
    refresh(): void;
    tutup(): void;
}) {
    const w = TB[lang],
        t = w.roda,
        { sibuk, tekan } = useKirim(lang, refresh);
    const [tahap, setTahap] = useState<Tahap>("diam"),
        [hasil, setHasil] = useState<Undian | null>(null),
        [putaran, setPutaran] = useState({ kelompok: 0, topik: 0 });
    // Both wheels as they were when the turn began: an update from the server never moves a slice.
    const [isi, setIsi] = useState<{
        kelompok: { id: number; name: string }[];
        topik: { id: number; title: string }[];
    } | null>(null);
    const [tanya, setTanya] = useState<"semua" | "ulang" | null>(null),
        [minta, setMinta] = useState(false);
    const tunggu = b.teams.filter((x) => !x.drawn && x.size > 0),
        sudah = b.teams.length - tunggu.length;
    const berputar = minta || tahap === "kelompok" || tahap === "topik";
    const roda = isi ?? { kelompok: tunggu, topik: b.topics };
    const ke = (r: { id: number }[], id?: number) => {
        const i = r.findIndex((x) => x.id === id);
        return i < 0 ? null : i;
    };
    const grup = roda.kelompok.find((x) => x.id === hasil?.teamId),
        topik = roda.topik.find((x) => x.id === hasil?.topicId);

    async function putar() {
        setMinta(true);
        const r = await recPost<{ ok: true; pick: Undian | null }>("tubes-roulette", {});
        setMinta(false);
        if (isFail(r) || !r.pick) {
            refresh();
            return bilang(isFail(r) ? pesanTb(r.kode, lang) : t.selesai, isFail(r) ? "danger" : "ok");
        }
        const pick = r.pick;
        // Made or drawn on another laptop a moment ago: this page does not have it on a wheel yet.
        if (ke(tunggu, pick.teamId) === null || ke(b.topics, pick.topicId) === null) {
            refresh();
            return bilang(w.galat.lain!, "warn");
        }
        setIsi({ kelompok: tunggu, topik: b.topics });
        setHasil(pick);
        setTahap("kelompok");
        setPutaran((x) => ({ ...x, kelompok: x.kelompok + 1 }));
    }
    async function umumkan() {
        const r = await recPost<{ ok: true }>("tubes-roulette-reveal", { teamId: hasil!.teamId });
        refresh();
        // tidak_ada: another laptop showed the same turn and was first.
        const gagal = isFail(r) && r.kode !== "tidak_ada";
        if (gagal) bilang(pesanTb(r.kode, lang), "danger");
        setTahap(gagal ? "gagal" : "selesai");
    }
    const kosongkan = () => {
        setIsi(null);
        setHasil(null);
        setTahap("diam");
    };
    const ya = async (aksi: string) => {
        if (await tekan(aksi)) kosongkan();
        setTanya(null);
    };
    return (
        <Dialog
            open
            size="sheet"
            title={t.judul}
            sub={t.sub}
            lang={lang}
            onClose={tutup}
            tahan={() => berputar}
            actions={
                <>
                    <button
                        type="button"
                        className="btn dlg__left"
                        disabled={berputar || !b.teams.some((x) => x.topicId)}
                        onClick={() => setTanya("ulang")}
                    >
                        {t.ulang}
                    </button>
                    <button
                        type="button"
                        className="btn"
                        disabled={berputar || !tunggu.length}
                        onClick={() => setTanya("semua")}
                    >
                        {t.semua}
                    </button>
                    {tahap === "gagal" ? (
                        <button type="button" className="btn btn--primary btn--lg" onClick={() => void umumkan()}>
                            {t.simpanLagi}
                        </button>
                    ) : (
                        <button
                            type="button"
                            className="btn btn--primary btn--lg"
                            disabled={berputar || !tunggu.length}
                            onClick={() => void putar()}
                        >
                            <DiceFiveIcon aria-hidden="true" />
                            {berputar ? t.berputar : t.putar}
                        </button>
                    )}
                </>
            }
        >
            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 desktop:grid-cols-2">
                <SatuRoda
                    judul={t.kelompok}
                    isi={roda.kelompok.map((x) => x.name)}
                    ke={ke(roda.kelompok, hasil?.teamId)}
                    putaran={putaran.kelompok}
                    aktif={tahap !== "topik"}
                    onHenti={() => {
                        setTahap("topik");
                        setPutaran((x) => ({ ...x, topik: x.topik + 1 }));
                    }}
                />
                <SatuRoda
                    judul={t.topik}
                    isi={roda.topik.map((x) => x.title)}
                    ke={tahap === "diam" || tahap === "kelompok" ? null : ke(roda.topik, hasil?.topicId)}
                    putaran={putaran.topik}
                    aktif={tahap !== "kelompok" && tahap !== "diam"}
                    onHenti={() => void umumkan()}
                />
            </div>
            <div className="pan-tbumum" role="status">
                {tahap === "selesai" && grup && topik ? (
                    <p className="pan-tbhasil">
                        <b>{grup.name}</b> {t.mendapat} <b>{topik.title}</b>
                    </p>
                ) : null}
                <p className="small">{tunggu.length || !sudah ? w.topik.diundi(sudah, b.teams.length) : t.selesai}</p>
            </div>
            {tanya === "semua" && (
                <Confirm
                    lang={lang}
                    title={t.semuaTanya}
                    body={t.semuaIsi(tunggu.length)}
                    no={w.batal}
                    yes={t.semuaYa}
                    busy={sibuk}
                    onNo={() => setTanya(null)}
                    onYes={() => void ya("tubes-draw")}
                />
            )}
            {tanya === "ulang" && (
                <Confirm
                    lang={lang}
                    danger
                    title={t.ulangTanya}
                    body={t.ulangIsi}
                    no={w.batal}
                    yes={t.ulangYa}
                    busy={sibuk}
                    onNo={() => setTanya(null)}
                    onYes={() => void ya("tubes-draw-reset")}
                />
            )}
        </Dialog>
    );
}

const R = 94,
    LAMA_MS = 4600;
const titik = (derajat: number, r: number) => {
    const a = (derajat * Math.PI) / 180;
    return [100 + r * Math.sin(a), 100 - r * Math.cos(a)] as const;
};

/** A numbered dial under a fixed pointer. The names stand beside it, upright and large, so a projector can be read from the back. */
function SatuRoda({
    judul,
    isi,
    ke,
    putaran,
    aktif,
    onHenti,
}: {
    judul: string;
    isi: string[];
    /** The slice it stops on, null while it has nothing to show */ ke: number | null;
    /** Each step up is one turn */ putaran: number;
    aktif: boolean;
    onHenti(): void;
}) {
    const piring = useRef<SVGGElement>(null),
        daftar = useRef<HTMLOListElement>(null),
        sudut = useRef(0);
    const [di, setDi] = useState<number | null>(null),
        [henti, setHenti] = useState(false);
    const n = Math.max(1, isi.length),
        lebar = 360 / n;
    useEffect(() => {
        if (ke === null) {
            setDi(null);
            setHenti(false);
        }
    }, [ke === null]);
    useEffect(() => {
        const el = piring.current;
        if (!el || ke === null || !putaran) return;
        const dari = sudut.current;
        // Six times round, and somewhere inside the slice rather than always on its middle.
        const sampai =
            (Math.floor(dari / 360) + 6) * 360 + 360 - (ke * lebar + lebar / 2 + (Math.random() - 0.5) * lebar * 0.6);
        sudut.current = sampai;
        const arah = (a: number) => (el.style.transform = `rotate(${a}deg)`);
        const berhenti = () => {
            arah(sampai);
            setDi(ke);
            setHenti(true);
            onHenti();
        };
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return berhenti();
        setHenti(false);
        const mulai = performance.now();
        let id = 0;
        const gambar = (kini: number) => {
            const x = Math.min(1, (kini - mulai) / LAMA_MS),
                a = dari + (sampai - dari) * (1 - Math.pow(1 - x, 4));
            if (x >= 1) return berhenti();
            arah(a);
            setDi(Math.floor(((((360 - a) % 360) + 360) % 360) / lebar) % n);
            id = requestAnimationFrame(gambar);
        };
        id = requestAnimationFrame(gambar);
        return () => cancelAnimationFrame(id);
    }, [putaran]);
    useEffect(() => {
        const ol = daftar.current,
            li = di === null ? null : (ol?.children[di] as HTMLElement | undefined);
        if (ol && li) ol.scrollTop = li.offsetTop - ol.clientHeight / 2 + li.clientHeight / 2;
    }, [di]);
    const kena = (i: number) => (henti && di === i ? "" : undefined);
    return (
        <section className="pan-tbroda" data-redup={aktif ? undefined : ""} aria-label={judul}>
            <h3>{judul}</h3>
            <svg viewBox="0 0 200 200" aria-hidden="true">
                <circle cx="100" cy="100" r={R + 4} data-tepi="" />
                <g ref={piring}>
                    {isi.length < 2 ? (
                        <circle cx="100" cy="100" r={R} data-iris="" data-kena={kena(0)} />
                    ) : (
                        isi.map((_, i) => {
                            const [x0, y0] = titik(i * lebar, R),
                                [x1, y1] = titik((i + 1) * lebar, R);
                            return (
                                <path
                                    key={i}
                                    d={`M100 100 L${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1} Z`}
                                    data-iris={i % 2 ? "ganjil" : ""}
                                    data-kena={kena(i)}
                                />
                            );
                        })
                    )}
                    {isi.map((_, i) => {
                        const tengah = i * lebar + lebar / 2,
                            [x, y] = titik(tengah, R - 17);
                        return (
                            <text
                                key={i}
                                x={x}
                                y={y}
                                fontSize={n > 18 ? 8 : n > 11 ? 10 : 12}
                                textAnchor="middle"
                                dominantBaseline="central"
                                transform={`rotate(${tengah} ${x} ${y})`}
                                data-kena={kena(i)}
                            >
                                {i + 1}
                            </text>
                        );
                    })}
                </g>
                <circle cx="100" cy="100" r="10" data-poros="" />
                <path d="M91 0 L109 0 L100 19 Z" data-jarum="" />
            </svg>
            <b className="pan-tbnama" data-kena={henti || undefined}>
                {(di !== null && isi[di]) || "–"}
            </b>
            <ol ref={daftar}>
                {isi.map((x, i) => (
                    <li key={i} data-lewat={di === i || undefined} data-kena={kena(i)}>
                        <span>{i + 1}</span>
                        {x}
                    </li>
                ))}
            </ol>
        </section>
    );
}
