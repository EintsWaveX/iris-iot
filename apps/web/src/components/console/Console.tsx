/**
 * The assistant console, /session and /en/session. Replaces the
 * nine-tab SessionConsole with two modes:
 *
 * - no session: Asisten home (schedule, start form, my feedback), with
 *   Persiapan reachable before anything starts
 * - a running session: the band, then the floor. On the left
 *   the room, a desk per group; on the right the open group, one blank
 *   across every group, or what the room is doing. Under 1100 px the right
 *   side is a sheet. No group is open until one is picked.
 * - just ended: "Sesi selesai" with the feedback QR
 *
 * Keys: 1 to 9 and 0 (Group 10) open a group, Esc closes it; the URL hash
 * (#k3, #matrix, #table) opens a group or a view, by the number people read.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowLeftIcon, ClipboardTextIcon, PlusIcon, UsersIcon, WarningIcon } from "@phosphor-icons/react";
import ErrorView from "../ui/ErrorView";
import { aturSesiPilihan, href, jamMenit, menitBerjalan, sesiPilihanSekarang, useMe, useTick } from "../../lib/app";
import { durasiSesi } from "../../lib/schedule/timetable";
import { kolomDari, SessionTrack, useMatriks } from "./RunBoard";
import HelpDrawer, { jumlahMasalah } from "./HelpDrawer";
import type { Lang } from "../../lib/language";
import { S } from "./strings";
import { useAssignment, useCurrent, useLaporan, useNilaiLive, useServers } from "./data";
import SessionBar, { OfflineBand } from "./SessionBar";
import ViewAsDialog from "./ViewAsDialog";
import Room, { BlankHeads } from "./Room";
import BlankCompare from "./BlankCompare";
import TambahPraktikan from "./TambahPraktikan";
import { ROOM } from "./roomStrings";
import Dialog from "../ui/Dialog";
import { jamServer, selisihJam } from "../../lib/clock";
import { deskSays, roomOf } from "../../lib/console/room";
import { type Aksi } from "../../lib/console/tasks";
import GroupPage from "./group/GroupPage";
import Riwayat from "./Riwayat";
import SeelabsSheet from "./SeelabsSheet";
import { SIDE } from "./sideStrings";
import Todo from "./Todo";
import ScoreTable, { downloadScores } from "../grading/nilai/ScoreTable";
import { SC } from "../grading/nilai/scoreStrings";
import { prepHref } from "../../lib/session/preparation";
import { useHadirSlot } from "./useHadirSlot";
import { useRoomView } from "./useRoomView";
import { desksOf, endedFacts, historyOf, todosOf, unfinishedOf, type SessionData } from "./sessionFacts";
import ServerDrawer from "./ServerDrawer";
import EndFlow from "./EndFlow";
import SelesaiBar from "./SelesaiBar";
import BerikutnyaDialog from "./BerikutnyaDialog";
import { AFTER } from "./afterStrings";
import KonsolHome from "./home/KonsolHome";
import { useSeelabs } from "./seelabs/data";
import { SL } from "./seelabs/strings";
import type { AsistenRef, Laporan, SesiRunning } from "./types";
import { aturKelompokDari } from "../../lib/session/group-number";
import PilihSesi, { PS } from "./PilihSesi";

/** The Beranda, with the page's air above it */
const BERANDA = "flex flex-col gap-5 pt-9 max-[1279px]:pt-7.5 max-[639px]:pt-4.5";

export default function Console({ lang }: { lang: Lang }) {
    const t = S[lang];
    const me = useMe();
    const isAsisten = me?.role === "asisten";
    const current = useCurrent(isAsisten);
    const jalan = isAsisten ? (current.data?.sesi ?? null) : null;
    const berjalan = current.data?.berjalan ?? [];
    // Beranda while sessions run, to start another (parallel sessions, src/lib/session/parallel.ts).
    const [sesiLain, setSesiLain] = useState(false);
    // An ended session in view (?sesi=ID; Penilaian's ?tabel=ID and ?seelabs=ID open its table or SeeLabs over it): it stays,
    // also while the next class runs, until its reader leaves it.
    const [lama, setLama] = useState<number | null>(() => {
        const q = new URLSearchParams(typeof location === "undefined" ? "" : location.search);
        const id = Number(q.get("sesi") ?? q.get("tabel") ?? q.get("seelabs"));
        return Number.isInteger(id) && id > 0 ? id : null;
    });
    const idSesi = lama ?? jalan?.id ?? null;
    const poll = useLaporan(isAsisten && idSesi !== null, idSesi, lama !== null);
    // Until an ended session's own report is here, the last one read while it ran stands in for it (offline too).
    const tadi = useRef<{ L: Laporan; pada: number | null } | null>(null);
    const L = useMemo((): Laporan | null => {
        if (lama === null || poll.data) return poll.data;
        const x = tadi.current?.L;
        return x?.sesi?.id === lama
            ? {
                  ...x,
                  sesi: { ...x.sesi, status: "selesai", selesaiPada: new Date(jamServer()).toISOString() },
              }
            : null;
    }, [lama, poll.data]);
    const lap = {
        ...poll,
        data: L,
        updatedAt: poll.data ? poll.updatedAt : (tadi.current?.pada ?? null),
    };
    useEffect(() => {
        if (lama === null && poll.data?.sesi) tadi.current = { L: poll.data, pada: poll.updatedAt };
    }, [lama, poll.data, poll.updatedAt]);
    const akhir = lama !== null && L?.sesi?.status === "selesai" ? L.sesi : null;
    const ended = lama !== null;
    const sesi: SesiRunning | null = ended ? akhir : jalan;
    // The session in view sets the group numbers people see (src/lib/session/group-number.ts); Beranda shows none.
    aturKelompokDari(sesi && !sesiLain ? sesi.kelompokDari : 0);
    const [adding, setAdding] = useState(false);
    // The hint Umumkan opens with, from a blank's comparison.
    const [draft, setDraft] = useState<string>();
    const [drawer, setDrawer] = useState(false);
    const [endOpen, setEndOpen] = useState(false);
    const [announce, setAnnounce] = useState(false);
    const [asP, setAsP] = useState<number | null>(null);
    // Kirim ke SeeLabs, over whatever view is open.
    const [berikut, setBerikut] = useState(false);
    const [see, setSee] = useState(
        () => typeof location !== "undefined" && new URLSearchParams(location.search).has("seelabs"),
    );
    // The answer keys shown or hidden, in the room, a group and Ada Masalah? alike
    const [kunci, setKunci] = useState(false);
    const [help, setHelp] = useState(false);
    const [riwayat, setRiwayat] = useState(false);
    const [absen, setAbsen] = useState(false);
    const rt = ROOM[lang];
    const now = useTick(15_000);

    const assign = useAssignment(idSesi);
    const seelabs = useSeelabs(idSesi);
    const servers = useServers(!!sesi, drawer || help);
    const mtx = useMatriks(!!sesi, lang, idSesi, ended);
    const kolom = useMemo(() => kolomDari(mtx.data ?? null), [mtx.data]);
    const asisten = useMemo(
        () => new Map<string, AsistenRef>((assign.data?.asisten ?? []).map((a) => [a.nim, a])),
        [assign.data],
    );

    const nilai = useNilaiLive(idSesi, me?.nim);
    const view = useRoomView({
        lang,
        ended,
        running: !!sesi,
        groups: L?.kelompok ?? null,
        kolom,
        onCommand: (cmd) => {
            if (cmd === "announce") setAnnounce(true);
            if (cmd === "drawer") setDrawer(true);
            if (cmd === "end") setEndOpen(true);
            if (cmd === "seelabs") setSee(true);
        },
    });
    const { lens, pickLens, blank, setBlank, kolomBlank, table, setTable, sel, selGroup, pick, goTo, tab } = view;
    const { wide, sideOpen, closeSide } = view;

    /** Shows an ended session (it ended here, or Rekap, Tabel Nilai and SeeLabs on the home): its room, on Nilai. */
    const bukaSesi = useCallback((id: number, di?: "table" | "seelabs") => {
        setLama(id);
        setSesiLain(false);
        view.showEnded(di === "table");
        setSee(di === "seelabs");
        window.scrollTo({ top: 0 });
    }, []);
    // The address follows, so a reload and a shared link open the same.
    useEffect(() => {
        const q = new URLSearchParams(location.search);
        for (const k of ["sesi", "tabel", "seelabs"]) q.delete(k);
        if (lama !== null) q.set("sesi", String(lama));
        history.replaceState(null, "", location.pathname + (q.size ? `?${q}` : "") + location.hash);
    }, [lama]);

    // The running session in view stopped: another tab, device or Asisten ended it, or its time ran out. Its room stays, ended, not a
    // jump to the home mid-scoring. `pindah`: this Asisten left it themselves (another session, Batalkan Sesi).
    const terakhir = useRef<number | null>(null);
    const pindah = useRef(false);
    useEffect(() => {
        const id = terakhir.current;
        if (!isAsisten || id === jalan?.id) return;
        terakhir.current = jalan?.id ?? null;
        const sendiri = pindah.current;
        pindah.current = false;
        if (id === null || lama !== null || sendiri || berjalan.some((x) => x.id === id)) return;
        bukaSesi(id);
    }, [isAsisten, jalan?.id, berjalan]);
    // What the address or that change named may not be an ended session.
    useEffect(() => {
        if (lama === null || !poll.data) return;
        const st = poll.data.ok ? poll.data.sesi?.status : undefined;
        if (st === "selesai") return;
        setLama(null);
        if (st === "berjalan") return gantiSesi(lama);
        setTable(false);
        setSee(false);
        window.Toast?.show(st === "batal" ? t.cancelledElsewhere : t.fail, st === "batal" ? "warn" : "danger");
    }, [lama, poll.data]);

    // Tell the whole page when this island's view of the session changes.
    const refreshAll = useCallback(() => {
        current.refresh();
        lap.refresh();
        assign.refresh();
        seelabs.refresh();
    }, [current, lap, assign, seelabs]);
    const hadirSlot = useHadirSlot(t, ended ? null : (sesi?.id ?? null), refreshAll);

    // Parallel sessions: show another running session; a pick that stopped running is dropped.
    const gantiSesi = useCallback(
        (id: number | null) => {
            aturSesiPilihan(id);
            pindah.current = id !== jalan?.id; // the one already behind an ended session: nothing changes, so nothing would clear it
            setLama(null);
            setSesiLain(false);
            pick(null);
            refreshAll();
        },
        [pick, refreshAll, jalan?.id],
    );
    useEffect(() => {
        const p = sesiPilihanSekarang();
        const ada = current.data?.berjalan?.some((x) => x.id === p);
        if (p && current.data && !ada) aturSesiPilihan(null);
    }, [current.data]);

    const openSeelabs = useCallback(() => {
        setSee(true);
        history.replaceState(null, "", "#seelabs");
    }, []);
    const closeSeelabs = useCallback(() => {
        setSee(false);
        seelabs.refresh();
        history.replaceState(null, "", location.pathname + location.search);
    }, [seelabs]);

    /* ------------------------------------------------------------ render */

    if (
        me === undefined ||
        (isAsisten && (ended ? !akhir && lap.errors < 2 : current.data === null && current.errors < 2))
    ) {
        return (
            <div className="v2">
                <div className="wrap grid gap-4 w-full pt-5" aria-busy="true">
                    <span className="skeleton h-24" />
                    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4">
                        <span className="skeleton h-105" />
                        <span className="skeleton h-105" />
                    </div>
                    <span className="sr">{t.loading}</span>
                </div>
            </div>
        );
    }

    if (!isAsisten) return <ErrorView code={me ? 403 : 401} lang={lang} role={me?.role ?? null} />;

    const gagal = current.ditolak || lap.ditolak ? 0 : Math.max(current.errors, lap.errors);
    // One missed poll is nothing yet; two in a row are a lost connection.
    const offline = gagal >= 2 && (
        <div
            className="flex items-center gap-3 py-2 px-4 border-b border-hairline bg-warn-soft text-warn"
            role="status"
        >
            {t.offline}
            <button type="button" className="btn btn--ghost ml-auto" onClick={refreshAll}>
                {t.retry}
            </button>
        </div>
    );

    // The score table (page 03), the same one Penilaian's sheet shows: SeeLabs and XLSX beside its title.
    const aksiNilai = (sesiId: number, rows: Parameters<typeof downloadScores>[2], onSeelabs: () => void) => (
        <>
            <button type="button" className="btn btn--small" onClick={onSeelabs}>
                {SL[lang].howItWorks}
            </button>
            <button
                type="button"
                className="btn btn--small"
                disabled={!nilai.data}
                onClick={() => nilai.data && downloadScores(sesiId, nilai.data, rows)}
            >
                {SC[lang].xlsx}
            </button>
        </>
    );
    const home = (
        <KonsolHome
            t={t}
            lang={lang}
            me={me!}
            berjalan={berjalan}
            onStarted={(id) => gantiSesi(id ?? null)}
            onPrep={(pilih, tab) => location.assign(prepHref(lang, pilih, tab))}
            onTable={(id) => bukaSesi(id, "table")}
            onSeelabsSesi={(id) => bukaSesi(id, "seelabs")}
            onRekap={(id) => bukaSesi(id)}
        />
    );
    const groups = L?.kelompok ?? [];
    // Also without a session: the Account page's "Cara Pakai" leads here.
    const seeSheet = see && (
        <SeelabsSheet
            lang={lang}
            seelabs={seelabs.data}
            menunggu={idSesi !== null && !seelabs.data && !seelabs.kode}
            meNim={me!.nim}
            asisten={asisten}
            onOpen={(nomor) => {
                closeSeelabs();
                goTo({ g: groups.find((g) => g.nomor === nomor)!.id, tab: "nilai" });
            }}
            onChanged={seelabs.refresh}
            onClose={closeSeelabs}
        />
    );
    if (!sesi)
        return (
            <div className="v2">
                <div className={BERANDA}>
                    {offline}
                    {ended ? (
                        <div className="wrap w-full">
                            <button type="button" className="btn" onClick={() => setLama(null)}>
                                {AFTER[lang].home}
                            </button>
                        </div>
                    ) : (
                        home
                    )}
                    {seeSheet}
                </div>
            </div>
        );

    // Beranda while sessions run: start another next to them (parallel sessions).
    if (sesiLain) {
        return (
            <div className="v2">
                <div className={BERANDA}>
                    {offline}
                    <div className="wrap sesis">
                        <button type="button" className="btn btn--small" onClick={() => setSesiLain(false)}>
                            <ArrowLeftIcon aria-hidden="true" />
                            {PS[lang].kembali}
                        </button>
                    </div>
                    {home}
                </div>
            </div>
        );
    }

    const stuck = L?.stuck ?? [];
    const pemilik = L?.pemilik ?? {};
    // Projector mode shows the first group I hold.
    const milikku = groups.find((g) => pemilik[g.id] === me?.nim) ?? null;
    const durasi = durasiSesi(sesi);
    const sisa = Math.max(0, durasi - menitBerjalan(sesi.mulaiPada, now));
    const kode = [
        ...new Set(
            Object.values(pemilik)
                .map((nim) => asisten.get(nim)?.kode?.toUpperCase())
                .filter((x): x is string => !!x),
        ),
    ];
    const meKode = (me?.kode ?? "").toUpperCase();
    const announceOk = sesi.kendali !== false;
    const umumkan = (text?: string) => {
        setDraft(text);
        setAnnounce(true);
    };
    const data: SessionData = {
        groups,
        pemilik,
        asisten,
        nilai: nilai.data,
        mtx: mtx.data,
        kolom,
        seelabs: seelabs.data,
        hadir: hadirSlot.data,
        saya: me!.nim,
        ended,
    };
    const desks = desksOf(data);
    const aktif = groups.filter((g) => g.sesiAktif);
    // An ended class is judged at the moment it ended, a running one when it was read: offline, a board has not stopped.
    const dibaca = akhir?.selesaiPada ? Date.parse(akhir.selesaiPada) : (lap.updatedAt ?? now) + selisihJam();
    const deskTerbuka = desks.find((d) => d.g.id === sel);
    const tugas = ended
        ? []
        : todosOf(
              data,
              desks,
              { menit: Math.floor(menitBerjalan(sesi.mulaiPada, now)), meKode, umumkan: announceOk },
              lang,
          );
    const aksi = (a: Aksi) => {
        if (a.k === "hadir") return hadirSlot.kirim({ aksi: "praktikan", nim: a.nim }, SIDE[lang].marked(a.nama));
        if (a.k === "umumkan") umumkan(rt.draft(a.blank));
        else if (a.k === "absensi") setAbsen(true);
        else goTo({ g: a.g, tab: a.part, b: a.soal });
    };
    const bukaServer = () => {
        // One lab PC and no session server picked: go straight to it.
        const list = servers.data?.list ?? [];
        if (!servers.data?.detail && list.length === 1) location.assign(href(lang, `/servers?id=${list[0].id}`));
        else setDrawer(true);
    };
    // Nobody can sign in (a susulan started before its roster was filled): say so and how to recover.
    const kosong = !ended && !!lap.data && groups.every((g) => g.anggotaTotal === 0);

    return (
        <div className="v2">
            <div className="flex flex-col" style={{ "--mod-hue": `var(--mod-${sesi.modul})` } as CSSProperties}>
                <OfflineBand lang={lang} errors={gagal} terakhir={current.updatedAt} retry={refreshAll} />
                {(!ended || berjalan.length > 0) && (
                    <PilihSesi
                        lang={lang}
                        berjalan={berjalan}
                        aktif={sesi.id}
                        onPilih={gantiSesi}
                        onLain={() => (setLama(null), setSesiLain(true))}
                    />
                )}
                {akhir ? (
                    <SelesaiBar
                        key={akhir.id}
                        t={t}
                        lang={lang}
                        sesi={akhir}
                        facts={endedFacts(data, akhir, now + selisihJam())}
                        oleh={
                            akhir.akhir?.cara === "asisten" && akhir.akhir.nim !== me!.nim
                                ? (asisten.get(akhir.akhir.nim)?.kode ?? akhir.akhir.nim).toUpperCase()
                                : null
                        }
                        pegang={!!milikku}
                        berjalan={berjalan}
                        now={now + selisihJam()}
                        onOpen={(g) => goTo({ g, tab: "nilai" })}
                        onResumed={() => gantiSesi(akhir.id)}
                        onChanged={refreshAll}
                        onNext={() => setBerikut(true)}
                        onSeelabs={openSeelabs}
                        onServer={bukaServer}
                        onHelp={() => setHelp(true)}
                        onHome={() => (setLama(null), pick(null))}
                    />
                ) : (
                    <SessionBar
                        t={t}
                        lang={lang}
                        sesi={sesi}
                        servers={servers.data}
                        onDrawer={bukaServer}
                        onEnd={() => setEndOpen(true)}
                        onChanged={refreshAll}
                        onPov={() => setAsP(milikku?.id ?? groups[0]?.id ?? 0)}
                        slot={hadirSlot}
                        meNim={me!.nim}
                        hakHadir={me?.hak?.hadir === true}
                        benar={groups.reduce((n, g) => n + g.benar, 0)}
                        salah={groups.reduce((n, g) => n + (g.blankRinci ?? []).filter((x) => !x.benar).length, 0)}
                        announceOpen={announce && announceOk}
                        announceDraft={draft}
                        setAnnounceOpen={(o) => (o ? umumkan() : setAnnounce(false))}
                        track={
                            <SessionTrack
                                sesi={sesi}
                                durasi={durasi}
                                groups={groups}
                                mtx={mtx.data}
                                now={now}
                                lang={lang}
                            />
                        }
                        codes={
                            kode.length > 0 && (
                                <span className="hero__codes">
                                    {kode.map((k) => (
                                        <span key={k} data-me={k === meKode || undefined}>
                                            {k}
                                        </span>
                                    ))}
                                </span>
                            )
                        }
                        onSeelabs={() => openSeelabs()}
                        seelabsN={
                            seelabs.data?.kelompok.filter((k) => k.penilai === me?.nim && k.status === "butuh_akun")
                                .length ?? 0
                        }
                        absen={absen}
                        setAbsen={setAbsen}
                        onHelp={() => setHelp(true)}
                        helpN={jumlahMasalah(servers.data, groups)}
                    />
                )}

                <div className="v2">
                    <div className="wrap floor">
                        {lap.data ? (
                            <Room
                                lang={lang}
                                desks={desks}
                                now={dibaca}
                                lens={lens}
                                onLens={pickLens}
                                sel={sel}
                                onPick={(id, part) => (id === sel && !blank ? closeSide() : pick(id, part))}
                                stale={
                                    gagal >= 2 ? jamMenit(new Date((lap.updatedAt ?? Date.now()) + selisihJam())) : null
                                }
                                onTable={() => view.go("table")}
                                empty={
                                    kosong && (
                                        <div className="room__empty">
                                            <UsersIcon aria-hidden="true" />
                                            <b>{rt.emptyH}</b>
                                            <p className="small">{rt.emptyP}</p>
                                            <div className="acts">
                                                <button
                                                    type="button"
                                                    className="btn btn--primary"
                                                    onClick={() => setAdding(true)}
                                                >
                                                    <PlusIcon aria-hidden="true" />
                                                    {rt.add}
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn"
                                                    onClick={() => location.assign(prepHref(lang))}
                                                >
                                                    <ClipboardTextIcon aria-hidden="true" />
                                                    {rt.prep}
                                                </button>
                                            </div>
                                        </div>
                                    )
                                }
                            >
                                {lens === "blank" && !mtx.data && mtx.errors > 0 && (
                                    <p className="kwarn" role="status">
                                        <WarningIcon aria-hidden="true" />
                                        {SIDE[lang].noAnswers}
                                    </p>
                                )}
                                {lens === "blank" && (
                                    <BlankHeads
                                        lang={lang}
                                        groups={aktif}
                                        mtx={mtx.data}
                                        kolom={kolom}
                                        blank={blank}
                                        onBlank={setBlank}
                                        kunci={kunci}
                                        onKunci={setKunci}
                                    />
                                )}
                            </Room>
                        ) : (
                            <span className="skeleton" style={{ height: 420 }} aria-busy="true" />
                        )}
                        {sideOpen && !wide && <div className="scrim" onClick={closeSide} />}
                        <aside
                            className="side"
                            data-mode={kolomBlank && mtx.data ? "blank" : selGroup ? "group" : "todo"}
                            aria-label={rt.sideAria}
                            onKeyDown={view.jagaTab}
                        >
                            {kolomBlank && mtx.data ? (
                                <BlankCompare
                                    lang={lang}
                                    k={kolomBlank}
                                    mtx={mtx.data}
                                    groups={aktif}
                                    kunci={kunci}
                                    onOpen={(g, b) => goTo({ g, tab: "blank", b })}
                                    onAnnounce={announceOk ? umumkan : undefined}
                                    onClose={closeSide}
                                />
                            ) : deskTerbuka ? (
                                <GroupPage
                                    key={deskTerbuka.g.id}
                                    lang={lang}
                                    sesi={sesi}
                                    g={deskTerbuka.g}
                                    groups={groups}
                                    facts={deskTerbuka.facts}
                                    says={deskSays(deskTerbuka.facts, roomOf(desks.map((d) => d.facts)), dibaca, lang)}
                                    part={tab}
                                    onPart={(x) => (view.setTab(x), view.setFokus(null))}
                                    soal={view.fokus}
                                    kunci={kunci}
                                    onKunci={setKunci}
                                    mtx={mtx.data}
                                    kolom={kolom}
                                    owner={pemilik[deskTerbuka.g.id] ?? null}
                                    asisten={asisten}
                                    me={{ nim: me!.nim, kode: meKode }}
                                    bolehPasang={me?.hak?.pair !== false}
                                    nilai={nilai}
                                    seelabs={seelabs.data}
                                    slot={hadirSlot}
                                    ended={ended}
                                    onChanged={refreshAll}
                                    onPov={() => setAsP(deskTerbuka.g.id)}
                                    onAdd={() => setAdding(true)}
                                    onClose={closeSide}
                                />
                            ) : !lap.data ? (
                                <span className="skeleton" style={{ height: 320 }} aria-busy="true" />
                            ) : (
                                <Todo
                                    key={sesi.id}
                                    lang={lang}
                                    sesiId={sesi.id}
                                    tugas={tugas}
                                    siap={ended || (!!mtx.data && !!hadirSlot.data && !!seelabs.data)}
                                    tanpaJawaban={!ended && !mtx.data && mtx.errors > 0}
                                    now={now + selisihJam()}
                                    onAksi={aksi}
                                    onRiwayat={() => setRiwayat(true)}
                                />
                            )}
                        </aside>
                    </div>
                </div>

                <div className="v2">
                    <Dialog
                        open={table}
                        onClose={() => {
                            setTable(false);
                            if (location.hash === "#table") history.replaceState(null, "", "#board");
                        }}
                        title={t.tableTitle}
                        size="sheet"
                        lang={lang}
                        headActs={aksiNilai(sesi.id, groups, () => (setTable(false), openSeelabs()))}
                    >
                        {table && (
                            <ScoreTable
                                lang={lang}
                                sesiId={sesi.id}
                                modul={sesi.modul}
                                nilai={nilai}
                                groups={groups}
                                asisten={asisten}
                                meNim={me!.nim}
                                seelabs={seelabs.data}
                            />
                        )}
                    </Dialog>
                </div>
                <div className="v2">
                    {riwayat && (
                        <Riwayat
                            lang={lang}
                            rows={historyOf(data, sesi, dibaca, lang)}
                            groups={aktif.map((g) => g.nomor)}
                            onOpen={(nomor, part, soal) => {
                                setRiwayat(false);
                                goTo({ g: groups.find((g) => g.nomor === nomor)!.id, tab: part, b: soal });
                            }}
                            onClose={() => setRiwayat(false)}
                        />
                    )}
                    {berikut && akhir && nilai.data && (
                        <BerikutnyaDialog
                            t={t}
                            lang={lang}
                            sesi={akhir}
                            belum={unfinishedOf(data)}
                            bolehDraf={me?.hak?.pair === true && akhir.jenis !== "tot"}
                            adaBerjalan={berjalan.length > 0}
                            servers={servers.data}
                            onPrep={(pilih) => location.assign(prepHref(lang, pilih))}
                            onHome={() => (setBerikut(false), setLama(null))}
                            onChanged={lap.refresh}
                            onClose={() => setBerikut(false)}
                        />
                    )}
                    {seeSheet}
                </div>
                <TambahPraktikan
                    lang={lang}
                    open={adding}
                    onOpenChange={setAdding}
                    groups={hadirSlot.data?.kelompok ?? []}
                    from={deskTerbuka?.g.nomor}
                    onAdded={() => (hadirSlot.refresh(), refreshAll())}
                />

                {asP !== null && (
                    <ViewAsDialog
                        t={t}
                        lang={lang}
                        modul={sesi.modul}
                        groups={groups}
                        pemilik={pemilik}
                        meNim={me!.nim}
                        initial={asP}
                        onClose={() => setAsP(null)}
                    />
                )}

                <ServerDrawer
                    t={t}
                    lang={lang}
                    open={drawer}
                    onOpenChange={setDrawer}
                    servers={servers.data}
                    refresh={servers.refresh}
                    asisten={asisten}
                    groups={groups}
                    onGroup={(id) => goTo({ g: id, tab: "data" })}
                />

                <HelpDrawer
                    lang={lang}
                    open={help}
                    onOpenChange={setHelp}
                    sesi={sesi}
                    sisa={sisa}
                    groups={groups}
                    servers={servers.data}
                    kunci={kunci}
                    onKunci={setKunci}
                    onAnggota={() => pickLens("anggota")}
                    onAbsensi={() => setAbsen(true)}
                    onGroup={(id) => goTo({ g: id, tab: "data" })}
                    onAnnounce={() => umumkan()}
                    onServer={() => setDrawer(true)}
                    onSeelabs={openSeelabs}
                    onRefresh={refreshAll}
                    saya={meKode}
                    ended={ended}
                    bolehPc={me?.hak?.server === true}
                />

                <EndFlow
                    t={t}
                    lang={lang}
                    open={endOpen && !ended && sesi.kendali !== false}
                    onOpenChange={setEndOpen}
                    sesi={sesi}
                    groups={groups}
                    stuck={stuck}
                    nilai={nilai.data}
                    meNim={me?.nim ?? ""}
                    onJumpGroup={(id, part) => goTo({ g: id, tab: part })}
                    onMarkAbsent={async (nims) => {
                        let ok = 0;
                        let gagal = 0;
                        for (let i = 0; i < nims.length; i += 4) {
                            const hasil = await Promise.all(nims.slice(i, i + 4).map((n) => nilai.setAbsen(n, true)));
                            ok += hasil.filter((x) => x === "ok").length;
                            gagal += hasil.filter((x) => x !== "ok").length;
                        }
                        window.Toast?.show(t.markedAbsent(ok, gagal), gagal ? "danger" : "ok");
                    }}
                    onEnded={(kind) => {
                        if (kind === "end") bukaSesi(sesi.id);
                        else pindah.current = true;
                        refreshAll();
                    }}
                />
            </div>
        </div>
    );
}
