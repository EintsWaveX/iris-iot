/**
 * The module page's Code step.
 * One sketch at a time behind the file switch; both stay mounted so a
 * blank being typed in survives switching files. Pin dan Skema opens as a
 * sheet. From 1280 the editor can widen over the side column (remembered).
 * An Asisten gets Tampilkan Jawaban on top, and picks whose file to read: each group's file carries its own identity lines
 * (GROUP_ID, Module 4's sync word) and per-group answers.
 *
 * Mounted client:only (through ModuleSteps), so the first render already
 * knows the width and the saved dock state.
 *
 * The files come baked into the page (version 1); once ASO publish a newer
 * version, the published Praktikan files replace them (GET /api/modul/kode,
 * again whenever a version is published).
 *
 * A group that rewired its pins in a Pin dan Skema card (lib/module/group-pins.ts)
 * reads its own pins in the code; the blanks and their answers stay the
 * same, since a pin line never holds a blank.
 */
import { useEffect, useMemo, useState } from "react";
import { EyeIcon } from "@phosphor-icons/react";
import Dialog from "../ui/Dialog";
import type { PinData } from "./PinDiagram";
import PinSchematic from "./PinSchematic";
import BlankFile, { KODE_PROGRES, type BerkasEntry } from "./BlankFile";
import type { CodeMode } from "./useBlankAnswers";
import { useMinWidth } from "../../lib/hooks";
import { getJson, useSessionNow } from "../../lib/app";
import { KELOMPOK_DEFAULT } from "../../lib/schedule/timetable";
import { parseBlanks } from "../../lib/module/blanks";
import { useSiaran } from "../../lib/live/broadcast";
import { gabungPin, gantiPinTeks } from "../../lib/module/pin-code";
import { usePinGrup } from "../../lib/module/group-pins";
import { usePin } from "./usePin";
import type { Lang } from "../../lib/language";
import { C } from "./codeStrings";
import Switch from "../ui/Switch";

const LEBAR_KEY = "iris-code-lebar";

/** `?blank=<file slug>.<n>` (the Konsol's Open in Code): that file, that blank. */
function blankDariUrl(): { slug: string; nomor: number } | null {
    try {
        const m = /^([a-z0-9_]+)\.(\d+)$/.exec(new URLSearchParams(location.search).get("blank") ?? "");
        return m ? { slug: m[1], nomor: Number(m[2]) } : null;
    } catch {
        return null;
    }
}

export interface CodeProps {
    modul: number;
    bahasa: "id" | "en";
    berkas: BerkasEntry[];
}

interface Props {
    lang: Lang;
    mode: CodeMode;
    pin: PinData;
    mcu: string;
    code: CodeProps;
    /** Lihat Sebagai Praktikan: the group an Asisten acts for. */
    wakil?: { nomor: number; own: boolean; pemegang?: string | null };
}

interface KodeTerbit {
    ok: boolean;
    versi: number | null;
    /** A pin table changed in Persiapan: the served files carry its pins */
    pin?: boolean;
    berkas: { slug: string; templat: Record<"id" | "en", string> }[];
}

/** The module's files as published, over the baked ones. */
function useBerkasTerbit(code: CodeProps): BerkasEntry[] {
    const [berkas, setBerkas] = useState(code.berkas);
    const muat = () =>
        getJson<KodeTerbit>(`/api/modul/kode?modul=${code.modul}`)
            .then((d) => {
                if (!d.ok || (d.versi === null && !d.pin)) return;
                setBerkas(
                    code.berkas.map((f) => {
                        const t = d.berkas.find((b) => b.slug === f.slug)?.templat[code.bahasa];
                        return t === undefined ? f : { ...f, segments: parseBlanks(t) };
                    }),
                );
            })
            .catch(() => {});
    useEffect(() => void muat(), [code.modul, code.bahasa]);
    useSiaran(["kode", "presentasi"], muat);
    return berkas;
}

export default function CodeStep({ lang, mode, pin, mcu, code: baked, wakil }: Props) {
    const t = C[lang];
    const terbit = useBerkasTerbit(baked);
    // The group's own wiring over the module's pins
    const pinData = usePin();
    const grup = usePinGrup(baked.modul);
    const berkas = useMemo(() => {
        const bawaan = pinData?.bawaan[String(baked.modul)];
        if (!grup.baris || !bawaan) return terbit;
        const dari = gabungPin(bawaan, pinData?.pin[String(baked.modul)] ?? null);
        return terbit.map((f) => ({
            ...f,
            segments: f.segments.map((s) =>
                s.kind === "text" ? { ...s, text: gantiPinTeks(baked.modul, f.slug, s.text, dari, grup.baris!) } : s,
            ),
        }));
    }, [terbit, grup.baris, pinData, baked.modul]);
    const code = { ...baked, berkas };
    const wide = useMinWidth(1280, true);
    const [awal] = useState(blankDariUrl);
    const [active, setActive] = useState(
        awal && code.berkas.some((f) => f.slug === awal.slug) ? awal.slug : (code.berkas[0]?.slug ?? ""),
    );
    const [showKeys, setShowKeys] = useState(false);
    // An Asisten reads any group of this module's running session, else the usual five.
    const { data: kini } = useSessionNow(mode === "asisten");
    const berjalan = kini?.modul === baked.modul ? kini : null;
    const dari = berjalan?.kelompokDari ?? 0;
    const daftarGrup = Array.from({ length: berjalan?.jumlahKelompok ?? KELOMPOK_DEFAULT }, (_, i) => dari + i + 1);
    const [pilihGrup, setPilihGrup] = useState<number | null>(null);
    const grupLihat = pilihGrup !== null && daftarGrup.includes(pilihGrup) ? pilihGrup : daftarGrup[0];
    const [progres, setProgres] = useState<Record<string, number>>({});
    useEffect(() => {
        const on = (e: Event) => {
            const { slug, benar } = (e as CustomEvent<{ slug: string; benar: number }>).detail;
            setProgres((x) => (x[slug] === benar ? x : { ...x, [slug]: benar }));
        };
        window.addEventListener(KODE_PROGRES, on);
        return () => window.removeEventListener(KODE_PROGRES, on);
    }, []);
    const [lebar, setLebar] = useState(() => {
        try {
            return localStorage.getItem(LEBAR_KEY) === "1";
        } catch {
            return false;
        }
    });
    const [sheet, setSheet] = useState(false);

    function toggleLebar() {
        setLebar((v) => {
            try {
                localStorage.setItem(LEBAR_KEY, v ? "0" : "1");
            } catch {
                /* private mode: the toggle still works for this visit */
            }
            return !v;
        });
    }

    const panel = (
        // Not the v2 Dialog: the card opens the schematic viewer and Atur Pin, which would land under a native dialog.
        <div className="v2">
            <div className="modalat grid-cols-1">
                <PinSchematic lang={lang} modul={code.modul} pin={pin} mcu={mcu} />
            </div>
        </div>
    );
    return (
        <div className="kode7">
            {mode === "asisten" && (
                <div className="gbanner kkunci">
                    <Switch checked={showKeys} onChange={setShowKeys}>
                        <span>{t.showKeys}</span>
                    </Switch>
                    <span className="small">{t.keysOnly}</span>
                    <span className="lbl">{t.groupPick}</span>
                    <div className="seg" role="group" aria-label={t.groupPick}>
                        {daftarGrup.map((n) => (
                            <button
                                key={n}
                                type="button"
                                aria-pressed={n === grupLihat}
                                title={t.groupN(n)}
                                onClick={() => setPilihGrup(n)}
                            >
                                {n - dari}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            {wakil && !wakil.own && (
                <div className="gbanner" role="status">
                    <EyeIcon aria-hidden="true" />
                    <p>{wakil.pemegang ? t.viewOnly : t.viewOnlyFree}</p>
                </div>
            )}
            {code.berkas.map((f) => (
                <div key={f.slug} className="kode7__file" hidden={f.slug !== active}>
                    <BlankFile
                        lang={lang}
                        mode={mode}
                        modul={code.modul}
                        bahasa={code.bahasa}
                        file={f}
                        files={code.berkas}
                        onPick={setActive}
                        progres={mode === "asisten" ? undefined : progres}
                        showKeys={showKeys}
                        samping={wide && !lebar}
                        onLebar={wide ? toggleLebar : undefined}
                        onPins={() => setSheet(true)}
                        wakil={wakil}
                        grupLihat={grupLihat}
                        awal={awal?.slug === f.slug ? awal.nomor : undefined}
                    />
                </div>
            ))}
            <Dialog open={sheet} onClose={() => setSheet(false)} title={t.pins} size="sheet" lang={lang}>
                {panel}
            </Dialog>
        </div>
    );
}
