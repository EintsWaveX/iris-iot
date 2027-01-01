/**
 * Mode Latihan on the page (mockup 14): the bar under the header while it is on, and its row in the account menu. The
 * state is the server's `__Host-iris_latihan` cookie (lib/recruitment/latihan-client.ts); every switch reloads the page onto
 * the right edition.
 */
import { useState } from "react";
import { CaretDownIcon } from "@phosphor-icons/react";
import type { Lang } from "../../lib/kelas";
import { isFail } from "../../lib/recruitment/client";
import {
    latihanGanti,
    latihanKeluar,
    latihanLompat,
    latihanMasuk,
    latihanSamakan,
    latihanSiapkan,
    latihanUlang,
    useLatihanMode,
} from "../../lib/recruitment/latihan-client";
import type { LatihanMode } from "../../lib/recruitment/latihan";
import { STAGES, type StageKey } from "../../lib/recruitment/types";
import Menu, { Baris } from "../reports/home/Menu";
import Badge from "../ui/Badge";
import Confirm from "../ui/Confirm";
import Dialog from "../ui/Dialog";
import Field from "../ui/Field";
import { REC } from "./recruitmentStrings";
import { LAT } from "./latihanStrings";

const awalan = (lang: Lang) => (lang === "id" ? "" : `/${lang}`);

/** The bar under the header; nothing when practice is off. */
export function LatihanBar({ lang }: { lang: Lang }) {
    const t = LAT[lang];
    const mode = useLatihanMode();
    /** `ulang` wipes what was done in practice and keeps its setup; `samakan` copies the real Oprec's setup over it again. */
    const [tanya, setTanya] = useState<"ulang" | "samakan" | "lompat" | null>(null);
    const [tahap, setTahap] = useState<StageKey>("tes_tulis");
    const [sibuk, setSibuk] = useState(false);
    if (!mode) return null;
    const gagal = () => window.Toast?.show(t.failed, "danger");
    /** Every one of these reloads the page when it worked. */
    const jalan = async (f: () => Promise<unknown>) => {
        setSibuk(true);
        if (await f()) gagal();
        setSibuk(false);
    };
    const pindah = (to: LatihanMode) => to !== mode && void jalan(() => latihanGanti(to, awalan(lang)));
    const siapkan = async () => {
        const r = await latihanSiapkan();
        if (isFail(r)) return window.Toast?.show(r.kode === "tidak_ada_edisi" ? t.noEdition : t.failed, "danger");
        window.Toast?.show(t.prepared(r.latihan.asisten), "ok");
    };
    const ulang = tanya === "ulang";
    return (
        <div className="v2">
            <div className="wrap">
                <div className="pan-lat" role="region" aria-label={t.title}>
                    <Badge tone="warn">{t.title}</Badge>
                    <p className="small">{t.bar}</p>
                    <span className="seg" role="group" aria-label={t.actAs}>
                        <span
                            className="self-center pr-2 pl-2.5 t-label text-text max-desktop:hidden"
                            aria-hidden="true"
                        >
                            {t.actAs}
                        </span>
                        <button type="button" aria-pressed={mode === "asisten"} onClick={() => pindah("asisten")}>
                            {t.asAsisten}
                        </button>
                        <button type="button" aria-pressed={mode === "caas"} onClick={() => pindah("caas")}>
                            {t.asCaas}
                        </button>
                    </span>
                    <Menu
                        label={t.menu}
                        align="end"
                        pemicu={
                            <button type="button" className="btn btn--small">
                                {t.menu}
                                <CaretDownIcon aria-hidden="true" />
                            </button>
                        }
                    >
                        {(tutup) => {
                            const baris = (label: string, f: () => void) => (
                                <Baris
                                    onClick={() => {
                                        tutup();
                                        f();
                                    }}
                                >
                                    {label}
                                </Baris>
                            );
                            return (
                                <>
                                    {baris(t.jump, () => setTanya("lompat"))}
                                    {baris(t.ulang, () => setTanya("ulang"))}
                                    {baris(t.samakan, () => setTanya("samakan"))}
                                    {baris(t.prepare, () => void siapkan())}
                                    {baris(t.leaveMenu, () => void jalan(() => latihanKeluar(awalan(lang))))}
                                </>
                            );
                        }}
                    </Menu>
                </div>
            </div>
            {(ulang || tanya === "samakan") && (
                <Confirm
                    lang={lang}
                    title={ulang ? t.ulangTitle : t.samakanTitle}
                    body={`${ulang ? t.ulangBody : t.samakanBody} ${t.resetHint}`}
                    no={t.cancel}
                    yes={ulang ? t.ulangYes : t.samakanYes}
                    busy={sibuk}
                    onNo={() => setTanya(null)}
                    onYes={() => void jalan(() => (ulang ? latihanUlang : latihanSamakan)(awalan(lang)))}
                />
            )}
            <Dialog
                open={tanya === "lompat"}
                onClose={() => setTanya(null)}
                title={t.jumpTitle}
                lang={lang}
                actions={
                    <>
                        <button type="button" className="btn dlg__left" onClick={() => setTanya(null)}>
                            {t.cancel}
                        </button>
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={sibuk}
                            aria-busy={sibuk || undefined}
                            onClick={() => void jalan(() => latihanLompat(tahap, awalan(lang)))}
                        >
                            {t.jumpYes}
                        </button>
                    </>
                }
            >
                <p>{t.jumpBody}</p>
                <Field label={t.jumpPick} hint={t.jumpHint}>
                    <select value={tahap} onChange={(e) => setTahap(e.target.value as StageKey)}>
                        {STAGES.map((s) => (
                            <option key={s} value={s}>
                                {REC[lang].stage[s]}
                            </option>
                        ))}
                    </select>
                </Field>
            </Dialog>
        </div>
    );
}

/** The account menu's row (Asisten only). */
export function LatihanBaris({ lang, onDone }: { lang: Lang; onDone?: () => void }) {
    const t = LAT[lang];
    const mode = useLatihanMode();
    return (
        <button
            type="button"
            className="menu__link"
            onClick={async () => {
                onDone?.();
                const g = await (mode ? latihanKeluar(awalan(lang)) : latihanMasuk("asisten", awalan(lang)));
                if (g) window.Toast?.show(g.kode === "tidak_ada_edisi" ? t.noEdition : t.failed, "danger");
            }}
        >
            {mode ? t.leaveMenu : t.enterMenu}
        </button>
    );
}
