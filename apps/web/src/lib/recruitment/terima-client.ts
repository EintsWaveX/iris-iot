/** The browser side of Penerimaan (api/_lib/recruitment-s5.ts). */
import { usePoll } from "../hooks";
import { leaf, recGet } from "./client";
import type { PnListResponse } from "./terima-api";

export const useRecTerima = (enabled = true) =>
    usePoll(
        () => leaf(recGet<PnListResponse>("pn-list"), true),
        300_000,
        enabled,
        ["recpn", "reccutting", "reccandidates", "recedition", "reccalendar", "recjudge", "recscore"],
        1_000,
    );
