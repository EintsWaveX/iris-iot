import type { ReactNode } from "react";
import type { Lang } from "../../../lib/language";
import { useRevealClock } from "../../../lib/recruitment/admission/reveal-clock";
import type { BannerResponse } from "../../../lib/recruitment/types";
import { kabarOprec } from "./kabar";

/** Works out the portal's line. A sealed envelope arrives on time: the banner is asked again the moment a locked reveal comes. */
export default function BarisKabar({
    lang,
    banner,
    refresh,
    children,
}: {
    lang: Lang;
    banner: BannerResponse;
    refresh: () => void;
    children: (teks?: string, ke?: string) => ReactNode;
}) {
    const caas = banner.kind === "candidate" ? banner : null;
    useRevealClock(caas?.now ?? null, caas?.nextReveal ? [caas.nextReveal] : [], refresh);
    const k = kabarOprec(banner, lang);
    return children(k?.teks, k?.ke);
}
