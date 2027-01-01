/** The three questions behind the Master's buttons: another time for the room, a part opened again, the evening ended early. */
import { useState } from "react";
import type { Lang } from "../../../../../lib/kelas";
import { roomLeft } from "../../../../../lib/recruitment/room";
import type { ConsoleView } from "../../../../../lib/recruitment/room-api";
import Dialog from "../../../../v2/Dialog";
import Field from "../../../../v2/Field";
import HoldButton from "../../../../v2/HoldButton";
import { RG } from "../ruang/ruangStrings";
import { MENIT, kirimAksi, lama, useSatu, type Kontrol } from "./bantu";
import { KO } from "./konsolStrings";

interface P {
    lang: Lang;
    v: ConsoleView;
    now: number;
    k: Kontrol;
    refresh(): void;
    onClose(): void;
}

/** What the room may gain or lose in one go (`act()`), in seconds. */
const TURUN = -600,
    NAIK = 1800;

export function WaktuRuang({ lang, v, now, k, refresh, onClose }: P) {
    const t = RG[lang].con,
        w = KO[lang].waktu,
        run = v.state.cur ? v.state.runs[v.state.cur] : undefined;
    const [ubah, setUbah] = useState(0);
    const [sendiri, setSendiri] = useState("45");
    const kini = run ? roomLeft(run, now) : 0,
        tolak = ubah ? k.bisa({ act: "time", deltaMs: ubah * 1000 }) : null;
    const geser = (d: number) => setUbah((x) => Math.min(NAIK, Math.max(TURUN, x + d)));
    const punyaku = Math.min(NAIK, Math.max(1, Math.round(Number(sendiri) || 1)));
    const { sibuk, satu } = useSatu();
    const simpan = () =>
        satu(async () => {
            const ok = await kirimAksi(lang, v, { act: "time", deltaMs: ubah * 1000 }, w.selesai);
            refresh();
            if (ok) onClose();
        });
    return (
        <Dialog
            open
            lang={lang}
            title={w.judul}
            sub={w.sub}
            onClose={onClose}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onClose}>
                        {t.cancel}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!ubah || !!tolak || sibuk}
                        onClick={() => void simpan()}
                    >
                        {w.simpan}
                    </button>
                </>
            }
        >
            <dl className="figs figs11m pan-ubah">
                <div>
                    <dt>{w.baru}</dt>
                    <dd className="num" data-baru aria-live="polite">
                        {lama(Math.max(0, kini + ubah * 1000), true)}
                    </dd>
                </div>
                <div>
                    <dt>{w.kini}</dt>
                    <dd className="num">{lama(kini, true)}</dd>
                </div>
            </dl>
            <div className="pan-saring">
                {[...v.atur.ruangDetik.map((d) => -d).reverse(), ...v.atur.ruangDetik].map((d) => (
                    <button
                        key={d}
                        type="button"
                        className="chipbtn num"
                        aria-label={`${d > 0 ? w.tambah : w.kurang} ${Math.abs(d)} ${w.detik}`}
                        onClick={() => geser(d)}
                    >
                        {d > 0 ? "+" : "−"}
                        {Math.abs(d)} {w.detik}
                    </button>
                ))}
            </div>
            <Field label={w.sendiri}>
                <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={NAIK}
                    value={sendiri}
                    onChange={(e) => setSendiri(e.target.value)}
                />
            </Field>
            <div className="acts">
                <button type="button" className="btn btn--small" onClick={() => geser(-punyaku)}>
                    {w.kurang}
                </button>
                <button type="button" className="btn btn--small" onClick={() => geser(punyaku)}>
                    {w.tambah}
                </button>
            </div>
            {tolak && (
                <p className="fld__error" role="alert">
                    {t.guard[tolak] ?? t.fail}
                </p>
            )}
        </Dialog>
    );
}

export function BukaUlang({ lang, v, k, refresh, onClose }: P) {
    const t = RG[lang].con,
        r = t.reopen,
        { cur } = v.state,
        run = cur ? v.state.runs[cur] : undefined,
        pilihan = v.atur.ulangMenit;
    const sisa = Math.round((run?.leftAtSkip ?? 0) / MENIT);
    const [tambah, setTambah] = useState(pilihan[Math.min(1, pilihan.length - 1)]!);
    const tolak = k.bisa({ act: "reopen", addMs: tambah * MENIT });
    const { sibuk, satu } = useSatu();
    const buka = () =>
        satu(async () => {
            const ok = await kirimAksi(lang, v, { act: "reopen", addMs: tambah * MENIT }, r.done);
            refresh();
            if (ok) onClose();
        });
    return (
        <Dialog
            open
            lang={lang}
            title={r.title(cur ? RG[lang].part[cur].l : "")}
            sub={r.body}
            onClose={onClose}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onClose}>
                        {t.cancel}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!!tolak || sibuk}
                        onClick={() => void buka()}
                    >
                        {r.yes}
                    </button>
                </>
            }
        >
            <dl className="pan-dl">
                <div>
                    <dt>{r.left}</dt>
                    <dd>{r.leftVal(sisa)}</dd>
                </div>
            </dl>
            <div className="pan-grup" role="group" aria-label={r.add}>
                <span className="lbl">{r.add}</span>
                <div className="pan-saring">
                    {/* Time left at the end can be given back as it was. */}
                    {(sisa > 0 ? [0, ...pilihan] : pilihan).map((m) => (
                        <button
                            key={m}
                            type="button"
                            className="chipbtn num"
                            aria-pressed={tambah === m}
                            onClick={() => setTambah(m)}
                        >
                            +{m} {t.ctl.min}
                        </button>
                    ))}
                </div>
            </div>
            {tolak && (
                <p className="fld__error" role="alert">
                    {t.guard[tolak] ?? t.fail}
                </p>
            )}
        </Dialog>
    );
}

export function SelesaiAwal({ lang, v, refresh, onClose }: P) {
    const t = RG[lang].con,
        e = t.early;
    const [alasan, setAlasan] = useState("");
    const { sibuk, satu } = useSatu();
    const akhiri = () =>
        satu(async () => {
            const ok = await kirimAksi(lang, v, { act: "finish", early: true, reason: alasan.trim() }, t.finishDone);
            refresh();
            if (ok) onClose();
        });
    return (
        <Dialog
            open
            lang={lang}
            title={e.title}
            sub={e.body}
            onClose={onClose}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onClose}>
                        {t.cancel}
                    </button>
                    <HoldButton
                        label={e.hold}
                        ms={1600}
                        disabled={!alasan.trim() || sibuk}
                        onHeld={() => void akhiri()}
                    />
                </>
            }
        >
            <Field label={e.reason}>
                <textarea rows={3} maxLength={300} value={alasan} onChange={(x) => setAlasan(x.target.value)} />
            </Field>
        </Dialog>
    );
}
