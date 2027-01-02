/**
 * The clock of the evening and the Master's buttons. Only what works now is shown, plus the next step; when that one is
 * blocked, act()'s own reason stands beside it.
 */
import { useState, type ReactNode, useMemo } from "react";
import type { Lang } from "../../../../../lib/language";
import { budget, roomLeft, roomView } from "../../../../../lib/recruitment/exam/room";
import type { ConsoleView } from "../../../../../lib/recruitment/exam/room-api";
import HoldButton from "../../../../ui/HoldButton";
import { RG } from "../ruang/ruangStrings";
import { BukaUlang, SelesaiAwal, WaktuRuang } from "./Dialogs";
import { BarisMaster } from "./Master";
import { MENIT, kirimAksi, lama, pukul, useKontrol } from "./bantu";
import { KO } from "./konsolStrings";
import type { PartKey } from "../../../../../lib/recruitment/exam/types";

/** The evening against its budget: what each part took, what is still planned, now, and the line it should not pass. */
function Anggaran({ lang, v, now }: { lang: Lang; v: ConsoleView; now: number }) {
    const t = RG[lang],
        { bud } = t.con;
    const b = useMemo(() => budget(v.state, v.config, now), [v.state, v.config, now]);
    const { state: st, config } = v,
        mulai = st.startedAt;
    if (mulai === null || st.stage === "finished") return null;
    const panjang = Math.max(b.budgetMs, b.projectedMs),
        x = (ms: number) => `${(100 * ms) / panjang}%`,
        batas = mulai + b.budgetMs;
    // What the running part has left, then the parts not started, one after another.
    const rencana: { part: PartKey; at: number; d: number }[] = [];
    let at = now;
    for (const part of config.order) {
        const r = st.runs[part];
        const d = r
            ? r.state === "ended"
                ? 0
                : roomLeft(r, now)
            : (part === "livecode" ? config.livecode.minutes : config.parts[part].minutes) * MENIT;
        if (d <= 0) continue;
        rencana.push({ part, at, d });
        at += d;
    }
    // The running part's name stands on the wider of its two halves: what ran, or what is left.
    const awal = b.segments.find((s) => s.end === null),
        belum = !!awal && (rencana[0]?.d ?? 0) > now - awal.start;
    return (
        <div
            className="grid gap-1.5"
            role="img"
            aria-label={`${bud.aria}. ${bud.sum(pukul(mulai), Math.round(b.elapsedMs / MENIT), Math.round(b.plannedLeftMs / MENIT), pukul(mulai + b.projectedMs))}`}
        >
            <div className="pan-angg__jalur">
                {b.segments.map((s) => (
                    <span
                        key={s.part}
                        data-lewat={s.end !== null || undefined}
                        title={t.part[s.part].l}
                        style={{ left: x(s.start - mulai), width: x((s.end ?? now) - s.start) }}
                    >
                        {!(belum && s === awal) && t.part[s.part].s}
                    </span>
                ))}
                {rencana.map((p, i) => (
                    <span
                        key={p.part}
                        data-rencana
                        title={bud.plan(t.part[p.part].l)}
                        style={{ left: x(p.at - mulai), width: x(p.d) }}
                    >
                        {(i > 0 || !awal || belum) && t.part[p.part].s}
                    </span>
                ))}
                <i className="absolute inset-y-0 w-0.5 -ml-px bg-text" style={{ left: x(now - mulai) }} />
                {b.overMs > 0 && (
                    <i
                        className="absolute inset-y-0 w-0.5 -ml-px bg-danger"
                        style={{ left: x(b.budgetMs) }}
                        title={bud.line(pukul(batas))}
                    />
                )}
            </div>
            <div className="flex justify-between font-mono text-[0.78rem] text-muted">
                <span>{pukul(mulai)}</span>
                <span>{pukul(mulai + panjang)}</span>
            </div>
        </div>
    );
}

export default function Jam({ lang, v, now, refresh }: { lang: Lang; v: ConsoleView; now: number; refresh(): void }) {
    const t = RG[lang],
        c = t.con.ctl,
        k0 = KO[lang],
        j = k0.jam,
        k = useKontrol(v, now);
    const [dialog, setDialog] = useState<"waktu" | "ulang" | "awal" | null>(null);
    const { view } = roomView(v.state, now),
        { cur } = v.state,
        run = cur ? v.state.runs[cur] : undefined,
        bagian = cur ? t.part[cur].l : "";
    const jalan = view === "part-running" || view === "livecode-running",
        jeda = view === "part-paused",
        habis = view === "part-ended";
    const sisa = run && (jalan || jeda || habis) ? roomLeft(run, now) : null;
    const b = budget(v.state, v.config, now),
        lewat = Math.round(b.overMs / MENIT),
        berikut = k.next && t.part[k.next].l;

    const judul = jeda
        ? c.pausedLabel(bagian)
        : view === "lobby" || habis
          ? c.endedAt(bagian)
          : view === "livecode-spin"
            ? c.spin
            : jalan
              ? c.runningLabel(bagian)
              : j.belum;
    const isi =
        view === "setup"
            ? j.belumIsi
            : view === "persiapan"
              ? j.siapIsi(v.seats.filter((s) => s.checkedIn).length, v.seats.length)
              : view === "livecode-spin"
                ? j.undian
                : habis
                  ? j.habis
                  : [
                        view === "lobby" && berikut && j.berikut(berikut),
                        v.state.startedAt !== null && j.sampai(pukul(v.state.startedAt + b.projectedMs)),
                        lewat > 0 && j.lewat(lewat),
                    ]
                        .filter(Boolean)
                        .join(" · ");

    const aksi = async (act: "open" | "start" | "pause" | "resume" | "skip" | "finish", sukses?: string) => {
        await kirimAksi(lang, v, { act }, sukses);
        refresh();
    };
    const tahan = k0.tahan;
    // The key holds the action and the part: a button whose meaning changed under the finger is a new button, and the hold is over.
    const kunci = (x: string) => `${x}-${cur ?? ""}`;
    const mulai =
        view === "setup"
            ? "open"
            : view === "persiapan" || view === "lobby" || view === "livecode-spin"
              ? "start"
              : null;
    const tamat = view === "lobby" && k.akhir;
    const awal = !tamat && (view === "lobby" || view === "livecode-spin" || view === "persiapan");
    const halang = mulai && !tamat ? k.bisa({ act: mulai }) : null;
    const tombol: ReactNode = v.me.isMaster && (
        <div className="acts pan-jam__acts">
            {tamat ? (
                <HoldButton
                    key={kunci("finish")}
                    label={tahan(j.selesai)}
                    ms={1600}
                    utama
                    onHeld={() => void aksi("finish", t.con.finishDone)}
                />
            ) : (
                mulai && (
                    <HoldButton
                        key={kunci(mulai)}
                        label={tahan(
                            mulai === "open" ? c.open : k.next === "livecode" ? c.startLc : c.start(berikut ?? ""),
                        )}
                        ms={800}
                        utama
                        disabled={!!halang}
                        onHeld={() => void aksi(mulai)}
                    />
                )
            )}
            {jeda && (
                <HoldButton
                    key={kunci("resume")}
                    label={tahan(c.resume)}
                    ms={600}
                    utama
                    onHeld={() => void aksi("resume")}
                />
            )}
            {jalan && (
                <HoldButton
                    key={kunci("pause")}
                    label={tahan(c.pause)}
                    ms={600}
                    biasa
                    onHeld={() => void aksi("pause")}
                />
            )}
            {(jalan || jeda) && (
                <button type="button" className="btn" onClick={() => setDialog("waktu")}>
                    {k0.waktu.tombol}
                </button>
            )}
            {!k.bisa({ act: "skip" }) && (
                <HoldButton
                    key={kunci("skip")}
                    label={tahan(j.lewati)}
                    ms={1000}
                    onHeld={() => void aksi("skip", t.con.skipDone)}
                />
            )}
            {view === "lobby" && (
                <button type="button" className="btn" onClick={() => setDialog("ulang")}>
                    {c.reopen}
                </button>
            )}
            {awal && (
                <button type="button" className="btn btn--text-danger" onClick={() => setDialog("awal")}>
                    {c.finishEarly}
                </button>
            )}
        </div>
    );
    // A dialog whose moment is over closes for good, so it does not come back over the next part.
    if (dialog && !{ waktu: jalan || jeda, ulang: view === "lobby", awal }[dialog]) setDialog(null);
    const d = { lang, v, now, k, refresh, onClose: () => setDialog(null) };
    return (
        <section className="card pan-jam" aria-label={c.aria}>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                {sisa !== null && (
                    <b
                        className="pan-jam__sisa"
                        role="timer"
                        aria-label={`${c.left} ${lama(sisa, true)}`}
                        data-nada={jeda ? "jeda" : sisa < 30_000 ? "danger" : sisa < 2 * MENIT ? "warn" : undefined}
                    >
                        {lama(sisa, true)}
                    </b>
                )}
                <div className="pan-jam__isi">
                    <h4>{judul}</h4>
                    <p className="small">{isi}</p>
                </div>
                {tombol}
            </div>
            {halang && v.me.isMaster && <p className="m-0 text-warn">{t.con.guard[halang] ?? t.con.fail}</p>}
            <Anggaran lang={lang} v={v} now={now} />
            <BarisMaster lang={lang} v={v} refresh={refresh} />
            {dialog === "waktu" && <WaktuRuang {...d} />}
            {dialog === "ulang" && <BukaUlang {...d} />}
            {dialog === "awal" && <SelesaiAwal {...d} />}
        </section>
    );
}
