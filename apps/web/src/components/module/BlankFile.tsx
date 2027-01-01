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
 *
 * Typing keeps its text: the input is controlled by `isi`, which is only
 * replaced by the group's saved answer when the blank is not focused and
 * holds no unchecked edit (terapkanDraft).
 */
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
    ArrowsOutSimpleIcon,
    CheckIcon,
    DownloadSimpleIcon,
    SidebarSimpleIcon,
    SparkleIcon,
} from "@phosphor-icons/react";
import type { BlankSegment, Segment } from "../../lib/blanks";
import { BLANK_MARK, detectLang, tokenize, type Token } from "../../lib/highlight";
import {
    isiKunciPapanSegments,
    needsPersonalization,
    personalizeJaringanSegments,
    personalizeSegments,
} from "../../lib/group-identity";
import { jaringanValid, type Jaringan } from "../../lib/jaringan";
import { usePerburuan } from "./HuntStep";
import type { Lang } from "../../lib/kelas";
import { C } from "./codeStrings";
import { openSignIn } from "../../lib/signin";
import { dengar } from "../../lib/siaran";
import { getJson, jamMenit, useSessionNow } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import { useAliranAtauTopik } from "../../lib/aliran-ruang";
import { soalKodePrefix } from "../../lib/blanks";
import { SALAH_UNTUK_BANTUAN, SALAH_UNTUK_BANTUAN1, SALAH_UNTUK_JAWABAN } from "../../lib/kode-jurnal";
import KodeTeks from "../ui/KodeTeks";
import { tampil as nomorTampil } from "../../lib/nomor-tampil";

export type CodeMode = "now" | "done" | "asisten";

export interface BerkasEntry {
    slug: string;
    judul: string;
    /** The sketch's file name, shown on the file switch (mockup p-module). */
    path?: string;
    segments: Segment[];
}

type Saved = Record<
    string,
    {
        isi: string;
        benar: boolean;
        saya?: boolean;
        oleh?: string | null;
        asisten?: boolean;
        salah?: number;
        pada?: string;
        kenapa?: string;
        bantuan?: string;
        bantuanKe?: number;
        bantuanJawaban?: string;
    }
>;

interface BlankState {
    isi: string;
    benar: boolean;
    /** A groupmate's correct answer (read only for this student). */
    teman: boolean;
    kenapa?: string;
    /** The hint its wrong tries opened (1 to 3), and from the third the
     *  group's answer (api/_lib/kode-aktif.ts bantuanUntuk). */
    bantuan?: string;
    bantuanKe?: number;
    bantuanJawaban?: string;
    salah: number;
    oleh?: string | null;
    pada?: string;
    checking: boolean;
    checkedIsi?: string;
}

/** What an Asisten sees around a blank (kunci's `bantu`). */
interface Bantu {
    kenapa: string;
    bantuan1: string;
    bantuan: string;
    bantuan3: string;
    juga: string[];
}

type St = "empty" | "ok" | "bad" | "peer" | "key";

type Item = { t: "tok"; tok: Token; text: string } | { t: "blank"; seg: BlankSegment };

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

function saveBlob(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function BlankFile(p: Props) {
    const { lang, mode, modul, file } = p;
    const t = C[lang];
    const berkas = file.slug;
    const blanks = useMemo(() => file.segments.filter((s): s is BlankSegment => s.kind === "blank"), [file.segments]);
    const nomors = useMemo(() => blanks.map((s) => s.nomor), [blanks]);
    const total = nomors.length;

    const [state, setState] = useState<Record<number, BlankState>>(() =>
        Object.fromEntries(nomors.map((n) => [n, { isi: "", benar: false, teman: false, salah: 0, checking: false }])),
    );
    const stateRef = useRef(state);
    stateRef.current = state;
    const [loaded, setLoaded] = useState(mode === "asisten");
    const [lockedReason, setLockedReason] = useState<"masuk" | "sesiBerubah" | "terkunci" | null>(null);
    const locked = lockedReason !== null;
    const [segments, setSegments] = useState<Segment[]>(file.segments);
    // Module 4: the network the sketch is for, from the group's draft answer
    const [jaringanDraft, setJaringanDraft] = useState<Jaringan | null>(null);
    const [grup, setGrup] = useState<number | null>(null);
    const [kunci, setKunci] = useState<Record<string, string> | null>(null);
    const [bantu, setBantu] = useState<Record<string, Bantu>>({});
    const [target, setTarget] = useState<number | null>(null);
    const [flash, setFlash] = useState<number[]>([]);
    const [lastPeer, setLastPeer] = useState<{
        nomor: number;
        oleh: string | null;
        asisten?: boolean;
    } | null>(null);
    const fokus = useRef<number | null>(null);
    const mounted = useRef(true);
    const flashTimer = useRef<number | undefined>(undefined);
    const box = useRef<HTMLDivElement | null>(null);

    const readOnly = mode !== "now" || locked || (p.wakil !== undefined && !p.wakil.own);

    /** Merges the group's saved answers, never over a blank being typed in;
     *  tries, hints and who filled it always follow. */
    function terapkanDraft(saved: Saved, tandai = false) {
        const next = { ...stateRef.current };
        const berubah: number[] = [];
        let peer: { nomor: number; oleh: string | null; asisten?: boolean } | null = null;
        let ubah = false;
        for (const [k, e] of Object.entries(saved ?? {})) {
            const nomor = Number(k);
            const lokal = next[nomor];
            if (!lokal) continue;
            const meta = {
                salah: e.salah ?? lokal.salah,
                bantuan: e.bantuan,
                bantuanKe: e.bantuanKe,
                bantuanJawaban: e.bantuanJawaban,
                oleh: e.oleh ?? null,
                pada: e.pada,
            };
            if (tandai && meta.bantuanKe && meta.bantuanKe > (lokal.bantuanKe ?? 0))
                toast(t.hintOpened(nomor, meta.bantuanKe), "warn");
            const editLokal = lokal.isi !== "" && lokal.isi !== (lokal.checkedIsi ?? "");
            if (fokus.current === nomor || editLokal || lokal.checking) {
                next[nomor] = {
                    ...lokal,
                    salah: meta.salah,
                    ...(meta.bantuanKe
                        ? {
                              bantuan: meta.bantuan,
                              bantuanKe: meta.bantuanKe,
                              bantuanJawaban: meta.bantuanJawaban,
                          }
                        : {}),
                };
                ubah = true;
                continue;
            }
            const teman = e.benar && e.saya === false;
            const sama = lokal.isi === e.isi && lokal.benar === e.benar && lokal.teman === teman;
            next[nomor] = {
                ...lokal,
                ...meta,
                isi: e.isi,
                benar: e.benar,
                teman,
                checkedIsi: e.isi,
                kenapa: e.benar ? (e.kenapa ?? lokal.kenapa) : undefined,
            };
            ubah = true;
            if (sama) continue;
            berubah.push(nomor);
            if (tandai && teman) peer = { nomor, oleh: e.oleh ?? null, asisten: e.asisten };
        }
        if (!ubah) return;
        stateRef.current = next;
        setState(next);
        if (peer) setLastPeer(peer);
        if (tandai && berubah.length) {
            setFlash(berubah);
            window.clearTimeout(flashTimer.current);
            flashTimer.current = window.setTimeout(() => mounted.current && setFlash([]), 1400);
        }
    }

    function onFail(kode: string | undefined) {
        if (kode === "sesi_berganti") {
            setLockedReason("sesiBerubah");
        } else if (kode === "modul_terkunci") setLockedReason("terkunci");
        else if (kode === "belum_masuk" || kode === "peran_salah") setLockedReason("masuk");
    }

    const wakilQs = p.wakil ? `&kelompok=${p.wakil.nomor}` : "";
    const draftUrl = `/api/modul/draft?modul=${modul}&berkas=${berkas}&lang=${lang}${wakilQs}`;

    async function muatUlang() {
        try {
            const d = await fetch(draftUrl).then((r) => r.json());
            if (!mounted.current) return;
            if (d.ok) {
                terapkanDraft(d.jawaban as Saved, true);
                if (jaringanValid(d.jaringan)) setJaringanDraft(d.jaringan);
            } else onFail(d.kode);
        } catch {
            // The next tick tries again.
        }
    }

    // The group's answers, once, then on a poll while the session runs.
    useEffect(() => {
        mounted.current = true;
        if (mode === "asisten") return;
        fetch(draftUrl)
            .then((r) => r.json())
            .then((d) => {
                if (!mounted.current) return;
                if (!d.ok) {
                    onFail(d.kode);
                    if (!d.kode || d.kode === "kelompok_tidak_diketahui") setLockedReason("masuk");
                    return;
                }
                terapkanDraft(d.jawaban as Saved);
                if (jaringanValid(d.jaringan)) setJaringanDraft(d.jaringan);
                const n = d.nomorKelompok;
                if (typeof n === "number") {
                    setGrup(n);
                    if (needsPersonalization(berkas)) {
                        try {
                            setSegments(personalizeSegments(berkas, file.segments, n));
                        } catch (err) {
                            console.error(err);
                        }
                    }
                }
            })
            .catch(() => mounted.current && setLockedReason("masuk"))
            .finally(() => mounted.current && setLoaded(true));
        return () => {
            mounted.current = false;
        };
    }, [modul, berkas, mode]);

    useEffect(() => {
        if (mode !== "now" || !loaded || locked) return;
        // A new code version shows at once.
        return dengar(["jurnal"], () => void muatUlang());
    }, [mode, loaded, locked, modul, berkas]);

    // A groupmate's answer: from the session room, which
    // brings only this group's (the topics stand in while it is down). A wrong
    // try lands in place from the message; a right one, or the try that opens
    // the written hint, asks for the draft, which carries the explanation and
    // the hint the room never does (each ask is a Vercel request per groupmate).
    const sesiNow = useSessionNow(mode === "now");
    useAliranAtauTopik(
        { ruang: "sesi", sesiId: sesiNow.data?.id ?? null },
        ["jawaban"],
        ["jawaban"],
        (m) => {
            const d =
                m?.j === "jawaban"
                    ? (m.d as {
                          soal?: string;
                          isi?: string;
                          benar?: boolean;
                          salah?: number;
                          olehNama?: string;
                          pada?: string;
                      } | null)
                    : null;
            const nomor = Number(d?.soal?.split(".").pop());
            if (!d || d.benar || (d.salah ?? 0) >= SALAH_UNTUK_BANTUAN1 || !Number.isInteger(nomor))
                return void muatUlang();
            terapkanDraft(
                {
                    [nomor]: {
                        isi: d.isi ?? "",
                        benar: false,
                        oleh: d.olehNama ?? null,
                        salah: d.salah,
                        pada: d.pada,
                    },
                },
                true,
            );
        },
        mode === "now" && loaded && !locked,
        null,
        // A check on another file of the module changes nothing here.
        (m) => {
            const soal = (m.d as { soal?: unknown } | null)?.soal;
            return typeof soal !== "string" || soal.startsWith(soalKodePrefix(modul, berkas));
        },
    );

    // A Praktikan's file follows new text once loaded: a newly published
    // version, or the group's own pins (2026-10-12), with its group's lines.
    const awalSeg = useRef(file.segments);
    const awalGrup = useRef<number | null>(null);
    useEffect(() => {
        if (mode === "asisten") return;
        if (awalSeg.current === file.segments && awalGrup.current === grup) return;
        awalSeg.current = file.segments;
        awalGrup.current = grup;
        if (grup === null || !needsPersonalization(berkas)) return setSegments(file.segments);
        try {
            setSegments(personalizeSegments(berkas, file.segments, grup));
        } catch (err) {
            console.error(err);
            setSegments(file.segments);
        }
    }, [file.segments, grup, mode, berkas]);

    // An Asisten reads any group's file: its identity lines follow the pick.
    const lihat = mode === "asisten" ? (p.grupLihat ?? 1) : null;
    useEffect(() => {
        if (lihat === null) return;
        if (!needsPersonalization(berkas)) {
            setSegments(file.segments);
            return;
        }
        try {
            setSegments(personalizeSegments(berkas, file.segments, lihat));
        } catch (err) {
            console.error(err);
            setSegments(file.segments);
        }
    }, [lihat, berkas, file.segments]);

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

    async function check(nomor: number) {
        if (readOnly) return;
        const e = stateRef.current[nomor];
        if (!e || e.checking || e.teman) return;
        const isi = e.isi;
        if (isi.trim() === "" || isi === e.checkedIsi) return;
        setState((s) => ({ ...s, [nomor]: { ...s[nomor], checking: true } }));
        try {
            const d = await fetch("/api/modul/cek", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    modul,
                    berkas,
                    nomor,
                    jawaban: isi,
                    bahasa: p.bahasa,
                    lang,
                    ...(p.wakil ? { kelompok: p.wakil.nomor } : {}),
                }),
            }).then((r) => r.json());
            if (!d.ok) {
                // Not a verdict (an expired sign-in, a rejected request): the blank
                // stays unchecked rather than being marked wrong.
                onFail(d.kode);
                setState((s) => ({ ...s, [nomor]: { ...s[nomor], checking: false } }));
                return;
            }
            const sebelum = stateRef.current[nomor];
            if (!d.benar && d.bantuanKe && d.bantuanKe > (sebelum?.bantuanKe ?? 0))
                toast(t.hintOpened(nomor, d.bantuanKe), "warn");
            setState((s) => ({
                ...s,
                [nomor]: {
                    ...s[nomor],
                    checking: false,
                    benar: Boolean(d.benar),
                    teman: false,
                    kenapa: d.kenapa,
                    salah: typeof d.salah === "number" ? d.salah : s[nomor].salah,
                    ...(d.benar
                        ? { bantuan: undefined, bantuanKe: undefined, bantuanJawaban: undefined }
                        : d.bantuanKe
                          ? { bantuan: d.bantuan, bantuanKe: d.bantuanKe, bantuanJawaban: d.bantuanJawaban }
                          : {}),
                    checkedIsi: isi,
                },
            }));
            if (d.benar) {
                setLastPeer(null);
                setTarget(nomor);
            }
        } catch {
            setState((s) => ({ ...s, [nomor]: { ...s[nomor], checking: false } }));
        }
    }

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

    // Back online: send every answer typed while the network was gone (the
    // state keeps them; a failed send left them unchecked).
    const checkRef = useRef(check);
    checkRef.current = check;
    useEffect(() => {
        const on = () => {
            for (const [n, e] of Object.entries(stateRef.current))
                if (e && e.isi.trim() && e.isi !== e.checkedIsi && !e.teman) void checkRef.current(Number(n));
        };
        window.addEventListener("online", on);
        return () => window.removeEventListener("online", on);
    }, []);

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

    // Module 4: the group's board key fills HUNT_KEY as soon as the Asisten
    // has opened the hunt (the step's own data, so it follows Mulai at once).
    const perburuan = usePerburuan(mode === "now" && modul === 4, p.wakil?.nomor);
    const kunciPapan = perburuan.data?.kunciPapan ?? null;
    // An Asisten has no hunt of their own to read it from: the lab's setting.
    const jaringanAsisten = usePoll(
        () => getJson<{ jaringan?: unknown }>("/api/session/jaringan"),
        60_000,
        mode === "asisten" && modul === 4,
        ["server", "sesi"],
        0,
        "jaringan-blankfile",
    );
    const jaringan: Jaringan | null =
        [perburuan.data?.jaringan, jaringanDraft, jaringanAsisten.data?.jaringan].find(jaringanValid) ?? null;
    const tampil = useMemo(() => {
        try {
            const untukJaringan = jaringan ? personalizeJaringanSegments(berkas, segments, jaringan) : segments;
            return isiKunciPapanSegments(berkas, untukJaringan, kunciPapan);
        } catch (err) {
            console.error(err);
            return segments;
        }
    }, [berkas, segments, jaringan, kunciPapan]);

    // Colour the sketch once per template, then cut it into lines, each
    // knowing which blanks it holds.
    const lines = useMemo(() => {
        const full = tampil.map((s) => (s.kind === "text" ? s.text : BLANK_MARK)).join("");
        const tokens = tokenize(full, detectLang(full));
        const bl = tampil.filter((s): s is BlankSegment => s.kind === "blank");
        const out: Item[][] = [[]];
        let b = 0;
        for (const tok of tokens) {
            tok.text.split(BLANK_MARK).forEach((part, pc) => {
                if (pc > 0 && bl[b]) out[out.length - 1].push({ t: "blank", seg: bl[b++] });
                part.split("\n").forEach((piece, li) => {
                    if (li > 0) out.push([]);
                    if (piece) out[out.length - 1].push({ t: "tok", tok, text: piece });
                });
            });
        }
        return out;
    }, [tampil]);

    const lineOf = useMemo(() => {
        const m = new Map<number, number>();
        lines.forEach((items, i) => {
            for (const it of items) if (it.t === "blank") m.set(it.seg.nomor, i);
        });
        return m;
    }, [lines]);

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
                : `/api/modul/unduh?modul=${modul}&berkas=${berkas}&bahasa=${p.bahasa}${wakilQs}`;
        try {
            const r = await fetch(url);
            if ((r.headers.get("Content-Type") ?? "").includes("json")) {
                toast(t.downloadFirst, "warn");
                return;
            }
            const name = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") ?? "")?.[1];
            saveBlob(await r.blob(), name ?? berkas);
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
                                <span aria-hidden="true">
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

function toast(msg: string, tone: "ok" | "warn" | "danger") {
    window.Toast?.show(msg, tone);
}

type T = (typeof C)["id"];

/** A hint or the explanation, under the blank's line and in its detail. */
function Note({
    tone,
    label,
    text,
    jawaban,
    t,
}: {
    tone: "hint" | "ok";
    label: string;
    text: string;
    /** From the third wrong try: the answer. */ jawaban?: string;
    t?: T;
}) {
    return (
        <p className="knote" data-tone={tone}>
            <b>{label}</b> <KodeTeks teks={text} />
            {jawaban && t && (
                <>
                    {text ? " " : ""}
                    {t.answerIs}
                    <b className="kode-jawab">{jawaban}</b>
                </>
            )}
        </p>
    );
}

/** The picked blank: its state, who filled it, and the help it has earned. */
function BlankCard(p: {
    t: T;
    mode: CodeMode;
    n: number;
    st: St;
    kata: string;
    line: number;
    tip: string;
    e: BlankState | undefined;
    kunci: string | null;
    bantu: Bantu | undefined;
}) {
    const { t, n, st, e } = p;
    return (
        <section className="bdet" aria-live="polite">
            <div className="flex items-center justify-between gap-3">
                <h3>{t.blankTitle(n)}</h3>
                <span className="kst" data-st={st}>
                    {p.kata}
                </span>
            </div>
            <p className="small">{t.lineTip(p.line, p.tip)}</p>

            {p.mode === "asisten" ? (
                <>
                    {p.kunci !== null ? (
                        <p>
                            <b>{t.keyLabel}</b> <code className="mono">{p.kunci}</code>
                            {(p.bantu?.juga.length ?? 0) > 0 && (
                                <span className="small">
                                    {" "}
                                    {t.accepted}: <code className="mono">{p.bantu!.juga.join(", ")}</code>
                                </span>
                            )}
                        </p>
                    ) : (
                        <p className="small">{t.keysOff}</p>
                    )}
                    {p.kunci !== null && p.bantu?.kenapa && <Note tone="ok" label={t.explain} text={p.bantu.kenapa} />}
                    {([1, 2, 3] as const).map((k) => {
                        const teks = p.bantu?.[k === 1 ? "bantuan1" : k === 2 ? "bantuan" : "bantuan3"];
                        return teks ? <Note key={k} tone="hint" label={t.hintStudents(k)} text={teks} /> : null;
                    })}
                    {p.bantu && <p className="small">{t.hintStudentsAnswer}</p>}
                </>
            ) : (
                <>
                    {st === "bad" && e?.isi && (
                        <p className="small">
                            {t.lastAnswer}: <code className="mono">{e.isi}</code>
                        </p>
                    )}
                    {e?.oleh && e.pada && st !== "empty" && (
                        <p className="small">{t.filledBy(e.oleh, jamMenit(e.pada))}</p>
                    )}
                    {e?.benar ? (
                        e.kenapa && <Note tone="ok" label={t.explain} text={e.kenapa} />
                    ) : (
                        <>
                            {e?.bantuanKe ? (
                                <Note
                                    tone="hint"
                                    label={t.hintTier(e.bantuanKe)}
                                    text={e.bantuan ?? ""}
                                    jawaban={e.bantuanJawaban}
                                    t={t}
                                />
                            ) : (
                                p.mode === "now" && (
                                    <p className="small">
                                        {t.hintLocked(Math.max(1, SALAH_UNTUK_BANTUAN1 - (e?.salah ?? 0)))}
                                    </p>
                                )
                            )}
                            {p.mode === "now" && !!e?.bantuanKe && e.bantuanKe < 3 && (
                                <p className="small">
                                    {t.hintNext(
                                        Math.max(
                                            1,
                                            (e.bantuanKe === 1 ? SALAH_UNTUK_BANTUAN : SALAH_UNTUK_JAWABAN) -
                                                (e.salah ?? 0),
                                        ),
                                    )}
                                </p>
                            )}
                        </>
                    )}
                </>
            )}
        </section>
    );
}
