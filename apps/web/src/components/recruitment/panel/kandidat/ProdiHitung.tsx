/** The SUMMARY tab of the committee's sheet, kept live: who applied per prodi and where they stand. */
import type { Lang } from "../../../../lib/kelas";
import type { CandidateRow } from "../../../../lib/recruitment/types";
import Dialog from "../../../v2/Dialog";
import { PN } from "../panelStrings";
import { antreOf, KS, type Antre } from "./kandidatStrings";
import { Paged } from "../../../ui/Pager";

export default function ProdiHitung({ lang, rows, onClose }: { lang: Lang; rows: CandidateRow[]; onClose(): void }) {
    const k = KS[lang],
        nama = PN[lang].tambah.prodiNama;
    const prodi = [
        ...new Set(["te", "tt", "tb", ...rows.flatMap((c) => c.prodi ?? [])]),
        ...(rows.some((c) => !c.prodi) ? [null] : []),
    ];
    const isi = (di: CandidateRow[]) => {
        const n = (...a: Antre[]) => di.filter((c) => a.includes(antreOf(c))).length;
        return [
            di.length,
            n("menunggu"),
            n("revisi"),
            n("disetujui", "aktif"),
            di.filter((c) => c.potensiCut).length,
            n("berhenti", "mundur"),
        ];
    };
    const sel = (x: number[]) => x.map((v, i) => <td key={i}>{v}</td>);
    return (
        <Dialog open size="wide" onClose={onClose} title={k.byProdi} sub={k.prodiSub} lang={lang}>
            <Paged items={prodi} id="prodi" size={10} lang={lang}>
                {(hal) => (
                    <div className="tw11 pan-prodi" tabIndex={0} role="region" aria-label={k.byProdi}>
                        <table>
                            <thead>
                                <tr>
                                    {k.prodiCols.map((h) => (
                                        <th key={h} scope="col">
                                            {h}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {hal.map((p) => (
                                    <tr key={p}>
                                        <th scope="row">{p ? (nama[p] ?? p.toUpperCase()) : k.prodiNone}</th>
                                        {sel(isi(rows.filter((c) => c.prodi === p)))}
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr>
                                    <th scope="row">{k.total}</th>
                                    {sel(isi(rows))}
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                )}
            </Paged>
        </Dialog>
    );
}
