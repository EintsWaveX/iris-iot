/** The drawer's Tahapan: what happened to this CaAs so far, oldest first. A result stands here only once it was announced. */
import { CheckIcon, XIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/kelas";
import type { CandidateDetailResponse } from "../../../../lib/recruitment/types";
import { REC } from "../../recruitmentStrings";
import { saat, tgl } from "../../waktu";
import { LACI } from "./laciStrings";
import { Paged } from "../../../ui/Pager";

export default function LaciRiwayat({ lang, d }: { lang: Lang; d: CandidateDetailResponse }) {
    const t = LACI[lang].riwayat;
    return (
        <>
            <Paged items={d.riwayat} id="caas-riwayat" size={10} lang={lang}>
                {(hal) => (
                    <ol className="pan-riwayat">
                        {hal.map((x, i) => {
                            const buruk = x.apa === "alpa" || x.apa === "gagal",
                                apa = x.judul ?? (x.stage ? REC[lang].stage[x.stage] : "");
                            return (
                                <li key={i} data-buruk={buruk ? "" : undefined}>
                                    <i aria-hidden="true">{buruk ? <XIcon /> : <CheckIcon />}</i>
                                    <div>
                                        <b>{t[x.apa](apa)}</b>
                                        {/* An absence is known by its day only. */}
                                        <span className="small">
                                            {[x.at.length > 10 ? saat(x.at, lang) : tgl(x.at, lang), x.by]
                                                .filter(Boolean)
                                                .join(" · ")}
                                        </span>
                                    </div>
                                </li>
                            );
                        })}
                    </ol>
                )}
            </Paged>
            <p className="small">{t.bantu}</p>
        </>
    );
}
