/** The browser side of Penerimaan (api/_lib/recruitment-s5.ts). */
import { usePoll } from "../hooks";
import { leaf, recGet } from "./client";

interface PnClose {
    closed: boolean;
    closedAt: string | null;
    closedBy: string | null;
    closeAt: string | null;
    keepUntil: string | null;
    closeDays: number;
    autoClose: boolean;
}

/** Only whether the edition is closed, for the read-only banner on every tab. */
export function useRecPnState(enabled = true) {
    return usePoll(
        // A sign-in that ran out keeps the banner as it stands.
        () => leaf(recGet<{ ok: true; canConfirm: boolean; close: PnClose }>("pn-state"), true),
        300_000,
        enabled,
        ["recpn", "recedition"],
        1_000,
    );
}
