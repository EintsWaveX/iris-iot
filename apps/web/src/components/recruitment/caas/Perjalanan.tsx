/** A CaAs's own page: Ringkasan with the one thing to do now, Jadwalku, Amplop, Berkasku. The open tab is in the address. */
import { useEffect, useState, type ReactNode } from "react";
import {
    CalendarBlankIcon,
    CheckCircleIcon,
    ClockIcon,
    EnvelopeSimpleIcon,
    ExamIcon,
    FolderIcon,
    SignOutIcon,
    StarIcon,
    UsersThreeIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import { href } from "../../../lib/app";
import { usePollBersama } from "../../../lib/hooks";
import { jamServer } from "../../../lib/clock";
import type { Lang } from "../../../lib/language";
import { isFail, recGet, recPost, TAB_GANTI, useRecSlots, type useRecMe } from "../../../lib/recruitment/client";
import type { DocRules } from "../../../lib/recruitment/doc-rules";
import { gateClosesAt, nextPublicEvent, ownNextSlot, pickedStages, tanggalWib } from "../../../lib/recruitment/gates";
import type { MakeupStage } from "../../../lib/recruitment/interview/makeup";
import { useMakeupMine } from "../../../lib/recruitment/interview/makeup-client";
import { useRevealClock } from "../../../lib/recruitment/admission/reveal-clock";
import { sekarang, type Sekarang } from "../../../lib/recruitment/now-card";
import type { TestView } from "../../../lib/recruitment/exam/seat-types";
import { tutupTampil } from "../../../lib/recruitment/slots";
import { tubesDibuka } from "../../../lib/recruitment/tubes/tubes";
import { useTubes } from "../../../lib/recruitment/tubes/client";
import type {
    CandidateSelf,
    CandidateSlotsStage,
    CandidateStatus,
    EnvelopeView,
    MeResponse,
    OprecAccount,
    RecEvent,
    StageKey,
    WithdrawResponse,
} from "../../../lib/recruitment/types";
import Badge from "../../ui/Badge";
import Dialog from "../../ui/Dialog";
import HoldButton from "../../ui/HoldButton";
import PageHeader from "../../ui/PageHeader";
import LoadView from "../../ui/LoadView";
import Tabs from "../../ui/Tabs";
import { judulAcara, tempatAcara } from "../judul";
import { MK } from "../makeupStrings";
import { REC } from "../recruitmentStrings";
import { S2 } from "../s2Strings";
import { kapanAcara, tgl, useHariIni, wibMs } from "../waktu";
import { DaftarAmplop, DialogAmplop } from "./Amplop";
import Berkasku from "./Berkasku";
import { CAAS } from "./caasStrings";
import { hariSlot, jamSlot } from "./DialogJadwal";
import Diterima from "./Diterima";
import Jadwalku from "./Jadwalku";
import KalenderOprec from "./KalenderOprec";
import Tahapan from "./Tahapan";
import TubesCaas, { bisaKirim, kurangTubes } from "./TubesCaas";

const TAB = ["ringkasan", "tubes", "jadwal", "amplop", "berkas"] as const;
type Tab = (typeof TAB)[number];
const NADA: Record<CandidateStatus, "ok" | "warn" | "muted"> = {
    applied: "muted",
    revision: "warn",
    approved: "ok",
    withdrawn: "muted",
    out: "muted",
    accepted: "ok",
};

function bacaTab(): Tab {
    const t = new URLSearchParams(location.search).get("tab") as Tab;
    return TAB.includes(t) ? t : "ringkasan";
}
/** Back and the menu's Jadwalku change the tab too; the header hears of every change. */
function useTab(): [Tab, (t: Tab) => void] {
    const [tab, setTab] = useState<Tab>("ringkasan");
    useEffect(() => {
        const baca = () => {
            setTab(bacaTab());
            window.dispatchEvent(new Event(TAB_GANTI));
        };
        baca();
        window.addEventListener("popstate", baca);
        return () => window.removeEventListener("popstate", baca);
    }, []);
    function buka(t: Tab) {
        if (t !== bacaTab()) history.pushState(null, "", location.pathname + (t === "ringkasan" ? "" : `?tab=${t}`));
        setTab(t);
        window.dispatchEvent(new Event(TAB_GANTI));
    }
    return [tab, buka];
}

/** Whether the pengawas has opened this CaAs's test room; it shows the moment that happens. */
function useRuangTes(enabled: boolean): boolean {
    const { data } = usePollBersama(
        "rec-test-door",
        async () => {
            const r = await recGet<TestView>("test");
            if (!isFail(r)) return r;
            if (r.kode === "offline" || r.status >= 500) throw new Error(String(r.status || 408));
            return null;
        },
        300_000,
        enabled,
        ["recroom"],
    );
    const s = data?.room?.stage;
    return enabled && !!s && s !== "setup" && s !== "finished";
}

const IKON = {
    ruang: ExamIcon,
    revisi: WarningIcon,
    amplop: EnvelopeSimpleIcon,
    susulan: CalendarBlankIcon,
    pilih: CalendarBlankIcon,
    tubes: UsersThreeIcon,
    berhenti: StarIcon,
    mundur: SignOutIcon,
    diterima: CheckCircleIcon,
    tunggu: ClockIcon,
};

function KartuKini({
    lang,
    k,
    cand,
    tahap,
    onAmplop,
    onTab,
    onPilih,
}: {
    lang: Lang;
    k: Sekarang;
    cand: CandidateSelf;
    tahap: CandidateSlotsStage[];
    onAmplop(): void;
    onTab(t: Tab): void;
    onPilih(s: StageKey): void;
}) {
    const t = CAAS[lang].kini;
    const nama = k.stage ? REC[lang].stage[k.stage] : "";
    const w = tahap.find((x) => x.stage === k.stage)?.window;
    const tutup = w && tanggalWib(tutupTampil(w.closesAt));
    const tombol = (label: string, onClick: () => void, utama = true) => (
        <button type="button" className={`btn btn--lg${utama ? " btn--primary" : ""}`} onClick={onClick}>
            {label}
        </button>
    );
    const isi: Record<Sekarang["jenis"], { judul: string; isi: string; alis?: string; aksi?: ReactNode }> = {
        ruang: {
            judul: t.ruang,
            isi: t.ruangIsi,
            aksi: (
                <a className="btn btn--primary btn--lg" href={href(lang, "/recruitment/test")}>
                    {t.ruangGo}
                </a>
            ),
        },
        revisi: {
            judul: t.revisi,
            isi: cand.reviewNote ?? t.revisiIsi,
            aksi: tombol(t.revisiGo, () => onTab("berkas")),
        },
        amplop: { judul: t.amplop(nama), isi: t.amplopIsi, aksi: tombol(t.buka, onAmplop) },
        susulan: {
            judul: t.susulan(MK(lang).stage[k.stage as MakeupStage]),
            isi: t.susulanIsi,
            aksi: tombol(t.susulanGo, () => onTab("jadwal")),
        },
        pilih: {
            judul: t.pilih(nama),
            isi: t.pilihIsi,
            alis: tutup ? t.sampai(`${tgl(tutup.tanggal, lang)}, ${tutup.jam}`) : undefined,
            aksi: tombol(t.pilihGo, () => onPilih(k.stage!)),
        },
        tubes: { judul: t.tubes, isi: t.tubesIsi, aksi: tombol(t.tubesGo, () => onTab("tubes")) },
        berhenti: {
            judul: t.berhenti,
            isi: t.berhentiIsi,
            alis: t.berhentiAlis(nama),
            aksi: tombol(t.berhentiGo, () => onTab("amplop"), false),
        },
        mundur: { judul: t.mundur, isi: t.mundurIsi },
        diterima: {
            judul: t.diterima,
            isi: t.diterimaIsi,
            aksi: tombol(t.berhentiGo, () => onTab("amplop"), false),
        },
        tunggu: { judul: t.tunggu, isi: t.tungguIsi },
    };
    const x = isi[k.jenis];
    const Ikon = IKON[k.jenis];
    return (
        <section
            className="card rk-kini"
            data-nada={
                k.jenis === "revisi"
                    ? "warn"
                    : ["berhenti", "mundur", "tunggu"].includes(k.jenis)
                      ? "tenang"
                      : undefined
            }
            aria-labelledby="kini-h"
            aria-live="polite"
        >
            <span className="rk-kini__ik" aria-hidden="true">
                <Ikon />
            </span>
            <div>
                {x.alis && <p className="eyebrow">{x.alis}</p>}
                <h2 id="kini-h">{x.judul}</h2>
                <p>{x.isi}</p>
            </div>
            {x.aksi}
        </section>
    );
}

/** What comes next and how long that is: their own session, the end of registration, or the next event they may know of. */
function berikutnya(
    lang: Lang,
    events: RecEvent[],
    tahap: CandidateSlotsStage[],
    tutup: string | null,
    now: Date,
    /** The announcements that have nothing left to say: those of the opened envelopes, or all of them once accepted */
    dibaca: (stage: RecEvent["stage"]) => boolean,
): { judul: string; rinci: string; ke: number } | null {
    const t = CAAS[lang].lanjut;
    if (tutup)
        return {
            judul: t.tutup,
            rinci: `${tgl(tanggalWib(new Date(Date.parse(tutup) - 1)).tanggal, lang)} · 23:59 WIB`,
            ke: Date.parse(tutup),
        };
    // A Pilih Jadwal they have used has nothing left to say.
    const dipilih = pickedStages(tahap);
    const umum = nextPublicEvent(
        events.filter(
            (e) =>
                !e.gates.includes("daftar") &&
                !(e.kind === "pick" && e.stage && dipilih.has(e.stage)) &&
                !(e.kind === "announcement" && dibaca(e.stage)),
        ),
        now,
    );
    const milik = ownNextSlot(tahap, now);
    const keUmum = umum ? wibMs(umum.startsOn, umum.dayStart ?? "00:00") : Infinity;
    if (milik && Date.parse(milik.slot.startsAt) <= keUmum)
        return {
            judul: t.jadwalmu(REC[lang].stage[milik.stage]),
            rinci: `${hariSlot(milik.slot, lang)} · ${jamSlot(milik.slot, lang)} · ${milik.slot.room}`,
            ke: Date.parse(milik.slot.startsAt),
        };
    return (
        umum && {
            judul: judulAcara(umum, lang),
            rinci: [kapanAcara(umum, lang), tempatAcara(umum.place, lang)].filter(Boolean).join(" · "),
            ke: keUmum,
        }
    );
}

export default function Perjalanan({
    lang,
    akun,
    rec,
    events,
    rules,
    onBerubah,
}: {
    lang: Lang;
    akun: OprecAccount;
    rec: ReturnType<typeof useRecMe> & { data: MeResponse };
    events: RecEvent[];
    rules: DocRules;
    onBerubah(): void;
}) {
    const t = CAAS[lang];
    const me = rec.data;
    const cand = me.candidate!;
    const jalan = cand.status !== "withdrawn" && cand.status !== "out" && cand.status !== "accepted";
    const [dipilih, bukaTab] = useTab();
    const slots = useRecSlots(cand.status !== "withdrawn");
    const susulan = useMakeupMine(cand.status !== "withdrawn");
    const ruang = useRuangTes(jalan);
    const hariIni = useHariIni();
    // The Tubes tab opens on the first day of its window (5 Nov 2026); the server then says whether they are in it.
    const awalTubes =
        events
            .filter((e) => e.stage === "tubes" && !e.internal)
            .map((e) => e.startsOn)
            .sort()[0] ?? null;
    const ikutTubes = jalan && tubesDibuka(cand.stage, awalTubes, hariIni);
    const tubes = useTubes(ikutTubes);
    const dataTubes = ikutTubes && tubes.data?.eligible ? tubes.data : null;
    const nTubes = dataTubes && bisaKirim(dataTubes) ? kurangTubes(dataTubes) : 0;
    const now = new Date(jamServer());
    const [amplop, setAmplop] = useState<EnvelopeView | null>(null);
    const [pilih, setPilih] = useState<StageKey | null>(null);
    const [mundur, setMundur] = useState(false);
    // The envelope arrives on time without a refresh, counting from the server's clock.
    useRevealClock(
        me.now,
        me.pending.map((p) => p.revealAt),
        rec.refresh,
    );

    // Without the schedule or the offers, "nothing to do" would be a guess.
    const kurang = [...(cand.status === "withdrawn" ? [] : [slots, susulan]), ...(ikutTubes ? [tubes] : [])].filter(
        (x) => x.updatedAt === null,
    );
    const tab = dipilih === "tubes" && !dataTubes && !(ikutTubes && kurang.length) ? "ringkasan" : dipilih;
    const belum =
        kurang.length === 0 ? null : (
            <LoadView
                lang={lang}
                poll={{
                    ...(kurang.find((x) => x.errors > 0) ?? kurang[0]!),
                    refresh: () => kurang.forEach((x) => x.refresh()),
                }}
                loading={t.memuat}
                failed={t.gagal}
                body={t.gagalIsi}
            />
        );
    const basi = [rec, slots, susulan, tubes].some((x) => x.updatedAt !== null && x.errors > 1);
    const segar = () => [onBerubah, slots.refresh, susulan.refresh, tubes.refresh].forEach((f) => f());
    const tahap = slots.data?.stages ?? [];
    const tawaran = susulan.data?.offers ?? [];
    const tawar = tawaran.filter((o) => o.state === "tawar").map((o) => o.stage);
    const perluPilih = jalan ? tahap.filter((s) => s.window?.open && !s.mine).map((s) => s.stage) : [];
    const tersegel = me.envelopes.filter((e) => !e.opened);
    const kini = sekarang({
        status: cand.status,
        stage: cand.stage,
        ruang,
        amplop: me.envelopes,
        tawar,
        pilih: perluPilih,
        tubes: nTubes > 0,
    });
    const tutup = me.daftarOpen ? gateClosesAt(events, "daftar", now) : null;
    const diterima = cand.status === "accepted";
    const dibaca = (stage: RecEvent["stage"]) => diterima || me.envelopes.some((e) => e.opened && e.stage === stage);
    const lanjut = jalan || diterima ? berikutnya(lang, events, tahap, tutup, now, dibaca) : null;
    const menit = lanjut ? Math.floor((lanjut.ke - now.getTime()) / 60_000) : 0;
    const nBerkas = cand.status === "revision" ? me.documents.filter((d) => d.verdict === "fix").length || 1 : 0;
    const nJadwal = perluPilih.length + tawar.length;
    const n = (x: number) => (x ? { n: x, tone: "warn" as const } : {});

    async function keluar() {
        const r = await recPost<WithdrawResponse>("withdraw");
        if (isFail(r)) return window.Toast?.show(t.mundur.gagal, "danger");
        setMundur(false);
        window.Toast?.show(t.mundur.sudah, "warn");
        segar();
    }
    const isi: Record<Tab, ReactNode> = {
        ringkasan: belum ?? (
            <>
                <div className="rk-atas">
                    {kini.jenis === "diterima" && me.akhir ? (
                        <Diterima lang={lang} nama={akun.nama} akhir={me.akhir} onBerubah={segar} />
                    ) : (
                        <KartuKini
                            lang={lang}
                            k={kini}
                            cand={cand}
                            tahap={tahap}
                            onAmplop={() => setAmplop(tersegel[0] ?? null)}
                            onTab={bukaTab}
                            onPilih={(s) => {
                                bukaTab("jadwal");
                                setPilih(s);
                            }}
                        />
                    )}
                    {lanjut && (
                        <section className="card rk-lanjut" aria-labelledby="lj-h">
                            <p className="eyebrow">{S2[lang].reveal.next}</p>
                            <h2 id="lj-h">{lanjut.judul}</h2>
                            <p className="small">{lanjut.rinci}</p>
                            <p className="rk-lanjut__t">
                                {menit < 0
                                    ? t.lanjut.jalan
                                    : t.lanjut.lagi(
                                          Math.floor(menit / 1440),
                                          Math.floor((menit % 1440) / 60),
                                          menit % 60,
                                      )}
                            </p>
                            <a className="linkbtn" href="#kalender">
                                {t.lanjut.kalender}
                            </a>
                        </section>
                    )}
                </div>
                <Tahapan lang={lang} events={events} cand={cand} />
                <KalenderOprec lang={lang} events={events} />
                {jalan && (
                    <p className="rk-mundur">
                        <button
                            type="button"
                            className="btn btn--text-danger btn--small"
                            onClick={() => setMundur(true)}
                        >
                            {t.mundur.link}
                        </button>
                    </p>
                )}
            </>
        ),
        tubes: belum ?? (dataTubes && <TubesCaas lang={lang} d={dataTubes} onBerubah={tubes.refresh} />),
        jadwal: belum ?? (
            <Jadwalku
                lang={lang}
                tahap={tahap}
                susulan={tawaran}
                hariIni={hariIni}
                pilih={pilih}
                onPilih={setPilih}
                onBerubah={segar}
            />
        ),
        amplop: <DaftarAmplop lang={lang} rec={me} events={events} hariIni={hariIni} onBuka={setAmplop} />,
        berkas: (
            <Berkasku
                lang={lang}
                rec={me}
                rules={rules}
                tutup={tutup && tanggalWib(new Date(Date.parse(tutup) - 1)).tanggal}
                onBerubah={segar}
            />
        ),
    };
    return (
        <>
            <PageHeader
                title={t.judul}
                context={
                    <>
                        <Badge tone={NADA[cand.status]}>{REC[lang].status[cand.status]}</Badge>{" "}
                        {`${akun.nama} · ${akun.nim} · ${cand.biodata.kelas}`}
                    </>
                }
            />
            <Tabs
                label={t.tabs}
                panels
                value={tab}
                onChange={(x) => bukaTab(x as Tab)}
                tabs={[
                    { id: "ringkasan", label: t.tab.ringkasan, icon: <StarIcon aria-hidden="true" /> },
                    ...(ikutTubes && (dataTubes || kurang.length)
                        ? [
                              {
                                  id: "tubes",
                                  label: t.tab.tubes,
                                  icon: <UsersThreeIcon aria-hidden="true" />,
                                  ...n(nTubes),
                              },
                          ]
                        : []),
                    {
                        id: "jadwal",
                        label: t.tab.jadwal,
                        icon: <CalendarBlankIcon aria-hidden="true" />,
                        ...n(nJadwal),
                    },
                    {
                        id: "amplop",
                        label: t.tab.amplop,
                        icon: <EnvelopeSimpleIcon aria-hidden="true" />,
                        ...n(tersegel.length),
                    },
                    {
                        id: "berkas",
                        label: t.tab.berkas,
                        icon: <FolderIcon aria-hidden="true" />,
                        ...n(nBerkas),
                    },
                ]}
            />
            {basi && (
                <p className="gbanner gbanner--warn" role="status">
                    {t.basi}
                </p>
            )}
            {/* Berkasku stays on the page behind the other tabs: an upload there goes on, and what became of it is told. */}
            {TAB.map((x) => (
                <div
                    key={x}
                    className="rk-isi"
                    role="tabpanel"
                    id={`p-${x}`}
                    aria-labelledby={`t-${x}`}
                    hidden={x !== tab}
                >
                    {(x === tab || x === "berkas") && isi[x]}
                </div>
            ))}
            {amplop && (
                <DialogAmplop
                    lang={lang}
                    env={amplop}
                    nama={akun.nama.split(" ")[0]}
                    words={me.words}
                    tahap={tahap}
                    events={events}
                    onDibuka={segar}
                    onClose={() => setAmplop(null)}
                    onPerjalanan={() => {
                        setAmplop(null);
                        bukaTab("ringkasan");
                    }}
                />
            )}
            <Dialog
                open={mundur}
                onClose={() => setMundur(false)}
                title={t.mundur.judul}
                lang={lang}
                actions={
                    <>
                        <button type="button" className="btn dlg__left" onClick={() => setMundur(false)}>
                            {t.mundur.batal}
                        </button>
                        <HoldButton label={t.mundur.tahan} onHeld={keluar} />
                    </>
                }
            >
                <p>{t.mundur.isi}</p>
            </Dialog>
        </>
    );
}
