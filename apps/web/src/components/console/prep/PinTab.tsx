/** Pin Modul: each module's board and pins, with the constant each one sets; Atur Pin opens the board itself (module/PinDialog). */
import { useState } from "react";
import { PencilSimpleIcon } from "@phosphor-icons/react";
import { MODUL_NAMA } from "../../../lib/app";
import type { Lang } from "../../../lib/language";
import { modulLabel } from "../../../lib/labels";
import { PAPAN } from "../../../lib/module/boards";
import { angkaPin, gabungPin, papanModul, tautanSel } from "../../../lib/module/pin-code";
import PinDialog from "../../module/PinDialog";
import { kindOf } from "../../module/PinDiagram";
import { ambilPin, usePin } from "../../module/usePin";
import Badge from "../../ui/Badge";
import StateView from "../../ui/StateView";
import { PIN } from "./berkasStrings";
import { PS } from "./persiapanStrings";
import { TS } from "./tabStrings";
import { useBolehJadwal } from "./TanpaHak";

export default function PinTab({ lang }: { lang: Lang }) {
    const t = PIN[lang];
    const boleh = useBolehJadwal();
    const data = usePin();
    const [buka, setBuka] = useState<number | null>(null);
    if (!data) return <div className="h-96 rounded-card bg-surface-1 motion-safe:animate-pulse" aria-busy="true" />;
    // usePin answers an empty table when it could not load.
    if (!Object.keys(data.bawaan).length)
        return (
            <StateView
                kind="error"
                title={TS[lang].failTitle}
                body={PS[lang].failBody}
                action={
                    <button type="button" className="btn" onClick={() => void ambilPin(true)}>
                        {PS[lang].retry}
                    </button>
                }
            />
        );
    return (
        <section className="card" aria-labelledby="pin-h">
            <div className="card__head">
                <div>
                    <h2 id="pin-h">{t.title}</h2>
                    <p className="small">{t.sub}</p>
                </div>
            </div>
            <div className="grid grid-cols-2 gap-4 max-desktop:grid-cols-1">
                {[1, 2, 3, 4].map((m) => {
                    const bawaan = data.bawaan[String(m)];
                    if (!bawaan) return null;
                    const simpan = data.pin[String(m)] ?? null;
                    const baris = gabungPin(bawaan, simpan);
                    const papan = data.papan[String(m)] ?? papanModul(m);
                    return (
                        <article key={m} className="pincard" aria-label={`${modulLabel(m, lang)} ${MODUL_NAMA[m]}`}>
                            <div className="card__head">
                                <span className="acm__id">
                                    <span className="mbadge" data-m={m}>
                                        {modulLabel(m, lang)}
                                    </span>
                                    <b>{MODUL_NAMA[m]}</b>
                                    {simpan && <Badge tone="ok">{t.changed}</Badge>}
                                </span>
                                <span className="small">
                                    {[...new Set(papan.map((id) => PAPAN[id].nama))].join(" · ")}
                                </span>
                            </div>
                            <table>
                                <caption className="sr">{`${t.title} ${modulLabel(m, lang)}`}</caption>
                                <thead>
                                    <tr>
                                        <th scope="col">{t.part}</th>
                                        <th scope="col">{t.pin}</th>
                                        <th scope="col">{t.konst}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {bawaan.flatMap((row, r) =>
                                        row.map((_, k) => {
                                            if (k % 2 === 0 || !row[k - 1]) return null;
                                            const v = baris[r]![k]!;
                                            const kode = tautanSel(m, r, k);
                                            return (
                                                <tr key={`${r}:${k}`}>
                                                    <th scope="row">{row[k - 1]}</th>
                                                    <td>
                                                        <span className="pinv mono" data-p={kindOf(v)}>
                                                            {v}
                                                        </span>
                                                    </td>
                                                    <td className="mono small">
                                                        {kode &&
                                                            (kode.jenis === "adc"
                                                                ? `ADC(${angkaPin(v) ?? "?"})`
                                                                : kode.nama)}
                                                    </td>
                                                </tr>
                                            );
                                        }),
                                    )}
                                </tbody>
                            </table>
                            <button type="button" className="btn" onClick={() => setBuka(m)}>
                                {boleh ? <PencilSimpleIcon aria-hidden="true" /> : null}
                                {boleh ? t.open : t.view}
                            </button>
                        </article>
                    );
                })}
            </div>
            {buka !== null && <PinDialog lang={lang} modul={buka} open onOpenChange={(o) => !o && setBuka(null)} />}
        </section>
    );
}
