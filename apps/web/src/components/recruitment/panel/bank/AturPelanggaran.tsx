/** Which violations count and how heavily, when a CaAs is warned, and what cut the points suggest. */
import { Fragment, type ReactNode } from "react";
import type { Lang } from "../../../../lib/language";
import type { ViolationRules } from "../../../../lib/recruitment/exam/types";
import { STRIKE_KINDS } from "../../../../lib/recruitment/exam/seat-lockdown";
import { BK } from "../tes/bank/bankStrings";
import type { Angka } from "./Atur";
import { BW } from "./bankKata";
import Switch from "../../../ui/Switch";

export default function AturPelanggaran({
    lang,
    v,
    set: simpan,
    kunci,
    angka,
    baris,
}: {
    lang: Lang;
    v: ViolationRules;
    set(v: ViolationRules): void;
    /** After the first real Start: text only */ kunci: boolean;
    angka: Angka;
    baris(nama: string, isi: ReactNode, kecil?: string): ReactNode;
}) {
    const t = BK[lang],
        a = BW[lang].atur;
    const set = (x: Partial<ViolationRules>) => simpan({ ...v, ...x });
    const persen = (n: number) => `${n}%`;
    /** The three warnings stay in order: moving one pushes the others along. */
    const ingat = (i: number, n: number) => {
        const w = [...v.warnAt] as [number, number, number];
        w[i] = n;
        for (let j = i + 1; j < 3; j++) w[j] = Math.max(w[j], w[j - 1] + 1);
        for (let j = i - 1; j >= 0; j--) w[j] = Math.min(w[j], w[j + 1] - 1);
        set({ warnAt: w });
    };
    return (
        <div className="pan-setel__dua">
            <section className="card">
                <h3>{a.langgar}</h3>
                <p className="small">{a.langgarIsi}</p>
                <ul className="pan-baris pan-setel__jenis">
                    {STRIKE_KINDS.map((k) => {
                        const r = v.kinds[k],
                            nama = t.vioKinds[k] ?? k,
                            ubah = (x: Partial<typeof r>) => set({ kinds: { ...v.kinds, [k]: { ...r, ...x } } });
                        return (
                            <li key={k}>
                                <Switch checked={r.counts} disabled={kunci} onChange={(on) => ubah({ counts: on })}>
                                    {nama}
                                </Switch>
                                {r.counts &&
                                    angka(nama, r.weight, [0, 5], (weight) => ubah({ weight }), { fmt: a.bobot })}
                            </li>
                        );
                    })}
                </ul>
            </section>
            <section className="card">
                <h3>{a.akibat}</h3>
                <p className="small">{a.akibatIsi}</p>
                <div className="pan-angka">
                    {([0, 1, 2] as const).map((i) => (
                        <Fragment key={i}>
                            {baris(
                                a.ingat[i],
                                angka(a.ingat[i], v.warnAt[i], [i + 1, 198 + i], (n) => ingat(i, n), {
                                    fmt: a.poinKe,
                                }),
                            )}
                        </Fragment>
                    ))}
                    {baris(
                        t.vioFree,
                        angka(t.vioFree, v.free, [0, 50], (free) => set({ free }), { fmt: a.poinN }),
                    )}
                    {baris(
                        t.vioStep,
                        angka(t.vioStep, v.step, [0, 50], (step) => set({ step, max: Math.max(v.max, step) }), {
                            fmt: (n) => (n ? persen(n) : t.vioNoCut),
                        }),
                    )}
                    {v.step > 0 &&
                        baris(
                            t.vioMax,
                            angka(t.vioMax, v.max, [v.step, 100], (max) => set({ max }), {
                                step: 5,
                                fmt: persen,
                            }),
                        )}
                    {baris(
                        a.simpanMaks,
                        angka(a.simpanMaks, v.capPerPart, [10, 500], (capPerPart) => set({ capPerPart }), {
                            step: 10,
                        }),
                    )}
                </div>
            </section>
        </div>
    );
}
