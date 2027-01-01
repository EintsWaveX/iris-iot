/** Untuk Dikerjakan (mockup 04 .todo): the open work as sentences, mine first, each with the one action that settles it. */
import { useEffect, useRef, useState } from "react";
import {
    BellIcon,
    CheckCircleIcon,
    CheckIcon,
    ClockCounterClockwiseIcon,
    ClockIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import { jamMenit } from "../../lib/app";
import type { Lang } from "../../lib/kelas";
import { lepas, NANTI_MENIT, susun, type Aksi, type Simpan, type Tugas } from "../../lib/konsol-tugas";
import { SIDE } from "./sideStrings";

const jam = (ms: number) => jamMenit(new Date(ms));

/** The ticks belong to this person's screen and this session. */
function useSimpan(sesiId: number) {
    const kunci = `iris.konsol.tugas.${sesiId}`;
    const [s, setS] = useState<Simpan>(() => {
        try {
            return { beres: {}, nanti: {}, ...JSON.parse(sessionStorage.getItem(kunci) ?? "{}") };
        } catch {
            return { beres: {}, nanti: {} };
        }
    });
    useEffect(() => {
        try {
            sessionStorage.setItem(kunci, JSON.stringify(s));
        } catch {
            /* private mode: the ticks last until the page closes */
        }
    }, [kunci, s]);
    return [s, setS] as const;
}

export default function Todo({
    lang,
    sesiId,
    tugas,
    siap,
    tanpaJawaban,
    now,
    onAksi,
    onRiwayat,
}: {
    lang: Lang;
    sesiId: number;
    tugas: Tugas[];
    /** Everything the list is made of has been read. */
    siap: boolean;
    /** The answers could not be read, so blank tasks are missing. */
    tanpaJawaban: boolean;
    /** The server's clock. */
    now: number;
    /** Runs a task's action; true when that settled it. */
    onAksi: (a: Aksi) => Promise<boolean> | void;
    onRiwayat: () => void;
}) {
    const t = SIDE[lang];
    const [s, setS] = useSimpan(sesiId);
    const [lihat, setLihat] = useState(false);
    const [busy, setBusy] = useState<string | null>(null);
    const box = useRef<HTMLElement>(null);
    const x = susun(tugas, s, now);
    useEffect(() => {
        if (siap) setS((s) => lepas(tugas, s));
    }, [siap, tugas]);

    /** Takes a task off the open list and moves the focus to the next one. */
    function pindah(id: string, ubah: (s: Simpan) => Simpan) {
        const i = x.buka.findIndex((k) => k.id === id);
        const lanjut = (x.buka[i + 1] ?? x.buka[i - 1])?.id;
        setS(ubah);
        requestAnimationFrame(() => {
            const el =
                lanjut &&
                [...(box.current?.querySelectorAll<HTMLElement>("[data-beres]") ?? [])].find(
                    (e) => e.dataset.beres === lanjut,
                );
            (el || box.current?.querySelector<HTMLElement>("h2"))?.focus();
        });
    }
    const beres = (k: Tugas) =>
        pindah(k.id, (s) => ({
            ...s,
            beres: { ...s.beres, [k.id]: { title: k.title, pada: now, isi: k.isi } },
        }));
    const nanti = (k: Tugas) =>
        pindah(k.id, (s) => ({
            ...s,
            nanti: { ...s.nanti, [k.id]: { sampai: now + NANTI_MENIT * 60_000, isi: k.isi } },
        }));
    async function jalan(k: Tugas) {
        setBusy(k.id);
        const selesai = await onAksi(k.aksi);
        setBusy(null);
        if (selesai) beres(k);
    }

    const baris = (k: Tugas & { sampai?: number }) => (
        <li key={k.id} className={`task task--${k.warn ? "warn" : "info"}${k.sampai ? " is-later" : ""}`}>
            <span className="task__ic">
                {k.warn ? (
                    <WarningIcon weight="fill" aria-hidden="true" />
                ) : (
                    <BellIcon weight="fill" aria-hidden="true" />
                )}
            </span>
            <div className="task__b">
                <p className="task__t">{k.title}</p>
                {k.sampai ? (
                    <span className="small">{t.back(jam(k.sampai))}</span>
                ) : (
                    <>
                        {k.why && (
                            <p className="small">
                                {k.why} {k.kode && <span className="mono">{k.kode}</span>}
                            </p>
                        )}
                        <span className="acts">
                            <button
                                type="button"
                                className={`btn btn--small${k.aksi.k === "umumkan" ? " btn--primary" : ""}`}
                                disabled={busy === k.id}
                                onClick={() => void jalan(k)}
                            >
                                {t.act[k.aksi.k === "buka" ? k.aksi.part : k.aksi.k]}
                            </button>
                        </span>
                    </>
                )}
            </div>
            <span className="task__k">
                <button
                    type="button"
                    className="icon-btn icon-btn--sm"
                    data-beres={k.id}
                    aria-label={t.beres(k.title)}
                    onClick={() => beres(k)}
                >
                    <CheckIcon aria-hidden="true" />
                </button>
                <button
                    type="button"
                    className="icon-btn icon-btn--sm"
                    aria-label={t.nanti(k.title)}
                    onClick={() => nanti(k)}
                >
                    <ClockIcon aria-hidden="true" />
                </button>
            </span>
        </li>
    );

    return (
        <section className="todo" aria-labelledby="h-todo" ref={box}>
            <div className="todo__head">
                <h2 className="h2" id="h-todo" tabIndex={-1}>
                    {t.todo}
                </h2>
                <span className="small">
                    <b className="mono">{x.buka.length}</b> {t.open}
                </span>
            </div>
            {[true, false].map((mine) => {
                const isi = [...x.buka, ...x.nanti].filter((k) => k.mine === mine);
                return (
                    isi.length > 0 && (
                        <div key={String(mine)}>
                            <h3 className="todo__sec">{mine ? t.mine : t.kelas}</h3>
                            <ol className="tasks">{isi.map(baris)}</ol>
                        </div>
                    )
                );
            })}
            {tanpaJawaban && (
                <p className="kwarn" role="status">
                    <WarningIcon aria-hidden="true" />
                    {t.noAnswers}
                </p>
            )}
            {!tanpaJawaban && x.buka.length + x.nanti.length === 0 && (
                <p className="todo__none">
                    <CheckCircleIcon weight="fill" aria-hidden="true" />
                    {t.none}
                </p>
            )}
            <div className="todo__foot">
                {x.beres.length > 0 && (
                    <button
                        type="button"
                        className="btn btn--ghost btn--small"
                        aria-expanded={lihat}
                        aria-controls="done-list"
                        onClick={() => setLihat(!lihat)}
                    >
                        <CheckIcon aria-hidden="true" />
                        {t.done} <span className="mono">{x.beres.length}</span>
                    </button>
                )}
                <button type="button" className="btn btn--small" onClick={onRiwayat}>
                    <ClockCounterClockwiseIcon aria-hidden="true" />
                    {t.log}
                </button>
            </div>
            {lihat && x.beres.length > 0 && (
                <ol className="tasks tasks--done" id="done-list">
                    {x.beres.map((k) => (
                        <li key={k.id} className="task is-done">
                            <span className="task__ic">
                                <CheckIcon aria-hidden="true" />
                            </span>
                            <div className="task__b">
                                <p className="task__t">{k.title}</p>
                                <span className="small">{t.doneAt(jam(k.pada))}</span>
                            </div>
                        </li>
                    ))}
                </ol>
            )}
        </section>
    );
}
