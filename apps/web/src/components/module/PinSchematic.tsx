/**
 * Pins and schematic, together: the interactive wiring diagram
 * (the board on the left, the parts on the right, one colour-coded wire per
 * pin row), the pin table beside it, and the real schematic image with a
 * pan and zoom viewer.
 *
 * - The diagram is generated from the module's own pin table, so it can
 *   never disagree with it: "DHT (DATA)" -> "GPIO16" becomes a wire from the
 *   board's GPIO16 to the DHT part's DATA pin. Tables with two column pairs
 *   (Module 1's Central and Peripheral) become two boards.
 * - Hover or focus a table row, or hover a wire, and both light up together;
 *   data wires carry a moving pulse.
 * - The schematic is the assistant's uploaded one when there is an active
 *   upload for this module (GET /api/presentasi/schematics), otherwise the
 *   one bundled with the site. Module 4 bundles none, so without an upload
 *   the schematic cell is left out. A Wokwi, Tinkercad or Canva link shows live in a frame instead.
 *
 * It answers two cards, the pins and the wiring; the Persiapan Alat step and
 * Kode's sheet lay them out (page 08b).
 *
 * The wiring has two views. Diagram is the drawing above;
 * Papan is the real board's two headers with draggable jumpers
 * (BoardJumper.tsx). It starts empty: every wire waits above its part
 * until it is plugged in, and a wire not plugged in keeps the module's pin
 * in the table and the code. A Praktikan in the running session wires it
 * for their group only: the table and the group's Kode step follow, the
 * module's own pins stay (lib/module/group-pins.ts). Anyone else can try it out
 * unsaved. An Asisten with the Jadwal right also gets Atur Pin, the pin
 * settings dialog that sets the module's pins for everyone (PinDialog.tsx).
 */
import { useEffect, useMemo, useState } from "react";
import {
    ArrowCounterClockwiseIcon,
    ArrowSquareOutIcon,
    ArrowsOutSimpleIcon,
    CaretDownIcon,
} from "@phosphor-icons/react";
import SchematicViewer from "../ui/SchematicViewer";
import { namaLayanan } from "../../lib/module/links";
import { getJson, dict, skemaBawaan, useMe } from "../../lib/app";
import { useTampil } from "../../lib/session/projector";
import type { Lang } from "../../lib/language";
import { dengar } from "../../lib/live/broadcast";
import { arahSel, gabungPin, papanModul, type BarisPin } from "../../lib/module/pin-code";
import { cekPad, labelPad, padDariLabel, PAPAN, type Pad, type Papan } from "../../lib/module/boards";
import { usePinGrup } from "../../lib/module/group-pins";
import { usePin } from "./usePin";
import BoardJumper from "./BoardJumper";
import PinDialog, { jumpersDari } from "./PinDialog";
import { PJ } from "./pinStrings";
import Badge from "../ui/Badge";
import Diagram, { type PinData, kindOf, boardsFrom } from "./PinDiagram";

const VIEW_KEY = "iris-pin-view";

const T = dict({
    id: {
        pins: "Pin dan Skema",
        wiring: "Rangkaian",
        schematic: "Skema asli",
        image: "Gambar",
        source: "Sumber skema",
        zoom: "Perbesar skema",
        uploaded: "Skema dari asisten",
        legend: { pwr: "Daya", gnd: "Ground", sig: "Sinyal" },
        hint: "Arahkan ke baris tabel atau kabel untuk menelusuri sambungannya.",
        board: "Papan",
        open: "Buka di tab baru",
    },
    en: {
        pins: "Pins and Schematic",
        wiring: "Wiring",
        schematic: "Actual schematic",
        image: "Image",
        source: "Schematic source",
        zoom: "Enlarge the schematic",
        uploaded: "Schematic from the assistant",
        legend: { pwr: "Power", gnd: "Ground", sig: "Signal" },
        hint: "Point at a table row or a wire to trace the connection.",
        board: "Board",
        open: "Open in a new tab",
    },
});

type Pilihan = { url: string; namaBerkas: string; bingkai?: boolean; jenis?: "berkas" | "tautan" };

type Skema = {
    ok: boolean;
    aktif: Record<string, Pilihan & { pilihan?: Pilihan[] }>;
    boleh: number[];
};

let skemaCache: Promise<Skema> | null = null;

function activeSchematics() {
    if (!skemaCache) {
        const kosong: Skema = { ok: false, aktif: {}, boleh: [] };
        skemaCache = getJson<Skema>("/api/presentasi/schematics")
            .then((d) => (d.ok ? d : kosong))
            .catch(() => kosong);
    }
    return skemaCache;
}

/** The module's schematic: the Asisten's upload or link when there is one,
 *  else the bundled image. With both an image and a link active,
 *  `pilihan` holds both and `pilih` switches between them. */
function useSchematic(modul: number): {
    src: string;
    uploaded: boolean;
    frame: boolean;
    gagal: () => void;
    pilihan: Pilihan[];
    idx: number;
    pilih: (i: number) => void;
} {
    const [pilihan, setPilihan] = useState<Pilihan[]>([]);
    const [idx, setIdx] = useState(0);
    const [rusak, setRusak] = useState<string | null>(null);
    const [bawaan, setBawaan] = useState("");
    useEffect(() => {
        let alive = true;
        const muat = () =>
            void activeSchematics().then((a) => {
                const hit = a.aktif[String(modul)];
                if (!alive) return;
                setBawaan(a.boleh.includes(modul) ? (skemaBawaan(modul) ?? "") : "");
                const list = hit ? (hit.pilihan ?? [hit]) : [];
                setPilihan(list);
                setIdx((i) => Math.min(i, Math.max(0, list.length - 1)));
            });
        muat();
        // An Asisten replacing or removing the schematic (live updates).
        const lepas = dengar(["presentasi"], () => {
            skemaCache = null;
            muat();
        });
        return () => {
            alive = false;
            lepas();
        };
    }, [modul]);
    const cur = pilihan[idx] ?? null;
    // An uploaded image that no longer loads falls back to the handbook's own.
    const pakai = cur && cur.url !== rusak ? cur : null;
    return {
        src: pakai ? pakai.url : bawaan,
        uploaded: !!pakai,
        frame: !!pakai?.bingkai,
        gagal: () => cur && setRusak(cur.url),
        pilihan,
        idx,
        pilih: setIdx,
    };
}

/**
 * Keeps an embedded Wokwi, Tinkercad or Canva frame from pulling the page to
 * itself. Such a frame takes focus when it finishes loading and the browser
 * scrolls the page to a focused frame, so a Praktikan scrolling Persiapan Alat
 * a little further down was thrown onto the simulator the moment the lazy
 * frame loaded. A scroll that is one big instant step,
 * with no wheel, key or touch just before it, is put back; scrolling the
 * person does (including smooth runs of small steps) is never touched.
 */
function useTahanLompat() {
    useEffect(() => {
        let masukan = 0; // when the person last scrolled, pressed a key or touched
        let y = window.scrollY;
        let waktu = performance.now();
        const tanda = () => {
            masukan = performance.now();
        };
        const gulir = () => {
            const kini = performance.now();
            const sekarang = window.scrollY;
            // One big step after a pause, not a run of small ones.
            const lompat = Math.abs(sekarang - y) > 240 && kini - waktu > 120;
            waktu = kini;
            if (lompat && kini - masukan > 400) window.scrollTo({ top: y, behavior: "instant" });
            else y = sekarang;
        };
        const jenis = ["wheel", "touchstart", "touchmove", "keydown", "pointerdown"] as const;
        for (const j of jenis) window.addEventListener(j, tanda, { passive: true, capture: true });
        window.addEventListener("scroll", gulir, { passive: true });
        return () => {
            for (const j of jenis) window.removeEventListener(j, tanda, { capture: true });
            window.removeEventListener("scroll", gulir);
        };
    }, []);
}

function BingkaiSkema({ src, title }: { src: string; title: string }) {
    useTahanLompat();
    return <iframe src={src} title={title} loading="lazy" allowFullScreen />;
}

/* ------------------------------------------------------------ the diagram */

/** The wires not plugged in keep the module's pins, unless one just plugged
 *  in took such a pin: that wire moves to the board's first free pin that
 *  suits it, so the table stays one the board can take. */
function geserTerhalang(
    modul: number,
    bawaan: BarisPin,
    baris: BarisPin,
    k: number,
    papan: Papan,
    dicolok: Set<string>,
): BarisPin {
    const out = baris.map((r) => [...r]);
    const gpio = (q: number) => {
        const x = padDariLabel(papan, out[q]?.[k] ?? "");
        return typeof x === "number" ? x : null;
    };
    out.forEach((_, q) => {
        if (dicolok.has(`${q}:${k}`)) return;
        const mine = gpio(q);
        if (mine === null) return;
        const bentrok = out.some((__, r) => r !== q && dicolok.has(`${r}:${k}`) && gpio(r) === mine);
        if (!bentrok) return;
        const dipakai = new Set<number>();
        out.forEach((__, r) => {
            const g = r === q ? null : gpio(r);
            if (g !== null) dipakai.add(g);
        });
        const arah = arahSel(modul, bawaan, q, k);
        const lain = [...papan.kiri, ...papan.kanan].find(
            (p): p is number => typeof p === "number" && cekPad(papan, p, arah, dipakai) === null,
        );
        if (lain !== undefined) out[q][k] = labelPad(papan, lain);
    });
    return out;
}

export default function PinSchematic({
    lang,
    modul,
    pin: pinBawaan,
    mcu,
}: {
    lang: Lang;
    modul: number;
    pin: PinData;
    mcu: string;
}) {
    const t = T[lang];
    const pj = PJ[lang];
    // Projector mode: no Asisten-only controls on the schematic.
    const me = useTampil(useMe());
    // The module's pins as set by the Asisten over this language's table
    // (names stay), then the group's own wiring over those.
    const data = usePin();
    const simpan = data?.pin[String(modul)] ?? null;
    const papanIds = data?.papan[String(modul)] ?? papanModul(modul);
    const grup = usePinGrup(modul);
    const dasar = useMemo(() => gabungPin(pinBawaan.baris, simpan), [pinBawaan, simpan]);
    const efektif = useMemo(
        () => (grup.baris ? gabungPin(pinBawaan.baris, grup.baris) : dasar),
        [pinBawaan, grup.baris, dasar],
    );
    const pin = useMemo(() => ({ ...pinBawaan, baris: efektif }), [pinBawaan, efektif]);
    const boards = useMemo(() => boardsFrom(pin, PAPAN[papanIds[0]]?.nama ?? mcu), [pin, mcu, papanIds.join()]);
    const [active, setActive] = useState<number | null>(null);
    const [lihat, setLihat] = useState<"diagram" | "papan">(() => {
        try {
            return localStorage.getItem(VIEW_KEY) === "diagram" ? "diagram" : "papan";
        } catch {
            return "papan";
        }
    });
    const pilihLihat = (v: "papan" | "diagram") => {
        setLihat(v);
        try {
            localStorage.setItem(VIEW_KEY, v);
        } catch {
            /* private mode: this visit keeps it */
        }
    };
    const [atur, setAtur] = useState(false);
    const bolehAtur = me?.role === "asisten" && me.hak?.jadwal === true;
    const diubah = (r: number, k: number) => efektif[r]?.[k] !== dasar[r]?.[k];
    const bawaanId = data?.bawaan[String(modul)] ?? null;
    const dasarId: BarisPin = bawaanId ? gabungPin(bawaanId, simpan) : dasar;

    // Every wire's pin cell ("row:column") on the boards, and those plugged in.
    const semuaSel = useMemo(() => {
        const out: string[] = [];
        papanIds.forEach((_, p) => {
            const k = p * 2 + 1;
            pinBawaan.baris.forEach((row, r) => {
                if (row[k - 1] && efektif[r]?.[k]) out.push(`${r}:${k}`);
            });
        });
        return out;
    }, [papanIds.join(), pinBawaan, efektif]);
    const dicolok = semuaSel.filter((c) => {
        const [r, k] = c.split(":").map(Number);
        return grup.terpasang(r, k);
    });

    /** Plugs one wire in (or moves it) for the group, or as a try out */
    async function pindah(p: number, row: number, pad: Pad) {
        const b = PAPAN[papanIds[p]];
        const k = p * 2 + 1;
        const lama = grup.baris ?? dasarId;
        const colok = new Set([...dicolok, `${row}:${k}`]);
        const baru = geserTerhalang(
            modul,
            bawaanId ?? dasarId,
            lama.map((r, i) => (i === row ? r.map((c, j) => (j === k ? labelPad(b, pad) : c)) : r)),
            k,
            b,
            colok,
        );
        const ok = await grup.simpan(baru, [...colok]);
        const comp = pinBawaan.baris[row]?.[p * 2] ?? "";
        if (ok) window.Toast?.show(pj.moved(comp, labelPad(b, pad)), "ok");
        else window.Toast?.show(pj.fail, "danger");
    }
    const [view, setView] = useState(false);
    const sch = useSchematic(modul);

    const table = (
        <table className="pintable">
            <caption className="sr">{pin.judul}</caption>
            <thead>
                <tr>
                    {pin.kolom.map((k, i) => (
                        <th key={i} scope="col">
                            {k}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {pin.baris.map((row, r) => (
                    <tr
                        key={r}
                        tabIndex={0}
                        data-on={active === r ? "yes" : undefined}
                        onMouseEnter={() => setActive(r)}
                        onMouseLeave={() => setActive(null)}
                        onFocus={() => setActive(r)}
                        onBlur={() => setActive(null)}
                    >
                        {row.map((c, i) => (
                            <td key={i} className={i % 2 ? "mono" : undefined}>
                                {i % 2 ? (
                                    <span
                                        className="pintable__pin"
                                        data-kind={kindOf(c)}
                                        data-changed={diubah(r, i) ? "yes" : undefined}
                                        title={diubah(r, i) ? `${dasar[r][i]} → ${c}` : undefined}
                                    >
                                        {c}
                                    </span>
                                ) : (
                                    c
                                )}
                            </td>
                        ))}
                    </tr>
                ))}
            </tbody>
        </table>
    );

    const legend = (
        <div className="wiring-legend" aria-hidden="true">
            {(["pwr", "gnd", "sig"] as const).map((k) => (
                <span key={k} data-kind={k}>
                    <i /> {t.legend[k]}
                </span>
            ))}
        </div>
    );

    const schematic = !sch.src ? null : sch.frame ? (
        <div className="schem-thumb schem-thumb--frame">
            <BingkaiSkema src={sch.src} title={`${t.uploaded} · ${pin.judul}`} />
            <span className="schem-thumb__bar">
                <span className="schem-thumb__title">{t.uploaded}</span>
                <a href={sch.src} target="_blank" rel="noopener noreferrer" aria-label={t.open}>
                    <ArrowSquareOutIcon size={16} aria-hidden="true" />
                </a>
            </span>
        </div>
    ) : (
        <button type="button" className="schem-thumb" onClick={() => setView(true)} aria-label={t.zoom}>
            <img src={sch.src} alt={pin.judul} loading="lazy" onError={sch.gagal} />
            <span className="schem-thumb__bar">
                <span className="schem-thumb__title">{sch.uploaded ? t.uploaded : t.schematic}</span>
                <ArrowsOutSimpleIcon size={16} aria-hidden="true" />
            </span>
        </button>
    );

    return (
        <>
            <section className="card pinsk">
                <div className="card__head">
                    <div>
                        <h2>{t.pins}</h2>
                        <p className="small">{pin.judul}</p>
                    </div>
                </div>
                <div className="overflow-x-auto">{table}</div>
                {pin.catatan.length > 0 && (
                    <ul className="m-0 pl-5 list-disc grid gap-1.5 text-muted">
                        {pin.catatan.map((c) => (
                            <li key={c} className="small">
                                {c}
                            </li>
                        ))}
                    </ul>
                )}
                {sch.pilihan.length > 1 && (
                    <div className="seg" role="group" aria-label={t.source}>
                        {sch.pilihan.map((p, i) => (
                            <button key={p.url} type="button" aria-pressed={sch.idx === i} onClick={() => sch.pilih(i)}>
                                {p.jenis === "tautan" ? namaLayanan(p.url) : t.image}
                            </button>
                        ))}
                    </div>
                )}
                {schematic}
            </section>
            <section className="card pinkit">
                <div className="card__head">
                    <div className="flex flex-wrap items-center gap-3">
                        <h2>{t.wiring}</h2>
                        {grup.baris && lihat === "papan" && (
                            <Badge tone="warn">{grup.grup ? pj.yours : pj.yoursTry}</Badge>
                        )}
                    </div>
                    <div className="acts">
                        {lihat === "papan" && grup.boleh && dicolok.length < semuaSel.length && (
                            <button
                                type="button"
                                className="btn btn--small"
                                onClick={async () => {
                                    if (await grup.simpan(grup.baris ?? dasarId, semuaSel))
                                        window.Toast?.show(pj.plugAllDone, "ok");
                                }}
                            >
                                {pj.plugAll}
                            </button>
                        )}
                        {lihat === "papan" && grup.baris && grup.boleh && (
                            <button
                                type="button"
                                className="btn btn--small"
                                onClick={async () => {
                                    if (await grup.simpan(null)) window.Toast?.show(pj.resetDone, "ok");
                                }}
                            >
                                <ArrowCounterClockwiseIcon aria-hidden="true" />
                                {pj.reset}
                            </button>
                        )}
                        {bolehAtur && (
                            <button type="button" className="btn btn--small" onClick={() => setAtur(true)}>
                                {pj.open}
                            </button>
                        )}
                        <div className="seg" role="group" aria-label={pj.viewLabel}>
                            {(["papan", "diagram"] as const).map((v) => (
                                <button key={v} type="button" aria-pressed={lihat === v} onClick={() => pilihLihat(v)}>
                                    {pj[v]}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
                {legend}
                <div className="pinkit__papan">
                    {lihat === "diagram"
                        ? boards.map((b) => (
                              <Diagram key={b.label} board={b} active={active} setActive={setActive} modul={modul} />
                          ))
                        : papanIds.map((id, p) => {
                              const kepala = /\((.*)\)/.exec(pin.kolom[p * 2] ?? "")?.[1];
                              return (
                                  <BoardJumper
                                      key={`${id}-${p}`}
                                      papan={PAPAN[id]}
                                      judul={
                                          papanIds.length > 1 && kepala
                                              ? `${PAPAN[id].nama} · ${kepala}`
                                              : PAPAN[id].nama
                                      }
                                      jumpers={jumpersDari(
                                          modul,
                                          pinBawaan.baris,
                                          pinBawaan.baris,
                                          efektif,
                                          p,
                                          grup.terpasang,
                                          dasar,
                                      )}
                                      modul={modul}
                                      active={active}
                                      setActive={setActive}
                                      t={pj}
                                      onMove={grup.boleh ? (row, pad) => void pindah(p, row, pad) : undefined}
                                  />
                              );
                          })}
                </div>
                {lihat === "papan" ? (
                    <details className="group">
                        <summary className="flex w-fit items-center gap-2.5 min-h-11 font-semibold cursor-pointer list-none">
                            {pj.howTo}
                            <CaretDownIcon
                                className="group-open:rotate-180 transition-transform"
                                size={18}
                                aria-hidden="true"
                            />
                        </summary>
                        <p className="small">{!grup.boleh ? pj.readHint : grup.grup ? pj.yoursHint : pj.tryHint}</p>
                    </details>
                ) : (
                    <p className="small">{t.hint}</p>
                )}
            </section>
            {bolehAtur && (
                <PinDialog
                    lang={lang}
                    modul={modul}
                    open={atur}
                    onOpenChange={setAtur}
                    nama={pinBawaan.baris}
                    kolom={pinBawaan.kolom}
                />
            )}
            {schematic && (
                <SchematicViewer open={view} onOpenChange={setView} src={sch.src} title={pin.judul} lang={lang} />
            )}
        </>
    );
}
