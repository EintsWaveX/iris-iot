/** The picked slot in one sentence, and the one thing to do about it. A slot starts by itself, so starting by hand is for early or different. */
import { useState } from "react";
import { CheckIcon, PlayIcon, WarningIcon } from "@phosphor-icons/react";
import { jamMenit, MODUL_NAMA, postJson } from "../../../lib/app";
import { SESI_CAP_MENIT, SESI_MIN_MENIT, SLOT_MULAI } from "../../../lib/schedule/timetable";
import type { Kelas, Lang } from "../../../lib/language";
import { bolehMulai, lamaMaks, mulaiSendiri, type Beranda, type SlotHari } from "../../../lib/console/home";
import { kelasLabel, menitLabel, modulLabel } from "../../../lib/labels";
import { jamDariMenit, JENDELA_MAX, JENDELA_MIN, menitDariJam } from "../../../lib/session/start-rules";
import Stepper from "../../ui/Stepper";
import { H } from "../homeStrings";
import type { SesiBerjalan } from "../PilihSesi";
import type { PrepTab } from "../../../lib/session/preparation";
import type { Strings } from "../strings";
import { HV } from "./homeV2Strings";
import { Kode } from "./Hari";
import { cekSiap } from "./siap";
import { useMulai } from "./useMulai";

/** The four modules; a closed one can't be started. */
export function ModulPick({
    lang,
    terbuka,
    modul,
    onModul,
}: {
    lang: Lang;
    terbuka: number[];
    modul: number | null;
    onModul: (m: number) => void;
}) {
    const v = HV[lang];
    return (
        <div className="fld" role="group" aria-label={v.modul}>
            <span>{v.modul}</span>
            <div className="modpick">
                {[1, 2, 3, 4].map((m) => (
                    <button
                        key={m}
                        type="button"
                        aria-pressed={modul === m && terbuka.includes(m)}
                        disabled={!terbuka.includes(m)}
                        onClick={() => onModul(m)}
                    >
                        <span className="modpick__n mono">{m}</span>
                        <span>
                            <b>{MODUL_NAMA[m]}</b>
                            {!terbuka.includes(m) && <span className="small">{v.closed}</span>}
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
}

/** Class and length: what a start by hand may change besides the module. */
export function PilihanMulai({
    lang,
    kelas,
    durasi,
    maks = SESI_CAP_MENIT,
    onKelas,
    onDurasi,
}: {
    lang: Lang;
    kelas: Kelas;
    durasi: number;
    maks?: number;
    onKelas: (k: Kelas) => void;
    onDurasi: (n: number) => void;
}) {
    const v = HV[lang];
    return (
        <div className="kopt__two">
            <div className="fld" role="group" aria-label={v.kelas}>
                <span>{v.kelas}</span>
                <div className="seg">
                    {(["reguler", "internasional"] as const).map((k) => (
                        <button key={k} type="button" aria-pressed={kelas === k} onClick={() => onKelas(k)}>
                            {kelasLabel(k, lang)}
                        </button>
                    ))}
                </div>
                <p className="small">{v.kelasHint[kelas]}</p>
            </div>
            <div className="fld" role="group" aria-label={v.length}>
                <span>{v.length}</span>
                <Stepper
                    value={durasi}
                    min={SESI_MIN_MENIT}
                    max={maks}
                    step={15}
                    fmt={(n) => menitLabel(n, lang)}
                    onChange={onDurasi}
                    lang={lang}
                />
            </div>
        </div>
    );
}

/** The slot's own start window, by its assistants or the Schedule right. */
function Jendela({ b, s, lang, onChanged }: { b: Beranda; s: SlotHari; lang: Lang; onChanged: () => void }) {
    const v = HV[lang];
    const [n, setN] = useState<number | null>(null);
    const [busy, setBusy] = useState(false);
    const nilai = n ?? s.jendela;
    const sendiri = b.hariIni.find((r) => r.slot === s.slot)?.jendelaMulaiMenit ?? null;
    async function simpan(menit: number | null) {
        setBusy(true);
        const r = await postJson<{ ok: boolean; batas?: { min: number; max: number } }>("/api/session/jendela", {
            hari: b.hari,
            slot: s.slot,
            menit,
        }).catch((): { ok: boolean; batas?: { min: number; max: number } } => ({ ok: false }));
        setBusy(false);
        if (!r.ok) return window.Toast?.show(r.batas ? v.winBounds(r.batas.min, r.batas.max) : v.winFail, "danger");
        window.Toast?.show(menit === null ? v.winBack(s.slot) : v.winSaved(s.slot, menitLabel(menit, lang)), "ok");
        setN(null);
        onChanged();
    }
    return (
        <div className="kwin" role="group" aria-label={v.win}>
            <span>
                <b>{v.win}</b>
                {sendiri !== null && <span className="small">{v.winOwn}</span>}
            </span>
            <Stepper
                value={nilai}
                min={JENDELA_MIN}
                max={JENDELA_MAX}
                step={5}
                fmt={(x) => v.winHint(menitLabel(x, lang))}
                onChange={setN}
                lang={lang}
            />
            {nilai !== s.jendela && (
                <button
                    type="button"
                    className="btn btn--small btn--primary"
                    disabled={busy}
                    onClick={() => void simpan(nilai)}
                >
                    {v.winSave}
                </button>
            )}
            {sendiri !== null && nilai === s.jendela && (
                <button type="button" className="btn btn--small" disabled={busy} onClick={() => void simpan(null)}>
                    {v.winReset}
                </button>
            )}
        </div>
    );
}

export default function Luncur({
    t,
    lang,
    b,
    s,
    menit,
    aku,
    penuh,
    jadwal,
    berjalan,
    nama,
    onTouch,
    onChanged,
    onStarted,
    onPrep,
    onTable,
    onSeelabsSesi,
    onRekap,
    onSusulan,
}: {
    t: Strings;
    lang: Lang;
    b: Beranda;
    s: SlotHari;
    /** Minutes after midnight, the lab's clock. */
    menit: number;
    aku: string;
    /** The full Pair right: may start any slot and make a makeup. */
    penuh: boolean;
    /** The Schedule right: may set any slot's start window. */
    jadwal: boolean;
    berjalan: SesiBerjalan[];
    nama: (kode: string) => string;
    /** Something was opened here: the page stops following the day by itself. */
    onTouch: () => void;
    onChanged: () => void;
    onStarted: (id?: number) => void;
    onPrep: (pilih: string | null, tab?: PrepTab) => void;
    onTable: (sesiId: number) => void;
    onSeelabsSesi: (sesiId: number) => void;
    onRekap: (sesiId: number) => void;
    onSusulan: () => void;
}) {
    const v = HV[lang];
    const { busy, mulai, tanya } = useMulai({ t, lang, berjalan, onStarted });
    const [ubah, setUbah] = useState(false);
    const [kelas, setKelas] = useState<Kelas>(s.kelas);
    const [durasi, setDurasi] = useState(SESI_CAP_MENIT);
    const [pilihan, setPilihan] = useState<number | null>(null);
    // Today's own module or a pick, never another open one by itself.
    const modul = pilihan ?? b.modulHari;
    const lewat = s.state === "done" || s.state === "live";
    const otomatis = lewat ? null : mulaiSendiri(b, s.slot, menit);
    const boleh = bolehMulai(s, b, modul, penuh);
    const sisa = s.ran ? Math.max(0, s.ran.kelompok - s.ran.kirim) : 0;
    const cek = lewat || s.kosong ? [] : cekSiap(b, s.slot, false, H[lang], lang);
    const kurang = cek.filter((c) => !c.ok).length;
    const namaModul = (m: number | null) => (m === null ? "" : modulLabel(m, lang));

    const judul = s.ran
        ? s.state === "live"
            ? v.runTitle(namaModul(s.ran.modul))
            : v.ranTitle(namaModul(s.ran.modul), s.ran.selesaiPada ? jamMenit(s.ran.selesaiPada, lang) : "")
        : s.kosong
          ? v.noneTitle[s.kosong](s.slot)
          : s.state === "done"
            ? v.skipTitle(s.slot)
            : otomatis && "jam" in otomatis
              ? menit >= menitDariJam(otomatis.jam)
                  ? v.autoSoon(s.slot)
                  : v.auto(s.slot, otomatis.jam)
              : v.autoNot(s.slot);
    const alasan = otomatis && "alasan" in otomatis ? otomatis.alasan : null;
    const isi = s.ran
        ? s.state === "live" || sisa === 0
            ? s.state === "live"
                ? ""
                : v.allSent
            : v.unsent(sisa)
        : s.kosong || s.state === "done"
          ? v.noneBody
          : alasan
            ? alasan === "modul_tertutup"
                ? v.why.modul_tertutup(namaModul(b.modulHari))
                : v.why[alasan]
            : v.autoWith(
                  namaModul(b.modulHari),
                  kelasLabel(s.kelas, lang),
                  menitLabel(
                      lamaMaks(b.tanggal, s.slot, Math.max(menit, menitDariJam((otomatis as { jam: string }).jam))),
                      lang,
                  ),
              );
    // The server ends it before the next slot starts by itself, counted from the real start.
    const lama = Math.min(durasi, lamaMaks(b.tanggal, s.slot, menit));
    const buka = ubah || boleh === "modul";

    return (
        <section className="card klaunch" aria-labelledby="h-luncur">
            <div className="klaunch__main">
                <p className="m-0 flex flex-wrap items-center gap-2 text-muted">
                    <span className="mono">
                        {SLOT_MULAI[s.slot]} {v.to} {s.tutup}
                    </span>
                    {s.mine && <span className="tag">{v.yours}</span>}
                    {s.kelas === "internasional" && !s.kosong && (
                        <span className="tag">{kelasLabel("internasional", lang)}</span>
                    )}
                </p>
                <h2 id="h-luncur">{judul}</h2>
                {isi && <p className="klaunch__say">{isi}</p>}
                {!s.kosong && (
                    <p className="klaunch__by">
                        <span className="small">{v.by}</span>
                        {s.codes.length ? (
                            <Kode codes={s.codes} aku={aku} ganti={s.ganti} nama={nama} lang={lang} />
                        ) : (
                            <span className="small">{v.nobody}</span>
                        )}
                    </p>
                )}
                {s.ran && s.state !== "live" && (
                    <dl className="figs klaunch__figs">
                        <div>
                            <dt>{v.nums.groups}</dt>
                            <dd className="mono">{s.ran.kelompok}</dd>
                        </div>
                        <div>
                            <dt>{v.nums.here}</dt>
                            <dd className="mono">
                                {s.ran.hadir}
                                <small>/{s.ran.orang}</small>
                            </dd>
                        </div>
                        <div>
                            <dt>{v.nums.sent}</dt>
                            <dd className="mono">
                                {s.ran.kirim}
                                <small>/{s.ran.kelompok}</small>
                            </dd>
                        </div>
                    </dl>
                )}

                {alasan === "modul_tertutup" && (
                    <div className="acts">
                        <button type="button" className="btn" onClick={() => onPrep(null, "akses")}>
                            {v.openAccess}
                        </button>
                    </div>
                )}
                {boleh === "ya" || boleh === "modul" ? (
                    <div className="kstart">
                        <div className="acts">
                            <button
                                type="button"
                                className="btn btn--primary btn--lg"
                                disabled={busy || boleh === "modul"}
                                aria-busy={busy || undefined}
                                onClick={() =>
                                    mulai({
                                        tanggal: b.tanggal,
                                        slot: s.slot,
                                        modul: modul!,
                                        kelas,
                                        durasiMenit: lama,
                                    })
                                }
                            >
                                <PlayIcon weight="fill" aria-hidden="true" />
                                {busy ? v.starting : v.startNow}
                            </button>
                            {boleh === "ya" && (
                                <button
                                    type="button"
                                    className="btn btn--lg"
                                    aria-expanded={buka}
                                    aria-controls="kopt"
                                    onClick={() => (setUbah(!ubah), onTouch())}
                                >
                                    {buka ? v.hide : v.change}
                                </button>
                            )}
                            <span className="small">
                                {boleh === "modul"
                                    ? v.pickModul
                                    : v.startWith(
                                          namaModul(modul),
                                          kelasLabel(kelas, lang),
                                          menitLabel(lama, lang),
                                          jamDariMenit(menit + lama),
                                      )}
                            </span>
                        </div>
                        {buka && (
                            <div id="kopt" className="kopt">
                                <ModulPick
                                    lang={lang}
                                    terbuka={b.terbuka}
                                    modul={modul}
                                    onModul={(m) => (setPilihan(m), setUbah(true), onTouch())}
                                />
                                <PilihanMulai
                                    lang={lang}
                                    kelas={kelas}
                                    durasi={lama}
                                    maks={lamaMaks(b.tanggal, s.slot, menit)}
                                    onKelas={setKelas}
                                    onDurasi={setDurasi}
                                />
                            </div>
                        )}
                    </div>
                ) : boleh === "belum" && !s.kosong && !b.modeTot && (penuh || s.boleh) ? (
                    <p className="small">{v.canFrom(s.buka)}</p>
                ) : boleh === "bukan" ? (
                    <p className="small">{v.notYours}</p>
                ) : null}
                {s.ran && (
                    <div className="acts">
                        {s.state === "live" ? (
                            <button
                                type="button"
                                className="btn btn--primary btn--lg"
                                onClick={() => onStarted(s.ran!.sesiId)}
                            >
                                {v.openBoard}
                            </button>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    className={`btn btn--lg${sisa && s.boleh ? "" : " btn--primary"}`}
                                    onClick={() => onRekap(s.ran!.sesiId)}
                                >
                                    {v.wrapUp}
                                </button>
                                <button
                                    type="button"
                                    className={`btn btn--lg${sisa && s.boleh ? " btn--primary" : ""}`}
                                    onClick={() => onTable(s.ran!.sesiId)}
                                >
                                    {v.table}
                                </button>
                                <button
                                    type="button"
                                    className="btn btn--lg"
                                    onClick={() => onSeelabsSesi(s.ran!.sesiId)}
                                >
                                    {v.seelabs}
                                </button>
                            </>
                        )}
                    </div>
                )}
                {(s.kosong || (s.state === "done" && !s.ran)) && penuh && (
                    <div className="acts">
                        <button type="button" className="btn" onClick={onSusulan}>
                            {v.makeup}
                        </button>
                    </div>
                )}
                {!lewat && !s.kosong && s.state !== "now" && (s.boleh || jadwal) && (
                    <Jendela b={b} s={s} lang={lang} onChanged={onChanged} />
                )}
            </div>

            {cek.length > 0 && (
                <div className="kready">
                    <h3 className="h3">
                        {v.ready}{" "}
                        <span className={`tag tag--${kurang ? "warn" : "ok"}`}>
                            {kurang ? v.readyLeft(kurang) : v.readyAll}
                        </span>
                    </h3>
                    <ul>
                        {cek.map((c) => (
                            <li key={c.key} data-ok={c.ok || undefined}>
                                {c.ok ? (
                                    <CheckIcon weight="bold" aria-hidden="true" />
                                ) : (
                                    <WarningIcon weight="fill" aria-hidden="true" />
                                )}
                                <span>
                                    <b>{v.chk[c.key]}</b>
                                    <span className="small">{c.text}</span>
                                </span>
                                {!c.ok &&
                                    (c.to.startsWith("/") ? (
                                        <a className="btn btn--small" href={c.to}>
                                            {v.fix}
                                        </a>
                                    ) : (
                                        <button
                                            type="button"
                                            className="btn btn--small"
                                            onClick={() => onPrep(`${b.hari}-${s.slot}`, c.to as PrepTab)}
                                        >
                                            {v.fix}
                                        </button>
                                    ))}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {tanya}
        </section>
    );
}
