/** What the scores' table and its drawer both say about one CaAs. */
import { localeOf } from "../../../../../../lib/app";
import type { Lang } from "../../../../../../lib/language";
import type { IvNilaiRow } from "../../../../../../lib/recruitment/interview/client";
import Badge from "../../../../../ui/Badge";
import { hariSingkat, wib } from "../../../jadwal/bantu";
import { CK } from "../../catatanStrings";
import { IV } from "../../ivStrings";
import { NV } from "./nilaiKata";

/** One decimal, as v1 has it: 80,0 */
export const satu = (n: number | null, lang: Lang) =>
    n === null ? "–" : n.toLocaleString(localeOf(lang), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/** Did not come (or left): a case, and no sheet to go by */
export const absen = (r: IvNilaiRow) => !r.sheets.length && !!r.case?.status;
/** By name, not by number: who took a place after its sheet was sent is still to come. */
export const menunggu = (r: IvNilaiRow) => !absen(r) && r.waiting.length > 0;
export const tempat = (r: { room: string | null; startsAt: string | null }, lang: Lang) =>
    r.startsAt
        ? `${r.room} · ${hariSingkat(wib(r.startsAt).tanggal, lang)}, ${wib(r.startsAt).jam}`
        : NV[lang].tanpaJadwal;

/** The verdict or the case, with the red flag and the label of the notes */
export function Tanda({ lang, r }: { lang: Lang; r: IvNilaiRow }) {
    const w = IV(lang).nilai,
        k = CK[lang];
    return (
        <>
            {r.case?.status ? (
                <Badge tone={r.case.status === "gugur" ? "danger" : "warn"}>{w.case[r.case.status]}</Badge>
            ) : (
                r.verdict && (
                    <Badge tone={({ lolos: "ok", ragu: "warn", cut: "danger" } as const)[r.verdict]}>
                        {w.verdict[r.verdict]}
                    </Badge>
                )
            )}
            {r.flag && <Badge tone="danger">{k.flagChip}</Badge>}
            {r.label && r.label !== "standar" && (
                <Badge tone={({ jago: "ok", perhatian: "warn", banyak: "danger" } as const)[r.label]}>
                    {k.labels[r.label]}
                </Badge>
            )}
        </>
    );
}
