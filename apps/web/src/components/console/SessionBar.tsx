/**
 * The console's session head: the
 * mission clock, the module, class, slot, Asisten codes and sign in code,
 * and the session track (start to end, now, a mark for each moment).
 *
 * - Under it every session action keeps a place: Umumkan, Proyektor, the
 *   Server chip (opens the drawer), Lainnya (Akses Modul, Presentasi,
 *   Lihat Sebagai Praktikan, Persiapan Langsung, Tabel Nilai, SeeLabs and
 *   the Module 4 scoreboard; the first two open their form in place) and
 *   Ada Masalah?, then Perpanjang (E) and Akhiri Sesi on the right.
 * - Module 4: Mulai Perburuan turns the scoreboard on and
 *   opens the Praktikan's Perburuan step; Selesai Perburuan turns it off
 *   (api/_lib/hunt/hunt-switch.ts). No hotspot on the PC.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
    ArrowSquareOutIcon,
    CaretLeftIcon,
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
    StopCircleIcon,
} from "@phosphor-icons/react";
import * as RadixPopover from "@radix-ui/react-popover";
import { jamMenit, menitBerjalan, postJson, useTick } from "../../lib/app";
import { durasiSesi } from "../../lib/schedule/timetable";
import { tautanPerburuan } from "../../lib/hunt/hunt";
import { HOST_KUIS, bukaKuis, tautanKuis } from "../../lib/quiz/links";
import JaringanHunt from "../server/JaringanHunt";
import BeaconHunt from "../server/BeaconHunt";
import TokenAsisten from "../server/TokenAsisten";
import type { Lang } from "../../lib/language";
import { modulLabel } from "../../lib/labels";
import type { Strings } from "./strings";
import type { ServerState } from "./data";
import { isOnline, type SesiRunning } from "./types";
import { prepHref } from "../../lib/session/preparation";
import SlidesDialog, { useSlides } from "../shell/SlidesDialog";
import { R } from "./runStrings";
import { BAND } from "./bandStrings";
import { ROOM } from "./roomStrings";
import AbsensiAsisten, { AbsensiTombol } from "./AbsensiAsisten";
import type { HadirSlotState } from "./useHadirSlot";
import { selisihJam } from "../../lib/clock";
import UbahSesi from "./UbahSesi";
import Dialog, { DialogActions } from "../ui/Dialog";
import { hariTanggal } from "../../lib/console/band";
import { SisaWaktu, SisaJam, Perpanjang } from "./SessionTime";
import AnnounceDialog from "./AnnounceDialog";
import { useAkses, DeckForm, MoreRow, AccessPanel } from "./ModuleAccess";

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
    /** The session track and the session's Asisten codes. */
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

    // Off the slot: watch the session, but leave ending,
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
                                className="btn btn--ghost"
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
                                className={buruJalan ? "btn" : "btn btn--primary"}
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
                        <DialogActions
                            no={t.cancel}
                            onNo={() => setTanyaBuru(false)}
                            yes={buruJalan ? t.huntStop : t.huntStart}
                            onYes={() => void ubahBuru()}
                            busy={kirimBuru}
                            danger={buruJalan}
                        />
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

/** The band under the header while the Konsol's polls fail: since when, and Coba Sekarang. */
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
