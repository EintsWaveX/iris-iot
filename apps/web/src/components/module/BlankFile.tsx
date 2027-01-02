/**
 * One sketch of the Kode step (page 08b): the files with their counts, a row
 * per blank with its line and state, the picked blank's detail and the
 * download on the left; the code with its blanks on the right. Below 1280 or
 * widened the same parts stack around the code (`samping` false).
 *
 * Help around a blank, never its answer:
 * - its line's comment, always;
 * - the written hint (Celah.bantuan), once the group got it wrong twice;
 * - the explanation, once it is right.
 * Hints show under the blank's line too, so a phone sees them in place.
 *
 * Modes:
 * - now: a Praktikan in this module's session. Each blank is checked by
 *   the server on Enter or blur and saved either way; the group's answers
 *   arrive live, and a groupmate's correct blank turns read only in the
 *   group colour with their name under the code.
 * - done: the same Praktikan's answers afterwards, read only.
 * - asisten: no answers of their own. Show Answers (CodeStep) fills every
 *   blank with the key, served by /api/modul/kunci to Asisten only, with
 *   each blank's explanation; the hint the Praktikan get is always shown.
 *
 * A Praktikan's browser never holds a correct answer: every verdict comes
 * back from POST /api/modul/cek as a boolean and a "why" line.
 */
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
    ArrowsOutSimpleIcon,
    CheckIcon,
    DownloadSimpleIcon,
    SidebarSimpleIcon,
    SparkleIcon,
} from "@phosphor-icons/react";
import type { BlankSegment, Segment } from "../../lib/module/blanks";
import type { Lang } from "../../lib/language";
import { C } from "./codeStrings";
import BlankCard, { Note, type Bantu, type St } from "./BlankCard";
import { toast, useBlankAnswers, type CodeMode } from "./useBlankAnswers";
import { useSketchText } from "./useSketchText";
import { openSignIn } from "../../lib/signin";
import { tampil as nomorTampil } from "../../lib/session/group-number";
import { simpanBlob } from "../../lib/save-file";

export interface BerkasEntry {
    slug: string;
    judul: string;
    /** The sketch's file name, shown on the file switch. */
    path?: string;
    segments: Segment[];
}

/** Each file's blanks right of its total, for the module's steps. */
export const KODE_PROGRES = "iris:kode-progres";

interface Props {
    lang: Lang;
    mode: CodeMode;
    modul: number;
    /** The sketch's language track, for the download. */
    bahasa: "id" | "en";
    file: BerkasEntry;
    files: BerkasEntry[];
    onPick: (slug: string) => void;
    showKeys: boolean;
    /** Each file's blanks right so far; absent for an Asisten, who fills none. */
    progres?: Record<string, number>;
    /** The list and the detail stand beside the code instead of around it. */
    samping: boolean;
    /** Widens the code, or brings the side back; only where a side fits. */
    onLebar?: () => void;
    /** Opens Pin dan Skema. */
    onPins: () => void;
    /** Lihat Sebagai Praktikan: the group an Asisten acts for (own = full control). */
    wakil?: { nomor: number; own: boolean };
    /** An Asisten's pick of whose file to read (group identity lines, keys). */
    grupLihat?: number;
    /** The blank to open on (a deep link), instead of the first one to do. */
    awal?: number;
}

/** "Central/Client: Bluetooth Low Energy (ESP32)" to "Central/Client". */
function shortLabel(judul: string): string {
    return judul.split(":")[0].trim();
}

/** "modul2_websocket_esp32.ino" to "ESP32": the part that tells a module's two files apart. */
function namaPendek(f: BerkasEntry): string {
    const x = f.path?.split(".")[0].split("_").pop();
    if (!x) return shortLabel(f.judul);
    return /\d/.test(x) ? x.toUpperCase() : x[0].toUpperCase() + x.slice(1);
}

const jumlahBlank = (f: BerkasEntry) => f.segments.filter((x) => x.kind === "blank").length;

export default function BlankFile(p: Props) {
    const { lang, mode, modul, file } = p;
    const t = C[lang];
    const berkas = file.slug;
    const blanks = useMemo(() => file.segments.filter((s): s is BlankSegment => s.kind === "blank"), [file.segments]);
    const nomors = useMemo(() => blanks.map((s) => s.nomor), [blanks]);
    const total = nomors.length;

    const [kunci, setKunci] = useState<Record<string, string> | null>(null);
    const [bantu, setBantu] = useState<Record<string, Bantu>>({});
    const [target, setTarget] = useState<number | null>(null);
    const box = useRef<HTMLDivElement | null>(null);
    const answers = useBlankAnswers({
        ...{ lang, mode, modul, berkas, nomors, bahasa: p.bahasa, wakil: p.wakil },
        onRight: setTarget,
    });
    const { state, stateRef, setState, loaded, lockedReason, readOnly, flash, lastPeer, fokus, check } = answers;
    const locked = lockedReason !== null;
    // An Asisten reads any group's file: its identity lines follow the pick.
    const lihat = mode === "asisten" ? (p.grupLihat ?? 1) : null;
    const grup = answers.grup;
    const { lines, lineOf, jaringan, kunciPapan } = useSketchText({
        ...{ file, mode, modul, wakil: p.wakil, jaringanDraft: answers.jaringanDraft },
        grup: lihat ?? grup,
    });

    // The key, the explanation and the hint, for an Asisten.
    useEffect(() => {
        if (mode !== "asisten") return;
        let alive = true;
        fetch(`/api/modul/kunci?modul=${modul}&berkas=${berkas}&kelompok=${lihat ?? 1}&lang=${lang}`)
            .then((r) => r.json())
            .then((d) => {
                if (!alive) return; // another group was picked meanwhile
                if (d.ok) {
                    setKunci(d.kunci);
                    setBantu(d.bantu ?? {});
                } else if (p.showKeys) toast(t.keyError, "warn");
            })
            .catch(() => alive && p.showKeys && toast(t.keyError, "warn"));
        return () => {
            alive = false;
        };
    }, [mode, modul, berkas, lihat, lang]);

    const keys = mode === "asisten" && p.showKeys && kunci !== null;

    function stOf(n: number): St {
        if (mode === "asisten") return keys ? "key" : "empty";
        const e = state[n];
        if (!e || !e.isi || e.checkedIsi !== e.isi) return "empty";
        if (!e.benar) return "bad";
        return e.teman ? "peer" : "ok";
    }

    const adaBantuan = (n: number) => !state[n]?.benar && !!state[n]?.bantuanKe;

    const right = nomors.filter((n) => state[n]?.benar).length;
    const shownRight = mode === "asisten" ? (keys ? total : 0) : right;
    const complete = loaded && (mode === "asisten" ? keys || total === 0 : right === total);

    // The module's steps follow each file's count (ModuleSteps: Kode turns
    // green once every blank of every file is right).
    useEffect(() => {
        if (!loaded || mode === "asisten") return;
        window.dispatchEvent(new CustomEvent(KODE_PROGRES, { detail: { slug: file.slug, benar: right, total } }));
    }, [loaded, right, total, mode, file.slug]);

    // The first blank still to do is the line you start on.
    useEffect(() => {
        if (!loaded || target !== null) return;
        if (p.awal !== undefined && nomors.includes(p.awal)) {
            jump(p.awal, false);
            return;
        }
        const todo = nomors.find((n) => !stateRef.current[n]?.benar);
        const n = todo ?? nomors[0];
        if (n === undefined) return;
        // Its line comes into the code box; the page itself stays put.
        jump(n, false, false);
    }, [loaded]);

    // The code box's visible width, so notes under a line wrap inside it
    // while the code itself scrolls sideways.
    useEffect(() => {
        const el = box.current;
        if (!el || typeof ResizeObserver === "undefined") return;
        const ro = new ResizeObserver(() => el.style.setProperty("--code-vw", `${el.clientWidth}px`));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);

    /** Brings a blank into view: its line to the middle of the code box, the
     *  box sideways until the input shows, the page until the box shows. */
    function jump(n: number, focus = true, page = true) {
        setTarget(n);
        requestAnimationFrame(() => {
            const scroller = box.current;
            const el = scroller?.querySelector<HTMLElement>(`[data-blank="${n}"]`);
            const ln = el?.closest<HTMLElement>(".kline");
            if (!scroller || !el || !ln) return;
            scroller.scrollTop = Math.max(0, ln.offsetTop - scroller.clientHeight / 2 + 20);
            const er = el.getBoundingClientRect();
            const sr = scroller.getBoundingClientRect();
            if (er.right > sr.right - 24) scroller.scrollLeft += er.right - sr.right + 48;
            else if (er.left < sr.left + 56) scroller.scrollLeft -= sr.left + 56 - er.left;
            const r = scroller.getBoundingClientRect();
            // The code and the blank card beside it come in together, just under
            // the sticky bars (the grid's scroll-margin-top).
            if (page && (r.top < 80 || r.bottom > window.innerHeight))
                (scroller.closest(".kode7__grid") ?? scroller).scrollIntoView({
                    block: "start",
                    behavior: "smooth",
                });
            if (focus) el.querySelector("input")?.focus({ preventScroll: true });
        });
    }

    function step(from: number, dir: 1 | -1) {
        const i = nomors.indexOf(from);
        const n = nomors[i + dir];
        if (n !== undefined) jump(n);
    }

    async function download() {
        if (!complete) {
            toast(mode === "asisten" ? t.keysOff : t.downloadFirst, "warn");
            return;
        }
        const url =
            mode === "asisten"
                ? `/api/modul/kunci?modul=${modul}&berkas=${berkas}&unduh=1&bahasa=${p.bahasa}&kelompok=${lihat ?? 1}`
                : `/api/modul/unduh?modul=${modul}&berkas=${berkas}&bahasa=${p.bahasa}${p.wakil ? `&kelompok=${p.wakil.nomor}` : ""}`;
        try {
            const r = await fetch(url);
            if ((r.headers.get("Content-Type") ?? "").includes("json")) {
                toast(t.downloadFirst, "warn");
                return;
            }
            const name = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") ?? "")?.[1];
            simpanBlob(name ?? berkas, await r.blob());
        } catch {
            toast(t.keyError, "warn");
        }
    }

    function renderBlank(seg: BlankSegment) {
        const n = seg.nomor;
        const e = state[n];
        const s = stOf(n);
        const value = keys ? (kunci?.[n] ?? "") : (e?.isi ?? "");
        const width = Math.max(7, value.length + 3) + (s === "ok" ? 2 : 0);
        return (
            <span
                key={`b${n}`}
                className="gapin"
                data-st={s}
                data-blank={n}
                data-flash={flash.includes(n) ? "yes" : undefined}
                data-checking={e?.checking ? "yes" : undefined}
            >
                <input
                    type="text"
                    id={`blank-${berkas}-${n}`}
                    name={`blank-${berkas}-${n}`}
                    autoComplete="off"
                    autoCapitalize="off"
                    autoCorrect="off"
                    spellCheck={false}
                    aria-label={t.blank(n, seg.hint)}
                    placeholder={`(${n})`}
                    readOnly={readOnly || s === "peer"}
                    aria-invalid={s === "bad" || undefined}
                    style={{ width: `${width}ch` }}
                    value={value}
                    onFocus={() => {
                        fokus.current = n;
                        setTarget(n);
                    }}
                    onChange={(ev) => {
                        if (readOnly || s === "peer") return;
                        const isi = ev.target.value;
                        stateRef.current = { ...stateRef.current, [n]: { ...stateRef.current[n], isi } };
                        setState(stateRef.current);
                    }}
                    onBlur={() => {
                        if (fokus.current === n) fokus.current = null;
                        void check(n);
                    }}
                    onKeyDown={(ev) => {
                        if (ev.altKey && (ev.key === "ArrowDown" || ev.key === "ArrowUp")) {
                            ev.preventDefault();
                            step(n, ev.key === "ArrowDown" ? 1 : -1);
                        } else if (ev.key === "Enter") {
                            ev.preventDefault();
                            void check(n);
                        }
                    }}
                />
                {s === "ok" && <CheckIcon weight="bold" aria-hidden="true" />}
            </span>
        );
    }

    /** The notes under one blank's line: hints while it is open, the
     *  explanation on the line you are on once it is right. */
    function notes(n: number): ReactNode[] {
        const e = state[n];
        const out: ReactNode[] = [];
        if (mode === "asisten") {
            if (n !== target) return out;
            const b = bantu[n];
            if (b?.bantuan) out.push(<Note key="h" tone="hint" label={t.hintTier(2)} text={b.bantuan} />);
            if (keys && b?.kenapa) out.push(<Note key="k" tone="ok" label={t.explain} text={b.kenapa} />);
            return out;
        }
        if (e?.benar) {
            if (n === target && e.kenapa) out.push(<Note key="k" tone="ok" label={t.explain} text={e.kenapa} />);
            return out;
        }
        if (e?.bantuanKe)
            out.push(
                <Note
                    key="h"
                    tone="hint"
                    label={t.hintTier(e.bantuanKe)}
                    text={e.bantuan ?? ""}
                    jawaban={e.bantuanJawaban}
                    t={t}
                />,
            );
        return out;
    }

    const kataSt = (n: number) => {
        const x = stOf(n);
        return x === "ok" || x === "peer"
            ? t.stRight
            : x === "bad"
              ? t.stWrong(state[n]?.salah || 1)
              : x === "key"
                ? t.stKey
                : t.stEmpty;
    };
    const pilih = target !== null && nomors.includes(target) ? target : (nomors[0] ?? null);
    const pilihSeg = blanks.find((b) => b.nomor === pilih);
    const semua = p.files.reduce((x, f) => x + jumlahBlank(f), 0);
    const benar = p.files.reduce((x, f) => x + (p.progres?.[f.slug] ?? 0), 0);

    return (
        <div
            className="kode7__isi"
            style={grup ? ({ "--g": `var(--group-${nomorTampil(grup)})` } as CSSProperties) : undefined}
        >
            {/* "History, read only" is the page's own banner (ModuleSteps). */}
            {locked && (
                <div className="gbanner gbanner--warn" role="status">
                    <p>
                        {lockedReason === "sesiBerubah"
                            ? t.newSession
                            : lockedReason === "terkunci"
                              ? t.locked
                              : t.signIn}
                    </p>
                    {lockedReason !== "terkunci" && (
                        <button
                            type="button"
                            className="btn btn--small"
                            onClick={() => openSignIn(undefined, { ikut: lockedReason === "sesiBerubah" })}
                        >
                            {t.signInBtn}
                        </button>
                    )}
                </div>
            )}
            {modul === 4 && mode === "now" && !locked && (
                <div className="kode7__hunt small">
                    {jaringan && <p>{jaringan === "iris_iot" ? t.huntNetIrisIot : t.huntNetInternet}</p>}
                    <p>{kunciPapan ? t.huntKeyFilled : t.huntKeyLater}</p>
                </div>
            )}
            <div className="kode7__grid" data-samping={p.samping ? "" : undefined}>
                <aside className={p.samping ? "card" : undefined}>
                    <div className="kpick">
                        {p.files.length > 1 && (
                            <div className="seg" role="group" aria-label={t.file}>
                                {p.files.map((f) => (
                                    <button
                                        key={f.slug}
                                        type="button"
                                        aria-pressed={f.slug === berkas}
                                        title={shortLabel(f.judul)}
                                        onClick={() => p.onPick(f.slug)}
                                    >
                                        {namaPendek(f)}
                                        {p.progres && (
                                            <>
                                                {" "}
                                                <span className="n mono">
                                                    {p.progres[f.slug] ?? 0}/{jumlahBlank(f)}
                                                </span>
                                            </>
                                        )}
                                    </button>
                                ))}
                            </div>
                        )}
                        {p.progres && semua > 0 && (
                            <div className="kprog">
                                <span className="progress" aria-hidden="true">
                                    <i style={{ width: `${(benar / semua) * 100}%` }} />
                                </span>
                                <b>{t.progress(benar, semua)}</b>
                            </div>
                        )}
                    </div>
                    <ol className="gaps" aria-label={t.lines}>
                        {nomors.map((n) => (
                            <li key={n}>
                                <button
                                    type="button"
                                    aria-current={n === pilih ? "true" : undefined}
                                    onClick={() => jump(n)}
                                >
                                    <span className="gaps__n mono">({n})</span>{" "}
                                    <span className="small">{t.line((lineOf.get(n) ?? 0) + 1)}</span>{" "}
                                    <span className="kst" data-st={stOf(n)}>
                                        {mode !== "asisten" && adaBantuan(n) && <SparkleIcon aria-label={t.hint} />}
                                        {kataSt(n)}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ol>
                    {pilih !== null && pilihSeg && (
                        <BlankCard
                            t={t}
                            mode={mode}
                            n={pilih}
                            st={stOf(pilih)}
                            kata={kataSt(pilih)}
                            line={(lineOf.get(pilih) ?? 0) + 1}
                            tip={pilihSeg.hint}
                            e={state[pilih]}
                            kunci={keys ? (kunci?.[pilih] ?? "") : null}
                            bantu={bantu[pilih]}
                        />
                    )}
                    <div className="kkaki">
                        {mode !== "asisten" && total > 0 && (
                            <span className="small">{complete ? t.allRight : t.downloadLocked}</span>
                        )}
                        <span className="acts">
                            <button
                                type="button"
                                className={complete ? "btn btn--small btn--primary" : "btn btn--small"}
                                aria-disabled={!complete || undefined}
                                onClick={() => void download()}
                            >
                                <DownloadSimpleIcon aria-hidden="true" />
                                {t.download}
                            </button>
                            <button type="button" className="btn btn--small" onClick={p.onPins}>
                                {t.pins}
                            </button>
                        </span>
                    </div>
                </aside>
                <div className="kmain">
                    <div className="kmain__bar">
                        <b className="mono">{file.path ?? shortLabel(file.judul)}</b>
                        {mode === "now" && !locked && !complete && <span className="small">{t.keysHint}</span>}
                        {p.onLebar && (
                            <button
                                type="button"
                                className="icon-btn"
                                aria-label={p.samping ? t.widen : t.sideShow}
                                title={p.samping ? t.widen : t.sideShow}
                                onClick={p.onLebar}
                            >
                                {p.samping ? (
                                    <ArrowsOutSimpleIcon aria-hidden="true" />
                                ) : (
                                    <SidebarSimpleIcon aria-hidden="true" />
                                )}
                            </button>
                        )}
                    </div>
                    <div
                        className="codev"
                        ref={box}
                        tabIndex={0}
                        role="region"
                        aria-label={`${t.code}: ${shortLabel(file.judul)}`}
                        aria-busy={!loaded}
                    >
                        {lines.map((items, i) => {
                            const ks = items.flatMap((it) => (it.t === "blank" ? [it.seg.nomor] : []));
                            const bawah = ks.flatMap(notes);
                            return (
                                <Fragment key={i}>
                                    <div
                                        className="kline"
                                        data-n={i + 1}
                                        data-on={target !== null && ks.includes(target) ? "" : undefined}
                                    >
                                        <span>
                                            {items.map((it, j) =>
                                                it.t === "blank" ? (
                                                    renderBlank(it.seg)
                                                ) : it.tok.kind ? (
                                                    <span key={j} className={`tok--${it.tok.kind}`}>
                                                        {it.text}
                                                    </span>
                                                ) : (
                                                    <Fragment key={j}>{it.text}</Fragment>
                                                ),
                                            )}
                                            {items.length === 0 && " "}
                                        </span>
                                    </div>
                                    {bawah.length > 0 && <div className="kcat">{bawah}</div>}
                                </Fragment>
                            );
                        })}
                    </div>
                    {mode === "now" && lastPeer && (
                        <p className="kmain__kaki small" role="status">
                            <b>{t.peer}</b>{" "}
                            {lastPeer.oleh
                                ? t.peerBy(lastPeer.oleh, lastPeer.nomor)
                                : lastPeer.asisten
                                  ? t.peerAsisten(lastPeer.nomor)
                                  : t.peerSome(lastPeer.nomor)}
                        </p>
                    )}
                </div>
            </div>
            <span className="sr" role="status">
                {t.progress(shownRight, total)}
            </span>
        </div>
    );
}
