import type { Lang } from "../../../../lib/language";
import type { StageKey } from "../../../../lib/recruitment/types";
import { REC } from "../../recruitmentStrings";
import { LK } from "./langkahKata";

/** A stage's short name, as the rail has it. */
export const namaTahap = (s: StageKey | "daftar", lang: Lang): string => {
    const nav = REC[lang].nav;
    return s === "daftar"
        ? LK[lang].pendaftaran
        : s === "first_meet"
          ? nav.firstmeet
          : s === "tes_tulis"
            ? nav.tes
            : nav[s];
};
