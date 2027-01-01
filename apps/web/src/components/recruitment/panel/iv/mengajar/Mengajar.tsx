/** The part Mengajar (Tes Teaching) of the panel: its own sheet, recap, questions and rules in the shared frame. */
import TahapIv, { type IvProps } from "../TahapIv";
import Aturan from "./atur/Aturan";
import Tanya from "./atur/Tanya";
import Lembar from "./lembar/Lembar";
import { LK } from "./lembar/lembarKata";
import { MG } from "./mengajarStrings";
import Rekap from "./Rekap";

export default function Mengajar(p: IvProps) {
    const t = MG[p.lang],
        geser = p.rights?.plotting === true;
    return (
        <TahapIv
            {...p}
            parts={{
                stage: "mengajar",
                resultsId: "rekap",
                labels: t.bagian,
                loading: t.muat,
                failed: t.gagalMuat,
                back: LK[p.lang].kembali,
                Results: Rekap,
                sheet: (s) => <Lembar {...s} hariIni={p.hariIni} geser={geser} />,
                Questions: Tanya,
                Rules: Aturan,
                schedule: { hadir: p.rights?.attendance === true, geser },
            }}
        />
    );
}
