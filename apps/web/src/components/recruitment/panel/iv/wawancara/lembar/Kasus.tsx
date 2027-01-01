/** "Catat Kasus Khusus": late, absent, ill and so on. The template's rules say what follows; a record that ends the interview asks once more. */
import { useState } from "react";
import type { Lang } from "../../../../../../lib/kelas";
import {
    caseKindsFor,
    caseOutcome,
    EXCUSE_WHY,
    LATE_WHY,
    type CaseKind,
    type IvStage,
} from "../../../../../../lib/recruitment/interview";
import { isFail, recPost } from "../../../../../../lib/recruitment/client";
import type { IvSheetResponse } from "../../../../../../lib/recruitment/iv-client";
import Badge from "../../../../../ui/Badge";
import Confirm from "../../../../../ui/Confirm";
import Dialog from "../../../../../ui/Dialog";
import Field from "../../../../../ui/Field";
import Stepper from "../../../../../ui/Stepper";
import { tgl } from "../../../../waktu";
import { bilang } from "../../../jadwal/bantu";
import { IV, kasusText } from "../../ivStrings";
import { LM } from "../../lembarStrings";
import { LB } from "./lembarKata";

export const teksKasus = (lang: Lang, kode: string, makeup: string | null, stage: IvStage = "wawancara") =>
    kasusText(IV(lang).kasus.out[kode as "grace"] ?? "", stage, lang, makeup && tgl(makeup, lang));

export default function Kasus({
    lang,
    stage = "wawancara",
    d,
    onClose,
    selesai,
}: {
    lang: Lang;
    stage?: IvStage;
    d: IvSheetResponse;
    onClose(): void;
    selesai(): void;
}) {
    const t = IV(lang).kasus,
        tpl = d.template;
    // Mengajar notes who came late or not at all with the arrival (Datang).
    const pilihan = caseKindsFor(stage).filter((k) => !tpl.ajar || (k !== "telat" && k !== "absen"));
    // Nothing is chosen until they choose it: the first kind must never be recorded by a reflex.
    const [kind, setKind] = useState<CaseKind | null>(null),
        [menit, setMenit] = useState(tpl.late + 2),
        [telat, setTelat] = useState("akademik"),
        [izin, setIzin] = useState("kuliah");
    const [yakin, setYakin] = useState(false),
        [sibuk, setSibuk] = useState(false);
    const why = kind === "telat" ? telat : kind === "absen" ? izin : undefined,
        out = caseOutcome({ kind: kind ?? "nametag", minutes: menit, why }, tpl);
    const verba = out.status === "gugur" ? t.recordGugur : out.end ? t.recordEnd : t.record,
        isi = teksKasus(lang, out.code, d.makeup, stage);
    const simpan = async () => {
        setSibuk(true);
        const r = await recPost<{ ok: true }>("iv-case", {
            stage,
            id: d.candidate.id,
            kind,
            ...(kind === "telat" && { minutes: menit }),
            ...(why && { why }),
        });
        setSibuk(false);
        setYakin(false);
        if (isFail(r)) return bilang(IV(lang).err[r.kode] ?? LB[lang].gagal, "danger");
        bilang(LM[lang].caseNoted);
        selesai();
        onClose();
    };
    return (
        <Dialog
            open
            onClose={onClose}
            title={t.title}
            sub={d.candidate.nama}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onClose}>
                        {t.cancel}
                    </button>
                    <button
                        type="button"
                        className={`btn ${out.status === "gugur" ? "btn--danger" : "btn--primary"}`}
                        disabled={!kind || sibuk}
                        aria-busy={sibuk || undefined}
                        onClick={() => (out.end ? setYakin(true) : void simpan())}
                    >
                        {verba}
                    </button>
                </>
            }
        >
            <div className="pan-lwkasus" role="group" aria-label={LB[lang].pilihKasus}>
                {pilihan.map((k) => (
                    <button
                        key={k}
                        type="button"
                        className="chipbtn"
                        aria-pressed={kind === k}
                        onClick={() => setKind(k)}
                    >
                        {kasusText(t.kinds[k], stage, lang, null)}
                    </button>
                ))}
            </div>
            {kind === "telat" && (
                <Field label={t.minutes}>
                    <Stepper value={menit} min={1} max={120} onChange={setMenit} lang={lang} />
                </Field>
            )}
            {((kind === "telat" && menit > tpl.late) || kind === "absen") && (
                <Field label={t.why}>
                    <select value={why} onChange={(e) => (kind === "telat" ? setTelat : setIzin)(e.target.value)}>
                        {kind === "telat"
                            ? LATE_WHY.map((x) => (
                                  <option key={x} value={x}>
                                      {t.lateWhy[x]}
                                  </option>
                              ))
                            : EXCUSE_WHY.map((x) => (
                                  <option key={x} value={x}>
                                      {t.excuseWhy[x]}
                                  </option>
                              ))}
                    </select>
                </Field>
            )}
            {kind && (
                <p className="pan-lwkasus__out">
                    <Badge tone={out.status === "gugur" ? "danger" : out.status === "susulan" ? "warn" : "ok"}>
                        {t.tag[out.status ?? "carry"]}
                    </Badge>{" "}
                    {isi}
                </p>
            )}
            {yakin && (
                <Confirm
                    title={verba}
                    body={isi}
                    no={t.cancel}
                    yes={verba}
                    danger={out.status === "gugur"}
                    busy={sibuk}
                    onYes={() => void simpan()}
                    onNo={() => setYakin(false)}
                    lang={lang}
                />
            )}
        </Dialog>
    );
}
