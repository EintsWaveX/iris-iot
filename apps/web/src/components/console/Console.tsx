/**
 * The assistant console (P8.1), /session and /en/session. Replaces the
 * nine-tab SessionConsole with two modes:
 *
 * - no session: Asisten home (schedule, start form, my feedback), with
 *   Persiapan reachable before anything starts
 * - a running session (v2 mockup 04): the band, then the floor. On the left
 *   the room, a desk per group; on the right the open group, one blank
 *   across every group, or what the room is doing. Under 1100 px the right
 *   side is a sheet. No group is open until one is picked.
 * - just ended: "Sesi selesai" with the feedback QR
 *
 * Keys: 1 to 9 and 0 (Group 10) open a group, Esc closes it; the URL hash
 * (#k3, #matrix, #table) opens a group or a view, by the number people read.
 */
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type CSSProperties,
    type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { shortcutsOn } from "../../lib/prefs";
import { ArrowLeftIcon, ClipboardTextIcon, PlusIcon, UsersIcon, WarningIcon } from "@phosphor-icons/react";
import { OfflineBanner } from "../ui/Display";
import ErrorView from "../ui/ErrorView";
import { aturSesiPilihan, href, jamMenit, menitBerjalan, sesiPilihanSekarang, useMe, useTick } from "../../lib/app";
import { durasiSesi } from "../../lib/jadwal";
import { cellOf, kolomDari, SessionTrack, useMatriks, type GoTo } from "./RunBoard";
import HelpDrawer, { jumlahMasalah } from "./HelpDrawer";
import "./run.css";
import { useMinWidth } from "../../lib/hooks";
import type { Lang } from "../../lib/kelas";
import { S } from "./strings";
import { useAssignment, useCurrent, useLaporan, useNilaiLive, useServers } from "./data";
import SessionBar, { OfflineBand } from "./SessionBar";
import ViewAsDialog from "./ViewAsDialog";
import Room, { BlankHeads, type Desk } from "./Room";
import BlankCompare from "./BlankCompare";
import TambahPraktikan from "./TambahPraktikan";
import { ROOM } from "./roomStrings";
import Dialog from "../v2/Dialog";
import { jamServer, selisihJam } from "../../lib/jam";
import { emptyLeft } from "../../lib/score-entry";
import { deskSays, roomOf, type Lens } from "../../lib/konsol-room";
import { depan, riwayatDari, tugasDari, type Aksi, type Part } from "../../lib/konsol-tugas";
import GroupPage from "./group/GroupPage";
import Riwayat from "./Riwayat";
import SeelabsSheet from "./SeelabsSheet";
import { SIDE } from "./sideStrings";
import Todo from "./Todo";
import ScoreTable, { downloadScores } from "../grading/nilai/ScoreTable";
import { SC } from "../grading/nilai/scoreStrings";
import { prepHref, type PrepTab } from "../../lib/persiapan";
import { useHadirSlot } from "./useHadirSlot";
import ServerDrawer from "./ServerDrawer";
import EndFlow from "./EndFlow";
import SelesaiBar from "./SelesaiBar";
import BerikutnyaDialog from "./BerikutnyaDialog";
import { AFTER } from "./afterStrings";
import KonsolHome from "./home/KonsolHome";
import { useSeelabs } from "./seelabs/data";
import { SL } from "./seelabs/strings";
import type { AsistenRef, Laporan, SesiRunning, View } from "./types";
import "./console.css";
import "../ui/Tabs.css";
import { aturKelompokDari, tampil } from "../../lib/nomor-tampil";
import { batasNilai } from "../../lib/lupa-nilai";
import PilihSesi, { PS } from "./PilihSesi";

function readHash(): {
    view?: View;
    group?: number;
    cmd?: string;
    seelabs?: boolean;
    tot?: boolean;
    prep?: PrepTab;
} {
    const h = location.hash.replace(/^#/, "");
    // #persiapan (or #persiapan=akses) and #tot: older links to Preparation
    // and Mode TOT, which have their own pages since 2026-10-12.
    const pr = /^persiapan(?:=(roster|akses|brief|kode|slides|skema|server))?$/.exec(h);
    if (pr) return { prep: (pr[1] as PrepTab | undefined) ?? "roster" };
    if (h === "tot") return { tot: true };
    if (h === "prep") return { prep: "roster" };
    if (h === "board" || h === "table" || h === "matrix") return { view: h };
    // #seelabs (the Account page's "Cara Pakai"; older links name a tab).
    if (/^seelabs(=\w+)?$/.test(h)) return { seelabs: true };
    const g = /^k([1-9]|10)$/.exec(h);
    if (g) return { view: "board", group: Number(g[1]) };
    const c = /^cmd=(\w+)$/.exec(h);
    if (c) return { cmd: c[1] };
    return {};
}

function isTypingTarget(t: EventTarget | null): boolean {
    const el = t as HTMLElement | null;
    if (!el) return false;
    return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

export default function Console({ lang }: { lang: Lang }) {
    const t = S[lang];
    const me = useMe();
    const isAsisten = me?.role === "asisten";
    const current = useCurrent(isAsisten);
    const jalan = isAsisten ? (current.data?.sesi ?? null) : null;
    const berjalan = current.data?.berjalan ?? [];
    // Beranda while sessions run, to start another (parallel sessions, src/lib/sesi-paralel.ts).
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
    // The session in view sets the group numbers people see (src/lib/nomor-tampil.ts); Beranda shows none.
    aturKelompokDari(sesi && !sesiLain ? sesi.kelompokDari : 0);
    // The room, or Persiapan in its place.
    const [lens, setLens] = useState<Lens>(lama === null ? "semua" : "nilai");
    // One blank compared across every group (its question code), the whole score table, Tambah Praktikan.
    const [blank, setBlank] = useState<string | null>(null);
    const [table, setTable] = useState(
        () => typeof location !== "undefined" && new URLSearchParams(location.search).has("tabel"),
    );
    const [adding, setAdding] = useState(false);
    // The hint Umumkan opens with, from a blank's comparison.
    const [draft, setDraft] = useState<string>();
    const [sel, setSel] = useState<number | null>(null);
    // The group number a link asked for (#k3), until the groups are here.
    const [mau, setMau] = useState<number | null>(null);
    const [drawer, setDrawer] = useState(false);
    const [endOpen, setEndOpen] = useState(false);
    const [announce, setAnnounce] = useState(false);
    const [asP, setAsP] = useState<number | null>(null);
    const wide = useMinWidth(1100);
    // Kirim ke SeeLabs, over whatever view is open (Phase 9 Stage 3g).
    const [berikut, setBerikut] = useState(false);
    const [see, setSee] = useState(
        () => typeof location !== "undefined" && new URLSearchParams(location.search).has("seelabs"),
    );
    // Phase 10 (c12-run): the workspace tab, a blank to bring into view, the
    // shared Show the Keys switch, Ada Masalah? and the class matrix.
    const [tab, setTab] = useState<Part>(lama === null ? "blank" : "nilai");
    const [fokus, setFokus] = useState<string | null>(null);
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

    /** Shows an ended session (it ended here, or Rekap, Tabel Nilai and SeeLabs on the home): its room, on Nilai. */
    const bukaSesi = useCallback((id: number, di?: "table" | "seelabs") => {
        setLama(id);
        setSesiLain(false);
        setSel(null);
        setBlank(null);
        setLens("nilai");
        setTab("nilai");
        setTable(di === "table");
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
    // jump to the home mid-scoring (2026-10-07). `pindah`: this Asisten left it themselves (another session, Batalkan Sesi).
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

    // The four v1 views as places: the matrix is the Blank lens, the table a sheet over the room.
    const go = useCallback((v: View) => {
        setTable(v === "table");
        if (v === "matrix") setLens("blank");
        if (v === "board") {
            setSel(null);
            setBlank(null);
        }
        history.replaceState(null, "", `#${v}`);
    }, []);

    const pick = useCallback(
        (id: number | null, part?: Part) => {
            setSel(id);
            setBlank(null);
            setFokus(null);
            if (part) setTab(part);
            const nomor = lap.data?.kelompok.find((g) => g.id === id)?.nomor;
            history.replaceState(null, "", nomor ? `#k${tampil(nomor)}` : "#board");
        },
        [lap.data],
    );
    useEffect(() => {
        if (mau === null || !lap.data) return;
        const g = lap.data.kelompok.find((k) => tampil(k.nomor) === mau);
        if (g) pick(g.id);
        setMau(null);
    }, [mau, lap.data, pick]);

    // Where the feed, a drawer or the comparison leads: a view, a group, its tab and one blank.
    const goTo = useCallback(
        (o: GoTo) => {
            if (o.g === undefined) return go(o.view ?? "board");
            pick(o.g, o.tab);
            setFokus(o.b ?? null);
            requestAnimationFrame(() =>
                document.querySelector(".side")?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
            );
        },
        [go, pick],
    );

    const pickLens = useCallback((l: Lens) => {
        setLens(l);
        if (l !== "blank") setBlank(null);
        if (l !== "semua") setTab(l);
    }, []);

    // What the side shows: a blank or a group that is no longer in the session shows nothing.
    const kolomBlank = kolom.find((k) => k.soal === blank) ?? null;
    const selGroup = lap.data?.kelompok.find((g) => g.id === sel) ?? null;
    // Closes what is on top at the right: the comparison first, then the group, and what opened it takes the focus back.
    const closeSide = useCallback(() => {
        const asal = kolomBlank ? `.bh[data-soal="${kolomBlank.soal}"]` : `.desk__open[data-g="${sel}"]`;
        if (kolomBlank) setBlank(null);
        else pick(null);
        requestAnimationFrame(() => document.querySelector<HTMLElement>(asal)?.focus({ preventScroll: true }));
    }, [kolomBlank, sel, pick]);
    const sideOpen = !!(kolomBlank || selGroup);
    // As a sheet it covers the room, so the focus goes into it.
    useEffect(() => {
        if (sideOpen && !wide) document.querySelector<HTMLElement>(".side__close")?.focus();
    }, [sideOpen, wide, sel, blank]);
    // Each group and each part starts at its top.
    useEffect(() => {
        document.querySelector(".side")?.scrollTo(0, 0);
    }, [sel, blank, tab]);

    // Hash routing (views, #k3, #cmd=announce from the palette elsewhere).
    useEffect(() => {
        const apply = () => {
            const h = readHash();
            if (h.group) setMau(h.group);
            else if (h.view) go(h.view);
            if (h.cmd === "announce") setAnnounce(true);
            if (h.cmd === "drawer") setDrawer(true);
            if (h.cmd === "end") setEndOpen(true);
            if (h.seelabs) setSee(true);
            if (h.prep) location.replace(prepHref(lang, null, h.prep));
            if (h.tot) location.replace(href(lang, "/tot"));
        };
        apply();
        // A link to this page's own #... (the Mode TOT banner, the readiness
        // chips) did nothing here: the site router moves the address with
        // pushState, which fires no hashchange (2026-10-07). Apply it directly.
        const onClick = (e: MouseEvent) => {
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            const a = (e.target as Element | null)?.closest?.("a[href]");
            if (!(a instanceof HTMLAnchorElement) || a.target || !a.hash) return;
            const u = new URL(a.href);
            if (u.origin !== location.origin || u.pathname !== location.pathname) return;
            e.preventDefault();
            history.pushState(null, "", u.pathname + u.search + u.hash);
            apply();
        };
        document.addEventListener("click", onClick, true);
        window.addEventListener("hashchange", apply);
        return () => {
            document.removeEventListener("click", onClick, true);
            window.removeEventListener("hashchange", apply);
        };
    }, []);

    // Keys 1-9, 0 for Group 10, and Esc.
    useEffect(() => {
        const on = (e: KeyboardEvent) => {
            if (!sesi || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
            if (document.querySelector("[role=dialog], dialog[open]")) return;
            const el = e.target as HTMLElement | null;
            if (isTypingTarget(el) && (el as HTMLInputElement).type !== "checkbox") return;
            if (e.key === "Escape" && sideOpen) {
                e.preventDefault();
                return closeSide();
            }
            if (/^[0-9]$/.test(e.key) && shortcutsOn()) {
                const nomor = e.key === "0" ? 10 : Number(e.key);
                const g = lap.data?.kelompok.find((k) => tampil(k.nomor) === nomor);
                if (g) {
                    e.preventDefault();
                    pick(g.id);
                }
            }
        };
        window.addEventListener("keydown", on);
        return () => window.removeEventListener("keydown", on);
    }, [sesi, lap.data, pick, sideOpen, closeSide]);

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

    /** As a sheet the side covers the room, so Tab goes round inside it. */
    function jagaTab(e: ReactKeyboardEvent<HTMLElement>) {
        if (e.key !== "Tab" || wide || !sideOpen || (e.target as Element).closest("dialog")) return;
        const f = [...e.currentTarget.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea")].filter(
            (x) => x.tabIndex >= 0 && !x.matches(":disabled") && x.getClientRects().length > 0,
        );
        if (document.activeElement !== (e.shiftKey ? f[0] : f.at(-1))) return;
        e.preventDefault();
        (e.shiftKey ? f.at(-1) : f[0])?.focus();
    }

    /* ------------------------------------------------------------ render */

    if (
        me === undefined ||
        (isAsisten && (ended ? !akhir && lap.errors < 2 : current.data === null && current.errors < 2))
    ) {
        return (
            <div className="console-loading" aria-busy="true">
                <span className="skeleton" style={{ height: 96 }} />
                <div className="console-loading__row">
                    <span className="skeleton" style={{ height: 420 }} />
                    <span className="skeleton" style={{ height: 420 }} />
                </div>
                <span className="visually-hidden">{t.loading}</span>
            </div>
        );
    }

    if (!isAsisten) return <ErrorView code={me ? 403 : 401} lang={lang} role={me?.role ?? null} />;

    const gagal = current.ditolak || lap.ditolak ? 0 : Math.max(current.errors, lap.errors);
    const offline = <OfflineBanner errors={gagal} text={t.offline} retry={refreshAll} retryLabel={t.retry} />;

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
            <div className="console">
                {offline}
                {ended ? (
                    <div className="v2">
                        <button type="button" className="btn" onClick={() => setLama(null)}>
                            {AFTER[lang].home}
                        </button>
                    </div>
                ) : (
                    home
                )}
                <div className="v2">{seeSheet}</div>
            </div>
        );

    // Beranda while sessions run: start another next to them (parallel sessions).
    if (sesiLain) {
        return (
            <div className="console">
                {offline}
                <div className="v2">
                    <div className="wrap sesis">
                        <button type="button" className="btn btn--small" onClick={() => setSesiLain(false)}>
                            <ArrowLeftIcon aria-hidden="true" />
                            {PS[lang].kembali}
                        </button>
                    </div>
                </div>
                {home}
            </div>
        );
    }

    const stuck = L?.stuck ?? [];
    const pemilik = L?.pemilik ?? {};
    // Projector mode shows the first group I hold (ruled 2026-10-04).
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
    const belumDatang = new Set(
        (hadirSlot.data?.hadir?.baris ?? [])
            .filter((b) => b.diharapkan && !b.hadirPada && ["mangkir", "lewat"].includes(b.status))
            .map((b) => b.nim),
    );
    const desks: Desk[] = groups.map((g) => {
        const owner = pemilik[g.id] ?? null;
        const n = nilai.data?.kelompok.find((k) => k.id === g.id);
        const total = n ? n.anggota.length * nilai.data!.komponen.length : 0;
        const kode = owner ? (asisten.get(owner)?.kode?.toUpperCase() ?? null) : null;
        return {
            g,
            kode,
            facts: {
                aktif: g.sesiAktif,
                cells: mtx.data
                    ? kolom.map((k) => {
                          const c = mtx.data!.sel[g.id]?.[k.soal];
                          return { label: k.label, state: cellOf(c), tries: c ? c.salah || c.percobaan : 0 };
                      })
                    : null,
                benar: g.benar,
                total: g.total,
                members: g.anggota,
                data: g.telemetri
                    ? {
                          count: g.telemetri.count,
                          delayMs: g.telemetri.delayMedianMs,
                          terakhir: g.telemetri.terakhir ?? null,
                      }
                    : null,
                owner: owner && (kode ?? owner),
                mine: owner !== null && owner === me?.nim,
                ownerAbsent: owner !== null && belumDatang.has(owner),
                scores: n
                    ? {
                          terisi: total - emptyLeft(n, nilai.data!.komponen),
                          total,
                          terkirim: nilai.data!.terkirim[g.nomor]?.pada ?? null,
                      }
                    : null,
                butuhAkun: seelabs.data?.kelompok.find((k) => k.nomor === g.nomor)?.status === "butuh_akun",
                berakhir: ended,
            },
        };
    });
    const aktif = groups.filter((g) => g.sesiAktif);
    // An ended class is judged at the moment it ended.
    const dibaca = akhir?.selesaiPada ? Date.parse(akhir.selesaiPada) : (lap.updatedAt ?? now) + selisihJam(); // desks are judged when they were read: offline, a board has not stopped
    const deskTerbuka = desks.find((d) => d.g.id === sel);
    const salahDi = (id: number) =>
        kolom.flatMap((k) => {
            const c = mtx.data?.sel[id]?.[k.soal];
            return c && cellOf(c) === "w" ? [{ soal: k.soal, label: k.label, isi: c.isi }] : [];
        });
    const tugas = ended
        ? []
        : tugasDari(
              {
                  desks: desks.map((d) => ({
                      id: d.g.id,
                      nomor: d.g.nomor,
                      mine: d.facts.mine,
                      aktif: d.facts.aktif,
                      owner: d.facts.owner,
                      ownerAbsent: d.facts.ownerAbsent,
                      butuhAkun: d.facts.butuhAkun,
                      members: d.g.anggota,
                      wrong: salahDi(d.g.id),
                  })),
                  tawaran: (hadirSlot.data?.mengajar ?? []).filter(
                      (m) => m.jenis === "sukarela" && m.status === "diminta",
                  ),
                  meKode,
                  menit: Math.floor(menitBerjalan(sesi.mulaiPada, now)),
                  halfIn: roomOf(desks.map((d) => d.facts)).halfIn,
                  umumkan: announceOk,
              },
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
    const orang = aktif.flatMap((g) =>
        g.anggota.map((m) => ({
            ...m,
            g,
            absen: !!nilai.data?.kelompok.find((k) => k.id === g.id)?.anggota.find((x) => x.nim === m.nim)?.absen,
        })),
    );
    const faktaSelesai = akhir &&
        nilai.data && {
            tot: akhir.jenis === "tot",
            hadir: orang.filter((m) => m.hadir).length,
            absen: orang.filter((m) => !m.hadir && m.absen).map((m) => depan(m.nama)),
            belumTercatat: orang
                .filter((m) => !m.hadir && !m.absen)
                .map((m) => ({
                    nama: depan(m.nama),
                    g: m.g.id,
                    nomor: m.g.nomor,
                    bisa: [undefined, me!.nim].includes(pemilik[m.g.id]),
                })),
            groups: aktif
                .filter((g) => g.anggotaTotal > 0)
                .map((g) => {
                    const k = seelabs.data?.kelompok.find((x) => x.nomor === g.nomor);
                    const milik = pemilik[g.id];
                    return {
                        id: g.id,
                        nomor: g.nomor,
                        milik: !milik ? ("kosong" as const) : milik === me!.nim ? ("saya" as const) : ("lain" as const),
                        terkirim: !!nilai.data!.terkirim[g.nomor],
                        seelabs: k ? (k.manual ? ("terkirim" as const) : k.status) : null,
                        pinjam: k?.pinjam && k.akun ? (asisten.get(k.akun)?.kode ?? k.akun).toUpperCase() : null,
                    };
                }),
            tanggal: akhir.tanggal,
            lewat: now + selisihJam() > batasNilai(akhir.tanggal).getTime(),
            alat: !!akhir.kit,
        };
    // Nobody can sign in (a susulan started before its roster was filled): say so and how to recover.
    const kosong = !ended && !!lap.data && groups.every((g) => g.anggotaTotal === 0);

    return (
        <div className="console krun" style={{ "--mod-hue": `var(--mod-${sesi.modul})` } as CSSProperties}>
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
                    facts={faktaSelesai}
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
                            stale={gagal >= 2 ? jamMenit(new Date((lap.updatedAt ?? Date.now()) + selisihJam())) : null}
                            onTable={() => go("table")}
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
                        onKeyDown={jagaTab}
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
                                onPart={(x) => (setTab(x), setFokus(null))}
                                soal={fokus}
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
                        rows={riwayatDari(
                            {
                                mulai: sesi.mulaiPada,
                                pengumuman:
                                    sesi.pengumuman && sesi.pengumumanPada
                                        ? { teks: sesi.pengumuman, pada: sesi.pengumumanPada }
                                        : null,
                                groups: aktif.map((g) => ({
                                    nomor: g.nomor,
                                    id: g.id,
                                    total: g.total,
                                    cells: kolom.flatMap((k) => {
                                        const c = mtx.data?.sel[g.id]?.[k.soal];
                                        return c
                                            ? [
                                                  {
                                                      soal: k.soal,
                                                      label: k.label,
                                                      benar: c.benar,
                                                      isi: c.isi,
                                                      salah: c.salah,
                                                      pada: c.pada,
                                                  },
                                              ]
                                            : [];
                                    }),
                                    members: hadirSlot.data?.kelompok.find((x) => x.id === g.id)?.anggota ?? [],
                                    data: g.telemetri
                                        ? {
                                              pertama: g.telemetri.pertama ?? null,
                                              terakhir: g.telemetri.terakhir ?? null,
                                          }
                                        : null,
                                })),
                                now: dibaca,
                            },
                            lang,
                        )}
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
                        belum={groups.flatMap((g) => {
                            const a = nilai.data!.kelompok.find((k) => k.id === g.id)?.anggota ?? [];
                            const x = {
                                nomor: g.nomor,
                                benar: g.benar,
                                total: g.total,
                                lengkap: a.filter((m) => m.lengkap).length,
                                anggota: a.length,
                            };
                            return x.anggota > 0 && (x.benar < x.total || x.lengkap < x.anggota) ? [x] : []; // a group nobody sits in has nothing to finish
                        })}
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
    );
}
