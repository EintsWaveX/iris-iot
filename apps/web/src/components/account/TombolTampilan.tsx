/** Opens the header's Display panel: theme, background, language, clock and sound live there. */
import { FadersHorizontalIcon } from "@phosphor-icons/react";
import type { Lang } from "../../lib/kelas";
import { OPEN_DISPLAY } from "../v2/shell/DisplayRows";
import { A } from "./akunStrings";

export default function TombolTampilan({ lang }: { lang: Lang }) {
    return (
        <button type="button" className="btn" onClick={() => window.dispatchEvent(new Event(OPEN_DISPLAY))}>
            <FadersHorizontalIcon aria-hidden="true" />
            {A[lang].tampilan}
        </button>
    );
}
