/** The cut line of a scored stage: how many or from what score, what that comes to, and proposing it to everyone at once. */
import type { PointerEvent } from "react";
import type { Lang } from "../../../../lib/language";
import { batangLolos } from "../../../../lib/recruitment/admission/cutting";
import type { CutRowView } from "../../../../lib/recruitment/types";
import Stepper from "../../../ui/Stepper";
import { S2 } from "../../s2Strings";
import { CS } from "./cutStrings";
import Switch from "../../../ui/Switch";

export interface Aturan {
    mode: "top" | "min";
    n: number;
    min: number;
    /** Who did not come fails */
    absen: boolean;
    /** Also over proposals already made */
    timpa: boolean;
}

const BATANG = 20;

/** Best first, or how many per twentieth of the scale. Pointer only: the stepper does the same by keyboard. */
function Batang({
    rows,
    aturan: a,
    skala,
    lolos,
    onPilih,
}: {
    rows: CutRowView[];
    aturan: Aturan;
    skala: number;
    lolos: ReadonlySet<number>;
    onPilih(bagian: number): void;
}) {
    const ada = rows.filter((r) => r.total !== null);
    if (!ada.length) return null;
    const kotak = Array.from({ length: BATANG }, () => 0);
    for (const r of ada) kotak[Math.min(BATANG - 1, Math.floor((r.total! / skala) * BATANG))]++;
    const puncak = Math.max(...kotak);
    const batang =
        a.mode === "top"
            ? ada.map((r) => ({ t: r.total! / skala, ya: lolos.has(r.id) }))
            : kotak.map((k, i) => ({ t: k / puncak, ya: batangLolos(i, a.min, skala, BATANG) }));
    const pilih = (e: PointerEvent<HTMLDivElement>) => {
        const b = e.currentTarget.getBoundingClientRect();
        onPilih(Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)));
    };
    return (
        <div
            className="pan-batang"
            aria-hidden="true"
            onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                pilih(e);
            }}
            onPointerMove={(e) => e.buttons === 1 && pilih(e)}
        >
            {batang.map((b, i) => (
                <i key={i} data-ya={b.ya || undefined} style={{ height: `${b.t ? Math.max(6, b.t * 100) : 0}%` }} />
            ))}
        </div>
    );
}

export default function Garis(p: {
    lang: Lang;
    /** Best first */
    rows: CutRowView[];
    aturan: Aturan;
    skala: number;
    /** Who the line lets through */
    lolos: ReadonlySet<number>;
    /** How many the button proposes */
    jumlah: number;
    bisa: boolean;
    ubah(a: Partial<Aturan>): void;
    onTerapkan(): void;
}) {
    const { lang, rows, aturan: a, skala, lolos, ubah } = p;
    const c = CS[lang],
        t = S2[lang].cut,
        langkah = skala > 1000 ? 50 : skala > 100 ? 10 : 1;
    const batas = a.mode === "top" && a.n > 0 ? rows.filter((r) => lolos.has(r.id)).at(-1)?.total : undefined;
    const sama = batas == null ? 0 : rows.filter((r) => lolos.has(r.id) && r.total === batas).length;
    return (
        <div className="grid gap-4 w-full">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <div className="seg" role="group" aria-label={t.mode}>
                    {(["top", "min"] as const).map((m) => (
                        <button key={m} type="button" aria-pressed={a.mode === m} onClick={() => ubah({ mode: m })}>
                            {t[m]}
                        </button>
                    ))}
                </div>
                {a.mode === "top" ? (
                    <Stepper
                        value={a.n}
                        min={0}
                        max={rows.length}
                        fmt={t.topFmt}
                        onChange={(n) => ubah({ n })}
                        lang={lang}
                    />
                ) : (
                    <Stepper
                        value={a.min}
                        min={0}
                        max={skala}
                        step={langkah}
                        onChange={(v) => ubah({ min: Math.max(0, Math.min(skala, v)) })}
                        lang={lang}
                    />
                )}
                <span role="status">
                    {a.mode === "top" && lolos.size > a.n ? c.tie(lolos.size, sama) : c.pass(lolos.size)}
                </span>
            </div>
            <Batang
                rows={rows}
                aturan={a}
                skala={skala}
                lolos={lolos}
                onPilih={(x) =>
                    ubah(
                        a.mode === "top"
                            ? { n: Math.ceil(x * rows.filter((r) => r.total !== null).length) }
                            : { min: Math.round((x * skala) / langkah) * langkah },
                    )
                }
            />
            {p.bisa && (
                <div className="acts">
                    <button type="button" className="btn" disabled={!p.jumlah} onClick={p.onTerapkan}>
                        {a.timpa ? c.applyAll(p.jumlah) : c.apply(p.jumlah)}
                    </button>
                    <details className="pan-lipat">
                        <summary>{c.options}</summary>
                        <Switch checked={a.absen} onChange={(on) => ubah({ absen: on })}>
                            {t.noShows}
                        </Switch>
                        <Switch checked={a.timpa} onChange={(on) => ubah({ timpa: on })}>
                            {t.replace(rows.filter((r) => r.proposal && !r.locked).length)}
                        </Switch>
                    </details>
                </div>
            )}
        </div>
    );
}
