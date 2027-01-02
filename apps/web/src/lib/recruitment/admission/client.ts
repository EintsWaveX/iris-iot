/** The browser side of Penerimaan (api/_lib/recruitment/admission.ts). */
import { usePoll } from "../../hooks";
import { leaf, recGet } from "../client";
import type { CodeList, MyCode, PnListResponse } from "./api";

export const useRecTerima = (enabled = true) =>
    usePoll(
        () => leaf(recGet<PnListResponse>("pn-list"), true),
        300_000,
        enabled,
        ["recpn", "reccutting", "reccandidates", "recedition", "reccalendar", "recjudge", "recscore"],
        1_000,
    );

/** When an Asisten may ask for another code, and who did. */
export const useCodeList = () =>
    usePoll(() => leaf(recGet<CodeList>("code-list"), true), 300_000, true, ["recpn", "recedition", "tim"], 1_000);

/** My own code, and what I asked for. */
export const useMyCode = () =>
    usePoll(() => leaf(recGet<MyCode>("code-mine"), true), 300_000, true, ["recpn", "recedition", "tim"], 1_000);
