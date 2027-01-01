/** Penilaian › Periksa SeeLabs (Phase 14; mockup 02), for Pencipta, Admin and DEV: the robot (its switch, the PC key
 *  Asisten seal their passwords to, a new one waiting for approval, reach, the SeeLabs address, the laboran suffix, Tarik
 *  Kelompok and Input Jaga), Cocokkan Nilai (what the robot read back against what IRIS sent), who is connected, and the
 *  job log. */
import { useState } from "react";
import { kunciBaca } from "../../../lib/abaikan";
import { LihatDiabaikan, TombolAbaikan, useAbaikan } from "../../ui/Abaikan";
import {
    ArrowClockwiseIcon,
    CalendarCheckIcon,
    CheckCircleIcon,
    KeyIcon,
    RobotIcon,
    UsersThreeIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import { getJson, postJson, sejak } from "../../../lib/app";
import { usePoll } from "../../../lib/hooks";
import type { Lang } from "../../../lib/kelas";
import type { KolomBaca } from "../../../lib/seelabs-baca";
import { PRAKTIKUM_SEELABS, sufiksSah } from "../../../lib/seelabs-robot";
import { PEN } from "../../grading/penilaianStrings";
import { hariJam, jam, tanggalJamPendek } from "../../tp/shared";
import { TPS } from "../../tp/tpStrings";
import Badge from "../../ui/Badge";
import Confirm from "../../ui/Confirm";
import StateView from "../../ui/StateView";
import { BC } from "./bacaStrings";
import { kapanRobot } from "./SeelabsRobotCard";
import Sidik from "./Sidik";
import { RB } from "./robotStrings";
import { Paged } from "../../ui/Pager";
import Switch from "../../ui/Switch";

interface Tugas {
    id: number;
    jenis: string;
    akun: string;
    sesiId: number | null;
    kelompok: number | null;
    klp: string | null;
    status: string;
    galat: string | null;
    dibuat: string;
}
interface Cocok {
    dibaca: string | null;
    hitung: { sama: number; beda: number; hilang: number; hanya_seelabs: number };
    baris: {
        sesiId: number;
        nomor: number;
        modul: number;
        tanggal: string;
        slot: number | null;
        jenis: string;
        status: "beda" | "hilang" | "hanya_seelabs";
        penilai: string | null;
        beda: { nim: string; nama: string; kolom: KolomBaca; iris: number; seelabs: number }[];
    }[];
}
interface Sumber {
    ok: boolean;
    nyala: boolean;
    alamat: "kampus" | "athena";
    sufiks: string;
    kunci: { serverId: number; sidik: string; oleh: string; pada: string } | null;
    kunciPc: {
        serverId: number;
        nama: string;
        sidik: string;
        protokol: number | null;
        jangkau: { ok: boolean; ms?: number; kode?: string } | null;
        pada: string | null;
    }[];
    akun: { nim: string; kode: string; nama: string; status: string | null; galat: string | null }[];
    tarik: { pada: string | null; oleh: string | null } | null;
    log: Tugas[];
    cocok: Cocok;
}

const TONE: Record<string, "ok" | "warn" | "danger" | "muted"> = {
    aktif: "ok",
    selesai: "ok",
    ditolak: "danger",
    gagal: "danger",
    kunci_lain: "warn",
};
const angka = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

export default function SumberSeelabs({ lang }: { lang: Lang }) {
    const t = RB[lang];
    const p = PEN[lang];
    const { data, refresh } = usePoll(() => getJson<Sumber>("/api/session/robot?sumber=1"), 60_000, true, [
        "seelabs",
        "server",
    ]);
    const [setujui, setSetujui] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [sufiks, setSufiks] = useState<string | null>(null);
    const abai = useAbaikan(lang);
    const [lihatAbai, setLihatAbai] = useState(false);
    const [accF, setAccF] = useState<"all" | "0" | "1">("all");
    if (!data) return <StateView kind="loading" title={p.loadingTp} />;
    if (!data.ok) return null;

    async function kirim(isi: Record<string, unknown>, ok = t.queued) {
        setBusy(true);
        const r = await postJson<{ ok: boolean; antre?: boolean; tugas?: number[] }>("/api/session/robot", isi).catch(
            () => ({ ok: false }),
        );
        setBusy(false);
        window.Toast?.show(r.ok ? ok : t.failed, r.ok ? "ok" : "danger");
        refresh();
        return r.ok;
    }

    const kodeDari = new Map(data.akun.map((a) => [a.nim, a.kode]));
    const kelasJaga = (klp: string) =>
        klp === String(PRAKTIKUM_SEELABS.internasional) ? t.kelas.internasional : t.kelas.reguler;
    const nilaiSufiks = sufiks ?? data.sufiks;
    const pcRobot = data.kunci ? data.kunciPc.find((k) => k.serverId === data.kunci!.serverId) : undefined;
    const baru = data.kunciPc.filter((k) => k.sidik !== data.kunci?.sidik);
    const jangkau = pcRobot?.jangkau;
    const antre = data.log.filter((j) => j.status === "antre" || j.status === "diambil").length;
    const gagalKirim = data.log.filter((j) => j.jenis === "nilai" && j.status === "gagal").length;
    const jaga = data.log.find((j) => j.jenis === "jaga");
    const on = data.akun.filter((a) => a.status === "aktif").length;
    const akun = data.akun.filter((a) => accF === "all" || (a.status === "aktif") === (accF === "1"));
    const c = data.cocok;
    // The counts stay what SeeLabs says; the list leaves out what I put aside.
    const kunciCocok = (b: { sesiId: number; nomor: number; status: string }) => kunciBaca(b.sesiId, b.nomor, b.status);
    const diabaikan = c.baris.filter((b) => abai.punya(kunciCocok(b)));
    const lihat = lihatAbai && diabaikan.length > 0;
    const tampilBaris = lihat ? diabaikan : c.baris.filter((b) => !diabaikan.includes(b));
    const kolomNama = { tp: "TP", ta: "TA", praktikum: BC[lang].praktikum, jurnal: BC[lang].jurnal };
    // "Selasa Slot 2" (TPS.hari runs Senin 1 to Minggu 7); a make-up session by its kind
    const sesiNama = (b: Cocok["baris"][number]) => {
        if (b.jenis === "susulan") return p.susulan;
        const wd = new Date(`${b.tanggal}T00:00:00Z`).getUTCDay() || 7;
        return [TPS[lang].hari[wd], b.slot ? `Slot ${b.slot}` : ""].filter(Boolean).join(" ");
    };

    return (
        <div className="v2">
            <div className="gpanel">
                <div className="robot" data-on={data.nyala}>
                    <header className="robot__head">
                        <span className="robot__ic">
                            <RobotIcon aria-hidden="true" />
                        </span>
                        <div>
                            <h2>
                                {p.robotTitle}{" "}
                                <Badge tone={data.nyala ? (data.kunci ? "ok" : "warn") : "muted"}>
                                    {data.nyala ? (data.kunci ? p.robotReady : p.robotNoKey) : p.robotOffPill}
                                </Badge>
                            </h2>
                            <p className="small">{p.robotDesc}</p>
                        </div>
                        <Switch
                            checked={data.nyala}
                            disabled={busy}
                            onChange={(on) => void kirim({ aksi: "robot", nyala: on }, on ? t.st.aktif : t.robotOff)}
                            className="max-tablet:col-span-2"
                        >
                            {t.srcSwitch}
                        </Switch>
                    </header>
                    {!data.nyala && (
                        <p className="small robot__warn">
                            <WarningIcon aria-hidden="true" />
                            {p.robotOffWarn}
                        </p>
                    )}
                    {baru.map((k) => (
                        <p key={k.serverId} className="small robot__warn">
                            <KeyIcon aria-hidden="true" />
                            <span>
                                <b>{t.srcKeyNew(`#${k.serverId} ${k.nama}`)}</b> <Sidik nilai={k.sidik} />
                            </span>
                            <button
                                type="button"
                                className="btn btn--small btn--primary"
                                disabled={busy || (k.protokol ?? 0) < 6}
                                onClick={() => setSetujui(k.sidik)}
                            >
                                {t.srcKeyApprove}
                            </button>
                        </p>
                    ))}
                    <dl className="figs">
                        <div>
                            <dt>{t.srcKey}</dt>
                            <dd>
                                {data.kunci
                                    ? t.srcKeyApproved(kodeDari.get(data.kunci.oleh) ?? data.kunci.oleh)
                                    : t.srcKeyNone}
                            </dd>
                            {data.kunci && <dd className="small">{kapanRobot(data.kunci.pada, lang)}</dd>}
                        </div>
                        <div>
                            <dt>PC Server</dt>
                            <dd>{pcRobot?.pada ? p.pcSeen(jam(pcRobot.pada)) : t.never}</dd>
                            {pcRobot?.pada && <dd className="small">{sejak(pcRobot.pada, lang)}</dd>}
                        </div>
                        <div>
                            <dt>{t.srcReach}</dt>
                            <dd data-tone={jangkau?.ok ? "ok" : undefined}>
                                {jangkau ? (jangkau.ok ? t.reachOk(jangkau.ms ?? 0) : t.reachNo) : t.never}
                            </dd>
                            <dd className="small">{p.everyMinute}</dd>
                        </div>
                        <div>
                            <dt>{p.queuedJobs}</dt>
                            <dd className="mono">{antre}</dd>
                            <dd className="small">{p.failedInLog}</dd>
                        </div>
                    </dl>
                    {jangkau && !jangkau.ok && (
                        <p className="small robot__warn">
                            <WarningIcon aria-hidden="true" />
                            {t.err.tak_terjangkau}
                        </p>
                    )}
                    <div className="robot__grid">
                        <div className="fld">
                            <span>{t.srcAddr}</span>
                            <div className="seg seg--big" role="group" aria-label={t.srcAddr}>
                                {(["kampus", "athena"] as const).map((a) => (
                                    <button
                                        key={a}
                                        type="button"
                                        aria-pressed={data.alamat === a}
                                        disabled={busy}
                                        onClick={() =>
                                            data.alamat !== a && void kirim({ aksi: "alamat", alamat: a }, t.addr[a])
                                        }
                                    >
                                        {t.addr[a]}
                                    </button>
                                ))}
                            </div>
                            <span className="small robot__now">
                                <CheckCircleIcon aria-hidden="true" />
                                {p.addrNow(t.addr[data.alamat])}
                            </span>
                        </div>
                        <form
                            className="fld"
                            onSubmit={(e) => {
                                e.preventDefault();
                                if (sufiksSah(nilaiSufiks) && nilaiSufiks !== data.sufiks)
                                    void kirim({ aksi: "sufiks", sufiks: nilaiSufiks }, t.srcSuffixSaved).then(
                                        (ok) => ok && setSufiks(null),
                                    );
                            }}
                        >
                            <span>{t.srcSuffix}</span>
                            <span className="robot__suf">
                                <label className="field">
                                    <span className="sr">{t.srcSuffix}</span>
                                    <input
                                        value={nilaiSufiks}
                                        maxLength={16}
                                        autoComplete="off"
                                        spellCheck={false}
                                        aria-invalid={!sufiksSah(nilaiSufiks) || undefined}
                                        onChange={(e) => setSufiks(e.target.value.trim())}
                                    />
                                </label>
                                <button
                                    type="submit"
                                    className="btn"
                                    disabled={busy || !sufiksSah(nilaiSufiks) || nilaiSufiks === data.sufiks}
                                >
                                    {t.srcSuffixSave}
                                </button>
                            </span>
                            <span className="small">
                                {sufiksSah(nilaiSufiks) ? t.srcSuffixHint(nilaiSufiks) : t.srcSuffixBad}
                            </span>
                        </form>
                    </div>
                    <footer className="robot__acts">
                        <span>
                            <button
                                type="button"
                                className="btn"
                                disabled={busy || !data.kunci}
                                onClick={() => void kirim({ aksi: "kelompok" })}
                            >
                                <UsersThreeIcon aria-hidden="true" />
                                {t.srcPull}
                            </button>
                            {data.tarik?.pada && (
                                <span className="small">
                                    {t.srcPullLast(
                                        kapanRobot(data.tarik.pada, lang),
                                        kodeDari.get(data.tarik.oleh ?? "") ?? data.tarik.oleh ?? "",
                                    )}
                                </span>
                            )}
                        </span>
                        <span>
                            <button
                                type="button"
                                className="btn"
                                disabled={busy || !data.kunci}
                                onClick={() => void kirim({ aksi: "jaga" })}
                            >
                                <CalendarCheckIcon aria-hidden="true" />
                                {t.srcJaga}
                            </button>
                            {jaga && (
                                <span className="small">
                                    {p.lastRun(kapanRobot(jaga.dibuat, lang), t.job[jaga.status] ?? jaga.status)}
                                </span>
                            )}
                        </span>
                    </footer>
                </div>

                <section className="card cmp" aria-labelledby="cmp-h">
                    <header className="card__head">
                        <div>
                            <h2 id="cmp-h">{p.cmpTitle}</h2>
                            <p className="small">{p.cmpDesc(c.dibaca ? hariJam(c.dibaca, lang) : null)}</p>
                        </div>
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={busy}
                            onClick={() => void kirim({ aksi: "periksa", semua: true }, BC[lang].periksaOk)}
                        >
                            <ArrowClockwiseIcon aria-hidden="true" />
                            {p.checkNow}
                        </button>
                    </header>
                    <ul className="legend">
                        <li data-tone="ok">
                            <b className="mono">{c.hitung.sama}</b> {p.cmpSame}
                        </li>
                        <li data-tone="warn">
                            <b className="mono">{c.hitung.beda}</b> {p.cmpDiff}
                        </li>
                        <li data-tone="danger">
                            <b className="mono">{gagalKirim}</b> {p.cmpFailed}
                        </li>
                        <li>
                            <b className="mono">{c.hitung.hilang}</b> {p.cmpMissing}
                        </li>
                        {c.hitung.hanya_seelabs > 0 && (
                            <li>
                                <b className="mono">{c.hitung.hanya_seelabs}</b> {p.cmpOnly}
                            </li>
                        )}
                    </ul>
                    {tampilBaris.length ? (
                        <Paged items={tampilBaris} id="seelabs-cocok" size={10} reset={[lihat]} lang={lang}>
                            {(hal) => (
                                <ul className="cmp__list">
                                    {hal.map((b) => (
                                        <li
                                            key={`${b.sesiId}-${b.nomor}`}
                                            data-tone={b.status === "beda" ? "warn" : "danger"}
                                        >
                                            <span className="dot" />
                                            <span className="grid">
                                                <b>{p.cmpRow(b.modul, sesiNama(b), b.nomor)}</b>
                                                <span className="mono small">
                                                    {kodeDari.get(b.penilai ?? "") ?? ""}
                                                </span>
                                            </span>
                                            <span className="small cmp__x">
                                                {b.status === "beda"
                                                    ? p.diffIn(
                                                          b.beda.length,
                                                          b.beda
                                                              .map((x) =>
                                                                  p.diffItem(
                                                                      x.nama,
                                                                      kolomNama[x.kolom],
                                                                      angka(x.iris),
                                                                      angka(x.seelabs),
                                                                  ),
                                                              )
                                                              .join(", "),
                                                      )
                                                    : b.status === "hilang"
                                                      ? p.missingLine
                                                      : p.onlyLine}
                                            </span>
                                            {b.status === "hanya_seelabs" ? (
                                                <span aria-hidden="true" />
                                            ) : (
                                                <button
                                                    type="button"
                                                    className="btn btn--small btn--primary"
                                                    disabled={busy}
                                                    onClick={() =>
                                                        void kirim(
                                                            {
                                                                aksi: "kirim_ulang",
                                                                sesiId: b.sesiId,
                                                                kelompok: b.nomor,
                                                            },
                                                            BC[lang].kirimUlangOk,
                                                        )
                                                    }
                                                >
                                                    {p.resend}
                                                </button>
                                            )}
                                            <TombolAbaikan abai={abai} kunci={kunciCocok(b)} />
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Paged>
                    ) : (
                        c.dibaca && <p className="small">{diabaikan.length ? p.cmpAllIgnored : p.cmpAllSame}</p>
                    )}
                    <LihatDiabaikan abai={abai} n={diabaikan.length} buka={lihat} setBuka={setLihatAbai} />
                </section>

                <div className="sl2">
                    <section className="card" aria-labelledby="acc-h">
                        <header className="card__head">
                            <div>
                                <h2 id="acc-h">{t.srcAccounts}</h2>
                                <p className="small">{p.accCount(on, data.akun.length)}</p>
                            </div>
                            <div className="seg" role="group" aria-label={p.accFilter}>
                                <button type="button" aria-pressed={accF === "all"} onClick={() => setAccF("all")}>
                                    {TPS[lang].fSemua}
                                </button>
                                <button type="button" aria-pressed={accF === "0"} onClick={() => setAccF("0")}>
                                    {p.accNot}
                                    <span className="n" data-tone={data.akun.length - on ? "warn" : undefined}>
                                        {data.akun.length - on}
                                    </span>
                                </button>
                                <button type="button" aria-pressed={accF === "1"} onClick={() => setAccF("1")}>
                                    {p.accOn}
                                </button>
                            </div>
                        </header>
                        {/* No Ingatkan: IRIS has no channel to ask an assistant to connect (ledger, Task 8). */}
                        <Paged items={akun} id="seelabs-akun" reset={[accF]} size={10} lang={lang}>
                            {(hal) => (
                                <ul className="acc">
                                    {hal.map((a) => (
                                        <li key={a.nim} data-on={a.status === "aktif" ? "1" : "0"}>
                                            <span className="av size-10 text-[0.75rem] mono">{a.kode}</span>
                                            <span className="grid">
                                                <b>{a.nama}</b>
                                                {a.galat && <span className="small">{t.err[a.galat] ?? a.galat}</span>}
                                            </span>
                                            <Badge tone={TONE[a.status ?? ""] ?? "muted"}>
                                                {t.st[a.status ?? "none"]}
                                            </Badge>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Paged>
                    </section>
                    <section className="card" aria-labelledby="log-h">
                        <header className="card__head">
                            <div>
                                <h2 id="log-h">{t.srcLog}</h2>
                                <p className="small">{p.logDesc}</p>
                            </div>
                        </header>
                        {data.log.length === 0 ? (
                            <p className="small">{t.srcEmpty}</p>
                        ) : (
                            <Paged items={data.log} id="seelabs-log" size={10} lang={lang}>
                                {(hal) => (
                                    <ol className="tlog">
                                        {hal.map((j) => (
                                            <li key={j.id} data-tone={TONE[j.status]}>
                                                <span className="dot" />
                                                <span className="mono small">{tanggalJamPendek(j.dibuat, lang)}</span>
                                                <span>
                                                    <b>{t.kind[j.jenis] ?? j.jenis}</b>{" "}
                                                    <span className="small">
                                                        {[
                                                            j.klp && j.jenis === "nilai" ? `KLP ${j.klp}` : "",
                                                            j.klp && j.jenis === "jaga" ? kelasJaga(j.klp) : "",
                                                            kodeDari.get(j.akun) ?? "",
                                                            j.galat
                                                                ? (t.err[j.galat] ?? j.galat)
                                                                : (t.job[j.status] ?? j.status),
                                                        ]
                                                            .filter(Boolean)
                                                            .join(" · ")}
                                                    </span>
                                                </span>
                                                {j.status === "gagal" &&
                                                    j.jenis === "nilai" &&
                                                    j.sesiId &&
                                                    j.kelompok && (
                                                        <button
                                                            type="button"
                                                            className="btn btn--small"
                                                            disabled={busy}
                                                            onClick={() =>
                                                                void kirim(
                                                                    {
                                                                        aksi: "kirim_ulang",
                                                                        sesiId: j.sesiId,
                                                                        kelompok: j.kelompok,
                                                                    },
                                                                    BC[lang].kirimUlangOk,
                                                                )
                                                            }
                                                        >
                                                            {p.retry}
                                                        </button>
                                                    )}
                                            </li>
                                        ))}
                                    </ol>
                                )}
                            </Paged>
                        )}
                    </section>
                </div>
                <p className="small">{p.fullOnly}</p>
            </div>

            {setujui !== null && (
                <Confirm
                    title={t.srcKeyApprove}
                    body={t.srcKeyApproveBody}
                    no={t.cancel}
                    yes={t.srcKeyApprove}
                    busy={busy}
                    lang={lang}
                    onYes={() =>
                        void kirim({ aksi: "kunci", setujui }, t.done).then((ok) => void (ok && setSetujui(null)))
                    }
                    onNo={() => setSetujui(null)}
                />
            )}
        </div>
    );
}
