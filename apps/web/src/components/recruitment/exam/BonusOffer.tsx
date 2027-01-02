/**
 * The bonus offer, shown when a seat is about to hand in with time left. It never says a number or how the seat did.
 * Asked at most twice (bonus.ts BONUS_ASKS): a No gets a second, gentler ask, a second No goes on to the plain hand-in.
 * The written parts and Live Coding share it; the words come from each one's own strings.
 */
import Dialog from "../../ui/Dialog";
import type { Lang } from "../../../lib/language";
import type { BonusOffer as SeatOffer } from "../../../lib/recruitment/exam/bonus";

interface BonusText {
    title: string;
    /** The second ask */
    title2: string;
    counting: string;
    desc: (q: SeatOffer, round: 1 | 2) => string;
    yes: string;
    yes2: string;
    no: string;
    no2: string;
    taking: string;
}

export default function BonusOffer({
    lang,
    open,
    round,
    onClose,
    quote,
    busy,
    t,
    onYes,
    onNo,
}: {
    lang: Lang;
    open: boolean;
    /** 1 the first ask, 2 the last one */
    round: 1 | 2;
    /** Left out for the written parts: the offer must be answered, it has no way out but its buttons */
    onClose?: () => void;
    /** Null while the server is still counting */
    quote: SeatOffer | null;
    busy: boolean;
    t: BonusText;
    onYes: () => void;
    onNo: () => void;
}) {
    return (
        <Dialog
            open={open}
            wajib={!onClose}
            onClose={onClose ?? (() => undefined)}
            title={round === 1 ? t.title : t.title2}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn" disabled={busy} onClick={onNo}>
                        {round === 1 ? t.no : t.no2}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={busy || !quote}
                        aria-busy={busy || undefined}
                        onClick={onYes}
                    >
                        {busy ? t.taking : round === 1 ? t.yes : t.yes2}
                    </button>
                </>
            }
        >
            <p>{quote ? t.desc(quote, round) : t.counting}</p>
        </Dialog>
    );
}
