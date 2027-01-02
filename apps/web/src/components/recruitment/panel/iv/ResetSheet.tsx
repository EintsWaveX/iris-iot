/**
 * Starting one CaAs's interview over, for the control seats (Ketua, Akademik, Admin): a hold first, then a
 * confirm that says what will be cleared (counted by the server with `preview`), then the reset. "start" only
 * stops the running clock; "all" clears the sheet, every examiner's levels and the voice recording parts.
 */
import { useState } from "react";
import Confirm from "../../../ui/Confirm";
import HoldButton from "../../../ui/HoldButton";
import { dict } from "../../../../lib/app";
import type { Lang } from "../../../../lib/language";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import type { IvStage } from "../../../../lib/recruitment/interview/interview";
import { kasusText } from "./ivStrings";

interface Count {
    started: boolean;
    answers: number;
    conclusions: number;
    verdict: string | null;
    case: boolean;
    levels: number;
    sent: number;
    audio: number;
}

const W = dict({
    id: {
        stop: "Hentikan {s}",
        all: "Reset Lembar CaAs",
        stopTitle: "Hentikan {l} ini?",
        allTitle: "Reset seluruh lembar CaAs ini?",
        stopBody: "Jam {l} berhenti dan kembali ke belum dimulai. Jawaban dan nilai tidak diubah.",
        allBody: (c: Count) =>
            `Yang akan dihapus: ${c.answers} jawaban, ${c.conclusions} kesimpulan${c.levels ? `, ${c.levels} lembar penilaian penguji (${c.sent} sudah terkirim)` : ""}${c.audio ? `, ${c.audio} bagian rekaman suara` : ""}${c.verdict ? `, keputusan ${c.verdict}` : ""}${c.case ? ", kasus khusus" : ""}${c.started ? ", dan {l} dianggap belum dimulai" : ""}. Slot, kehadiran, Catatan Khusus, dan status kelulusan CaAs tidak berubah. Isi yang dihapus tetap ada di catatan audit.`,
        yesStop: "Ya, Hentikan",
        yesAll: "Ya, Reset Lembar",
        cancel: "Batal",
        doneStop: "{s} dihentikan.",
        doneAll: "Lembar CaAs direset.",
        fail: "Belum bisa diproses. Coba lagi.",
    },
    en: {
        stop: "Stop the Clock",
        all: "Reset the CaAs Sheet",
        stopTitle: "Stop the clock of this {s}?",
        allTitle: "Reset this CaAs's whole sheet?",
        stopBody: "The {s} clock stops and goes back to not started. Answers and levels are not changed.",
        allBody: (c: Count) =>
            `This clears: ${c.answers} answers, ${c.conclusions} conclusions${c.levels ? `, ${c.levels} examiner sheets with levels (${c.sent} sent)` : ""}${c.audio ? `, ${c.audio} voice recording parts` : ""}${c.verdict ? `, the ${c.verdict} verdict` : ""}${c.case ? ", the special case" : ""}${c.started ? ", and the {s} counts as not started" : ""}. The slot, attendance, special notes and the CaAs's standing are unchanged. What is cleared stays in the audit log.`,
        yesStop: "Yes, Stop",
        yesAll: "Yes, Reset the Sheet",
        cancel: "Cancel",
        doneStop: "The clock is stopped.",
        doneAll: "CaAs sheet reset.",
        fail: "Could not do that. Try again.",
    },
});

export default function ResetSheet({
    lang,
    stage,
    id,
    scope,
    onDone,
}: {
    lang: Lang;
    stage: IvStage;
    id: number;
    scope: "start" | "all";
    /** The sheet as the server has it now: the caller loads it again */
    onDone: () => void;
}) {
    const w = W[lang],
        kata = (x: string) => kasusText(x, stage, lang, null);
    const [count, setCount] = useState<Count | null>(null);
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const toast = (m: string, tone: "ok" | "danger") => window.Toast?.show(m, tone);

    async function ask() {
        const r = await recPost<{ ok: true; count: Count }>("iv-sheet-reset", {
            stage,
            id,
            scope,
            preview: true,
        });
        if (isFail(r)) return toast(w.fail, "danger");
        setCount(r.count);
        setOpen(true);
    }
    async function run() {
        setBusy(true);
        const r = await recPost<{ ok: true }>("iv-sheet-reset", { stage, id, scope });
        setBusy(false);
        if (isFail(r)) return toast(w.fail, "danger");
        setOpen(false);
        toast(kata(scope === "start" ? w.doneStop : w.doneAll), "ok");
        onDone();
    }
    return (
        <>
            <HoldButton label={kata(scope === "start" ? w.stop : w.all)} onHeld={() => void ask()} />
            {open && (
                <Confirm
                    title={kata(scope === "start" ? w.stopTitle : w.allTitle)}
                    body={kata(scope === "start" ? w.stopBody : count ? w.allBody(count) : "")}
                    no={w.cancel}
                    yes={scope === "start" ? w.yesStop : w.yesAll}
                    danger
                    busy={busy}
                    onYes={() => void run()}
                    onNo={() => setOpen(false)}
                    lang={lang}
                />
            )}
        </>
    );
}
