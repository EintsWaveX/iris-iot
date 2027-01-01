/**
 * Atur QR: which QR an event's wall shows, IRIS's own or one made from a Google Form link (with its answers' spreadsheet
 * for the last four who scanned), and the test mode. The test switch saves at once and follows the saved QR, not the draft.
 */
import { useMemo, useState } from "react";
import type { Lang } from "../../../lib/kelas";
import { isFail, recPost, ubahQr } from "../../../lib/recruitment/client";
import { bacaSheet, cekLinkQr } from "../../../lib/recruitment/qr-luar";
import type { QrEventsResponse, QrTestResetResponse } from "../../../lib/recruitment/types";
import Confirm from "../../v2/Confirm";
import Dialog from "../../v2/Dialog";
import Field from "../../v2/Field";
import { judulAcara } from "../judul";
import { S2 } from "../s2Strings";
import { qrSvg } from "../../../lib/qr";
import Switch from "../../v2/Switch";

export default function QrAtur({
    lang,
    acara,
    onClose,
    onSaved,
}: {
    lang: Lang;
    acara: QrEventsResponse["events"][number];
    onClose(): void;
    onSaved(): void;
}) {
    const t = S2[lang].qr.luar;
    // The draft starts from the saved QR once, when the dialog opens: a live update must not wipe what is being typed.
    const [awal] = useState(acara.qr);
    const [mode, setMode] = useState(awal.mode);
    const [link, setLink] = useState(awal.link);
    const [sheet, setSheet] = useState(awal.sheet);
    const [cek, setCek] = useState(false);
    const [galat, setGalat] = useState<string | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const [tanya, setTanya] = useState(false);
    const linkOk = cekLinkQr(link);
    const sheetOk = sheet.trim() === "" || bacaSheet(sheet) !== null;
    const contoh = useMemo(() => (linkOk ? qrSvg(linkOk) : ""), [linkOk]);

    async function simpan() {
        setCek(true);
        if (mode === "luar" && (!linkOk || !sheetOk)) return;
        // Nothing changed here: saving would only put back what somebody else changed meanwhile.
        if (mode === awal.mode && link === awal.link && sheet === awal.sheet) return onClose();
        setSibuk(true);
        setGalat(null);
        const r = await ubahQr(acara.id, (q) => ({
            ...q,
            mode,
            link: mode === "luar" ? linkOk! : "",
            sheet: mode === "luar" ? sheet.trim() : "",
        }));
        setSibuk(false);
        if (isFail(r)) return setGalat(r.kode === "tanpa_hak" ? t.errHak : t.errSave);
        onSaved();
        onClose();
    }
    const hapusUji = () => recPost<QrTestResetResponse>("qr-test-reset", { event: acara.id });
    /** Off first, then the test scans: a scan that lands between the two is still removed. */
    async function ubahUji(v: boolean) {
        setSibuk(true);
        setGalat(null);
        const r = await ubahQr(acara.id, ({ uji: _, ...q }) => (v ? { ...q, uji: true } : q));
        const h = v || isFail(r) ? null : await hapusUji();
        setSibuk(false);
        if (isFail(r)) setGalat(r.kode === "tanpa_hak" ? t.errHak : t.testFail);
        else if (h && isFail(h)) setGalat(t.testFail);
        onSaved();
    }
    async function reset() {
        setSibuk(true);
        const r = await hapusUji();
        setSibuk(false);
        setTanya(false);
        window.Toast?.show(isFail(r) ? t.testFail : t.testResetDone(r.removed), isFail(r) ? "danger" : "ok");
        onSaved();
    }

    const url = {
        type: "url",
        autoCapitalize: "none",
        autoComplete: "off",
        spellCheck: false,
    } as const;
    const form = acara.qr.mode === "luar";
    return (
        <Dialog
            open
            onClose={onClose}
            tahan={() => sibuk}
            title={t.title}
            sub={judulAcara(acara, lang)}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" disabled={sibuk} onClick={onClose}>
                        {t.cancel}
                    </button>
                    <button type="button" className="btn btn--primary" disabled={sibuk} onClick={() => void simpan()}>
                        {t.save}
                    </button>
                </>
            }
        >
            <span className="seg" role="group" aria-label={t.title}>
                {(["iris", "luar"] as const).map((x) => (
                    <button key={x} type="button" aria-pressed={mode === x} disabled={sibuk} onClick={() => setMode(x)}>
                        {t[x]}
                    </button>
                ))}
            </span>
            {mode === "iris" ? (
                <p className="small">{t.irisHint}</p>
            ) : (
                <>
                    <Field label={t.formLink} hint={t.formHint} error={cek && !linkOk ? t.errLink : undefined}>
                        <input
                            {...url}
                            value={link}
                            placeholder="https://forms.gle/..."
                            onChange={(e) => setLink(e.target.value)}
                        />
                    </Field>
                    <Field label={t.sheetLink} hint={t.sheetHint} error={cek && !sheetOk ? t.errSheet : undefined}>
                        <input
                            {...url}
                            value={sheet}
                            placeholder="https://docs.google.com/spreadsheets/d/..."
                            onChange={(e) => setSheet(e.target.value)}
                        />
                    </Field>
                    {contoh && (
                        <div className="rkq__pratinjau">
                            <div aria-hidden="true" dangerouslySetInnerHTML={{ __html: contoh }} />
                            <span className="small">{t.preview}</span>
                        </div>
                    )}
                </>
            )}
            <section className="rkq__cobacoba" aria-label={t.testTitle}>
                <Switch checked={acara.test} disabled={sibuk} onChange={(on) => void ubahUji(on)}>
                    <span>
                        <b>{t.testSwitch}</b>
                        <span className="small">
                            {acara.test
                                ? form
                                    ? t.testOffNoteLuar
                                    : t.testOffNote
                                : form
                                  ? t.testHintLuar
                                  : t.testHint}
                        </span>
                    </span>
                </Switch>
                {!form && (acara.test || acara.testCount > 0) && (
                    <div className="acts">
                        <span className="small" aria-live="polite">
                            {t.testCount(acara.testCount)}
                        </span>
                        <button
                            type="button"
                            className="btn btn--small"
                            disabled={sibuk || acara.testCount === 0}
                            onClick={() => setTanya(true)}
                        >
                            {t.testReset}
                        </button>
                    </div>
                )}
            </section>
            {galat && (
                <p className="fld__error" role="alert">
                    {galat}
                </p>
            )}
            {tanya && (
                <Confirm
                    title={t.testResetAsk}
                    body={t.testResetBody}
                    no={t.cancel}
                    yes={t.testResetYes}
                    danger
                    busy={sibuk}
                    onYes={() => void reset()}
                    onNo={() => setTanya(false)}
                    lang={lang}
                />
            )}
        </Dialog>
    );
}
