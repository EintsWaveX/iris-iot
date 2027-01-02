/**
 * One month of the panel's Kalender: every event a bar across its days, in lanes (lib/recruitment/calendar.ts). A day is a button that lists
 * its events beside the month. For whoever may change the calendar a bar is a button too: a click or Enter opens it, a mouse drags it by whole
 * days or pulls one of its ends, and Escape drops the drag. The caller owns what a drop does. On a phone the bars are only marks: one taps the day.
 */
import { useEffect, useMemo, useRef, useState, type PointerEvent as Tekan } from "react";
import { EnvelopeSimpleIcon, LockSimpleIcon, UsersThreeIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../lib/language";
import { addDays, daysBetween, layoutMonth } from "../../../lib/recruitment/calendar";
import type { RecEvent } from "../../../lib/recruitment/types";
import { judulAcara } from "../judul";
import { rentangAcara, tgl } from "../waktu";
import { CAAS } from "../caas/caasStrings";
import { AC } from "./acaraStrings";

type Warna = "kandidat" | "internal" | "umum";
export const warnaAcara = (e: Pick<RecEvent, "internal" | "kind">): Warna =>
    e.internal ? "internal" : e.kind === "announcement" ? "umum" : "kandidat";
const IK_WARNA = {
    kandidat: UsersThreeIcon,
    internal: LockSimpleIcon,
    umum: EnvelopeSimpleIcon,
} as const;

type Cara = "pindah" | "awal" | "akhir";
function geser(e: RecEvent, cara: Cara, n: number): RecEvent {
    const a = cara === "akhir" ? e.startsOn : addDays(e.startsOn, n),
        b = cara === "awal" ? e.endsOn : addDays(e.endsOn, n);
    // An end pulled past the other one stops on it: an event lasts at least a day.
    if (a <= b) return { ...e, startsOn: a, endsOn: b };
    return cara === "awal" ? { ...e, startsOn: e.endsOn } : { ...e, endsOn: e.startsOn };
}

/** The day under the pointer; a bar lies over its cells, so look through it. */
const hariDi = (x: number, y: number) =>
    document
        .elementsFromPoint(x, y)
        .find((el) => el.hasAttribute("data-date"))
        ?.getAttribute("data-date") ?? null;

export default function Bulan(props: {
    lang: Lang;
    events: readonly RecEvent[];
    bulan: string;
    hariIni: string;
    pilih: string | null;
    onPilih(d: string | null): void;
    bisa: boolean;
    /** A change is on its way: no new drag starts from what it is about to replace */ sibuk: boolean;
    onBuka(e: RecEvent): void;
    onGeser(e: RecEvent, startsOn: string, endsOn: string): void;
}) {
    const { lang, events, bulan, hariIni, pilih, bisa } = props;
    const t = AC[lang];
    const [seret, setSeret] = useState<RecEvent | null>(null);
    const lepas = useRef<(() => void) | null>(null);
    /** The click that ends a drag must not open the event; the keyboard's click (detail 0) always does. */
    const barusan = useRef(false);
    useEffect(() => () => lepas.current?.(), []);

    const tampil = useMemo(() => events.map((e) => (e.id === seret?.id ? seret : e)), [events, seret]);
    const pekan = useMemo(() => layoutMonth(tampil, bulan).weeks, [tampil, bulan]);

    function tekan(ev: Tekan<HTMLElement>, e: RecEvent) {
        barusan.current = false;
        // A finger scrolls the page; the dialog has the same dates.
        if (ev.button !== 0 || ev.pointerType === "touch" || props.sibuk) return;
        const d0 = hariDi(ev.clientX, ev.clientY);
        if (!d0) return;
        const cara = ((ev.target as HTMLElement).dataset.ujung ?? "pindah") as Cara;
        let kini = e;
        const gerak = (pe: PointerEvent) => {
            const d = hariDi(pe.clientX, pe.clientY);
            if (!d) return;
            kini = geser(e, cara, daysBetween(d0, d));
            if (kini.startsOn !== e.startsOn || kini.endsOn !== e.endsOn) barusan.current = true;
            setSeret(barusan.current ? kini : null);
        };
        const selesai = () => {
            window.removeEventListener("pointermove", gerak);
            window.removeEventListener("pointerup", jatuh);
            window.removeEventListener("pointercancel", selesai);
            window.removeEventListener("keydown", batal);
            lepas.current = null;
            setSeret(null);
        };
        const jatuh = () => {
            selesai();
            if (kini.startsOn !== e.startsOn || kini.endsOn !== e.endsOn) props.onGeser(e, kini.startsOn, kini.endsOn);
        };
        const batal = (ke: KeyboardEvent) => {
            if (ke.key === "Escape") selesai();
        };
        window.addEventListener("pointermove", gerak);
        window.addEventListener("pointerup", jatuh);
        window.addEventListener("pointercancel", selesai);
        window.addEventListener("keydown", batal);
        lepas.current = selesai;
    }

    return (
        <>
            <div className="pan-bln" data-seret={seret ? "" : undefined}>
                <div className="pan-bln__h" aria-hidden="true">
                    {CAAS[lang].kalender.hari.map((h) => (
                        <span key={h}>{h}</span>
                    ))}
                </div>
                {pekan.map((w) => (
                    <div
                        key={w.days[0].date}
                        className="grid grid-cols-7 gap-x-1 gap-y-1 min-h-26 max-tablet:min-h-14"
                        style={{ gridTemplateRows: `2rem repeat(${w.lanes}, auto) minmax(0.75rem, 1fr)` }}
                    >
                        {w.days.map((d, i) =>
                            d.inMonth ? (
                                <button
                                    key={d.date}
                                    type="button"
                                    className="pan-hari"
                                    style={{ gridColumn: i + 1 }}
                                    data-date={d.date}
                                    aria-current={d.date === hariIni ? "date" : undefined}
                                    aria-pressed={pilih === d.date}
                                    aria-label={[
                                        tgl(d.date, lang),
                                        ...tampil
                                            .filter((e) => e.startsOn <= d.date && d.date <= e.endsOn)
                                            .map((e) => judulAcara(e, lang)),
                                    ].join(", ")}
                                    onClick={() => props.onPilih(pilih === d.date ? null : d.date)}
                                >
                                    {Number(d.date.slice(8))}
                                </button>
                            ) : null,
                        )}
                        {w.bars.map((b) => {
                            const e = tampil.find((x) => x.id === b.eventId)!;
                            // The days of the neighbouring months are left empty, so a bar stops at the month's edge.
                            const kolom = w.days
                                .map((d, i) => (d.inMonth && i >= b.col && i < b.col + b.span ? i : -1))
                                .filter((i) => i >= 0);
                            if (!kolom.length) return null;
                            const k = warnaAcara(e),
                                Ikon = IK_WARNA[k],
                                nama = judulAcara(e, lang);
                            const isi = (
                                <>
                                    <Ikon aria-hidden="true" />
                                    <span>{nama}</span>
                                </>
                            );
                            const sama = {
                                className: "pan-bar",
                                "data-id": e.id,
                                "data-k": k,
                                style: {
                                    gridColumn: `${kolom[0] + 1} / span ${kolom.length}`,
                                    gridRow: b.lane + 2,
                                },
                            };
                            return bisa ? (
                                <button
                                    key={e.id}
                                    type="button"
                                    {...sama}
                                    data-seret={seret?.id === e.id ? "" : undefined}
                                    aria-label={`${nama}, ${rentangAcara(e, lang)}`}
                                    onPointerDown={(ev) =>
                                        tekan(
                                            ev,
                                            events.find((x) => x.id === e.id)!,
                                        )
                                    }
                                    onClick={(ev) =>
                                        (ev.detail === 0 || !barusan.current) &&
                                        props.onBuka(events.find((x) => x.id === e.id)!)
                                    }
                                >
                                    {b.startsHere && w.days[b.col].inMonth && <i data-ujung="awal" />}
                                    {isi}
                                    {b.endsHere && w.days[b.col + b.span - 1].inMonth && <i data-ujung="akhir" />}
                                </button>
                            ) : (
                                <span key={e.id} {...sama} aria-hidden="true">
                                    {isi}
                                </span>
                            );
                        })}
                    </div>
                ))}
            </div>
            <div className="pan-geser small" role="status">
                {seret && `${judulAcara(seret, lang)}: ${rentangAcara(seret, lang)}`}
            </div>
            <ul className="pan-kunci small" hidden={!!seret}>
                {(Object.keys(IK_WARNA) as Warna[]).map((k) => {
                    const Ikon = IK_WARNA[k];
                    return (
                        <li key={k}>
                            <span className="pan-bar" data-k={k}>
                                <Ikon aria-hidden="true" />
                            </span>
                            {t.jenis[k]}
                        </li>
                    );
                })}
            </ul>
        </>
    );
}
