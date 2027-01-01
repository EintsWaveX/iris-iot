/** Moving the ZSH panel: by its bar, by its edges, or with the buttons. While the mouse moves only the panel's own style changes;
 *  the state, and with it the page, follows when it is let go. */
import {
    useEffect,
    useRef,
    useState,
    type CSSProperties,
    type KeyboardEvent,
    type PointerEvent as TekanPointer,
    type RefObject,
} from "react";
import {
    CornersOutIcon,
    PictureInPictureIcon,
    SquareHalfBottomIcon,
    SquareHalfIcon,
    type Icon,
} from "@phosphor-icons/react";
import {
    bacaLetak,
    gayaSitus,
    jepret,
    keDalam,
    KUNCI_LETAK,
    tarik,
    tarikTepi,
    type Kotak,
    type Letak,
    type Mode,
    type Tepi,
} from "./letak";

const PILIHAN: { mode: Mode; nama: string; ikon: Icon }[] = [
    { mode: "penuh", nama: "Layar penuh", ikon: CornersOutIcon },
    { mode: "kiri", nama: "Sisi kiri", ikon: SquareHalfIcon },
    { mode: "kanan", nama: "Sisi kanan", ikon: SquareHalfIcon },
    { mode: "bawah", nama: "Sisi bawah", ikon: SquareHalfBottomIcon },
    { mode: "bebas", nama: "Jendela bebas", ikon: PictureInPictureIcon },
];
const TEPI: Tepi[] = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
const TEPI_SISI: Partial<Record<Mode, Tepi>> = { kiri: "e", kanan: "w", bawah: "n" };

function gaya({ mode, bagian, x, y, w, h }: Letak): CSSProperties {
    const b = `${bagian * 100}%`;
    const p = (n: number) => `${n}px`;
    const isi = {
        left: "0px",
        right: "0px",
        top: "0px",
        bottom: "0px",
        width: "auto",
        height: "auto",
    };
    if (mode === "kiri") return { ...isi, right: "auto", width: b };
    if (mode === "kanan") return { ...isi, left: "auto", width: b };
    if (mode === "bawah") return { ...isi, top: "auto", height: b };
    if (mode === "bebas") return { left: p(x), top: p(y), right: "auto", bottom: "auto", width: p(w), height: p(h) };
    return isi;
}

const jendela = () => [document.documentElement.clientWidth, window.innerHeight] as const;

/** Follows the pointer until it is let go; `gerak` hears of every move. */
function ikuti(e: TekanPointer, gerak: (m: PointerEvent) => void, lepas: (m: PointerEvent) => void) {
    const el = e.currentTarget as HTMLElement;
    const { pointerId } = e;
    el.setPointerCapture(pointerId);
    const henti = new AbortController();
    const { signal } = henti;
    const selesai = (m: PointerEvent) => {
        henti.abort();
        lepas(m);
    };
    el.addEventListener("pointermove", gerak, { signal });
    el.addEventListener("pointerup", selesai, { signal });
    el.addEventListener("pointercancel", selesai, { signal });
}

export function useLetak(panel: RefObject<HTMLElement | null>, buka: boolean, memilih: boolean) {
    const [simpan, setSimpan] = useState(() => bacaLetak(localStorage.getItem(KUNCI_LETAK)));
    const [[lebar, tinggi], setUkuran] = useState(jendela);
    const bayang = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const f = () => setUkuran(jendela());
        window.addEventListener("resize", f);
        return () => window.removeEventListener("resize", f);
    }, []);
    useEffect(() => localStorage.setItem(KUNCI_LETAK, JSON.stringify(simpan)), [simpan]);

    const hp = lebar < 700;
    let mode: Mode = hp && simpan.mode !== "bawah" ? "penuh" : simpan.mode;
    // The whole window leaves nothing to pick an element from.
    if (memilih && mode === "penuh") mode = "bawah";
    const letak: Letak = { ...simpan, ...keDalam(simpan, lebar, tinggi), mode };

    /** Also written to the element: back at the same place, React sees nothing to change. */
    const taruh = (l: Letak) => {
        Object.assign(panel.current!.style, gaya(l));
        if (bayang.current) bayang.current.hidden = true;
        setSimpan(l);
    };
    const atur = (m: Mode) => taruh({ ...letak, mode: m });

    function pegangBar(e: TekanPointer) {
        if (e.button || hp || (e.target as Element).closest("button, a, input")) return;
        const r = panel.current!.getBoundingClientRect();
        const [lb, tg] = jendela();
        // Out of a side it becomes its own size again, with the pointer at the same part of the bar.
        const awal: Kotak =
            mode === "bebas" ? letak : { ...letak, x: e.clientX - (letak.w * (e.clientX - r.x)) / r.width, y: r.y };
        let k: Kotak | null = null;
        ikuti(
            e,
            (m) => {
                const [dx, dy] = [m.clientX - e.clientX, m.clientY - e.clientY];
                if (!k && Math.hypot(dx, dy) < 6) return;
                k = keDalam({ ...awal, x: awal.x + dx, y: awal.y + dy }, lb, tg);
                Object.assign(panel.current!.style, gaya({ ...letak, ...k, mode: "bebas" }));
                const ke = jepret(m.clientX, m.clientY, lb, tg);
                const b = bayang.current!;
                b.hidden = !ke;
                if (ke) Object.assign(b.style, gaya({ ...letak, mode: ke }));
            },
            (m) => {
                if (k) taruh({ ...letak, ...k, mode: jepret(m.clientX, m.clientY, lb, tg) ?? "bebas" });
            },
        );
    }
    function pegangTepi(e: TekanPointer, tepi: Tepi) {
        if (e.button) return;
        const [lb, tg] = jendela();
        let l = letak;
        ikuti(
            e,
            (m) => {
                l =
                    mode === "bebas"
                        ? {
                              ...letak,
                              ...keDalam(tarik(letak, tepi, m.clientX - e.clientX, m.clientY - e.clientY), lb, tg),
                          }
                        : { ...letak, bagian: tarikTepi(mode, m.clientX, m.clientY, lb, tg) };
                Object.assign(panel.current!.style, gaya(l));
            },
            () => taruh(l),
        );
    }
    function geserTepi(e: KeyboardEvent) {
        const arah = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
        if (!arah || mode === "bebas") return;
        e.preventDefault();
        const b = letak.bagian + 0.05 * (mode === "kiri" ? arah : -arah);
        taruh({ ...letak, bagian: Math.min(0.75, Math.max(0.25, b)) });
    }

    const sisi = TEPI_SISI[mode];
    return {
        mode,
        atur,
        style: gaya(letak),
        bar: {
            onPointerDown: pegangBar,
            onDoubleClick: (e: { target: EventTarget }) =>
                !hp && !(e.target as Element).closest("button") && atur(mode === "penuh" ? "bebas" : "penuh"),
        },
        tombol: (
            <div className="seg zsh__letak" role="group" aria-label="Letak panel">
                {PILIHAN.map(({ mode: m, nama, ikon: Ikon }) => (
                    <button
                        key={m}
                        type="button"
                        data-letak={m}
                        aria-pressed={mode === m}
                        aria-label={nama}
                        onClick={() => atur(m)}
                    >
                        <Ikon aria-hidden="true" />
                    </button>
                ))}
            </div>
        ),
        tepi: (
            <>
                {mode === "bebas" &&
                    TEPI.map((t) => (
                        <span key={t} className="zsh__tepi" data-tepi={t} onPointerDown={(e) => pegangTepi(e, t)} />
                    ))}
                {sisi && (
                    <div
                        className="zsh__tepi"
                        data-tepi={sisi}
                        role="separator"
                        tabIndex={0}
                        aria-label="Ukuran panel"
                        aria-orientation={mode === "bawah" ? "horizontal" : "vertical"}
                        aria-valuemin={25}
                        aria-valuemax={75}
                        aria-valuenow={Math.round(letak.bagian * 100)}
                        onPointerDown={(e) => pegangTepi(e, sisi)}
                        onKeyDown={geserTepi}
                    />
                )}
            </>
        ),
        luar: (
            <>
                <style>{buka ? gayaSitus(mode, letak.bagian, lebar) : ""}</style>
                <div ref={bayang} className="zsh-jepret" aria-hidden="true" hidden />
            </>
        ),
    };
}
