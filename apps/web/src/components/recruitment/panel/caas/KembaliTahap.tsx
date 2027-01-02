/**
 * Rollback controls for one CaAs, in their drawer (5 Nov 2026): a CaAs who withdrew comes back, or any CaAs is put back at a stage (their
 * outcome from that stage on, and what they did after it, is deleted). For the seats that hold rollback (the cuttingLock right).
 */
import { useState } from "react";
import type { Lang } from "../../../../lib/language";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import { STAGES } from "../../../../lib/recruitment/types";
import Confirm from "../../../ui/Confirm";
import Field from "../../../ui/Field";
import RollbackDialog, { ringkasCounts } from "../rollback/RollbackDialog";
import { RB } from "../rollback/rollbackStrings";
import { LACI } from "./laciStrings";

export default function KembaliTahap({
    lang,
    id,
    nim,
    nama,
    status,
    onChanged,
}: {
    lang: Lang;
    id: number;
    nim: string;
    nama: string;
    status: string;
    onChanged(): void;
}) {
    const t = RB[lang];
    const [stage, setStage] = useState<string>("tes_tulis");
    const [buka, setBuka] = useState(false);
    const [sibuk, setSibuk] = useState(false);

    async function pulihkan() {
        setSibuk(true);
        const r = await recPost<{ ok: true }>("candidate-reinstate", { id });
        setSibuk(false);
        setBuka(false);
        window.Toast?.show(
            !isFail(r) ? t.candidate.reinstateDone : r.kode === "tanpa_hak" ? t.noRight : t.failed,
            isFail(r) ? "danger" : "ok",
        );
        if (!isFail(r)) onChanged();
    }

    if (status === "withdrawn")
        return (
            <div className="ed__row">
                <span className="small">{t.candidate.reinstateBody}</span>
                <button type="button" className="btn btn--small" onClick={() => setBuka(true)}>
                    {t.candidate.reinstateButton}
                </button>
                {buka && (
                    <Confirm
                        lang={lang}
                        title={t.candidate.reinstateTitle}
                        body={t.candidate.reinstateBody}
                        no={LACI[lang].batal}
                        yes={t.candidate.reinstateButton}
                        busy={sibuk}
                        onNo={() => setBuka(false)}
                        onYes={() => void pulihkan()}
                    />
                )}
            </div>
        );
    return (
        <div className="ed__row pan-mundur">
            <Field label={t.toStage}>
                <select value={stage} onChange={(e) => setStage(e.target.value)}>
                    {STAGES.map((s) => (
                        <option key={s} value={s}>
                            {t.stage[s]}
                        </option>
                    ))}
                </select>
            </Field>
            <button type="button" className="btn" onClick={() => setBuka(true)}>
                {t.candidate.resetButton}
            </button>
            <RollbackDialog
                open={buka}
                onOpenChange={setBuka}
                lang={lang}
                aksi="candidate-reset"
                body={{ id, toStage: stage }}
                title={t.candidate.resetTitle(nama, t.stage[stage])}
                intro={t.candidate.resetIntro(t.stage[stage])}
                kata={nim}
                jalankan={t.candidate.resetRun}
                selesai={t.candidate.resetDone}
                ringkas={ringkasCounts as never}
                onDone={onChanged}
            />
        </div>
    );
}
