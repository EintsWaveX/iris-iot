/** An examiner without the Penilaian right: the sheets they sent themselves, and whether the partner has sent too. */
import type { Lang } from "../../../../../../lib/kelas";
import type { IvLembarkuRow } from "../../../../../../lib/recruitment/iv-client";
import Pager, { NOUN, usePager } from "../../../../../ui/Pager";
import Badge from "../../../../../v2/Badge";
import StateView from "../../../../../v2/StateView";
import { IV } from "../../ivStrings";
import { PN } from "../../penilaianStrings";
import { tempat } from "./bantu";
import { NV } from "./nilaiKata";

export default function Lembarku({ lang, rows, buka }: { lang: Lang; rows: IvLembarkuRow[]; buka(id: number): void }) {
    const p = PN[lang],
        m = p.mine,
        pg = usePager(rows, { id: "lembarku", size: 20 });
    if (!rows.length)
        return (
            <div className="pan-kosong">
                <StateView kind="empty" title={m.title} body={m.empty} />
            </div>
        );
    return (
        <>
            <p className="small">{m.body}</p>
            <div className="tw11">
                <table className="tbl t11 pan-tbl">
                    <thead>
                        <tr>
                            <th>{NV[lang].caas}</th>
                            <th className="num">{m.cols.sheet}</th>
                            <th>{m.cols.verdict}</th>
                            <th>{m.cols.partner}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {pg.rows.map((r) => (
                            <tr key={r.id}>
                                <td className="who">
                                    <button type="button" className="row11" onClick={() => buka(r.id)}>
                                        <b>{r.nama}</b>
                                        <span className="small">{tempat(r, lang)}</span>
                                    </button>
                                </td>
                                <td className="total num">
                                    <b>{r.score}</b>
                                </td>
                                <td className="status">
                                    {r.verdict && (
                                        <Badge
                                            tone={({ lolos: "ok", ragu: "warn", cut: "danger" } as const)[r.verdict]}
                                        >
                                            {IV(lang).nilai.verdict[r.verdict]}
                                        </Badge>
                                    )}
                                </td>
                                <td>{r.others.length ? m.sent(r.others.join(", ")) : m.none}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <Pager pg={pg} noun={NOUN[lang].baris} lang={lang} />
        </>
    );
}
