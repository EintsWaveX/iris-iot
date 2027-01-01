/** The four modules as a trail: done, running, next, not open yet. A done one opens its summary, any other its module. */
import type { Lang } from "../../../lib/kelas";
import { modulLabel } from "../../../lib/labels";
import { stopWord, type Stop } from "../../shared/Instruments";
import { DS } from "../dashStrings";

export default function Jejak({ lang, stops, onPick }: { lang: Lang; stops: Stop[]; onPick: (x: Stop) => void }) {
    return (
        <ol className="trail" aria-label={DS[lang].jejak}>
            {stops.map((x) => (
                <li key={x.m} data-st={x.state}>
                    <button type="button" disabled={x.state === "locked"} onClick={() => onPick(x)}>
                        <i aria-hidden="true" />
                        <b>{modulLabel(x.m, lang)}</b>
                        <span className="small">{stopWord(x, lang)}</span>
                    </button>
                </li>
            ))}
        </ol>
    );
}
