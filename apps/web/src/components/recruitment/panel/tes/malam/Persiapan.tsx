/** What has to be true before the test starts: every line says its own state and leads to where it is put right. */
import { useState, type ReactNode } from "react";
import { CaretRightIcon } from "@phosphor-icons/react";
import { usePoll } from "../../../../../lib/hooks";
import type { Lang } from "../../../../../lib/language";
import { isFail, recGet, recPost } from "../../../../../lib/recruitment/client";
import type { ExamConfig } from "../../../../../lib/recruitment/exam/types";
import { tanggalWib } from "../../../../../lib/recruitment/gates";
import type { LccJudge, LccRoom } from "../../../../../lib/recruitment/livecode/api";
import { bukaBagian } from "../../../../../lib/recruitment/panel-tab";
import type { ConsoleView } from "../../../../../lib/recruitment/exam/room-api";
import Badge from "../../../../ui/Badge";
import Stepper from "../../../../ui/Stepper";
import SetelanDialog from "../../SetelanDialog";
import { RG } from "../ruang/ruangStrings";
import { TS } from "../tesStrings";
import { laluLabel } from "../../../../../lib/labels";

/**
 * The Cek Judge button (7 Nov 2026), of Persiapan. Asking the server fresh and
 * re-reading the card changes nothing on screen while the judge is already "Siap", so the button said
 * nothing. Now it shows that it is working, then says what the server heard: how long ago the lab PC
 * last signalled and how long ago the judge last graded code (proof the compiler and sandbox work,
 * which a live signal alone is not).
 */
interface CekJudge {
    busy: boolean;
    /** What the last check heard; null before the first check or after a failed one */
    hasil: LccJudge | null;
    /** The sentence for the last signal, e.g. "Judge menjawab. Sinyal terakhir PC Lab 00:00:12 lalu." */
    sinyal: string | null;
    /** The sentence for the last graded code */
    terakhirMenilai: string | null;
    jalankan: () => Promise<void>;
}

const sinyalDari = (h: LccJudge, lang: Lang): string => {
    const t = TS[lang].judge;
    const beat = h.ageSec === null ? null : laluLabel(h.ageSec, lang);
    return h.judgeReady ? t.menjawab(beat ?? "") : t.tidak(beat);
};

function useCekJudge(lang: Lang, refresh: () => void): CekJudge {
    const t = TS[lang].judge;
    const [busy, setBusy] = useState(false);
    const [hasil, setHasil] = useState<LccJudge | null>(null);

    async function jalankan() {
        if (busy) return;
        setBusy(true);
        const r = await recGet<LccJudge & { ok: true }>("lcc-judge");
        setBusy(false);
        if (isFail(r)) {
            setHasil(null);
            window.Toast?.show(t.gagalCek, "danger");
            return;
        }
        setHasil(r);
        window.Toast?.show(sinyalDari(r, lang), r.judgeReady ? "ok" : "warn");
        refresh();
    }

    return {
        busy,
        hasil,
        sinyal: hasil ? sinyalDari(hasil, lang) : null,
        terakhirMenilai: hasil
            ? t.menilai(hasil.lastJudgedSec === null ? null : laluLabel(hasil.lastJudgedSec, lang))
            : null,
        jalankan,
    };
}

const jam = (iso: string) => tanggalWib(new Date(iso)).jam;

export default function Persiapan({
    lang,
    v,
    atur,
    konsol,
}: {
    lang: Lang;
    v: ConsoleView;
    atur?(): void;
    konsol(): void;
}) {
    const t = TS[lang],
        s = t.siap,
        j = t.judge,
        bagian = RG[lang].part;
    const juri = usePoll<(Pick<LccJudge, "judgeReady"> & Partial<LccRoom>) | null>(
        async () => {
            let r: Awaited<ReturnType<typeof recGet<Pick<LccJudge, "judgeReady"> & Partial<LccRoom> & { ok: true }>>> =
                await recGet<LccRoom & { ok: true }>("lcc-room", { id: String(v.room.id) });
            // The queue and the computer are not for everyone who watches; whether the judge answers is.
            if (isFail(r) && r.status === 403) r = await recGet<LccJudge & { ok: true }>("lcc-judge");
            if (isFail(r)) throw new Error(String(r.status || 408));
            return r;
        },
        60_000,
        true,
        ["recroom", "recjudge"],
        300,
    );
    const cek = useCekJudge(lang, juri.refresh);
    const [pekerja, setPekerja] = useState(false);
    const { slot } = v.room,
        info = juri.data?.info,
        kursi = v.seats.length;
    const angka = (n: number) => n.toLocaleString(lang === "id" ? "id-ID" : "en-GB", { maximumFractionDigits: 1 });
    const kurang = v.config.order.find((p) => !v.pool[p]?.ok);
    const siap = (p: (typeof v.config.order)[number]) => (v.pool[p]?.counts ?? []).reduce((n, c) => n + c.ready, 0);
    const tertulis = v.config.order.filter((p) => p !== "livecode");
    const menit = v.config.order.map((p) => ({
        p,
        n: p === "livecode" ? v.config.livecode.minutes : v.config.parts[p].minutes,
    }));
    const masuk = v.seats.filter((x) => x.checkedIn).length;

    const baris: { nama: string; isi: string; ok: boolean; aksi?: ReactNode }[] = [
        {
            nama: s.slot,
            isi: slot ? `${slot.room} · ${t.jam(jam(slot.startsAt), jam(slot.endsAt))}` : s.slotLatihan,
            ok: true,
            aksi: slot && v.me.canSetup && (
                <button type="button" className="btn btn--small" onClick={() => bukaBagian("plotting")}>
                    {t.malam.plotting}
                </button>
            ),
        },
        {
            nama: s.soal,
            isi: kurang
                ? s.soalKurang(bagian[kurang].l)
                : s.soalCukup(
                      tertulis.reduce((n, p) => n + siap(p), 0),
                      v.config.order.includes("livecode") ? siap("livecode") : null,
                      kursi,
                  ),
            ok: !kurang,
            aksi: info?.canWorkers && (
                <button type="button" className="btn btn--small" onClick={() => bukaBagian("bank")}>
                    {s.bank}
                </button>
            ),
        },
        {
            nama: s.pengawas,
            isi: v.pengawas.map((p) => p.nama).join(", ") || s.pengawasKosong,
            // A practice room runs without a proctor: whoever holds the right can be its Master.
            ok: v.pengawas.length > 0 || v.room.rehearsal,
            aksi: atur && (
                <button type="button" className="btn btn--small" onClick={atur}>
                    {t.atur.judul}
                </button>
            ),
        },
        {
            nama: s.judge,
            isi: !juri.data ? s.judgeMemuat : juri.data.judgeReady ? s.judgeSiap : s.judgeBelum,
            ok: juri.data?.judgeReady === true,
            aksi: (
                <button
                    type="button"
                    className="btn btn--small"
                    disabled={cek.busy}
                    aria-busy={cek.busy || undefined}
                    onClick={() => void cek.jalankan()}
                >
                    {cek.busy ? j.mengecek : j.cek}
                </button>
            ),
        },
    ];
    const n = baris.filter((b) => !b.ok).length;

    return (
        <div className="pan-siaga">
            <section className="card">
                <ul className="pan-baris">
                    {baris.map((b) => (
                        <li key={b.nama}>
                            <span>
                                <b>{b.nama}</b> <Badge tone={b.ok ? "ok" : "warn"}>{b.ok ? s.ya : s.belum}</Badge>
                                <small>{b.isi}</small>
                            </span>
                            {b.aksi}
                        </li>
                    ))}
                    <li>
                        <span>
                            <b>{s.masuk}</b>
                            <small>
                                {s.masukIsi(masuk, kursi)} {v.state.stage === "setup" && s.masukNanti}
                            </small>
                        </span>
                    </li>
                </ul>
                {cek.hasil && (
                    <p className="small" role="status">
                        {cek.sinyal} {cek.terakhirMenilai}
                    </p>
                )}
                {info && juri.data?.queue && (
                    <details className="pan-lipat">
                        <summary>{j.rincian}</summary>
                        <dl className="pan-dl">
                            <div>
                                <dt>{j.komputer}</dt>
                                <dd>
                                    {[info.host, info.gcc, info.sandbox && `sandbox ${info.sandbox}`]
                                        .filter(Boolean)
                                        .join(" · ") || j.kosong}
                                </dd>
                            </div>
                            <div>
                                <dt>{j.antrean}</dt>
                                <dd>{j.antreanIsi(juri.data.queue.waiting, juri.data.queue.running)}</dd>
                            </div>
                            <div>
                                <dt>{j.rata}</dt>
                                <dd>{info.avgMs ? j.rataIsi(angka(info.avgMs / 1000)) : j.kosong}</dd>
                            </div>
                            <div>
                                <dt>{j.batas}</dt>
                                <dd>
                                    {info.timeMs && info.memKb
                                        ? j.batasIsi(angka(info.timeMs / 1000), Math.round(info.memKb / 1024))
                                        : j.kosong}
                                </dd>
                            </div>
                            <div>
                                <dt>{j.bersamaan}</dt>
                                <dd className="flex items-center gap-4">
                                    {info.workers}
                                    {info.canWorkers && (
                                        <button
                                            type="button"
                                            className="btn btn--small"
                                            onClick={() => setPekerja(true)}
                                        >
                                            {j.ubah}
                                        </button>
                                    )}
                                </dd>
                            </div>
                        </dl>
                    </details>
                )}
            </section>
            <aside className="card">
                <h4>{n ? s.kurang(n) : s.semua}</h4>
                <p className="small">{s.lanjut}</p>
                <span className="lbl">{s.waktu}</span>
                <div
                    className="pan-waktu"
                    role="img"
                    aria-label={menit.map((x) => `${bagian[x.p].l} ${s.menit(x.n)}`).join(", ")}
                >
                    {menit.map((x) => (
                        <i key={x.p} style={{ flexGrow: x.n }} title={`${bagian[x.p].l}: ${s.menit(x.n)}`} />
                    ))}
                </div>
                <p className="small num">
                    {s.terpakai(
                        menit.reduce((a, x) => a + x.n, 0),
                        v.config.budgetMin,
                    )}
                </p>
                <button type="button" className="btn btn--primary" onClick={konsol}>
                    {s.konsol}
                    <CaretRightIcon aria-hidden="true" />
                </button>
            </aside>
            {pekerja && info && (
                <Pekerja lang={lang} n={info.workers} onSaved={juri.refresh} onClose={() => setPekerja(false)} />
            )}
        </div>
    );
}

/** How many programs the judge runs at once. It is one number of the exam settings, so it goes over the newest ones. */
function Pekerja({ lang, n, onSaved, onClose }: { lang: Lang; n: number; onSaved(): void; onClose(): void }) {
    const j = TS[lang].judge;
    const [awal] = useState(n);
    const [isi, setIsi] = useState(n);
    async function kirim() {
        for (let coba = 0; coba < 3; coba++) {
            const cur = await recGet<{ ok: true; config: ExamConfig }>("exam-config");
            if (isFail(cur)) return false;
            const r = await recPost<{ ok: true }>("exam-config-save", {
                dari: cur.config,
                config: { ...cur.config, livecode: { ...cur.config.livecode, workers: isi } },
            });
            if (!isFail(r)) {
                window.Toast?.show(j.disimpan(isi), "ok");
                onSaved();
                return true;
            }
            if (r.kode !== "versi_lama") return false;
        }
        return false;
    }
    return (
        <SetelanDialog lang={lang} title={j.bersamaan} sub={j.sub} kotor={isi !== awal} kirim={kirim} onClose={onClose}>
            <Stepper lang={lang} value={isi} min={1} max={8} onChange={setIsi} />
        </SetelanDialog>
    );
}
