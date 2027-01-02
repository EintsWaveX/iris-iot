/**
 * What the bonus offer says. No number appears in it and nothing about how the seat did (15 Nov 2026):
 * a candidate must never learn their Tes Tulis score, in any form, so the offer cannot praise or
 * nudge by performance. It asks. The second ask is shorter, and says it is the last one. The same
 * words serve the written parts and Live Coding.
 */
import type { Lang } from "../../../lib/language";
import type { BonusOffer } from "../../../lib/recruitment/exam/bonus";

const ASK: Record<Lang, string> = {
    id: "Mau lanjut mengerjakan beberapa soal bonus sebelum mengumpulkan?",
    en: "Want to try some bonus questions before you hand in?",
};

const LAST: Record<Lang, string> = {
    id: "Ini tawaran terakhir. Setelah ini tidak ditawarkan lagi, jadi pastikan dulu ya.",
    en: "This is the last offer. It will not be made again, so be sure.",
};

export function offerWords(lang: Lang, _q: BonusOffer, round: 1 | 2): string {
    return round === 1 ? ASK[lang] : `${ASK[lang]} ${LAST[lang]}`;
}
