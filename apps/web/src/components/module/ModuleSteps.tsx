/**
 * The module page below its head (Phase 9 Stage 7, mockups m-browse and
 * p-module). Who is looking decides the steps:
 *
 * - browse (a guest, a Praktikan who has not done this module, or one
 *   whose session of another module is running):
 *   Module, Brief, Hands-on Practicum. The last one is a lock card (Sign In
 *   for a guest), or "Go to the practicum" for a Praktikan whose session of
 *   another module is running.
 * - now (a Praktikan in this module's running session) and asisten:
 *   Module, Brief, Setup, Code, Live. An Asisten also gets the access
 *   banner with its switch, and edits the Brief in place.
 * - done (a Praktikan who has done this module): the same five steps, read
 *   only, the last one being Captures and Scores.
 * - Lihat Sebagai Praktikan (`?lihat=N` from the Console, an Asisten on the
 *   running module): the five steps as group N sees them. The Asisten who
 *   holds N fills blanks, connects ports and captures for it; any other
 *   Asisten only looks.
 *
 * Phase 13 adds Tugas Pendahuluan after Ringkasan for anyone signed in
 * (TpStep.tsx): the week before's work, so it never locks and never waits.
 *
 * Module 4 adds a sixth step in a running session, Perburuan (ruled
 * 2026-10-04): the hand-off from the laptop to the phones for the LoRa
 * hunt, locked until the Asisten starts a session in the hunt's control
 * room, then the group's result.
 *
 * A Praktikan in the running session goes through the steps in order
 * (2026-10-12, useLangkah.ts): Persiapan Alat opens Kode, Kode opens Live.
 * The steps are cards that say how each stands (v2, 2026-12-22); nobody
 * else has an order to keep.
 *
 * The step is mirrored into ?step= so a step is bookmarkable, and
 * `iris:go-step` (detail: a step id) moves to it from anywhere on the page.
 * Each move is a history entry, so the browser's Back goes to the previous
 * step before it leaves the module (2026-10-07, user).
 */
import { hariJam, useTpSaya } from "../tp/shared";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import {
    CaretLeftIcon,
    CaretRightIcon,
    ClockCounterClockwiseIcon,
    EyeIcon,
    LockSimpleIcon,
    LockSimpleOpenIcon,
} from "@phosphor-icons/react";
import PdfViewer from "../ui/PdfViewer";
import Fade from "../ui/Fade";
import StateView from "../v2/StateView";
import CodeStep, { type CodeProps } from "./CodeStep";
import PinSchematic, { type PinData } from "./PinSchematic";
import SetupChecklist from "./SetupChecklist";
import LiveStep from "../live/LiveStep";
import { CaptureList, useTangkapan } from "../live/Capture";
import { useLangkah, type StepId } from "./useLangkah";
import StepCards, { type Keadaan } from "./v2/StepCards";
import { tetangga } from "../../lib/langkah-garis";
import { TP_MENUNGGU } from "../../lib/tp";
import { CV } from "../live/captureStrings";
import BriefStep from "./BriefStep";
import HuntStep, { Hari4, usePerburuan } from "./HuntStep";
import { H } from "./huntStrings";
import TpStep from "../tp/TpStep";
import { kunciPanel } from "../../lib/kunci-panel";
import { TPS } from "../tp/tpStrings";
import { getJson, href, tanggalPanjang, useMe, useSessionNow } from "../../lib/app";
import { getAksesState, type AksesState } from "../../scripts/modul-akses";
import { useProyektor } from "../../lib/proyektor";
import { setModuleAccess } from "../../lib/module-access";
import { modulLabel } from "../../lib/labels";
import type { Lang } from "../../lib/kelas";
import { NILAI_KOMPONEN } from "../../lib/nilai-komponen";
import { umpanDi } from "../../lib/praktikum-riwayat";
import { unduhSketsa } from "../../lib/unduh-sketsa";
import { DS } from "../dashboard/dashStrings";
import { DB } from "../dashboard/v2/dasborStrings";
import type { Praktikum } from "../dashboard/v2/jenis";
import Badge from "../v2/Badge";
import { M } from "./moduleStrings";
import { openSignIn } from "../../lib/signin";
import { dengar, useSegar } from "../../lib/siaran";
import { useAliranAtauTopik } from "../../lib/aliran-ruang";
import Switch from "../v2/Switch";

type Mode = "browse" | "now" | "done" | "asisten";
type Step = StepId;

interface Props {
    lang: Lang;
    modul: number;
    pdfUrl: string;
    pdfName: string;
    ringkasan: string[];
    permainan?: string[];
    fakta: string[];
    toolchain: { label: string; alat: string }[];
    perangkat: { nama: string; jumlah: string }[];
    persiapan: string[];
    pin: PinData;
    mcu: string;
    layers: ComponentProps<typeof LiveStep>["layers"];
    code: CodeProps;
}

/** Lihat Sebagai Praktikan: the group an Asisten views the page as. */
interface Wakil {
    nomor: number;
    /** This Asisten holds the group: full control. */
    own: boolean;
    sesiId: number;
    /** "Name (CODE)" of whoever holds it. */
    pemegang: string | null;
}

interface LabSaya {
    ok: boolean;
    sesi: { modul: number; kelompok: number; dari: number } | null;
    pegang?: number[];
    sesiId?: number;
    pemegang?: Record<string, string>;
}

/** `?lihat=N` for an Asisten: undefined while loading, null when it does not apply. */
function useWakil(modul: number, asisten: boolean, pro: number | null): Wakil | null | undefined {
    const [dariUrl] = useState(() =>
        typeof location === "undefined" ? NaN : Number(new URLSearchParams(location.search).get("lihat")),
    );
    // Projector mode shows the group the Asisten holds, without ?lihat=.
    const lihat = pro ?? dariUrl;
    const minta = asisten && Number.isInteger(lihat) && lihat >= 1;
    const [w, setW] = useState<Wakil | null | undefined>(undefined);
    // Asked again when the session or a group's holder changes (2026-10-07:
    // after the session ended or another Asisten took the group, the
    // projector kept the live session and acted as the group's holder).
    const [kali, setKali] = useState(0);
    useEffect(() => {
        if (!minta) return;
        return dengar(["sesi", "nilai"], () => setKali((n) => n + 1));
    }, [minta]);
    useEffect(() => {
        if (!minta) return;
        let alive = true;
        getJson<LabSaya>("/api/session/lab?saya=1")
            .then((d) => {
                if (!alive) return;
                const s = d.ok ? d.sesi : null;
                setW(
                    s && s.modul === modul && lihat > s.dari && lihat <= s.dari + s.kelompok && d.sesiId
                        ? {
                              nomor: lihat,
                              own: (d.pegang ?? []).includes(lihat),
                              sesiId: d.sesiId,
                              pemegang: d.pemegang?.[lihat] ?? null,
                          }
                        : null,
                );
            })
            .catch(() => alive && setW(null));
        return () => {
            alive = false;
        };
    }, [minta, modul, lihat, kali]);
    return minta ? w : null;
}

function stepFromUrl(steps: Step[]): Step | null {
    const s = new URLSearchParams(location.search).get("step") as Step | null;
    return s && steps.includes(s) ? s : null;
}

export default function ModuleSteps(p: Props) {
    const { lang, modul } = p;
    const t = M[lang];
    const me = useMe();
    const now = useSessionNow(me?.role === "praktikan");
    const [akses, setAkses] = useState<AksesState | null>(null);
    /** Null until it is read: loading or failing may not look like "not graded". */
    const [mine, setMine] = useState<Praktikum[] | null>(null);
    const [mineGagal, setMineGagal] = useState(false);

    useEffect(() => {
        if (me === undefined) return;
        const load = () => void getAksesState(true).then(setAkses);
        load();
        window.addEventListener("iris:akses-berubah", load);
        // Another Asisten opening a module, or a practicum ending (live updates).
        const lepas = dengar(["akses", "sesi"], () => void getAksesState(true, true).then(setAkses));
        return () => {
            window.removeEventListener("iris:akses-berubah", load);
            lepas();
        };
    }, [me]);

    const segarMine = useSegar(["sesi", "nilai"], me?.role === "praktikan");
    // My group's blank results come through the session room (other groups'
    // checks no longer refetch this page); the topic stands in when it's down.
    // At most every 30 s: a group checking blanks would otherwise refetch the
    // whole practicum list once per try, on every groupmate's page.
    const [segarJawab, setSegarJawab] = useState(0);
    const jawabTerakhir = useRef(0);
    const jawabTunda = useRef<ReturnType<typeof setTimeout> | null>(null);
    useAliranAtauTopik(
        { ruang: "sesi", sesiId: now.data?.id ?? null },
        ["jawaban"],
        ["jawaban"],
        () => {
            if (jawabTunda.current) return;
            const sisa = Math.max(0, jawabTerakhir.current + 30_000 - Date.now());
            jawabTunda.current = setTimeout(() => {
                jawabTunda.current = null;
                jawabTerakhir.current = Date.now();
                setSegarJawab((n) => n + 1);
            }, sisa);
        },
        me?.role === "praktikan",
    );
    useEffect(
        () => () => {
            if (jawabTunda.current) clearTimeout(jawabTunda.current);
        },
        [],
    );
    useEffect(() => {
        if (me?.role !== "praktikan") return;
        getJson<{ ok: boolean; praktikum: Praktikum[] }>("/api/session/mine")
            .then((d) => {
                setMineGagal(!d.ok);
                if (d.ok) setMine(d.praktikum);
            })
            .catch(() => setMineGagal(true));
    }, [me, segarMine, segarJawab]);

    const pro = useProyektor(me);
    const wakil = useWakil(modul, me?.role === "asisten", pro);
    const [lihatGagal] = useState(
        () => typeof location !== "undefined" && new URLSearchParams(location.search).has("lihat"),
    );
    const sesi = now.data;
    const mySession = me?.role === "praktikan" && sesi && sesi.milikSaya !== false ? sesi : null;
    // The moment their session ends, a Praktikan goes to its summary on the
    // Dasbor, as there (2026-10-22: they stayed on a step gone read-only).
    const jalan = useRef<number | null>(null);
    useEffect(() => {
        if (mySession && mySession.modul === modul) {
            jalan.current = mySession.id ?? null;
            return;
        }
        if (jalan.current === null || mySession || now.updatedAt === null) return;
        const id = jalan.current;
        jalan.current = null;
        // Not while they are putting a TP together or sending it (UnggahTp).
        if (document.documentElement.dataset.tpUnggah) return;
        location.assign(href(lang, `/dashboard?view=summary&session=${id}&ended=1`));
    }, [mySession?.id, mySession?.modul, now.updatedAt]);
    const loading =
        me === undefined ||
        akses === null ||
        wakil === undefined ||
        (me?.role === "praktikan" && now.updatedAt === null && now.errors === 0);

    const mode: Mode =
        me?.role === "asisten"
            ? wakil
                ? "now"
                : pro
                  ? "browse"
                  : "asisten"
            : mySession
              ? mySession.modul === modul
                  ? "now"
                  : "browse"
              : me?.role === "praktikan" && akses?.jurnal.includes(modul)
                ? "done"
                : "browse";

    const berburu = modul === 4 && mode === "now";
    // Phase 13: TP between Ringkasan and the practicum, for anyone signed in
    // (not the projector's Praktikan view, nor Lihat Sebagai Praktikan).
    const adaTp = !!me && !pro && !wakil;
    const tp: Step[] = adaTp ? ["tp"] : [];
    const steps: Step[] =
        mode === "browse"
            ? ["modul", "brief", ...tp, "praktikum"]
            : berburu
              ? ["modul", "brief", ...tp, "setup", "code", "live", "hunt"]
              : ["modul", "brief", ...tp, "setup", "code", "live"];
    const hunt = usePerburuan(berburu && !loading, wakil?.nomor);
    const keadaan = hunt.data?.aktif ? (hunt.data.keadaan ?? "tunggu") : "tunggu";

    const [step, setStep] = useState<Step>("modul");
    const [picked, setPicked] = useState(false);
    /** The closed step just pressed: why it stays shut is said while it does */
    const [ditekan, setDitekan] = useState<Step | null>(null);
    const label: Record<Step, string> = {
        modul: t.modul,
        brief: t.brief,
        tp: TPS[lang].tp,
        praktikum: t.praktikum,
        setup: t.setup,
        code: t.code,
        live: mode === "done" ? t.captures : t.live,
        hunt: H[lang].step,
    };
    // A Praktikan in this module's session goes through the steps in order.
    const urut = mode === "now" && me?.role === "praktikan" && !wakil;
    const tangkapanSaya = useTangkapan(modul, urut && !loading);
    const langkah = useLangkah({
        aktif: urut && !loading,
        sesiId: sesi?.id ?? null,
        modul,
        steps,
        step: picked ? step : null,
        persiapan: p.persiapan.length,
        berkas: p.code.berkas.map((f) => ({
            slug: f.slug,
            blanks: f.segments.filter((x) => x.kind === "blank").length,
        })),
        tangkapan: tangkapanSaya.rows ? tangkapanSaya.rows.length : null,
        huntSelesai: keadaan === "selesai",
    });
    // A Praktikan's TP opens with its window (2026-10-14): before that, and
    // while no window is set, the step is locked.
    const tpSaya = useTpSaya(adaTp && me?.role === "praktikan", modul);
    const tpM = tpSaya.data?.modul[0];
    const tpKunci = me?.role === "praktikan" && !!tpM && tpM.keadaan !== "buka" && tpM.keadaan !== "tutup";
    const tpAlasan = tpKunci ? TPS[lang].kunciTp(tpM?.jendela ? hariJam(tpM.jendela.buka, lang) : null) : null;
    const boleh = (s: Step) => (s === "tp" ? !tpKunci : !langkah || langkah.terbuka(s));
    // A link may name the TP before its window: the step then says when it opens.
    const bolehUrl = (s: Step) => s === "tp" || boleh(s);
    const awal: Step = langkah ? langkah.awal : mode === "now" ? "code" : "modul";
    // The first step to show: the URL's (when it is open), else the first
    // unfinished one for a Praktikan in the session (Code for anyone else in
    // it), else the module itself.
    useEffect(() => {
        if (loading || picked || (urut && !langkah?.siap)) return;
        setPicked(true);
        const dariUrl = stepFromUrl(steps);
        const s = dariUrl && bolehUrl(dariUrl) ? dariUrl : awal;
        setStep(s);
        // Kept in the address, so the first Back returns here and not to the first unfinished step.
        const url = new URL(location.href);
        url.searchParams.set("step", s);
        history.replaceState(history.state, "", url);
    }, [loading, picked, mode, langkah?.siap]);

    const go = (s: Step) => {
        if (!boleh(s)) return setDitekan(s);
        setDitekan(null);
        setStep(s);
        const url = new URL(location.href);
        if (url.searchParams.get("step") === s) return;
        url.searchParams.set("step", s);
        history.pushState(history.state, "", url);
    };

    // Back and Forward: the step the address now names, or the first step.
    useEffect(() => {
        if (loading) return;
        const on = () => {
            const s = stepFromUrl(steps);
            setDitekan(null);
            setStep(s && bolehUrl(s) ? s : awal);
        };
        window.addEventListener("popstate", on);
        return () => window.removeEventListener("popstate", on);
    }, [loading, steps.join(), awal]);

    useEffect(() => {
        const on = (e: Event) => {
            const s = (e as CustomEvent<string>).detail as Step;
            if (steps.includes(s)) {
                go(s);
                window.scrollTo({ top: 0, behavior: "smooth" });
            }
        };
        window.addEventListener("iris:go-step", on);
        return () => window.removeEventListener("iris:go-step", on);
    }); // every render: a kept `go` would still know the old locks

    if (loading) {
        return (
            <div className="modtunggu" aria-busy="true">
                <span />
                <span />
            </div>
        );
    }

    const done = mode === "done" ? mine?.find((x) => x.modul === modul) : undefined;
    // A TP not open yet is passed over by the way on.
    const { prev, next } = tetangga(steps, step, (s) => s === "tp" && tpKunci);
    const tertahan = !!next && !boleh(next);
    const pindah = (s: Step) => {
        go(s);
        if (!boleh(s)) return;
        document.querySelector(".stp")?.scrollIntoView({ block: "nearest" });
        document.getElementById(`step-${s}`)?.focus({ preventScroll: true });
    };
    const keadaanDi = (s: Step): Keadaan => {
        if (s === "tp")
            return tpKunci
                ? "wait"
                : tpM && (tpM.status === "nilai" || TP_MENUNGGU.includes(tpM.status))
                  ? "ok"
                  : "open";
        if (s === "praktikum") return "wait";
        if (s === "hunt")
            return keadaan === "selesai" ? "ok" : keadaan === "tunggu" || keadaan === "belum" ? "wait" : "now";
        if (mode === "done" || langkah?.selesai(s)) return "ok";
        if (!langkah) return "open";
        return !boleh(s) ? "lock" : s === langkah.awal ? "now" : "open";
    };
    const bisaIkut =
        me?.role === "praktikan" && sesi?.modul === modul && sesi.milikSaya === false && sesi.bisaIkut === true;
    const alasan = (s: Step): string => {
        const h = langkah?.penghalang(s);
        return s === "tp" && tpAlasan ? tpAlasan : h ? `${t.stepLocked(label[h])} ${t.stepNeed[h] ?? ""}`.trim() : "";
    };
    const pesan = ditekan && !boleh(ditekan) ? alasan(ditekan) : "";
    const kataDi = (s: Step): string | null => {
        if (s === "praktikum") return bisaIkut ? t.berjalan : t.stepState.lock;
        if (s === "hunt") return t.huntWord[keadaan] ?? null;
        if (s === "tp") {
            if (!tpM) return null;
            if (tpM.total !== null) return t.tpScore(tpM.total);
            return (
                tpKunci
                    ? TPS[lang].keadaan.belum
                    : TPS[lang].status[tpM.status === "belum" && tpM.keadaan === "tutup" ? "kosong" : tpM.status]
            ).toLowerCase();
        }
        if (mode === "done")
            return s !== "live" ? t.stepState.ok : done?.rataRata ? t.average(done.rataRata) : mine && t.waitScore;
        if (!langkah) return null;
        if (!boleh(s)) return t.stepState.lock;
        if (s === "setup") return t.dari(langkah.persiapan.n, langkah.persiapan.total);
        if (s === "code") return t.dari(langkah.kode.n, langkah.kode.total);
        if (s === "live") return tangkapanSaya.rows?.length ? t.capN(tangkapanSaya.rows.length) : t.capNone;
        return langkah.dibaca(s) ? t.dibaca : null;
    };

    const open = akses?.terbuka.includes(modul) ?? false;
    const canEdit = mode === "asisten" && me?.hak?.jadwal === true;

    return (
        <>
            {wakil && !pro && (
                <div className="gbanner" role="status">
                    <EyeIcon aria-hidden="true" />
                    <p>
                        <b>{wakil.own ? t.viewedOwn(wakil.nomor) : t.viewedOther(wakil.nomor)}</b>{" "}
                        <span>{wakil.own ? t.viewedOwnHint : t.viewedOtherHint(wakil.pemegang)}</span>
                    </p>
                    <a className="btn btn--small" href={href(lang, "/session")}>
                        {t.backToSession}
                    </a>
                </div>
            )}
            {mode === "asisten" && lihatGagal && (
                <p className="gbanner gbanner--warn" role="status">
                    <span>{t.viewedEnded}</span>
                </p>
            )}
            {mode === "asisten" && (
                <div className="gbanner modbar">
                    {open ? <LockSimpleOpenIcon aria-hidden="true" /> : <LockSimpleIcon aria-hidden="true" />}
                    <p>
                        <b>{open ? t.openStudents : t.lockedStudents}</b> <span>{t.seeAll}</span>
                    </p>
                    {/* Only who may change it gets the switch (the Jadwal right). */}
                    {me?.hak?.jadwal === true && (
                        <Switch
                            checked={open}
                            onChange={(on) => {
                                const v = on;
                                // The switch moves now; the reload after the save confirms it.
                                setAkses(
                                    (a) =>
                                        a && {
                                            ...a,
                                            terbuka: v ? [...a.terbuka, modul] : a.terbuka.filter((x) => x !== modul),
                                        },
                                );
                                void setModuleAccess(modul, v, lang);
                            }}
                            end
                        >
                            {t.access(modul)}
                        </Switch>
                    )}
                </div>
            )}
            {mode === "done" && (
                <div className="gbanner" role="status">
                    <ClockCounterClockwiseIcon aria-hidden="true" />
                    <p>
                        <b>{t.history}</b> {done && <span>{t.finishedOn(tanggalPanjang(done.tanggal, lang))}</span>}
                    </p>
                </div>
            )}

            {berburu && (
                <Hari4
                    lang={lang}
                    keadaan={keadaan}
                    proyektor={!!pro}
                    diSana={step === "hunt"}
                    onBuka={() => go("hunt")}
                />
            )}

            <StepCards
                label={t.steps}
                steps={steps}
                step={step}
                nama={label}
                keadaan={keadaanDi}
                kata={kataDi}
                tutup={(s) => !boleh(s)}
                onGo={go}
            />
            <p className="stp__msg small" role="status">
                {pesan}
            </p>

            <div id="modsteps-panel" role="tabpanel" aria-labelledby={`step-${step}`}>
                {/* The TP step keeps its state when the mode flips (a session starting or
            ending): a remount threw away the pages a Praktikan had picked or
            was sending. */}
                <Fade k={kunciPanel(step, mode)}>
                    {step === "modul" ? (
                        <PdfViewer url={p.pdfUrl} name={p.pdfName} lang={lang} shape="page" />
                    ) : step === "tp" ? (
                        <TpStep lang={lang} modul={modul} />
                    ) : step === "brief" ? (
                        <BriefStep
                            lang={lang}
                            modul={modul}
                            ringkasan={p.ringkasan}
                            permainan={p.permainan}
                            fakta={p.fakta}
                            toolchain={p.toolchain}
                            canEdit={canEdit}
                        />
                    ) : step === "praktikum" ? (
                        <Hands
                            lang={lang}
                            modul={modul}
                            guest={me === null}
                            sesiModul={mySession?.modul}
                            bisaIkut={bisaIkut}
                            riwayatTunggu={
                                me?.role === "praktikan" &&
                                !!akses?.diikuti.includes(modul) &&
                                !akses.jurnal.includes(modul)
                            }
                        />
                    ) : step === "setup" ? (
                        <Setup {...p} />
                    ) : step === "code" ? (
                        <CodeStep
                            lang={lang}
                            mode={mode === "browse" ? "done" : mode}
                            pin={p.pin}
                            mcu={p.mcu}
                            code={p.code}
                            wakil={wakil ?? undefined}
                        />
                    ) : step === "hunt" ? (
                        <HuntStep
                            lang={lang}
                            data={hunt.data}
                            gagal={hunt.errors > 0}
                            onCoba={hunt.refresh}
                            asisten={me?.role === "asisten" && !pro}
                        />
                    ) : mode === "done" ? (
                        <Done
                            lang={lang}
                            info={p.code}
                            done={done}
                            belum={mine ? null : mineGagal ? "gagal" : "muat"}
                            onCoba={() => setSegarJawab((n) => n + 1)}
                            umpan={
                                !!done && umpanDi((mine ?? []).filter((x) => x.status === "selesai")) === done.sesiId
                            }
                        />
                    ) : (
                        <LiveStep lang={lang} modul={modul} layers={p.layers} wakil={wakil ?? undefined} />
                    )}
                </Fade>
            </div>

            <div className="modnext">
                {prev ? (
                    <button type="button" className="linkbtn" onClick={() => pindah(prev)}>
                        <CaretLeftIcon aria-hidden="true" />
                        {t.prevStep(label[prev])}
                    </button>
                ) : (
                    <span />
                )}
                {next && (
                    <span className="modnext__go">
                        {tertahan && t.stepNeed[step] && <span className="small">{t.stepNeed[step]}</span>}
                        <button
                            type="button"
                            className={`btn btn--next ${!tertahan && langkah?.selesai(step) && step !== "modul" && step !== "brief" ? "btn--primary" : ""}`}
                            aria-disabled={tertahan || undefined}
                            onClick={() => pindah(next)}
                        >
                            {t.nextStep(label[next])}
                            <CaretRightIcon aria-hidden="true" />
                        </button>
                    </span>
                )}
            </div>
        </>
    );
}

function Setup(p: Props) {
    const t = M[p.lang];
    // Each tool once (Phase 21, f4), with what it is used for.
    const tools = [...new Set(p.toolchain.map((tc) => tc.alat))];
    return (
        <div className="modalat">
            <section className="card modbutuhk">
                <div className="card__head">
                    <h2>{t.whatYouNeed}</h2>
                </div>
                <ul className="modbutuh">
                    {p.perangkat.map((x) => (
                        <li key={`${x.nama}|${x.jumlah}`}>
                            <span>{x.nama}</span> <span className="small">{x.jumlah}</span>
                        </li>
                    ))}
                </ul>
                <div className="modlunak">
                    <span className="lbl">{t.software}</span>
                    {tools.map((a) => (
                        <p key={a}>
                            <b>{a}</b>{" "}
                            <span className="small">
                                {[...new Set(p.toolchain.filter((tc) => tc.alat === a).map((tc) => tc.label))].join(
                                    ", ",
                                )}
                            </span>
                        </p>
                    ))}
                </div>
            </section>
            <PinSchematic lang={p.lang} modul={p.modul} pin={p.pin} mcu={p.mcu} />
            <SetupChecklist lang={p.lang} modul={p.modul} items={p.persiapan} title={t.checklist} />
        </div>
    );
}

function Hands({
    lang,
    modul,
    guest,
    sesiModul,
    riwayatTunggu = false,
    bisaIkut = false,
}: {
    lang: Lang;
    modul: number;
    guest: boolean;
    sesiModul?: number;
    /** They did this practicum, but its history isn't open yet (2026-10-06). */
    riwayatTunggu?: boolean;
    /** This module's session is theirs and runs, but they signed in without
     *  joining it, e.g. only to look around (2026-10-07). */
    bisaIkut?: boolean;
}) {
    const t = M[lang];
    if (sesiModul && sesiModul !== modul)
        return (
            <StateView
                kind="forbidden"
                title={t.inSessionTitle(modulLabel(sesiModul, lang))}
                body={t.inSessionBody}
                action={
                    <a className="btn btn--primary" href={href(lang, `/modules/${sesiModul}?step=code`)}>
                        {t.goPracticum}
                    </a>
                }
            />
        );
    return (
        <StateView
            kind="forbidden"
            title={riwayatTunggu ? t.histTitle(modulLabel(modul, lang)) : t.lockedTitle(modulLabel(modul, lang))}
            body={
                guest
                    ? t.lockedBody
                    : riwayatTunggu
                      ? modul >= 4
                          ? t.histLast
                          : t.histBody(modulLabel(modul + 1, lang))
                      : t.lockedBodyP(modulLabel(modul, lang))
            }
            action={
                guest ? (
                    <button type="button" className="btn btn--primary" onClick={() => openSignIn()}>
                        {t.signIn}
                    </button>
                ) : (
                    <span className="acts">
                        <button
                            type="button"
                            className="btn"
                            onClick={() => window.dispatchEvent(new CustomEvent("iris:go-step", { detail: "modul" }))}
                        >
                            {t.readModule}
                        </button>
                        {bisaIkut && (
                            <button
                                type="button"
                                className="btn btn--primary"
                                onClick={() => openSignIn(undefined, { ikut: true })}
                            >
                                {t.joinSession}
                            </button>
                        )}
                    </span>
                )
            }
        />
    );
}

/** A module they did: what was sent of the scores, the feedback, the sketches and the journal's captures. */
function Done({
    lang,
    info,
    done,
    belum,
    onCoba,
    umpan,
}: {
    lang: Lang;
    info: { modul: number; berkas: { slug: string }[] };
    done?: Praktikum;
    /** The scores are not read yet, or could not be. */ belum: "muat" | "gagal" | null;
    onCoba: () => void;
    umpan: boolean;
}) {
    const d = DS[lang];
    const v = DB[lang];
    const cap = useTangkapan(info.modul, true);
    return (
        <div className="grid grid-cols-2 gap-5 max-desktop:grid-cols-1">
            <section className="card modnilai">
                <div className="card__head">
                    <h2>{d.nilaiH}</h2>
                    {done?.rataRata != null && (
                        <p className="das-rata10">
                            <b className="mono">{done.rataRata}</b> <span className="small">{d.rataSingkat}</span>
                        </p>
                    )}
                </div>
                {done?.skor ? (
                    <dl className="das-skor">
                        {NILAI_KOMPONEN.map((k) => (
                            <div key={k}>
                                <dt>{v.komponen[k]}</dt>
                                <dd className="mono">{done.skor?.[k] ?? "-"}</dd>
                            </div>
                        ))}
                    </dl>
                ) : belum === "muat" ? (
                    <span className="das-skel" aria-busy="true" />
                ) : belum ? (
                    <p className="small" role="alert">
                        {d.nilaiGagal}{" "}
                        <button type="button" className="linkbtn" onClick={onCoba}>
                            {d.coba}
                        </button>
                    </p>
                ) : (
                    <p className="small">{d.nilaiNanti}</p>
                )}
                <div className="endrow">
                    {done?.sudahUmpanBalik ? <Badge tone="ok">{d.umpanTerkirim}</Badge> : <span />}
                    <span className="acts">
                        <button
                            type="button"
                            className="btn"
                            onClick={() =>
                                void unduhSketsa(info, lang).then(
                                    (n) => n < info.berkas.length && window.Toast?.show(v.unduhGagal, "danger"),
                                )
                            }
                        >
                            {d.unduhSketsa}
                        </button>
                        {done && umpan && (
                            <a
                                className="btn btn--primary"
                                href={href(lang, `/dashboard?view=feedback&session=${done.sesiId}`)}
                            >
                                {d.beriUmpan}
                            </a>
                        )}
                    </span>
                </div>
            </section>
            <section className="card modcap">
                <div className="card__head">
                    <h2>{CV[lang].listTitle}</h2>
                </div>
                {cap.rows === null ? (
                    <div className="das-skel" aria-busy="true" />
                ) : (
                    <CaptureList lang={lang} modul={info.modul} rows={cap.rows} />
                )}
            </section>
        </div>
    );
}
