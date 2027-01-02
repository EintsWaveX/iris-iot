/** How the tables are tied together, as a drawing: the chosen one with its neighbours, or all of them. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { ArrowsInIcon, KeyIcon, LinkSimpleIcon, MinusIcon, PlusIcon } from "@phosphor-icons/react";
import { sekitar, semua } from "./diagram";
import type { Tabel } from "./PohonTabel";

const batasi = (z: number, min = 0.2) => Math.min(1.5, Math.max(min, z));

export default function DiagramTabel({
    tabel,
    pilih,
    terkunci,
    onPilih,
}: {
    tabel: Tabel[];
    pilih: string;
    /** Unsaved cells: only the chosen table can be used. */
    terkunci: boolean;
    onPilih(nama: string): void;
}) {
    const [seluruh, setSeluruh] = useState(false);
    /** The table under the pointer: its lines stand out instead of the chosen one's. */
    const [sorot, setSorot] = useState<string | null>(null);
    const bingkai = useRef<HTMLDivElement>(null);
    const isi = useRef<HTMLDivElement>(null);
    const skala = useRef(1);
    const d = useMemo(() => (seluruh ? semua(tabel) : sekitar(tabel, pilih)), [tabel, seluruh, seluruh ? "" : pilih]);

    /** At this scale, with this point of the drawing in the middle; without one, the point that is there now. */
    const lihat = useCallback((z: number, x?: number, y?: number) => {
        const b = bingkai.current!;
        x ??= (b.scrollLeft + b.clientWidth / 2) / skala.current;
        y ??= (b.scrollTop + b.clientHeight / 2) / skala.current;
        skala.current = z;
        isi.current!.style.zoom = String(z);
        b.scrollTo(x * z - b.clientWidth / 2, y * z - b.clientHeight / 2);
    }, []);
    const paskan = useCallback(
        (min: number) => {
            const b = bingkai.current!;
            const t = d.kotak.find((k) => k.id === pilih);
            const z = Math.min(1, batasi(Math.min(b.clientWidth / (d.w + 48), b.clientHeight / (d.h + 48)), min));
            lihat(z, t && t.x + t.w / 2 + 24, t && t.y + t.h / 2 + 24);
        },
        [d, pilih, lihat],
    );
    // A new drawing opens at a size whose names can be read, with the chosen table in the middle.
    useLayoutEffect(() => paskan(0.8), [d]);
    // Ctrl and the wheel, or two fingers on a touchpad. React's own wheel listener may not stop the page's zoom.
    useEffect(() => {
        const b = bingkai.current!;
        const roda = (e: WheelEvent) => {
            if (!e.ctrlKey) return;
            e.preventDefault();
            lihat(batasi(skala.current * Math.exp(-e.deltaY / 300)));
        };
        b.addEventListener("wheel", roda, { passive: false });
        return () => b.removeEventListener("wheel", roda);
    }, [lihat]);

    /** The mouse drags the drawing; a finger scrolls it by itself. */
    function geser(e: PointerEvent<HTMLDivElement>) {
        if (e.button || e.pointerType !== "mouse" || (e.target as Element).closest("button")) return;
        const b = e.currentTarget;
        const awal = { x: b.scrollLeft + e.clientX, y: b.scrollTop + e.clientY };
        b.setPointerCapture(e.pointerId);
        b.onpointermove = (m) => b.scrollTo(awal.x - m.clientX, awal.y - m.clientY);
        b.onlostpointercapture = () => (b.onpointermove = null);
    }

    const pusat = d.kotak.find((k) => k.nama === (sorot ?? pilih))?.nama ?? pilih;
    const nama = new Map(d.kotak.map((k) => [k.id, k.nama]));
    const kena = d.garis.map((g) => nama.get(g.dari) === pusat || nama.get(g.ke) === pusat);
    const dekat = new Set([pusat, ...d.garis.flatMap((g, i) => (kena[i] ? [nama.get(g.dari), nama.get(g.ke)] : []))]);
    return (
        <>
            <div className="zsh__sqlbar">
                <div className="seg" role="group" aria-label="Isi diagram">
                    {[false, true].map((x) => (
                        <button
                            key={String(x)}
                            type="button"
                            aria-pressed={seluruh === x}
                            onClick={() => setSeluruh(x)}
                        >
                            {x ? "Semua Tabel" : "Tabel Ini"}
                        </button>
                    ))}
                </div>
                <div className="acts ml-auto">
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-label="Perkecil"
                        onClick={() => lihat(batasi(skala.current / 1.25))}
                    >
                        <MinusIcon aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-label="Perbesar"
                        onClick={() => lihat(batasi(skala.current * 1.25))}
                    >
                        <PlusIcon aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-label="Paskan ke layar"
                        title="Paskan ke layar"
                        onClick={() => paskan(0.2)}
                    >
                        <ArrowsInIcon aria-hidden="true" />
                    </button>
                </div>
            </div>
            <div
                ref={bingkai}
                className="zsh__diagram"
                role="region"
                aria-label="Diagram tabel"
                tabIndex={0}
                onPointerDown={geser}
            >
                <div ref={isi} className="relative m-auto" style={{ width: d.w + 48, height: d.h + 48 }}>
                    <svg viewBox={`-24 -24 ${d.w + 48} ${d.h + 48}`} aria-hidden="true">
                        {d.garis.map((g, i) => (
                            <path key={i} d={g.d} data-terang={kena[i] || undefined} />
                        ))}
                    </svg>
                    {d.kotak.map((k) => (
                        <button
                            key={k.id}
                            type="button"
                            className="zsh__kotak"
                            style={{ left: k.x + 24, top: k.y + 24, width: k.w, height: k.h }}
                            aria-pressed={k.nama === pilih}
                            data-redup={(seluruh && !dekat.has(k.nama)) || undefined}
                            disabled={terkunci && k.nama !== pilih}
                            title={k.nama}
                            onClick={() => onPilih(k.nama)}
                            onPointerEnter={() => setSorot(k.nama)}
                            onPointerLeave={() => setSorot(null)}
                        >
                            <b>{k.nama}</b>
                            {k.kolom.map((c) => (
                                <span key={c.nama}>
                                    {c.kunci ? <KeyIcon aria-label="kunci" /> : <LinkSimpleIcon aria-hidden="true" />}
                                    {c.nama}
                                </span>
                            ))}
                            {k.sisa > 0 && <span>dan {k.sisa} kolom lain</span>}
                        </button>
                    ))}
                </div>
            </div>
            <p className="small">
                Garis berjalan dari tabel yang merujuk (kiri) ke tabel yang dirujuk (kanan). Tekan sebuah tabel untuk
                memilihnya; seret latar untuk bergeser, Ctrl dan roda tetikus untuk memperbesar.
            </p>
        </>
    );
}
