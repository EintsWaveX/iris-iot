/**
 * One session's report: its four figures, a line per group (Asisten, blanks, delay, SeeLabs), then five tabs. Scores are
 * the same live table as Penilaian and the Konsol; the written note is shared by everyone (sesi/Catatan.tsx).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    CaretLeftIcon,
    CheckCircleIcon,
    ClockIcon,
    LockSimpleIcon,
    MegaphoneIcon,
    PencilSimpleIcon,
    PlusIcon,
    UsersThreeIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import { getJson, href, localeOf, tanggalPanjang } from "../../lib/app";
import { NILAI_KOMPONEN, type NilaiKomponen } from "../../lib/scores/components";
import { hariIniWib } from "../../lib/schedule/timetable";
import { jamServer } from "../../lib/clock";
import { kelasLabel, kelompokLabel, modulLabel } from "../../lib/labels";
import type { Kelas } from "../../lib/language";
import { partKosong, statusLaporan } from "../../lib/reports/reports";
import { pakuKelompokDari } from "../../lib/session/group-number";
import { unduhPdf, type BagianPdf } from "../../lib/pdf";
import { useSiaran } from "../../lib/live/broadcast";
import type { Ringkasan } from "../../lib/session/feedback";
import { useAssignment, useNilaiLive } from "../console/data";
import { useSeelabs } from "../console/seelabs/data";
import type { AsistenRef } from "../console/types";
import ScoreTable from "../grading/nilai/ScoreTable";
import Badge from "../ui/Badge";
import PageHeader from "../ui/PageHeader";
import StateView from "../ui/StateView";
import Tabs from "../ui/Tabs";
import HadirSesi, { type HadirSesiData, type InputNilaiData } from "./HadirSesi";
import { AddIncident, IncidentList, useKejadian } from "./Incidents";
import { ekspor, jamSlot, jamWib, tanggalWib, type Format } from "./data";
import { EksporMenu } from "./home/Menu";
import { IsiUmpan } from "./home/Ringkasan";
import { fmt1, Kode, Orang, type Ctx } from "./home/umum";
import Catatan, { type CatatanSesi } from "./sesi/Catatan";
import { SS } from "./sesi/strings";
import { Paged } from "../ui/Pager";

type Skor = Partial<Record<NilaiKomponen, number>>;

interface KelompokRekap {
    nomor: number;
    nama: string | null;
    pemegang: string | null;
    akunSeelabs: string | null;
    statusSeelabs: keyof typeof TONE_SEELABS | null;
    hadir: [number, number];
    blank: [number, number];
    delay: { median: number | null; n: number };
    anggota: { nim: string; nama: string; skor: Skor }[];
}

export interface Rekap {
    sesi: {
        id: number;
        tanggal: string;
        mulai: string;
        slot: number | null;
        modul: number;
        kelas: Kelas;
        status: "berjalan" | "selesai";
        jenis: string;
        durasiDetik: number | null;
        kelompokDari: number;
    };
    hadir: [number, number];
    kelompok: KelompokRekap[];
    absen: string[];
    hadirAsisten: HadirSesiData | null;
    inputNilai: InputNilaiData[] | null;
    catatan: CatatanSesi | null;
    /** The score change log, only for the audit right. */
    nilaiLog?: { pada: string; oleh: string; nim: string | null; komponen: string | null }[];
    lab: Ringkasan;
    saya: Ringkasan | null;
}

const TABS = ["kejadian", "nilai", "asisten", "tulis", "umpan"] as const;
type TabSesi = (typeof TABS)[number];
const IKON = {
    kejadian: WarningIcon,
    nilai: CheckCircleIcon,
    asisten: UsersThreeIcon,
    tulis: PencilSimpleIcon,
    umpan: MegaphoneIcon,
};
const TONE_SEELABS = {
    terkirim: "ok",
    berubah: "warn",
    siap: "muted",
    butuh_akun: "danger",
    kosong: "muted",
} as const;
const TONE = { jalan: "ok", kurang: "warn", lengkap: "ok" } as const;

const total = (skor: Skor): number | null => {
    const v = NILAI_KOMPONEN.map((k) => skor[k]).filter((x): x is number => x != null);
    return v.length ? v.reduce((a, x) => a + x, 0) : null;
};

export default function SessionPage({
    sesiId,
    c,
    onBack,
    onBlockReport,
}: {
    sesiId: number;
    c: Ctx;
    onBack(): void;
    onBlockReport(teks: string, s: Rekap["sesi"]): void;
}) {
    const { t, l, lang, dir } = c;
    const w = SS[lang];
    const [data, setData] = useState<Rekap | null>(null);
    const [err, setErr] = useState<"gone" | "fail" | null>(null);
    const [tab, setTab] = useState<TabSesi>(() => TABS.find((v) => v === location.hash.slice(1)) ?? "kejadian");
    // The note stays mounted once opened: its text, its save and its disagreement outlive a look at another tab.
    const [tulis, setTulis] = useState(tab === "tulis");
    const load = useCallback(async () => {
        try {
            const d = await getJson<{ ok: boolean; kode?: string } & Rekap>(`/api/session/rekap?sesiId=${sesiId}`);
            if (!d.ok) return setErr(d.kode === "sesi_tidak_ada" ? "gone" : "fail");
            pakuKelompokDari(d.sesi.kelompokDari); // this session's numbers, not those of the one running now
            setData(d);
            setErr(null);
        } catch {
            setErr("fail");
        }
    }, [sesiId]);
    useEffect(() => void load(), [load]);
    useEffect(() => () => pakuKelompokDari(null), []);
    useSiaran(["sesi", "nilai", "laporan", "umpan", "hadir"], () => void load(), true, 3_000);
    const kej = useKejadian([sesiId]);

    // A link to a tab ("Isi Nilai" lands on #nilai) brings that tab into view once the page has drawn.
    const isi = useRef<HTMLDivElement>(null);
    const ada = data !== null;
    useEffect(() => {
        if (ada && location.hash) isi.current?.scrollIntoView({ block: "start" });
    }, [ada]);

    const kembali = (
        <a
            className="back10 small"
            href={href(lang, "/reports")}
            onClick={(e) => {
                if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                e.preventDefault();
                onBack();
            }}
        >
            <CaretLeftIcon aria-hidden="true" />
            {t.back}
        </a>
    );
    if (err === "gone" || !data)
        return (
            <>
                {kembali}
                {err === "gone" ? (
                    <StateView
                        kind="empty"
                        title={t.notFound}
                        body={w.gone}
                        action={
                            <button type="button" className="btn btn--primary" onClick={onBack}>
                                {t.back}
                            </button>
                        }
                    />
                ) : (
                    <StateView
                        kind={err ? "error" : "loading"}
                        title={err ? l.loadFail : l.loading}
                        body={err ? l.loadFailBody : undefined}
                        action={
                            err ? (
                                <button type="button" className="btn" onClick={() => void load()}>
                                    {t.retry}
                                </button>
                            ) : undefined
                        }
                    />
                )}
            </>
        );

    const s = data.sesi;
    const nama = (g: KelompokRekap) => kelompokLabel(g.nomor, lang, s.kelompokDari);
    const absen = new Set(data.absen);
    const anggota = data.kelompok.flatMap((g) => g.anggota);
    const kosong = anggota.map((a) =>
        partKosong(
            [a.nim],
            Object.keys(a.skor).map((komponen) => ({ nim: a.nim, komponen })),
            absen,
        ),
    );
    const st = statusLaporan({
        status: s.status,
        dinilai: [0, anggota.length],
        kosong: kosong.reduce((a, n) => a + n, 0),
    });
    const blank = data.kelompok.reduce((a, g) => [a[0]! + g.blank[0], a[1]! + g.blank[1]], [0, 0]);
    const delays = data.kelompok.flatMap((g) => g.delay.median ?? []);
    const ms = (n: number) => `${Math.round(n).toLocaleString(localeOf(lang))} ms`;
    const figs = [
        [w.fig.hadir, data.hadir[1] ? data.hadir.join("/") : null],
        [w.fig.nilai, anggota.length ? `${kosong.filter((n) => n === 0).length}/${anggota.length}` : null],
        [w.fig.blank, blank[1] ? blank.join("/") : null],
        [w.fig.delay, delays.length ? ms(delays.reduce((a, n) => a + n, 0) / delays.length) : null],
    ];
    const jam = jamSlot(s.slot, s.mulai);
    const meta = [
        modulLabel(s.modul, lang),
        kelasLabel(s.kelas, lang),
        s.slot ? `${"Slot"} ${s.slot}` : null,
        jam,
        s.jenis === "susulan" ? t.susulan : s.jenis === "tot" ? t.tot : null,
    ]
        .filter(Boolean)
        .join(" · ");

    const eksporSesi = (fmt: Format) => {
        const kepala = [t.nama, "NIM", t.kelompok, t.holder, ...NILAI_KOMPONEN, t.total];
        const baris = data.kelompok.flatMap((g) =>
            g.anggota.map((a) => [
                a.nama,
                a.nim,
                nama(g),
                g.pemegang ? dir.nama(g.pemegang) : "",
                ...NILAI_KOMPONEN.map((k) => a.skor[k] ?? null),
                total(a.skor),
            ]),
        );
        const berkas = `laporan-sesi-${s.tanggal}-${s.slot ?? s.mulai.replace(":", "")}`;
        const judul = tanggalPanjang(s.tanggal, lang);
        const kerja = async () => {
            if (fmt !== "pdf") return ekspor(fmt, berkas, judul, meta, kepala, baris);
            const bagian: BagianPdf[] = [
                { k: "judul", teks: judul },
                {
                    k: "meta",
                    teks: `${meta} · ${w.fig.hadir} ${data.hadir.join("/")} · ${t.pdfMeta(tanggalPanjang(hariIniWib(jamServer()), lang))}`,
                },
                {
                    k: "kv",
                    baris: data.kelompok.map((g) => [
                        nama(g),
                        `${g.pemegang ? dir.nama(g.pemegang) : t.noHolder} · ${w.fig.hadir} ${g.hadir.join("/")} · ${w.fig.blank} ${g.blank.join("/")}`,
                    ]),
                },
                { k: "sub", teks: w.tabs.nilai },
                { k: "tabel", kepala, baris },
            ];
            if (data.catatan?.teks.trim())
                bagian.push({ k: "sub", teks: t.writtenTitle }, { k: "p", teks: data.catatan.teks });
            await unduhPdf(berkas, bagian);
        };
        void kerja()
            .then(() => window.Toast?.show(t.exported(baris.length, fmt.toUpperCase()), "ok"))
            .catch(() => window.Toast?.show(l.failed, "danger"));
    };
    const pilih = (v: string) => {
        setTab(v as TabSesi);
        if (v === "tulis") setTulis(true);
        history.replaceState(null, "", `${location.pathname}${location.search}#${v}`);
    };

    return (
        <>
            {kembali}
            <PageHeader
                title={tanggalPanjang(s.tanggal, lang)}
                eyebrow={meta}
                context={
                    <span className="chips11 head11">
                        <Badge tone={TONE[st]}>{t.st[st]}</Badge>
                        {[...new Set(data.kelompok.flatMap((g) => g.pemegang ?? []))].map((nim) => (
                            <Kode key={nim} nim={nim} c={c} />
                        ))}
                    </span>
                }
                action={<EksporMenu label={w.export} onPick={eksporSesi} />}
            />
            {s.status === "berjalan" && (
                <p className="gbanner">
                    <ClockIcon aria-hidden="true" />
                    <span>{w.running}</span>
                </p>
            )}
            <dl className="figs figs11">
                {figs.map(([k, v]) => (
                    <div key={k}>
                        <dt>{k}</dt>
                        {v === null ? <dd className="figs__none">{l.none}</dd> : <dd>{v}</dd>}
                    </div>
                ))}
            </dl>

            <section className="card" aria-labelledby="gr11-h">
                <div className="card__head">
                    <h2 id="gr11-h">{w.byGroup}</h2>
                </div>
                <div className="tw11">
                    <table className="tbl t11">
                        <thead>
                            <tr>
                                {[t.kelompok, t.holder, w.fig.blank, w.delay, "SeeLabs"].map((k) => (
                                    <th key={k}>{k}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {data.kelompok.map((g) => (
                                <tr key={g.nomor}>
                                    <td className="who">
                                        <span className="row11">
                                            <b>{nama(g)}</b>
                                            {g.nama && !/^Kelompok \d+$/.test(g.nama) && (
                                                <span className="small">{g.nama}</span>
                                            )}
                                            <span className="small desktop:hidden">
                                                {g.pemegang ? dir.nama(g.pemegang) : t.noHolder}
                                            </span>
                                        </span>
                                    </td>
                                    <td>
                                        {g.pemegang ? (
                                            <Orang nim={g.pemegang} c={c} />
                                        ) : (
                                            <span className="muted">{t.noHolder}</span>
                                        )}
                                    </td>
                                    <td className="total">
                                        <span className="bar11 inline-grid grid-cols-[8rem_minmax(2rem,auto)] max-tablet:grid-cols-[4rem_auto]">
                                            <i aria-hidden="true">
                                                <b
                                                    style={{
                                                        width: `${g.blank[1] ? (g.blank[0] / g.blank[1]) * 100 : 0}%`,
                                                    }}
                                                />
                                            </i>
                                            <span className="mono">{g.blank.join("/")}</span>
                                        </span>
                                    </td>
                                    <td className="mono">{g.delay.median == null ? "-" : ms(g.delay.median)}</td>
                                    <td className="status">
                                        <span className="nil11">
                                            {g.statusSeelabs && (
                                                <Badge tone={TONE_SEELABS[g.statusSeelabs]}>
                                                    {t.seelabsSt[g.statusSeelabs]}
                                                </Badge>
                                            )}
                                            {g.akunSeelabs && <Kode nim={g.akunSeelabs} c={c} />}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            <div className="tabs11" ref={isi}>
                <Tabs
                    label={t.sessReport}
                    value={tab}
                    onChange={pilih}
                    panels
                    tabs={TABS.map((v) => {
                        const Ikon = IKON[v];
                        return {
                            id: v,
                            label: w.tabs[v],
                            icon: <Ikon aria-hidden="true" />,
                            n: v === "kejadian" ? kej.rows?.length : undefined,
                        };
                    })}
                />
            </div>
            {tulis && (
                <div
                    className="panel11"
                    role="tabpanel"
                    id="p-tulis"
                    aria-labelledby="t-tulis"
                    hidden={tab !== "tulis"}
                >
                    <Catatan
                        sesiId={s.id}
                        catatan={data.catatan}
                        terlihat={tab === "tulis"}
                        c={c}
                        onBlockReport={(teks) => onBlockReport(teks, s)}
                    />
                </div>
            )}
            {tab !== "tulis" && (
                <div className="panel11" role="tabpanel" id={`p-${tab}`} aria-labelledby={`t-${tab}`}>
                    {tab === "kejadian" && <Kejadian sesi={s} kej={kej} c={c} />}
                    {tab === "nilai" && <Nilai data={data} c={c} />}
                    {tab === "asisten" && (
                        <HadirSesi hadir={data.hadirAsisten} nilai={data.inputNilai} sesi={s} c={c} />
                    )}
                    {tab === "umpan" && <Umpan data={data} c={c} />}
                </div>
            )}
        </>
    );
}

function Kejadian({ sesi, kej, c }: { sesi: Rekap["sesi"]; kej: ReturnType<typeof useKejadian>; c: Ctx }) {
    const { t, l } = c;
    const [tambah, setTambah] = useState(false);
    return (
        <section className="card" aria-labelledby="kj11-h">
            <div className="card__head">
                <h2 id="kj11-h">{t.whatHappened}</h2>
                <button type="button" className="btn" onClick={() => setTambah(true)}>
                    <PlusIcon aria-hidden="true" />
                    {t.addInc}
                </button>
            </div>
            {!kej.rows ? (
                <StateView
                    kind={kej.fail ? "error" : "loading"}
                    title={kej.fail ? l.loadFail : l.loading}
                    action={
                        kej.fail ? (
                            <button type="button" className="btn" onClick={() => void kej.load()}>
                                {t.retry}
                            </button>
                        ) : undefined
                    }
                />
            ) : kej.rows.length ? (
                <IncidentList rows={kej.rows} dari={sesi.kelompokDari} c={c} onChanged={() => void kej.load()} />
            ) : (
                <p className="muted">{t.noIncidents}</p>
            )}
            {tambah && (
                <AddIncident sesi={[sesi]} c={c} onClose={() => setTambah(false)} onAdded={() => void kej.load()} />
            )}
        </section>
    );
}

/** The live score table; who changed what stands under it for the audit right. */
function Nilai({ data, c }: { data: Rekap; c: Ctx }) {
    const { t, l, lang, dir, me } = c;
    const id = data.sesi.id;
    const nilai = useNilaiLive(id, me);
    const tugas = useAssignment(id);
    const seelabs = useSeelabs(id);
    const asisten = useMemo(
        () => new Map<string, AsistenRef>((tugas.data?.asisten ?? []).map((a) => [a.nim, a])),
        [tugas.data],
    );
    // One line per writer per minute.
    const log = useMemo(() => {
        const m = new Map<string, { oleh: string; pada: string; n: number }>();
        for (const r of data.nilaiLog ?? []) {
            const k = `${r.oleh}|${r.pada.slice(0, 16)}`;
            m.set(k, { oleh: r.oleh, pada: r.pada, n: (m.get(k)?.n ?? 0) + 1 });
        }
        return [...m.values()];
    }, [data.nilaiLog]);
    return (
        <section className="card" aria-labelledby="nl11-h">
            <div className="card__head">
                <div>
                    <h2 id="nl11-h">{SS[lang].tabs.nilai}</h2>
                    <p className="small">
                        {data.kelompok.some((g) => g.pemegang === me) ? t.scoresHint : t.scoresHintRO}
                    </p>
                </div>
            </div>
            {!nilai.data && nilai.errors > 0 ? (
                <StateView
                    kind="error"
                    title={l.loadFail}
                    body={l.loadFailBody}
                    action={
                        <button type="button" className="btn" onClick={nilai.reload}>
                            {t.retry}
                        </button>
                    }
                />
            ) : (
                <ScoreTable
                    lang={lang}
                    sesiId={id}
                    modul={data.sesi.modul}
                    nilai={nilai}
                    groups={[]}
                    asisten={asisten}
                    meNim={me}
                    seelabs={seelabs.data}
                />
            )}
            {log.length > 0 && (
                <>
                    <h3 className="h3">{t.scoreLog}</h3>
                    <Paged items={log} id="laporan-log" size={5} lang={lang}>
                        {(hal) => (
                            <ul className="log11 small">
                                {hal.map((x) => (
                                    <li key={x.oleh + x.pada}>
                                        {t.scoreLogLine(
                                            dir.nama(x.oleh),
                                            x.n,
                                            `${tanggalPanjang(tanggalWib(x.pada), lang)} ${jamWib(x.pada)}`,
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Paged>
                </>
            )}
        </section>
    );
}

function Umpan({ data, c }: { data: Rekap; c: Ctx }) {
    const { t, lang } = c;
    const kartu = (judul: string, r: Ringkasan | null, pribadi: boolean) => (
        <section className="card" aria-label={judul}>
            <div className="card__head">
                <div>
                    <h2>{judul}</h2>
                    {r && r.jumlah > 0 && (
                        <p className="small">
                            {t.labOf(r.jumlah)}
                            {pribadi && ` · ${t.onlyYou}`}
                        </p>
                    )}
                </div>
                {r && r.rataRata !== null ? (
                    <b className="big11">{fmt1(r.rataRata, lang)}</b>
                ) : (
                    pribadi && (
                        <span className="badge badge--muted">
                            <LockSimpleIcon aria-hidden="true" />
                            {t.private}
                        </span>
                    )
                )}
            </div>
            {!r ? (
                <p className="muted">{t.notHeld}</p>
            ) : r.jumlah ? (
                <IsiUmpan data={r} c={c} />
            ) : (
                <p className="muted">{t.noFeedback}</p>
            )}
        </section>
    );
    return (
        <div className="ring11">
            {kartu(t.labTitle, data.lab, false)}
            {kartu(t.yourRating, data.saya, true)}
        </div>
    );
}
