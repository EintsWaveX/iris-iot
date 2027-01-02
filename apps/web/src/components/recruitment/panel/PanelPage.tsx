/**
 * /recruitment/panel: the Panitia's side. The rail names every part this person may open: a Panitia member
 * gets the overview parts, the stages and, with their rights, Kandidat, Plotting and Bank Soal; another Asisten reads the
 * Kalender and works the stages they were put on. The address holds the part and a stage's tab (lib/recruitment/panel-tab.ts).
 */
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import ErrorView from "../../ui/ErrorView";
import { useRecOrang } from "../../../lib/recruitment/practice-client";
import type { Lang } from "../../../lib/language";
import {
    useRecAttendance,
    useRecCalendar,
    useRecCandidates,
    useRecCommittee,
    useRecEdition,
    isFail,
    recPost,
    leaf,
    recGet,
} from "../../../lib/recruitment/client";
import { useAlamat, type Alamat, type PanelTab } from "../../../lib/recruitment/panel-tab";
import { LATIHAN_YEAR_GESER } from "../../../lib/recruitment/practice";
import { rel } from "../../../lib/recruitment/rel";
import { useRecRooms } from "../../../lib/recruitment/exam/room-client";
import Confirm from "../../ui/Confirm";
import PageHeader from "../../ui/PageHeader";
import LoadView from "../../ui/LoadView";
import StateView from "../../ui/StateView";
import { useHariIni } from "../waktu";
import { REC } from "../recruitmentStrings";
import Rel from "./Rel";
import TahapHal, { TAHAP_KE } from "./TahapHal";
import Ringkas from "./ringkas/Ringkas";
import { PN } from "./panelStrings";
import { CaretDownIcon } from "@phosphor-icons/react";
import Dialog from "../../ui/Dialog";
import { usePoll } from "../../../lib/hooks";

/** The browser side of Penerimaan (api/_lib/recruitment/admission.ts). */
interface PnClose {
    closed: boolean;
    closedAt: string | null;
    closedBy: string | null;
    closeAt: string | null;
    keepUntil: string | null;
    closeDays: number;
    autoClose: boolean;
}

/** Only whether the edition is closed, for the read-only banner on every tab. */
function useRecPnState(enabled = true) {
    return usePoll(
        // A sign-in that ran out keeps the banner as it stands.
        () => leaf(recGet<{ ok: true; canConfirm: boolean; close: PnClose }>("pn-state"), true),
        300_000,
        enabled,
        ["recpn", "recedition"],
        1_000,
    );
}

/** "Oprec tampil" in the panel's head: whether visitors, praktikan and candidates see recruitment at all, whatever the calendar says. Everyone of the Panitia sees the state; the Ketua and full rights change it. POST visibility. */
function TampilOprec({
    lang,
    hidden,
    canHide,
    onChanged,
}: {
    lang: Lang;
    hidden: boolean;
    canHide: boolean;
    onChanged(): void;
}) {
    const t = PN[lang].tampil;
    const [buka, setBuka] = useState(false);
    const [sibuk, setSibuk] = useState(false);
    async function ubah() {
        setSibuk(true);
        const r = await recPost<{ ok: true; hidden: boolean }>("visibility", { hidden: !hidden });
        setSibuk(false);
        if (isFail(r)) return window.Toast?.show(r.kode === "latihan_tidak_bisa" ? t.latihan : t.gagal, "danger");
        setBuka(false);
        window.Toast?.show(hidden ? t.sudahTampil : t.sudahSembunyi, "ok");
        onChanged();
    }
    return (
        <>
            <button
                type="button"
                className="pan-tampil"
                data-tampil={hidden ? "off" : "on"}
                aria-haspopup="dialog"
                onClick={() => setBuka(true)}
            >
                <i aria-hidden="true" />
                {hidden ? t.off : t.on}
                <CaretDownIcon aria-hidden="true" />
            </button>
            <Dialog
                open={buka}
                onClose={() => setBuka(false)}
                title={hidden ? t.judulOff : t.judulOn}
                lang={lang}
                actions={
                    <>
                        <button type="button" className="btn dlg__left" onClick={() => setBuka(false)}>
                            {t.tutup}
                        </button>
                        {canHide && (
                            <button
                                type="button"
                                className={`btn ${hidden ? "btn--primary" : "btn--danger"}`}
                                disabled={sibuk}
                                aria-busy={sibuk || undefined}
                                onClick={() => void ubah()}
                            >
                                {hidden ? t.tampilkan : t.sembunyikan}
                            </button>
                        )}
                    </>
                }
            >
                <p>{hidden ? t.isiOff : t.isiOn}</p>
                <p className="small">{canHide ? (hidden ? t.akibatTampil : t.akibatSembunyi) : t.siapa}</p>
            </Dialog>
        </>
    );
}

/** Each part loads when it is opened. Ringkasan stays in the main file: it is where the panel opens. */
const Kandidat = lazy(() => import("./Kandidat"));
const CuttingTab = lazy(() => import("./cutting/CuttingTab"));
const FirstMeet = lazy(() => import("./FirstMeet"));
const Plotting = lazy(() => import("./jadwal/Plotting"));
const Mengajar = lazy(() => import("./iv/mengajar/Mengajar"));
const Wawancara = lazy(() => import("./iv/wawancara/Wawancara"));
const Tubes = lazy(() => import("./tubes/Tubes"));
const Terima = lazy(() => import("./terima/Terima"));
const Bank = lazy(() => import("./bank/Bank"));
const TesHal = lazy(() => import("./tes/TesHal"));
const Nilai = lazy(() => import("./tes/nilai/Nilai"));
const KalenderTab = lazy(() => import("./KalenderTab"));
const Panitia = lazy(() => import("./panitia/Panitia"));

export default function PanelPage({ lang }: { lang: Lang }) {
    const t = PN[lang];
    const me = useRecOrang();
    const asisten = me?.role === "asisten";
    const edisi0 = useRecEdition(asisten);
    // A session that ended answers as a visitor: the open part and what is typed there stay until the person signs in again.
    const terakhir = useRef(edisi0.data);
    if (edisi0.data?.viewer !== "visitor") terakhir.current = edisi0.data;
    const edisi = { ...edisi0, data: terakhir.current ?? edisi0.data };
    const cal = useRecCalendar(asisten);
    const hariIni = useHariIni();
    const [tanya, setTanya] = useState<{ ke: () => void } | null>(null);
    const diminta = useAlamat(
        () => window.Toast?.show(t.belumPindah, "warn"),
        (ke) => setTanya({ ke }),
    );
    const rights = edisi.data?.rights ?? null;
    const panitia = edisi.data?.viewer === "panitia";
    const lihatKandidat = panitia && rights?.candidates === true;
    const cand = useRecCandidates(lihatKandidat);
    const kom = useRecCommittee(panitia);
    const ruang = useRecRooms(asisten);
    const pnState = useRecPnState(panitia);
    const adaRuang = !!ruang.data && (ruang.data.rooms.length > 0 || ruang.data.canSetup);
    const bisaCut = panitia && rights?.cuttingPropose === true;
    // The whole committee reads the scores as soon as a real evening has its room, also those who may not watch it.
    const bacaNilai = panitia && ruang.data?.adaNyata === true;

    const events = cal.data?.events;
    const temu = panitia && rights?.attendance ? events?.find((e) => e.stage === "first_meet") : undefined;
    const hadir = useRecAttendance(temu?.id ?? null, !!temu && temu.endsOn < hariIni);

    const tabs = useMemo<PanelTab[]>(() => {
        const ada: [PanelTab, unknown][] = [
            ["ringkasan", panitia],
            ["kalender", true],
            ["kandidat", lihatKandidat],
            ["berkas", bisaCut],
            ["firstmeet", temu],
            ["plotting", rights?.plotting],
            ["tes", adaRuang || bisaCut || bacaNilai],
            ["wawancara", true],
            ["tubes", true],
            ["mengajar", true],
            ["penerimaan", panitia],
            ["bank", rights?.bank],
            ["panitia", panitia],
        ];
        return ada.filter(([, boleh]) => boleh).map(([k]) => k);
    }, [panitia, lihatKandidat, bisaCut, rights?.plotting, rights?.bank, adaRuang, bacaNilai, temu]);
    const tab = diminta?.tab && tabs.includes(diminta.tab) ? diminta.tab : tabs[0];
    // Berkas is nothing but its Cutting, and Penerimaan has none.
    const duaSisi = bisaCut && !!TAHAP_KE[tab] && tab !== "berkas" && tab !== "penerimaan";
    // Without a room to watch, Tes Tulis is only its other sides.
    const kerja = tab !== "tes" || adaRuang;
    const adaNilai = tab === "tes" && bacaNilai;
    const sisi: NonNullable<Alamat["sub"]>[] = [
        ...(adaNilai ? (["nilai"] as const) : []),
        ...(duaSisi ? (["cutting"] as const) : []),
    ];
    const alamat: Alamat = {
        tab,
        sub: sisi.find((x) => x === diminta?.sub) ?? (kerja ? null : (sisi[0] ?? null)),
    };
    // Until the rooms are known, Tes Tulis cannot tell which of its sides it has.
    const menunggu = tab === "tes" && !ruang.data && ruang.updatedAt === null && ruang.errors === 0;

    // The browser tab and the history name the part that is open ("Kandidat · Panel Panitia · IRIS IoT").
    const judulDasar = useRef<string | null>(null);
    useEffect(() => {
        judulDasar.current ??= document.title;
        document.title = `${REC[lang].nav[tab]} · ${judulDasar.current}`;
    }, [tab, lang]);

    const tahap = useMemo(
        () =>
            rel({
                events: events ?? [],
                hariIni,
                rows: cand.data?.candidates ?? null,
                kunci: edisi.data?.kunci ?? null,
                minta: edisi.data?.plotRequests ?? 0,
                hadir: hadir.data?.rows.filter((r) => r.present).length ?? null,
            }),
        [events, hariIni, cand.data, edisi.data, hadir.data],
    );

    if (me !== undefined && !asisten) return <ErrorView code={me ? 403 : 401} lang={lang} role={me?.role ?? null} />;
    if (!edisi.data?.edition || !cal.data || !diminta) {
        const poll = !edisi.data && edisi.errors > 0 ? edisi : cal;
        // A refused calendar (no live edition) comes as no data, not as an error.
        const kosong = edisi.data?.edition === null;
        return (
            <div className="v2">
                <div className="wrap">
                    <PageHeader title={t.title} />
                    {kosong ? (
                        <StateView kind="empty" title={REC[lang].noEdition} />
                    ) : (
                        <LoadView
                            lang={lang}
                            poll={{
                                ...poll,
                                // An answer without data here is a page still waiting for the other one.
                                updatedAt: null,
                                refresh: () => {
                                    edisi.refresh();
                                    cal.refresh();
                                },
                            }}
                            loading={REC[lang].loading}
                            failed={t.gagal}
                        />
                    )}
                </div>
            </div>
        );
    }

    const acara = cal.data.events;
    const seat = edisi.data.seat;
    const peran = seat
        ? (seat.title ?? t.peran(t.division[seat.division], seat.isKoor))
        : panitia
          ? t.penuh
          : t.asisten;
    const { year, status } = edisi.data.edition;
    const tahun = status === "latihan" ? year - LATIHAN_YEAR_GESER : year;
    const cutStage = tab === "berkas" || alamat.sub === "cutting" ? TAHAP_KE[tab] : undefined;

    return (
        <div className="v2">
            <div className="pan-rangka">
                <div className="pan-kepala pan-rangka__kepala">
                    <PageHeader
                        title={t.title}
                        eyebrow={t.edisi(tahun, peran)}
                        action={
                            panitia && (
                                <TampilOprec
                                    lang={lang}
                                    hidden={!!edisi.data.hidden}
                                    canHide={!!edisi.data.canHide}
                                    onChanged={edisi.refresh}
                                />
                            )
                        }
                    />
                    {pnState.data?.close.closed && (
                        <div className="gbanner gbanner--warn" role="status">
                            <p>{t.ditutup}</p>
                        </div>
                    )}
                </div>
                <Rel lang={lang} tabs={tabs} tahap={tahap} tab={tab} n={cand.data?.candidates.length} />
                <div className="pan-rangka__isi">
                    {tab !== "ringkasan" && tab !== "kalender" && (
                        <TahapHal
                            lang={lang}
                            alamat={alamat}
                            events={acara}
                            baris={tahap.find((r) => r.id === tab)}
                            sisi={sisi}
                            kerja={kerja}
                        />
                    )}
                    <div key={`${tab}-${alamat.sub}`}>
                        <Suspense fallback={<StateView kind="loading" title={REC[lang].loading} />}>
                            {menunggu ? (
                                <StateView kind="loading" title={REC[lang].loading} />
                            ) : tab === "ringkasan" ? (
                                <Ringkas
                                    lang={lang}
                                    events={acara}
                                    hariIni={hariIni}
                                    edisi={edisi.data}
                                    rows={cand.data?.candidates ?? null}
                                    seats={kom.data?.seats ?? null}
                                    tabs={tabs}
                                    tutup={pnState.data?.close.closed === true}
                                    siap={[...(lihatKandidat ? [cand] : []), kom, pnState].every(
                                        (q) => q.updatedAt !== null || q.errors > 1,
                                    )}
                                />
                            ) : tab === "kalender" ? (
                                <KalenderTab
                                    lang={lang}
                                    events={acara}
                                    hariIni={hariIni}
                                    canEdit={rights?.calendar === true}
                                    refresh={cal.refresh}
                                />
                            ) : cutStage && cutStage !== "first_meet" && rights ? (
                                <CuttingTab
                                    lang={lang}
                                    events={acara}
                                    hariIni={hariIni}
                                    rights={rights}
                                    stage={cutStage}
                                />
                            ) : tab === "kandidat" && rights ? (
                                cand.data ? (
                                    <Kandidat
                                        lang={lang}
                                        rights={rights}
                                        rows={cand.data.candidates}
                                        refresh={cand.refresh}
                                    />
                                ) : (
                                    <StateView kind="loading" title={REC[lang].loading} />
                                )
                            ) : tab === "firstmeet" && temu ? (
                                <FirstMeet lang={lang} event={temu} />
                            ) : tab === "plotting" && rights ? (
                                <Plotting lang={lang} events={acara} hariIni={hariIni} />
                            ) : tab === "wawancara" ? (
                                <Wawancara
                                    lang={lang}
                                    rights={rights}
                                    panitia={panitia}
                                    hariIni={hariIni}
                                    qrShift={edisi.data.qrShift === true}
                                />
                            ) : tab === "mengajar" ? (
                                <Mengajar
                                    lang={lang}
                                    rights={rights}
                                    panitia={panitia}
                                    hariIni={hariIni}
                                    qrShift={edisi.data.qrShift === true}
                                />
                            ) : tab === "tubes" ? (
                                <Tubes lang={lang} panitia={panitia} />
                            ) : tab === "penerimaan" ? (
                                <Terima lang={lang} rights={rights} />
                            ) : alamat.sub === "nilai" ? (
                                <Nilai lang={lang} />
                            ) : tab === "tes" ? (
                                <TesHal lang={lang} events={acara} hariIni={hariIni} nilai={adaNilai} />
                            ) : tab === "bank" ? (
                                <Bank lang={lang} latihan={edisi.data.edition?.status === "latihan"} />
                            ) : (
                                <Panitia lang={lang} rights={rights} />
                            )}
                        </Suspense>
                    </div>
                </div>
            </div>
            {tanya && (
                <Confirm
                    lang={lang}
                    title={t.pergi.judul}
                    body={t.pergi.isi}
                    no={t.pergi.tetap}
                    yes={t.pergi.buang}
                    danger
                    onNo={() => setTanya(null)}
                    onYes={() => {
                        setTanya(null);
                        tanya.ke();
                    }}
                />
            )}
        </div>
    );
}
