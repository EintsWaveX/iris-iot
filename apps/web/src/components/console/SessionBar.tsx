/**
 * The console's session head (P8.1; Phase 10, mockup c12-run): the
 * mission clock, the module, class, slot, Asisten codes and sign in code,
 * and the session track (start to end, now, a mark for each moment).
 *
 * - Under it every session action keeps a place: Umumkan, Proyektor, the
 *   Server chip (opens the drawer), Lainnya (Akses Modul, Presentasi,
 *   Lihat Sebagai Praktikan, Persiapan Langsung, Tabel Nilai, SeeLabs and
 *   the Module 4 scoreboard; the first two open their form in place) and
 *   Ada Masalah?, then Perpanjang (E) and Akhiri Sesi on the right.
 * - Module 4 (2026-10-08): Mulai Perburuan turns the scoreboard on and
 *   opens the Praktikan's Perburuan step; Selesai Perburuan turns it off
 *   (api/_lib/perburuan-sesi.ts). No hotspot on the PC since 2026-11-10.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
    ArrowSquareOutIcon,
    CaretLeftIcon,
    CaretRightIcon,
    ClipboardTextIcon,
    CopyIcon,
    CrosshairIcon,
    DotsThreeIcon,
    GridFourIcon,
    HardDrivesIcon,
    MegaphoneIcon,
    PlusIcon,
    PresentationIcon,
    ProjectorScreenIcon,
    StopIcon,
    SwapIcon,
    TrophyIcon,
    UserCheckIcon,
    UsersIcon,
    WarningIcon,
    LockSimpleIcon,
    MinusIcon,
    StopCircleIcon,
} from "@phosphor-icons/react";
import * as RadixPopover from "@radix-ui/react-popover";
import { getJson, jamMenit, menitBerjalan, postJson, useTick } from "../../lib/app";
import { durasiSesi, SESI_CAP_MENIT } from "../../lib/jadwal";
import { durasiPalingPendek } from "../../lib/sesi-mulai";
import { tautanPerburuan } from "../../lib/perburuan";
import { HOST_KUIS, bukaKuis, tautanKuis } from "../../lib/kuis";
import JaringanHunt from "../server/JaringanHunt";
import BeaconHunt from "../server/BeaconHunt";
import TokenAsisten from "../server/TokenAsisten";
import { setModuleAccess } from "../../lib/module-access";
import type { Lang } from "../../lib/kelas";
import { useDirektori } from "../../lib/people";
import { modulLabel } from "../../lib/labels";
import type { Strings } from "./strings";
import type { ServerState } from "./data";
import { isOnline, type SesiRunning } from "./types";
import { dengar, useSegar } from "../../lib/siaran";
import { prepHref } from "../../lib/persiapan";
import TanpaHak, { useBolehJadwal } from "./prep/TanpaHak";
import SlidesDialog, { useSlides } from "../shell/SlidesDialog";
import { R } from "./runStrings";
import { BAND } from "./bandStrings";
import { ROOM } from "./roomStrings";
import AbsensiAsisten, { AbsensiTombol } from "./AbsensiAsisten";
import type { HadirSlotState } from "./useHadirSlot";
import { jamServer, selisihJam } from "../../lib/jam";
import UbahSesi from "./UbahSesi";
import Dialog from "../ui/Dialog";
import { hariTanggal, jamSisa, perpanjang, sisaDetik } from "../../lib/konsol-band";
import Switch from "../ui/Switch";

type Menu = "acc" | "deck";

export default function SessionBar({
    t,
    lang,
    sesi,
    servers,
    onDrawer,
    onEnd,
    onChanged,
    onPov,
    benar,
    salah,
    announceOpen,
    announceDraft,
    setAnnounceOpen,
    track,
    codes,
    onSeelabs,
    seelabsN,
    absen,
    setAbsen,
    onHelp,
    helpN,
    slot,
    meNim,
    hakHadir,
}: {
    t: Strings;
    lang: Lang;
    sesi: SesiRunning;
    servers: ServerState | null;
    onDrawer: () => void;
    onEnd: () => void;
    onChanged: () => void;
    /** Buka POV Praktikan (ViewAsDialog). */
    onPov: () => void;
    /** Blanks right and wrong so far: Ganti Modul locks after the first right one (UbahSesi). */
    benar: number;
    salah: number;
    announceOpen: boolean;
    /** What Umumkan starts with while its box is empty (a hint for one blank). */
    announceDraft?: string;
    setAnnounceOpen: (o: boolean) => void;
    /** Phase 10 (c12-run): the session track and the session's Asisten codes. */
    track: ReactNode;
    codes: ReactNode;
    onSeelabs: () => void;
    /** My groups that still need a borrowed SeeLabs account. */
    seelabsN: number;
    /** Absensi Asisten, which a task in the side opens too. */
    absen: boolean;
    setAbsen: (o: boolean) => void;
    onHelp: () => void;
    /** How many checks need a look: the count on Ada Masalah? (jumlahMasalah). */
    helpN: number;
    /** The slot's teaching and attendance (Absensi Asisten), held by Console. */
    slot: HadirSlotState;
    meNim: string;
    hakHadir: boolean;
}) {
    const r = R[lang];
    const b = BAND[lang];
    const [kodeOpen, setKodeOpen] = useState(false);
    const [ubah, setUbah] = useState(false);
    const hd = slot.data?.hadir ?? null;
    const akses = useAkses();
    const now = useTick(20_000);
    const berjalan = menitBerjalan(sesi.mulaiPada, now);
    const durasi = durasiSesi(sesi);
    const [pop, setPop] = useState<"more" | null>(null);
    const [ext, setExt] = useState(false);
    const [menu, setMenu] = useState<Menu | null>(null);
    const list = servers?.list ?? [];
    const online = list.filter((s) => isOnline(s.denyutTerakhir, s.batasLuringDetik)).length;
    // The scoreboard is on the internet now (hunt.irisiotlab.com); the Asisten
    // signs in there with the token, which also hands this browser today's join
    // code for the projector.
    const papanSkor = tautanPerburuan(null);
    const buru = sesi.perburuan ?? null;
    const buruJalan = !!buru?.mulai && !buru.selesai;
    const [tanyaBuru, setTanyaBuru] = useState(false);
    const [kirimBuru, setKirimBuru] = useState(false);
    /** Starts or ends Module 4's hunt; the question stays open when it failed. */
    async function ubahBuru() {
        setKirimBuru(true);
        const res = await postJson<{ ok: boolean; diantre?: boolean }>("/api/session/perburuan", {
            langkah: buruJalan ? "selesai" : "mulai",
        }).catch(() => null);
        setKirimBuru(false);
        if (!res?.ok) return window.Toast?.show(t.fail, "danger");
        if (res.diantre === false) window.Toast?.show(t.huntNoPc, "warn");
        else window.Toast?.show(buruJalan ? t.huntStopped : t.huntStarted, "ok");
        setTanyaBuru(false);
        onChanged();
    }
    const kelas = sesi.kelas ?? "reguler";

    // Off the slot (2026-10-07): watch the session, but leave ending,
    // extending and announcing to the people running it.
    const kendali = sesi.kendali !== false;
    // The slides dialog lives out here, not in the More popover: opening it
    // closes the popover first instead of stacking over it.
    const slides = useSlides(sesi.modul);
    const [slidesOpen, setSlidesOpen] = useState(false);
    const closeMore = () => {
        setPop(null);
        setMenu(null);
    };
    // The mini bar shows once the code and the time have scrolled up under the header.
    const heroRef = useRef<HTMLElement>(null);
    const [jauh, setJauh] = useState(false);
    useEffect(() => {
        const el = heroRef.current?.querySelector(".hero__time");
        if (!el) return;
        const io = new IntersectionObserver(([e]) => setJauh(!e.isIntersecting && e.boundingClientRect.top < 0), {
            rootMargin: "-64px 0px 0px 0px",
        });
        io.observe(el);
        return () => io.disconnect();
    }, []);
    return (
        <div className="v2">
            <section className="hero" aria-label={t.running} ref={heroRef}>
                <div className="wrap grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-12 gap-y-5 pt-6 pb-5 max-desktop:gap-x-8 max-desktop:grid-cols-2 max-tablet:gap-x-4 max-tablet:pt-4">
                    <div className="hero__id">
                        <p className="hero__state">
                            <i />
                            {r.running}
                        </p>
                        <h1>
                            {modulLabel(sesi.modul, lang)} · {t.modulNama(sesi.modul)}
                        </h1>
                        <p className="hero__meta">
                            {t.kelas[kelas]} · {hariTanggal(sesi.tanggal, lang)} ·{" "}
                            {sesi.slot ? t.slot(sesi.slot) : sesi.mulai}
                            {codes}
                        </p>
                    </div>
                    {sesi.kodeMasuk && (
                        <div className="hero__code">
                            <span className="lbl">{b.kode}</span>
                            <span className="kode mono" aria-label={b.kodeAria(sesi.kodeMasuk)}>
                                {[...sesi.kodeMasuk].map((c, i) => (
                                    <b key={i}>{c}</b>
                                ))}
                            </span>
                            <span className="hero__codeacts">
                                <button type="button" className="btn btn--small" onClick={() => setKodeOpen(true)}>
                                    <GridFourIcon aria-hidden="true" />
                                    {b.kodeBesar}
                                </button>
                                <button type="button" className="btn btn--small" onClick={onPov}>
                                    <ProjectorScreenIcon aria-hidden="true" />
                                    {b.pov}
                                </button>
                            </span>
                        </div>
                    )}
                    <SisaWaktu mulaiPada={sesi.mulaiPada} durasi={durasi} label={b.sisa} ends={r.ends} />
                    {sesi.modul === 4 && (
                        <div className="hero__game">
                            <span className="lbl">{r.game.title}</span>
                            <a
                                className="mono"
                                href={tautanKuis()}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={r.game.hint}
                                onClick={(e) => {
                                    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
                                    e.preventDefault();
                                    void bukaKuis();
                                }}
                            >
                                {HOST_KUIS} <ArrowSquareOutIcon size={12} aria-hidden="true" />
                            </a>
                            <button
                                type="button"
                                className="btn btn--sm btn--ghost"
                                onClick={() => {
                                    void navigator.clipboard?.writeText(tautanKuis()).then(
                                        () => window.Toast?.show(r.game.copied, "ok"),
                                        () => window.Toast?.show(tautanKuis(), "warn"),
                                    );
                                }}
                            >
                                <CopyIcon size={14} aria-hidden="true" />
                                {r.game.copy}
                            </button>
                        </div>
                    )}
                    {sesi.modul === 4 && buruJalan && <TokenAsisten lang={lang} />}
                    {track}
                    <div className="hero__acts">
                        {kendali && sesi.modul === 4 && (
                            <button
                                type="button"
                                className={`btn ${buruJalan ? "btn--secondary" : "btn--primary"}`}
                                onClick={() => setTanyaBuru(true)}
                            >
                                {buruJalan ? (
                                    <StopCircleIcon size={18} aria-hidden="true" />
                                ) : (
                                    <CrosshairIcon size={18} aria-hidden="true" />
                                )}
                                {buruJalan ? t.huntStop : t.huntStart}
                            </button>
                        )}
                        {kendali && (
                            <button type="button" className="btn" onClick={() => setAnnounceOpen(true)}>
                                <MegaphoneIcon aria-hidden="true" />
                                {r.announce}
                            </button>
                        )}
                        {hd && <AbsensiTombol hd={hd} lang={lang} onClick={() => setAbsen(true)} />}
                        <button type="button" className="btn" onClick={onDrawer}>
                            <HardDrivesIcon aria-hidden="true" />
                            {t.server}
                            <span className="srv-dot" data-tone={online > 0 ? "ok" : list.length ? "danger" : "off"} />
                        </button>
                        <button type="button" className="btn" onClick={onHelp}>
                            <WarningIcon aria-hidden="true" />
                            {r.help}
                            {helpN > 0 && (
                                <span className="btn__n" aria-label={b.perluDilihat(helpN)}>
                                    {helpN}
                                </span>
                            )}
                        </button>
                        <RadixPopover.Root
                            open={pop === "more"}
                            onOpenChange={(o) => (o ? setPop("more") : closeMore())}
                        >
                            <RadixPopover.Trigger asChild>
                                <button type="button" className="btn" aria-expanded={pop === "more"}>
                                    <DotsThreeIcon aria-hidden="true" />
                                    {r.more}
                                </button>
                            </RadixPopover.Trigger>
                            <RadixPopover.Portal>
                                <RadixPopover.Content
                                    className="v2"
                                    sideOffset={6}
                                    collisionPadding={{ top: 72, right: 8, bottom: 80, left: 8 }}
                                    align="end"
                                >
                                    <div className="more" role="dialog" aria-label={r.more}>
                                        {menu ? (
                                            <div className="more__panel">
                                                <button
                                                    type="button"
                                                    className="btn btn--ghost btn--small more__back"
                                                    onClick={() => setMenu(null)}
                                                >
                                                    <CaretLeftIcon aria-hidden="true" />
                                                    {t.back}
                                                </button>
                                                {menu === "acc" ? (
                                                    <AccessPanel t={t} lang={lang} akses={akses} />
                                                ) : (
                                                    <DeckForm
                                                        t={t}
                                                        lang={lang}
                                                        modul={sesi.modul}
                                                        slides={slides}
                                                        onOpen={() => {
                                                            closeMore();
                                                            setSlidesOpen(true);
                                                        }}
                                                        onManage={() => {
                                                            closeMore();
                                                            location.assign(prepHref(lang, null, "slides"));
                                                        }}
                                                    />
                                                )}
                                            </div>
                                        ) : (
                                            <div className="more__list">
                                                <p className="more__h">{b.kelasIni}</p>
                                                <MoreRow
                                                    icon={<LockSimpleIcon />}
                                                    title={b.akses}
                                                    sub={b.aksesSub}
                                                    n={akses.dimuat ? `${akses.terbuka.length}/4` : undefined}
                                                    onClick={() => setMenu("acc")}
                                                />
                                                <MoreRow
                                                    icon={<PresentationIcon />}
                                                    title={b.deck}
                                                    sub={b.deckSub}
                                                    n={slides.loaded ? String(slides.list.length) : undefined}
                                                    onClick={() => setMenu("deck")}
                                                />
                                                <MoreRow
                                                    icon={<UserCheckIcon />}
                                                    title={b.seelabs}
                                                    sub={b.seelabsSub}
                                                    n={seelabsN ? String(seelabsN) : undefined}
                                                    warn
                                                    onClick={() => (closeMore(), onSeelabs())}
                                                />
                                                <MoreRow
                                                    icon={<ClipboardTextIcon />}
                                                    title={ROOM[lang].prepRow}
                                                    sub={ROOM[lang].prepSub}
                                                    onClick={() => location.assign(prepHref(lang))}
                                                />
                                                {sesi.kodeMasuk && (
                                                    <MoreRow
                                                        icon={<GridFourIcon />}
                                                        title={b.kodeBesar}
                                                        sub={b.kodeSub}
                                                        onClick={() => (closeMore(), setKodeOpen(true))}
                                                    />
                                                )}
                                                {sesi.modul === 4 && (
                                                    <MoreRow
                                                        icon={<TrophyIcon />}
                                                        title={b.skor}
                                                        sub={b.skorSub}
                                                        href={papanSkor}
                                                        onClick={closeMore}
                                                    />
                                                )}
                                                {kendali && ( // off the slot the server refuses a change (bukan_slotmu), as v1 hid it
                                                    <>
                                                        <p className="more__h">{b.perbaiki}</p>
                                                        <MoreRow
                                                            icon={<SwapIcon />}
                                                            title={b.ganti}
                                                            sub={benar > 0 ? undefined : b.gantiSub}
                                                            locked={benar > 0 ? b.gantiLocked(benar) : undefined}
                                                            onClick={() => (closeMore(), setUbah(true))}
                                                        />
                                                        <MoreRow
                                                            icon={<UsersIcon />}
                                                            title={b.jenis}
                                                            sub={b.jenisSub(t.kelas[kelas])}
                                                            onClick={() => (closeMore(), setUbah(true))}
                                                        />
                                                    </>
                                                )}
                                                {kendali && (
                                                    <div className="more__phone">
                                                        <p className="more__h">{b.sesiH}</p>
                                                        <MoreRow
                                                            icon={<PlusIcon />}
                                                            title={r.extend}
                                                            sub={b.berakhir(
                                                                jamMenit(
                                                                    new Date(
                                                                        (sesi.mulaiPada
                                                                            ? Date.parse(sesi.mulaiPada)
                                                                            : now) +
                                                                            durasi * 60_000,
                                                                    ),
                                                                ),
                                                            )}
                                                            onClick={() => (closeMore(), setExt(true))}
                                                        />
                                                        <MoreRow
                                                            icon={<StopIcon />}
                                                            title={r.end}
                                                            sub={b.akhiriSub}
                                                            danger
                                                            onClick={() => (closeMore(), onEnd())}
                                                        />
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </RadixPopover.Content>
                            </RadixPopover.Portal>
                        </RadixPopover.Root>
                        <span className="hero__sep" aria-hidden="true" />
                        {!kendali && (
                            <p className="hero__note">
                                <LockSimpleIcon aria-hidden="true" />
                                <span>
                                    <b>{b.bukanSlot}</b> {b.bukanSlotWhy}
                                </span>
                            </p>
                        )}
                        {kendali && (
                            <button type="button" className="btn hero__ext" onClick={() => setExt(true)}>
                                <PlusIcon aria-hidden="true" />
                                {r.extend}
                            </button>
                        )}
                        {kendali && (
                            <button type="button" className="btn btn--danger hero__end" onClick={onEnd}>
                                <StopIcon aria-hidden="true" />
                                {r.end}
                            </button>
                        )}
                    </div>
                </div>

                <SlidesDialog
                    open={slidesOpen}
                    onOpenChange={setSlidesOpen}
                    list={slides.list}
                    modul={sesi.modul}
                    lang={lang}
                />
                <Dialog
                    open={tanyaBuru}
                    onClose={() => setTanyaBuru(false)}
                    title={buruJalan ? t.huntStopAsk : t.huntStartAsk}
                    sub={buruJalan ? t.huntStopBody : t.huntStartBody}
                    size={buruJalan ? "default" : "wide"}
                    lang={lang}
                    actions={
                        <>
                            <button type="button" className="btn dlg__left" onClick={() => setTanyaBuru(false)}>
                                {t.cancel}
                            </button>
                            <button
                                type="button"
                                className={`btn ${buruJalan ? "btn--danger" : "btn--primary"}`}
                                disabled={kirimBuru}
                                aria-busy={kirimBuru || undefined}
                                onClick={() => void ubahBuru()}
                            >
                                {buruJalan ? t.huntStop : t.huntStart}
                            </button>
                        </>
                    }
                >
                    {tanyaBuru && !buruJalan && (
                        <>
                            <JaringanHunt lang={lang} />
                            <BeaconHunt lang={lang} />
                        </>
                    )}
                </Dialog>
                {kendali && (
                    <Perpanjang
                        t={t}
                        lang={lang}
                        sesi={sesi}
                        berjalan={berjalan}
                        open={ext}
                        onClose={() => setExt(false)}
                        onDone={() => (setExt(false), onChanged())}
                    />
                )}
                {kendali && (
                    <AnnounceDialog
                        t={t}
                        lang={lang}
                        sesi={sesi}
                        open={announceOpen}
                        draft={announceDraft}
                        onClose={() => setAnnounceOpen(false)}
                        onSent={onChanged}
                    />
                )}
                <AbsensiAsisten
                    t={t}
                    lang={lang}
                    open={absen}
                    onClose={() => setAbsen(false)}
                    slot={slot}
                    sesiSlot={sesi.slot ?? null}
                    meNim={meNim}
                    hakHadir={hakHadir}
                />
                <UbahSesi
                    lang={lang}
                    open={ubah}
                    onOpenChange={setUbah}
                    sesi={sesi}
                    benar={benar}
                    salah={salah}
                    onDone={onChanged}
                />
                {sesi.kodeMasuk && (
                    <Dialog
                        open={kodeOpen}
                        onClose={() => setKodeOpen(false)}
                        title={b.kode}
                        lang={lang}
                        actions={
                            <>
                                <button
                                    type="button"
                                    className="btn"
                                    onClick={() =>
                                        void navigator.clipboard?.writeText(sesi.kodeMasuk!).then(
                                            () => window.Toast?.show(b.kodeDisalin, "ok"),
                                            () => window.Toast?.show(sesi.kodeMasuk!, "warn"),
                                        )
                                    }
                                >
                                    {b.salinKode}
                                </button>
                                <button type="button" className="btn btn--primary" onClick={() => setKodeOpen(false)}>
                                    {b.selesai}
                                </button>
                            </>
                        }
                    >
                        <p className="kode-big" aria-label={b.kodeAria(sesi.kodeMasuk)}>
                            {[...sesi.kodeMasuk].map((c, i) => (
                                <span key={i}>{c}</span>
                            ))}
                        </p>
                        <p className="small">{b.kodeHelp(modulLabel(sesi.modul, lang))}</p>
                    </Dialog>
                )}
            </section>
            <div className={`mini${jauh ? " show" : ""}`} aria-label={b.miniAria} aria-hidden={!jauh}>
                <div className="wrap mini__in">
                    <b>
                        {modulLabel(sesi.modul, lang)} · {t.modulNama(sesi.modul)}
                    </b>
                    {sesi.kodeMasuk && (
                        <span className="mini__code">
                            <span className="lbl">{b.kode}</span>
                            <b className="mono">{sesi.kodeMasuk}</b>
                        </span>
                    )}
                    <span className="mini__time">
                        <span className="lbl">{b.sisa}</span>
                        <b className="mono">{jauh && <SisaJam mulaiPada={sesi.mulaiPada} durasi={durasi} />}</b>
                    </span>
                    <button type="button" className="btn btn--small" tabIndex={-1} onClick={onHelp}>
                        {r.help}
                    </button>
                </div>
            </div>
        </div>
    );
}

/** Time left, ticking each second on its own so the rest of the band does not re-render (mockup 04 #sisa). */
function SisaWaktu({
    mulaiPada,
    durasi,
    label,
    ends,
}: {
    mulaiPada: string | null;
    durasi: number;
    label: string;
    ends: (jam: string) => string;
}) {
    const now = useTick(1000) + selisihJam(); // the server's clock, as every v1 figure reads it
    const detik = sisaDetik(mulaiPada, durasi, now);
    const end = (mulaiPada ? Date.parse(mulaiPada) : now) + durasi * 60_000;
    return (
        <div className="hero__time">
            <span className="lbl">{label}</span>
            <b className={detik < 600 ? "mono is-low" : "mono"} id="sisa" role="timer">
                {jamSisa(detik)}
            </b>
            <span className="small">{ends(jamMenit(new Date(end)))}</span>
        </div>
    );
}

/* ---------------------------------------------------------------- offline */

/** The band under the header while the Konsol's polls fail (mockup 04 offline): since when, and Coba Sekarang. */
/** Shown after two failed polls; `terakhir` is the last answer (usePoll updatedAt, this browser's clock), so "sejak"
 *  names when the server was last heard, not when the failure was noticed. */
export function OfflineBand({
    lang,
    errors,
    terakhir,
    retry,
}: {
    lang: Lang;
    errors: number;
    terakhir: number | null;
    retry: () => void;
}) {
    if (errors < 2) return null;
    const sejak = (terakhir ?? Date.now()) + selisihJam();
    const b = BAND[lang];
    return (
        <div className="v2">
            <div className="band band--warn" role="status">
                <div className="wrap band__in">
                    <WarningIcon aria-hidden="true" />
                    <p>
                        <b>{b.offline(jamMenit(new Date(sejak)))}</b> <span>{b.offlineSub}</span>
                    </p>
                    <button type="button" className="btn btn--small" onClick={retry}>
                        {b.cobaSekarang}
                    </button>
                </div>
            </div>
        </div>
    );
}

/* ----------------------------------------------------------------- extend */

/** The time left as text, ticking each second on the server's clock (the mini bar). */
function SisaJam({ mulaiPada, durasi }: { mulaiPada: string | null; durasi: number }) {
    const now = useTick(1000) + selisihJam();
    return <>{jamSisa(sisaDetik(mulaiPada, durasi, now))}</>;
}

/** Perpanjang (mockup 04 d-perpanjang): type the length or step by 15, from 15 minutes past now to the 150 cap. */
function Perpanjang({
    t,
    lang,
    sesi,
    berjalan,
    open,
    onClose,
    onDone,
}: {
    t: Strings;
    lang: Lang;
    sesi: SesiRunning;
    berjalan: number;
    open: boolean;
    onClose: () => void;
    onDone: () => void;
}) {
    const b = BAND[lang];
    const durasi = durasiSesi(sesi);
    const [len, setLen] = useState(durasi);
    const [ketik, setKetik] = useState(String(durasi));
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        if (!open) return;
        setLen(durasi);
        setKetik(String(durasi));
    }, [open]);
    const mulai = sesi.mulaiPada ?? new Date(jamServer()).toISOString();
    const p = perpanjang(len, berjalan, mulai, durasi, lang);
    const min = durasiPalingPendek(berjalan);
    const pasang = (n: number) => (setLen(n), setKetik(String(n)));
    const pct = (m: number) => `${Math.min(100, (m / SESI_CAP_MENIT) * 100)}%`;
    const jam = (m: number) => jamMenit(new Date(Date.parse(mulai) + m * 60_000));
    const cepat: [number, string][] = [
        [durasi, b.extSama],
        [Math.min(durasi + 15, SESI_CAP_MENIT), b.extTambah],
        [SESI_CAP_MENIT, b.extLama],
    ];

    async function save() {
        setBusy(true);
        const r = await postJson<{ ok: boolean; durasiMenit?: number }>("/api/session/durasi", {
            menit: len,
        }).catch(() => ({ ok: false }) as { ok: boolean; durasiMenit?: number });
        setBusy(false);
        if (!r.ok) return window.Toast?.show(t.fail, "danger");
        window.Toast?.show(t.extendDone(r.durasiMenit ?? len), "ok");
        onDone();
    }

    return (
        <Dialog
            open={open}
            onClose={onClose}
            title={b.extTitle}
            sub={b.extSub(berjalan, SESI_CAP_MENIT)}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn" onClick={onClose}>
                        {b.batal}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!p.ok || busy || len === durasi}
                        onClick={() => void save()}
                    >
                        {b.simpan}
                    </button>
                </>
            }
        >
            <div
                className="ext"
                style={
                    {
                        "--done": pct(berjalan),
                        "--plan": pct(durasi),
                        "--len": pct(p.ok ? len : durasi),
                    } as CSSProperties
                }
            >
                <div className="ext__dial">
                    <button
                        type="button"
                        className="icon-btn icon-btn--lg"
                        aria-label={b.extLess}
                        disabled={len - 15 < min}
                        onClick={() => pasang(Math.max(min, len - 15))}
                    >
                        <MinusIcon aria-hidden="true" />
                    </button>
                    <label className="ext__num">
                        <span className="sr">{b.extLen}</span>
                        <input
                            inputMode="numeric"
                            maxLength={3}
                            value={ketik}
                            aria-describedby="len-note"
                            onChange={(e) => {
                                const v = e.target.value.replace(/\D/g, "");
                                setKetik(v);
                                setLen(Number(v) || 0);
                            }}
                        />
                        <span>{b.menit}</span>
                    </label>
                    <button
                        type="button"
                        className="icon-btn icon-btn--lg"
                        aria-label={b.extMore}
                        disabled={len >= SESI_CAP_MENIT}
                        onClick={() => pasang(Math.min(SESI_CAP_MENIT, Math.max(min, len + 15)))}
                    >
                        <PlusIcon aria-hidden="true" />
                    </button>
                </div>
                <div className="flex flex-wrap justify-center gap-2" role="group" aria-label={b.extQuick}>
                    {cepat.map(([n, label]) => (
                        <button
                            key={label}
                            type="button"
                            className="chipbtn"
                            aria-pressed={len === n}
                            disabled={n < min}
                            onClick={() => pasang(n)}
                        >
                            {label}
                        </button>
                    ))}
                </div>
                <div className="relative w-full h-3 mt-2 rounded-pill bg-surface-2 overflow-hidden" aria-hidden="true">
                    <span className="absolute inset-y-0 left-0 w-(--len) bg-accent-soft border-r-2 border-accent transition-[width] duration-300 ease-out motion-reduce:transition-none" />
                    <span className="absolute inset-y-0 left-0 w-(--done) bg-accent" />
                    <i className="absolute inset-y-0 left-(--plan) w-0.5 bg-text/50" />
                </div>
                <div className="ext__scale" aria-hidden="true">
                    <span>{jam(0)}</span>
                    <span>{b.extJadwal(jam(durasi))}</span>
                    <span>{jam(SESI_CAP_MENIT)}</span>
                </div>
                {p.ok ? (
                    <p className="ext__end">
                        {b.extBerakhir} <b className="mono">{p.end}</b>
                        <span className="n" data-tone={len > durasi ? "warn" : undefined}>
                            {p.diff}
                        </span>
                    </p>
                ) : (
                    <p className="cell-note" id="len-note">
                        {p.note}
                    </p>
                )}
            </div>
        </Dialog>
    );
}

/* --------------------------------------------------------------- announce */

/** Umumkan (mockup 04 d-umumkan): one line to every Praktikan's bell, the last one with its time, and a way to clear it. */
function AnnounceDialog({
    t,
    lang,
    sesi,
    open,
    draft,
    onClose,
    onSent,
}: {
    t: Strings;
    lang: Lang;
    sesi: SesiRunning;
    open: boolean;
    draft?: string;
    onClose: () => void;
    onSent: () => void;
}) {
    const b = BAND[lang];
    const [pesan, setPesan] = useState("");
    // The hint last put in the box: untouched, it gives way to the next one; what someone typed stays.
    const usulan = useRef("");
    const [last, setLast] = useState<{ pesan: string; pada: string } | null>(null);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        if (!open) return;
        const lama = usulan.current;
        usulan.current = draft ?? "";
        setPesan((x) => (!x.trim() || x === lama ? (draft ?? "") : x));
    }, [open, draft]);
    // Another Asisten's announcement shows here too.
    const segar = useSegar(["sesi"]);
    useEffect(() => {
        if (!open) return;
        getJson<{
            ok: boolean;
            sesi: { pengumuman: string | null; pengumumanPada: string | null } | null;
        }>("/api/session/now")
            .then((d) => {
                if (!d.ok) return;
                setLast(
                    d.sesi?.pengumuman && d.sesi.pengumumanPada
                        ? { pesan: d.sesi.pengumuman, pada: d.sesi.pengumumanPada }
                        : null,
                );
            })
            .catch(() => {});
    }, [open, sesi.id, segar]);

    async function kirim(text: string) {
        setBusy(true);
        try {
            const r = await postJson<{ ok: boolean }>("/api/session/siarkan", { pesan: text });
            if (!r.ok) throw new Error();
            window.Toast?.show(text ? t.annSent : t.annCleared, "ok");
            setLast(text ? { pesan: text, pada: new Date().toISOString() } : null);
            setPesan("");
            onSent();
            onClose();
        } catch {
            window.Toast?.show(t.fail, "danger");
        } finally {
            setBusy(false);
        }
    }

    return (
        <Dialog
            open={open}
            onClose={onClose}
            title={b.annTitle}
            sub={b.annSub}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn" onClick={onClose}>
                        {b.batal}
                    </button>
                    <button type="submit" form="ann-form" className="btn btn--primary" disabled={busy || !pesan.trim()}>
                        {t.annSend}
                    </button>
                </>
            }
        >
            <form
                id="ann-form"
                className="ann"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (pesan.trim()) void kirim(pesan.trim());
                }}
            >
                <textarea
                    aria-label={b.annIsi}
                    maxLength={200}
                    value={pesan}
                    placeholder={t.annPh}
                    onChange={(e) => setPesan(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && pesan.trim()) {
                            e.preventDefault();
                            void kirim(pesan.trim());
                        }
                    }}
                />
                <p className="ann__foot">
                    <span>{b.annKey}</span>
                    <span className="mono">{t.annCount(pesan.length)}</span>
                </p>
                <p className="m-0 grid gap-1">
                    <span className="lbl">{t.annPreview}</span>
                    <span className="ann__bell">{pesan.trim() || t.annEmpty}</span>
                </p>
            </form>
            {last && (
                <div className="ann__last">
                    <span className="small">{b.annLast(jamMenit(last.pada, lang))}</span>
                    <p>{last.pesan}</p>
                    <button
                        type="button"
                        className="btn btn--small btn--text-danger"
                        disabled={busy}
                        onClick={() => void kirim("")}
                    >
                        {b.annClear}
                    </button>
                </div>
            )}
        </Dialog>
    );
}

/* ----------------------------------------------------------------- access */

export function useAkses() {
    const [terbuka, setTerbuka] = useState<number[]>([]);
    // Until the first answer the switches can't say anything true (they used
    // to show every module closed, then flip on; 2026-10-06).
    const [dimuat, setDimuat] = useState(false);
    /** Nothing loaded yet, and the last try failed. */
    const [gagal, setGagal] = useState(false);
    const [lagi, setLagi] = useState(0);
    const [meta, setMeta] = useState<{ diubahOleh: string | null; diubahPada: string | null }>({
        diubahOleh: null,
        diubahPada: null,
    });
    useEffect(() => {
        const load = () =>
            getJson<{ ok: boolean; terbuka: number[]; diubahOleh?: string; diubahPada?: string }>(
                "/api/session/akses?meta=1",
            )
                .then((d) => {
                    if (d.ok) {
                        setDimuat(true);
                        setGagal(false);
                        setTerbuka(d.terbuka);
                        setMeta({ diubahOleh: d.diubahOleh ?? null, diubahPada: d.diubahPada ?? null });
                    } else setGagal(true);
                })
                .catch(() => setGagal(true));
        load();
        window.addEventListener("iris:akses-berubah", load);
        // Another Asisten opening or closing a module (live updates).
        const lepas = dengar(["akses"], load);
        return () => {
            window.removeEventListener("iris:akses-berubah", load);
            lepas();
        };
    }, [lagi]);
    const [busy, setBusy] = useState<number | null>(null);
    async function flip(n: number, lang: Lang) {
        const open = !terbuka.includes(n);
        setBusy(n);
        setTerbuka((l) => (open ? [...l, n].sort() : l.filter((m) => m !== n)));
        await setModuleAccess(n, open, lang);
        setBusy(null);
    }
    return {
        terbuka,
        meta,
        dimuat,
        gagal: gagal && !dimuat,
        muat: () => setLagi((n) => n + 1),
        busy,
        flip,
    };
}

/* ------------------------------------------------------------------ slides */

/** The running module's slides (per module since 2026-10-08): what the
 *  Praktikan see, with Open, and Manage for Preparation › Slides. */
function DeckForm({
    t,
    lang,
    modul,
    slides: { list, loaded },
    onOpen,
    onManage,
}: {
    t: Strings;
    lang: Lang;
    modul: number;
    slides: ReturnType<typeof useSlides>;
    onOpen: () => void;
    onManage: () => void;
}) {
    return (
        <>
            <b className="px-1 font-display text-[1.05rem]">{BAND[lang].deckTitle(modulLabel(modul, lang))}</b>
            {!loaded ? null : list.length === 0 ? (
                <p className="small">{t.slidesNone}</p>
            ) : (
                <>
                    <ul className="rows">
                        {list.map((d) => (
                            <li key={d.url}>
                                <span>{d.namaBerkas}</span>
                                <span className="badge">{d.jenis === "tautan" ? "Canva" : "PDF"}</span>
                            </li>
                        ))}
                    </ul>
                    <button type="button" className="btn btn--small" onClick={onOpen}>
                        {t.slidesOpen}
                    </button>
                </>
            )}
            <button type="button" className="btn btn--ghost btn--small" onClick={onManage}>
                {t.slidesManage}
            </button>
        </>
    );
}

/* -------------------------------------------------------------- Lainnya */

/** One row of Lainnya: an icon tile, a line, a count and a caret; a locked row says why instead. */
export function MoreRow(p: {
    icon: ReactNode;
    title: string;
    sub?: string;
    n?: string;
    /** The count asks for something. */
    warn?: boolean;
    locked?: string;
    danger?: boolean;
    href?: string;
    onClick(): void;
}) {
    const body = (
        <>
            <span className="mrow__ic" aria-hidden="true">
                {p.icon}
            </span>
            <span className="mrow__b">
                <b>{p.title}</b>
                {p.locked ? (
                    <span className="mrow__why">
                        <LockSimpleIcon aria-hidden="true" />
                        {p.locked}
                    </span>
                ) : (
                    p.sub && <span>{p.sub}</span>
                )}
            </span>
            {p.n !== undefined && (
                <span className="n" data-tone={p.warn ? "warn" : undefined}>
                    {p.n}
                </span>
            )}
            {!p.locked && <CaretRightIcon aria-hidden="true" />}
        </>
    );
    const cls = p.danger ? "mrow mrow--danger" : "mrow";
    if (p.href)
        return (
            <a className={cls} href={p.href} target="_blank" rel="noopener noreferrer" onClick={p.onClick}>
                {body}
            </a>
        );
    return (
        <button
            type="button"
            className={cls}
            aria-disabled={p.locked ? true : undefined}
            onClick={p.locked ? undefined : p.onClick}
        >
            {body}
        </button>
    );
}

/** Akses Modul inside Lainnya (mockup 04): one switch per module, for the whole class at once. */
function AccessPanel({ t, lang, akses }: { t: Strings; lang: Lang; akses: ReturnType<typeof useAkses> }) {
    const dir = useDirektori();
    const boleh = useBolehJadwal();
    const { terbuka, meta, dimuat, busy, flip } = akses;
    return (
        <>
            <b className="px-1 font-display text-[1.05rem]">{BAND[lang].akses}</b>
            {!boleh && <TanpaHak lang={lang} />}
            <ul className="access" aria-busy={!dimuat || undefined}>
                {[1, 2, 3, 4].map((n) => (
                    <li key={n}>
                        <span className="mod">{modulLabel(n, lang)}</span>
                        <span>{t.modulNama(n)}</span>
                        <Switch
                            checked={terbuka.includes(n)}
                            disabled={!boleh || !dimuat || busy === n}
                            aria-label={`${modulLabel(n, lang)} ${t.modulNama(n)}`}
                            onChange={() => void flip(n, lang)}
                        />
                    </li>
                ))}
            </ul>
            <p className="small">
                {t.accHint}
                {meta.diubahPada &&
                    meta.diubahOleh &&
                    ` ${t.accBy(dir.nama(meta.diubahOleh), jamMenit(meta.diubahPada, lang))}`}
            </p>
        </>
    );
}
