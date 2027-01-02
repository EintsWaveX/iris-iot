/**
 * The module page below its head. Who is looking decides the steps:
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
 * Tugas Pendahuluan after Ringkasan for anyone signed in
 * (TpStep.tsx): the week before's work, so it never locks and never waits.
 *
 * Module 4 adds a sixth step in a running session, Perburuan: the hand-off from the laptop to the phones for the LoRa
 * hunt, locked until the Asisten starts a session in the hunt's control
 * room, then the group's result.
 *
 * A Praktikan in the running session goes through the steps in order: Persiapan Alat opens Kode, Kode opens Live.
 * The steps are cards that say how each stands; nobody
 * else has an order to keep.
 *
 * The step is mirrored into ?step= so a step is bookmarkable, and
 * `iris:go-step` (detail: a step id) moves to it from anywhere on the page.
 * Each move is a history entry, so the browser's Back goes to the previous
 * step before it leaves the module.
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
import CodeStep, { type CodeProps } from "./CodeStep";
import type { PinData } from "./PinDiagram";
import PinSchematic from "./PinSchematic";
import SetupChecklist from "./SetupChecklist";
import LiveStep from "../live/LiveStep";
import { useTangkapan } from "../live/Capture";
import { useLangkah, type StepId } from "./useLangkah";
import StepCards, { type Keadaan } from "./StepCards";
import { tetangga } from "../../lib/module/step-nav";
import { TP_MENUNGGU } from "../../lib/tp/tp";
import BriefStep from "./BriefStep";
import HuntStep, { Hari4, usePerburuan } from "./HuntStep";
import { H } from "./huntStrings";
import TpStep from "../tp/TpStep";
import { TPS } from "../tp/tpStrings";
import { getJson, href, tanggalPanjang, useMe, useSessionNow } from "../../lib/app";
import { getAksesState, type AksesState } from "../../scripts/modul-akses";
import { useProyektor } from "../../lib/session/projector";
import { setModuleAccess } from "../../lib/module/open-close";
import type { Lang } from "../../lib/language";
import { umpanDi } from "../../lib/session/practicum-history";
import type { Praktikum } from "../dashboard/jenis";
import { M } from "./moduleStrings";
import { dengar, useSegar } from "../../lib/live/broadcast";
import { useAliranAtauTopik } from "../../lib/live/session-room";
import Switch from "../ui/Switch";
import { useWakil } from "./useStandIn";
import { Hands, Done } from "./LastStep";

/**
 * The key of the module page's step panel (ModuleSteps' Fade). A new key
 * rebuilds everything inside, which is the fade between steps, but the TP
 * step holds a Praktikan's picked pages and a running send, so it must
 * not be rebuilt when the mode flips (their session starting or ending).
 */
export function kunciPanel(step: string, mode: string): string {
    return step === "tp" ? step : `${step}-${mode}`;
}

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
    // Dasbor, as there (They stayed on a step gone read-only).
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
    // TP between Ringkasan and the practicum, for anyone signed in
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
    // A Praktikan's TP opens with its window: before that, and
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
    // Each tool once, with what it is used for.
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
