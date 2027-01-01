/** The part Wawancara of the panel: its own sheet, scores, questions and rules in the shared frame. */
import TahapIv, { type IvProps } from "../TahapIv";
import Aturan from "./aturan/Aturan";
import Lembar from "./lembar/Lembar";
import { LB } from "./lembar/lembarKata";
import Nilai from "./nilai/Nilai";
import Tanya from "./tanya/Tanya";
import { WV } from "./wawancaraStrings";

export default function Wawancara(p: IvProps) {
    const t = WV[p.lang];
    return (
        <TahapIv
            {...p}
            parts={{
                stage: "wawancara",
                resultsId: "nilai",
                ownResults: t.bagian.lembarku,
                labels: t.bagian,
                loading: t.muat,
                failed: t.gagalMuat,
                back: LB[p.lang].kembali,
                Results: Nilai,
                sheet: (s, slots) => <Lembar {...s} slots={slots} />,
                Questions: Tanya,
                Rules: Aturan,
            }}
        />
    );
}
