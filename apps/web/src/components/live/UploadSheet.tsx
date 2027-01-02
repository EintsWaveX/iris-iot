/** One board's upload: its settings, then every stage as it happens, and what to do when one fails. Closing it stops nothing:
 *  the upload belongs to the board (useUploadBoard). */
import { useId, useRef, useState } from "react";
import {
    CaretRightIcon,
    CheckIcon,
    EyeIcon,
    EyeSlashIcon,
    UploadSimpleIcon,
    WarningIcon,
    XIcon,
} from "@phosphor-icons/react";
import type { Lang } from "../../lib/language";
import { kelompokLabel } from "../../lib/labels";
import { uploadFile, validateUploadValues, type UploadValues } from "../../lib/live/upload-build";
import { tampil } from "../../lib/session/group-number";
import type { BoardRole } from "../../lib/live/serial-lines";
import { tahap, type Tahap } from "../../lib/live/upload-stages";
import Dialog, { CLOSE } from "../ui/Dialog";
import Field from "../ui/Field";
import { PP } from "./boardStrings";
import { LV } from "./liveStrings";
import type { Boards, Papan } from "./useBoards";
import { UP, uploadError } from "./uploadStrings";

export default function UploadSheet({
    lang,
    modul,
    nomor,
    x,
    settings,
    groups,
    onClose,
}: {
    lang: Lang;
    modul: number;
    /** The group whose code is written; practice picks one of `groups` instead. */
    nomor: number;
    x: Papan;
    settings: Boards["settings"];
    groups?: number[];
    onClose: () => void;
}) {
    const t = PP[lang];
    const u = UP[lang];
    const id = useId();
    const { up } = x;
    const { state } = up;
    const { values, change, keyFilled } = settings;
    const file = uploadFile(modul, x.untuk);
    const pico = modul === 3;
    // Once it runs, the code it was started with: a board that restarts may say something else for a moment
    const nama = LV[lang].board((state.role as BoardRole) ?? x.untuk);
    const [disentuh, setDisentuh] = useState<string[]>([]);
    const [lihat, setLihat] = useState(false);
    const [rinci, setRinci] = useState(false);
    const form = useRef<HTMLDivElement>(null);

    const mengisi = state.stage === "idle";
    const gagal = state.stage === "error";
    const menulis = state.stage === "flashing";
    const cek = validateUploadValues(modul, x.untuk, values);
    const salah = (f: string) =>
        !cek.ok && cek.field === f && (disentuh.includes(f) || f === "group") ? uploadError(lang, cek.kode) : undefined;
    const isi = (v: Partial<UploadValues>) => change({ ...values, ...v });
    const sentuh = (f: string) => setDisentuh((d) => (d.includes(f) ? d : [...d, f]));

    function mulai() {
        if (!cek.ok) {
            sentuh(cek.field);
            form.current?.querySelector<HTMLElement>(`[name="${cek.field}"]`)?.focus();
            return;
        }
        setRinci(false);
        void up.start(); // the port chooser opens only from this click
    }

    const kata: Record<Tahap, string> = {
        build: u.stage.building,
        queue: u.stage.queue((state.dari ?? state).pos ?? 1),
        dl: u.stage.downloading,
        erase: u.stage.erasing,
        write: (pico ? t.writePico : u.stage.flashing)(
            (state.dari ?? state).percent ?? (state.stage === "done" ? 100 : 0),
        ),
        done: u.stage.done,
    };
    const tahapan = tahap(pico, state);
    const kini = tahapan.find((x) => x.s === "now");

    return (
        <Dialog
            open
            onClose={onClose}
            title={t.title(nama)}
            sub={pico ? t.subPico : t.sub}
            size="wide"
            lang={lang}
            actions={
                <>
                    <span className="small dlg__left" role="status">
                        {menulis
                            ? t.goesOn
                            : state.stage === "done"
                              ? t.doneNote(nama)
                              : groups
                                ? t.practice
                                : t.logged}
                    </span>
                    {gagal && (
                        <button type="button" className="btn" onClick={up.clear}>
                            {t.change}
                        </button>
                    )}
                    {up.busy && !menulis ? (
                        <button type="button" className="btn" onClick={up.cancel}>
                            {u.cancel}
                        </button>
                    ) : (
                        <button
                            type="button"
                            className={`btn${state.stage === "done" ? " btn--primary" : ""}`}
                            onClick={onClose}
                        >
                            {mengisi ? u.cancel : CLOSE[lang]}
                        </button>
                    )}
                    {(mengisi || gagal) && (
                        <button type="button" className="btn btn--primary" onClick={mulai}>
                            <UploadSimpleIcon aria-hidden="true" />
                            {gagal ? u.again : u.upload}
                        </button>
                    )}
                </>
            }
        >
            {mengisi && (
                <div className="upform" ref={form}>
                    {file?.wifi && (
                        <>
                            <Field label={u.ssid} hint={modul === 4 ? u.ssidHint4 : u.ssidHint} error={salah("ssid")}>
                                <input
                                    name="ssid"
                                    value={values.ssid}
                                    maxLength={64}
                                    autoComplete="off"
                                    autoCapitalize="off"
                                    spellCheck={false}
                                    onChange={(e) => isi({ ssid: e.target.value })}
                                    onBlur={() => values.ssid && sentuh("ssid")}
                                />
                            </Field>
                            <div className="fld">
                                <label htmlFor={`${id}-pw`}>{u.password}</label>
                                <span className="field upform__pw">
                                    <input
                                        id={`${id}-pw`}
                                        name="password"
                                        type={lihat ? "text" : "password"}
                                        value={values.password}
                                        autoComplete="new-password"
                                        aria-describedby={`${id}-pwh`}
                                        aria-invalid={salah("password") ? true : undefined}
                                        onChange={(e) => isi({ password: e.target.value })}
                                        onBlur={() => sentuh("password")}
                                    />
                                    <button
                                        type="button"
                                        className="icon-btn icon-btn--sm"
                                        aria-label={lihat ? t.hide : t.show}
                                        onClick={() => setLihat((v) => !v)}
                                    >
                                        {lihat ? <EyeSlashIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />}
                                    </button>
                                </span>
                                <p id={`${id}-pwh`} className={salah("password") ? "fld__error" : "small"}>
                                    {salah("password") ?? u.passwordHint}
                                </p>
                            </div>
                        </>
                    )}
                    {file?.key && (
                        <Field label={u.key} hint={keyFilled ? u.keyFilled : u.keyHint} error={salah("key")}>
                            <input
                                name="key"
                                className="mono"
                                value={values.key ?? ""}
                                maxLength={8}
                                autoComplete="off"
                                autoCapitalize="characters"
                                spellCheck={false}
                                onChange={(e) => isi({ key: e.target.value.toUpperCase() })}
                                onBlur={() => sentuh("key")}
                            />
                        </Field>
                    )}
                    {groups ? (
                        <div className="fld">
                            <span id={`${id}-g`}>{u.group}</span>
                            <div className="seg seg--wrap" role="group" aria-labelledby={`${id}-g`}>
                                {groups.map((g) => (
                                    <button
                                        key={g}
                                        type="button"
                                        aria-pressed={values.group === g}
                                        aria-label={kelompokLabel(g, lang)}
                                        onClick={() => isi({ group: g })}
                                    >
                                        {tampil(g)}
                                    </button>
                                ))}
                            </div>
                            {salah("group") && <p className="fld__error">{salah("group")}</p>}
                        </div>
                    ) : (
                        <p className="small">{t.forGroup(kelompokLabel(nomor, lang))}</p>
                    )}
                </div>
            )}
            {/* The stage in words, without the percent: a screen reader says each stage once */}
            <p className="sr" role="status">
                {!mengisi && kini && kata[kini.k].replace(/\s*\d+\s*%/, "")}
            </p>
            {!!tahapan.length && !mengisi && (
                <ol className="upsteps">
                    {tahapan.map(({ k, s }) => (
                        <li key={k} data-k={k} data-s={s || undefined} aria-current={s === "now" ? "step" : undefined}>
                            <span className="upsteps__n">
                                {s === "fail" ? (
                                    <XIcon aria-hidden="true" weight="bold" />
                                ) : s === "done" ? (
                                    <CheckIcon aria-hidden="true" weight="bold" />
                                ) : null}
                            </span>
                            <span>{kata[k]}</span>
                            {k === "write" && (s === "now" || s === "fail") && (
                                <span
                                    className="progress col-start-2"
                                    role="progressbar"
                                    aria-label={nama}
                                    aria-valuemin={0}
                                    aria-valuemax={100}
                                    aria-valuenow={(state.dari ?? state).percent ?? 0}
                                >
                                    <i style={{ width: `${(state.dari ?? state).percent ?? 0}%` }} />
                                </span>
                            )}
                        </li>
                    ))}
                </ol>
            )}
            {gagal && (
                <div className="upfail" role="alert">
                    <b>
                        <WarningIcon aria-hidden="true" />
                        {u.errorHead}
                    </b>
                    <p>{uploadError(lang, state.kode ?? "")}</p>
                    {state.log && (
                        <>
                            <button
                                type="button"
                                className="disc"
                                aria-expanded={rinci}
                                onClick={() => setRinci((v) => !v)}
                            >
                                <CaretRightIcon aria-hidden="true" weight="bold" />
                                {u.log}
                            </button>
                            {rinci && <pre className="uplog">{state.log}</pre>}
                        </>
                    )}
                </div>
            )}
        </Dialog>
    );
}
