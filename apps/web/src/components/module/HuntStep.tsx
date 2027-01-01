/**
 * Module 4's sixth step, Perburuan (ruled 2026-10-04). Since 2026-11-10 the
 * scoreboard is at hunt.irisiotlab.com and phones use their own mobile data;
 * one phone of the group turns on the hotspot (name and password shown here)
 * for the Beacon and Hunter. The group's one laptop hands the scoreboard to
 * every phone with a QR code (each member types their own NIM there). It waits
 * until the hunt session runs on the PC, shows who has joined and how hot the
 * group is while it runs, then the result. The strip over the steps (Hari4)
 * says where the quiz and the hunt stand.
 */
import { useMemo, useState, type ReactNode } from "react";
import qrcode from "qrcode-generator";
import { CopyIcon, ExamIcon, FlagCheckeredIcon, WarningIcon } from "@phosphor-icons/react";
import { getJson, KELOMPOK_NAMA } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/kelas";
import { kelompokLabel } from "../../lib/labels";
import { tampil } from "../../lib/nomor-tampil";
import type { KeadaanHunt, Penghargaan, PeristiwaRingkas } from "../../lib/perburuan";
import { bukaKuis, tautanKuis } from "../../lib/kuis";
import { salinTeks } from "../console/seelabs/data";
import { useWifiDiketik } from "../live/useUploadSettings";
import Badge from "../ui/Badge";
import StateView from "../ui/StateView";
import { H } from "./huntStrings";
import { Paged } from "../ui/Pager";

interface PerburuanData {
    ok: boolean;
    aktif: boolean;
    keadaan?: KeadaanHunt;
    pcTerhubung?: boolean;
    terdaftar?: boolean;
    url?: string;
    /** Which network the hunt runs on (src/lib/jaringan.ts). */
    jaringan?: "internet" | "iris_iot";
    /** internet: the hotspot one phone of the group turns on for the Beacon and
     *  Hunter. */
    hotspot?: { ssid: string; sandi: string } | null;
    /** iris_iot: the Wi-Fi the PC makes, as text and as a WIFI: QR. */
    wifi?: { ssid: string; sandi: string; qr: string } | null;
    /** This group's board key for HUNT_KEY in the sketches; null until the
     *  hunt's session exists. */
    kunciPapan?: string | null;
    /** 0 until an Asisten turns the board keys, then 1, 2 ... */
    kunciEpoch?: number;
    /** When the keys were last turned (unix seconds), or null. */
    kunciDiputar?: number | null;
    /** This group's boards are sending a key the PC no longer accepts. */
    kunciLama?: boolean;
    berjalan?: number;
    jumlahKelompok?: number;
    kelompok?: {
        nomor: number;
        status: string | null;
        heat: string | null;
        rank: number | null;
        durasi: number | null;
        klaimKe: number | null;
        anggota: { nama: string; aku: boolean; peran: string | null; hadir: boolean }[];
    };
    penghargaan?: Penghargaan[];
    peristiwa?: PeristiwaRingkas[];
}

/** The step's data while Module 4 runs: fetched again whenever the PC's
 *  hunt summary changes (buru, 2026-10-07), with a slow poll behind it. */
export function usePerburuan(enabled: boolean, wakilNomor?: number) {
    const url = `/api/session/perburuan${wakilNomor ? `?kelompok=${wakilNomor}` : ""}`;
    return usePoll(() => getJson<PerburuanData>(url), 60_000, enabled, ["sesi", "buru"], 0, url);
}

function Qr({ text, label }: { text: string; label: string }) {
    const svg = useMemo(() => {
        const q = qrcode(0, "M");
        q.addData(text);
        q.make();
        const n = q.getModuleCount();
        let d = "";
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c + 2} ${r + 2}h1v1h-1z`;
        return { n, d };
    }, [text]);
    return (
        <svg
            className="buru-qr"
            role="img"
            aria-label={label}
            viewBox={`0 0 ${svg.n + 4} ${svg.n + 4}`}
            shapeRendering="crispEdges"
        >
            <rect width="100%" height="100%" fill="#fff" />
            <path d={svg.d} fill="#0b0e17" />
        </svg>
    );
}

const menitDetik = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const PANAS = ["dingin", "sejuk", "hangat", "panas", "membara"];

/** Over Module 4's steps: the quiz, and where the hunt stands with the way to it. The projector only hears of an open hunt. */
export function Hari4({
    lang,
    keadaan,
    proyektor,
    diSana,
    onBuka,
}: {
    lang: Lang;
    keadaan: KeadaanHunt;
    proyektor: boolean;
    /** On the step already */ diSana: boolean;
    onBuka: () => void;
}) {
    const t = H[lang];
    if (proyektor && (keadaan === "belum" || keadaan === "tunggu")) return null;
    return (
        <section className="card hari4">
            {!proyektor && (
                <div>
                    <ExamIcon aria-hidden="true" />
                    <p>
                        <b>{t.kuisH}</b> <span className="small">{t.kuisP}</span>
                    </p>
                    <a
                        className="btn btn--small"
                        href={tautanKuis()}
                        target="_blank"
                        rel="noopener"
                        onClick={(e) => {
                            if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
                            e.preventDefault();
                            void bukaKuis();
                        }}
                    >
                        {t.kuisBuka}
                    </a>
                </div>
            )}
            <div role="status">
                <FlagCheckeredIcon aria-hidden="true" />
                <p>
                    <b>{t.step}</b> <span className="small">{t.strip[keadaan]}</span>
                </p>
                {!diSana && (
                    <button
                        type="button"
                        className={`btn btn--small${keadaan === "buka" || keadaan === "main" ? " btn--primary" : ""}`}
                        onClick={onBuka}
                    >
                        {t.toHunt}
                    </button>
                )}
            </div>
        </section>
    );
}

export default function HuntStep({
    lang,
    data,
    gagal,
    onCoba,
    asisten,
}: {
    lang: Lang;
    data: PerburuanData | null;
    /** Nothing came yet and the asking failed */ gagal: boolean;
    onCoba: () => void;
    asisten: boolean;
}) {
    const t = H[lang];
    if (!data)
        return gagal ? (
            <StateView
                kind="error"
                title={t.gagalH}
                action={
                    <button type="button" className="btn btn--primary" onClick={onCoba}>
                        {t.coba}
                    </button>
                }
            />
        ) : (
            <span className="das-skel block h-96" aria-busy="true" />
        );
    const k = data.kelompok;
    const keadaan = data.aktif ? (data.keadaan ?? "tunggu") : "tunggu";
    // "belum": the Asisten hasn't pressed Mulai Perburuan yet (2026-10-08)
    if (!k || keadaan === "tunggu" || keadaan === "belum")
        return <Menunggu lang={lang} diam={keadaan === "tunggu" && !data.pcTerhubung} />;
    if (keadaan === "selesai") return <Hasil lang={lang} data={data} k={k} />;
    if (keadaan === "buka")
        return (
            <div className="buru">
                <Masuk lang={lang} data={data} asisten={asisten} />
                <Kru lang={lang} k={k} />
            </div>
        );
    return (
        <div className="buru">
            <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-5 items-start max-desktop:grid-cols-[minmax(0,1fr)]">
                <section className="card">
                    <div className="card__head">
                        <div>
                            <h2>{t.jalanH}</h2>
                            <p className="eyebrow">
                                {kelompokLabel(k.nomor, lang)} · {KELOMPOK_NAMA[tampil(k.nomor)] ?? ""}
                            </p>
                        </div>
                        {k.heat && t.heat[k.heat] && <Badge tone="warn">{t.heat[k.heat]}</Badge>}
                    </div>
                    <ol className="buru-panas" aria-label={t.tangga}>
                        {PANAS.map((x) => (
                            <li key={x} data-p={x} aria-current={k.heat === x ? "step" : undefined}>
                                {t.heat[x]}
                            </li>
                        ))}
                    </ol>
                    <Angka
                        lang={lang}
                        detik={data.berjalan ?? 0}
                        rank={k.rank}
                        dari={data.jumlahKelompok}
                        klaim={k.klaimKe}
                    />
                    <div className="endrow">
                        <p className="small">{t.jalanP}</p>
                        {data.url && (
                            <a className="btn" href={data.url} target="_blank" rel="noopener">
                                {t.halaman}
                            </a>
                        )}
                    </div>
                </section>
                <Kru lang={lang} k={k} />
            </div>
            <details className="buru-masuk" open={data.kunciLama || !data.terdaftar || undefined}>
                <summary>{t.masukLagi}</summary>
                <Masuk lang={lang} data={data} asisten={asisten} />
            </details>
        </div>
    );
}

function Angka({
    lang,
    detik,
    rank,
    dari,
    klaim,
    selesai,
}: {
    lang: Lang;
    detik: number | null;
    rank: number | null;
    dari?: number;
    klaim: number | null;
    selesai?: boolean;
}) {
    const t = H[lang];
    return (
        <dl className="figs grid-cols-3 max-tablet:grid-cols-3">
            <div>
                <dt>{t.lamaMain}</dt>
                <dd className="mono">{detik === null ? "-" : menitDetik(detik)}</dd>
            </div>
            <div>
                <dt>{selesai ? t.urutanAkhir : t.urutanKini}</dt>
                <dd className="mono">
                    {rank ?? "-"}
                    {rank && dari ? <small> / {dari}</small> : null}
                </dd>
            </div>
            <div>
                <dt>{t.klaim}</dt>
                <dd className="mono">{klaim ?? 0}</dd>
            </div>
        </dl>
    );
}

function Menunggu({ lang, diam }: { lang: Lang; /** The hunt server on the PC has not reported */ diam: boolean }) {
    const t = H[lang];
    return (
        <div className="grid grid-cols-2 gap-5 max-desktop:grid-cols-1">
            <section className="card">
                <div className="card__head">
                    <div>
                        <h2>{t.belumH}</h2>
                        <p className="small">{t.belumP}</p>
                    </div>
                    <Badge tone="muted">{t.belumBadge}</Badge>
                </div>
                {diam && (
                    <div className="gbanner gbanner--warn">
                        <WarningIcon aria-hidden="true" />
                        <p>{t.waitNoPc}</p>
                    </div>
                )}
                <ul className="buru-siap">
                    {t.siapkan.map(([a, b]) => (
                        <li key={a}>
                            <b>{a}</b> <span className="small">{b}</span>
                        </li>
                    ))}
                </ul>
                <div className="endrow">
                    <span />
                    <button
                        type="button"
                        className="btn"
                        onClick={() => window.dispatchEvent(new CustomEvent("iris:go-step", { detail: "live" }))}
                    >
                        {t.toLive}
                    </button>
                </div>
            </section>
            <section className="card">
                <div className="card__head">
                    <h2>{t.hotspotH}</h2>
                </div>
                <TipsHp lang={lang} />
            </section>
        </div>
    );
}

/** What a phone's hotspot needs, per kind of phone. */
function TipsHp({ lang }: { lang: Lang }) {
    const t = H[lang];
    const [hp, setHp] = useState<"android" | "iphone">("android");
    return (
        <div className="buru-hp">
            <div className="seg" role="group" aria-label={t.jenisHp}>
                <button type="button" aria-pressed={hp === "android"} onClick={() => setHp("android")}>
                    Android
                </button>
                <button type="button" aria-pressed={hp === "iphone"} onClick={() => setHp("iphone")}>
                    iPhone
                </button>
            </div>
            <ul className="buru-tips">
                {t[hp].map((x) => (
                    <li key={x}>{x}</li>
                ))}
            </ul>
            <p className="small">
                {t.hotspotData} {t.hotspotOthers}
            </p>
        </div>
    );
}

function Salin({
    lang,
    l,
    isi,
    label,
    tersalin,
}: {
    lang: Lang;
    l: string;
    isi: string;
    /** The button's name */ label: string;
    tersalin?: string;
}) {
    const t = H[lang];
    const salin = async () => {
        const ok = await salinTeks(tersalin ?? isi);
        window.Toast?.show(ok ? t.copied(l) : t.copyFail, ok ? "ok" : "warn");
    };
    return (
        <p className="buru-salin">
            <span className="small">{l}</span> <b className="mono">{isi}</b>
            <button
                type="button"
                className="icon-btn icon-btn--sm"
                aria-label={label}
                title={label}
                onClick={() => void salin()}
            >
                <CopyIcon aria-hidden="true" />
            </button>
        </p>
    );
}

/** The way in: the network the boards use, then the scoreboard on everyone's phone. */
function Masuk({ lang, data, asisten }: { lang: Lang; data: PerburuanData; asisten: boolean }) {
    const t = H[lang];
    const url = data.url ?? "";
    // The hotspot the boards join: what was typed in Live when there is something, else the group's default
    const diketik = useWifiDiketik();
    const hotspot = data.hotspot
        ? {
              ssid: diketik.ssid || data.hotspot.ssid,
              sandi: diketik.ssid || diketik.password ? diketik.password : data.hotspot.sandi,
          }
        : null;
    // IRIS_IOT: the PC makes the Wi-Fi, so step 1 is a QR that joins the phone to it
    const wifi = data.wifi ?? null;
    const jaringan = hotspot ?? wifi;
    // The group's board key (HUNT_KEY): already in the sketch the Code step gives, shown for a copy made before the hunt opened.
    const peringatan = (isi: ReactNode) => (
        <div className="gbanner gbanner--warn">
            <WarningIcon aria-hidden="true" />
            <p>{isi}</p>
        </div>
    );
    return (
        <div className="buru">
            {!data.terdaftar && peringatan(t.notListed)}
            {data.kunciLama && peringatan(t.keyOld)}
            <div className="grid grid-cols-2 gap-5 max-desktop:grid-cols-1">
                {jaringan && (
                    <section className="card">
                        <div className="card__head">
                            <div>
                                <h2>{wifi && !hotspot ? t.wifiTitle(wifi.ssid) : t.satuH}</h2>
                                <p className="eyebrow">{t.langkahKe(1)}</p>
                            </div>
                        </div>
                        {wifi && !hotspot && (
                            <div className="grid grid-cols-[13rem_minmax(0,1fr)] items-center gap-6 max-tablet:grid-cols-[minmax(0,1fr)] max-tablet:justify-items-center">
                                <Qr text={wifi.qr} label={t.wifiQr(wifi.ssid)} />
                                <p className="small">
                                    {t.wifiHint} {t.wifiNoNet}
                                </p>
                            </div>
                        )}
                        <div>
                            <Salin lang={lang} l={t.hotspotName} isi={jaringan.ssid} label={t.copyName} />
                            <Salin lang={lang} l={t.hotspotPass} isi={jaringan.sandi} label={t.copyPass} />
                            {data.kunciPapan && (
                                <Salin lang={lang} l={t.boardKey} isi={data.kunciPapan} label={t.copyKey} />
                            )}
                        </div>
                        {data.kunciPapan && (
                            <p className="small">
                                {t.keyRound(data.kunciEpoch ?? 0, data.kunciDiputar ?? null)} {t.boardKeyHint}
                            </p>
                        )}
                        {hotspot && (
                            <>
                                <details>
                                    <summary>{t.beaconH}</summary>
                                    <p className="small">{t.hotspotHint}</p>
                                    <p className="small">{t.hotspotSerial}</p>
                                </details>
                                <details>
                                    <summary>{t.seringLewat}</summary>
                                    <TipsHp lang={lang} />
                                </details>
                            </>
                        )}
                    </section>
                )}
                <section className="card">
                    <div className="card__head">
                        <div>
                            <h2>{t.duaH}</h2>
                            <p className="eyebrow">{t.langkahKe(2)}</p>
                        </div>
                        <Badge tone="ok">{t.open}</Badge>
                    </div>
                    <div className="grid grid-cols-[13rem_minmax(0,1fr)] items-center gap-6 max-tablet:grid-cols-[minmax(0,1fr)] max-tablet:justify-items-center">
                        <Qr text={url} label={t.huntQr} />
                        <p>{asisten ? t.huntHintAsisten : t.huntHint}</p>
                    </div>
                    <Salin
                        lang={lang}
                        l={t.tautan}
                        isi={url.replace(/^https?:\/\//, "")}
                        tersalin={url}
                        label={t.copy}
                    />
                    <div className="endrow">
                        <span />
                        <a className="btn" href={url} target="_blank" rel="noopener">
                            {t.halaman}
                        </a>
                    </div>
                </section>
            </div>
        </div>
    );
}

function Kru({ lang, k }: { lang: Lang; k: NonNullable<PerburuanData["kelompok"]> }) {
    const t = H[lang];
    const masuk = k.anggota.filter((a) => a.hadir).length;
    return (
        <section className="card buru-kru">
            <div className="card__head">
                <h2>{t.kruH}</h2>
                <Badge tone={masuk > 0 && masuk === k.anggota.length ? "ok" : "warn"}>
                    {t.dariMasuk(masuk, k.anggota.length)}
                </Badge>
            </div>
            <ul>
                {k.anggota.map((a) => (
                    <li key={a.nama} data-hadir={a.hadir}>
                        <span>
                            <b>{a.nama}</b>
                            {a.aku && ` (${t.you})`}
                        </span>{" "}
                        <span className="small">
                            {[
                                a.peran && t.peran[a.peran as keyof typeof t.peran],
                                a.hadir ? !a.peran && t.isIn : t.notIn,
                            ]
                                .filter(Boolean)
                                .join(" · ")}
                        </span>
                    </li>
                ))}
            </ul>
            <p className="small">{t.phoneDead}</p>
        </section>
    );
}

function Hasil({ lang, data, k }: { lang: Lang; data: PerburuanData; k: NonNullable<PerburuanData["kelompok"]> }) {
    const t = H[lang];
    const ketemu = k.status === "menang";
    const teks = (e: PeristiwaRingkas) =>
        e.kind === "zona"
            ? t.ev.zona(t.heat[e.heat ?? ""] ?? e.heat ?? "")
            : e.kind === "tolak"
              ? t.ev.tolak(e.alasan ?? "")
              : (t.ev[e.kind as "klaim"] ?? e.kind);
    return (
        <div className="grid grid-cols-2 gap-5 max-desktop:grid-cols-1">
            <section className="card">
                <div className="card__head">
                    <div>
                        <h2>{ketemu ? t.ditemukanH : t.belumKetemuH}</h2>
                        <p className="eyebrow">
                            {kelompokLabel(k.nomor, lang)} · {KELOMPOK_NAMA[tampil(k.nomor)] ?? ""}
                        </p>
                    </div>
                </div>
                <Angka
                    lang={lang}
                    selesai
                    detik={k.durasi}
                    rank={ketemu ? k.rank : null}
                    dari={data.jumlahKelompok}
                    klaim={k.klaimKe}
                />
                <div className="buru-hadiah">
                    <span className="lbl">{t.awardsTitle}</span>
                    {data.penghargaan?.length ? (
                        <p>
                            {data.penghargaan.map((a) => (
                                <Badge key={a.kunci + (a.posisi ?? "")} tone="ok">
                                    {a.kunci === "podium" ? t.award.podium(a.posisi ?? 1) : t.award[a.kunci]}
                                </Badge>
                            ))}
                        </p>
                    ) : (
                        <p className="small">{t.noAwards}</p>
                    )}
                </div>
            </section>
            <section className="card">
                <div className="card__head">
                    <h2>{t.historyTitle}</h2>
                    <span className="small">{t.sejakMulai}</span>
                </div>
                {data.peristiwa?.length ? (
                    <Paged items={data.peristiwa} id="buru-riwayat" size={10} lang={lang}>
                        {(hal) => (
                            <ol className="buru-riwayat">
                                {hal.map((e) => (
                                    <li key={`${e.at}-${e.kind}`}>
                                        <span className="mono small">{menitDetik(e.t)}</span> <span>{teks(e)}</span>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </Paged>
                ) : (
                    <p className="small">{t.noHistory}</p>
                )}
            </section>
        </div>
    );
}
