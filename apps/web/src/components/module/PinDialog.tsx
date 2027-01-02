/**
 * The pin settings dialog, replacing Persiapan's Tabel Pin:
 * one module's boards and pins, set with the mouse only.
 *
 * - Board: ESP32 DevKitC, ESP32-S2, S3, C3, C6 or Pico W per board in the
 *   module (Module 1 has a Central and a Peripheral). Picking another board
 *   moves every connection onto it: a pin the new board can take stays,
 *   the rest get the first free pin that suits them (module/pin-code.ts).
 * - The jumper board (BoardJumper.tsx): drag a wire, or click it and then
 *   a pin; only the pins that suit the board and the part light up.
 * - Connections: each part's pin, the constant it sets in the code, and
 *   what changed against the built-in table.
 *
 * Saving needs the Jadwal right (Pengelola, Admin); everyone's code and
 * every Pin dan Skema card follow (api/_lib/module/pins.ts).
 */
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { ArrowCounterClockwiseIcon, WarningIcon } from "@phosphor-icons/react";
import Badge from "../ui/Badge";
import Confirm from "../ui/Confirm";
import Dialog from "../ui/Dialog";
import HoldButton from "../ui/HoldButton";
import { postJson, useMe } from "../../lib/app";
import { modulLabel } from "../../lib/labels";
import {
    angkaPin,
    arahSel,
    cekBarisPin,
    gabungPin,
    papanModul,
    pindahPapan,
    tautanSel,
    type BarisPin,
} from "../../lib/module/pin-code";
import { labelPad, PAPAN, PAPAN_ID, type PapanId } from "../../lib/module/boards";
import type { Lang } from "../../lib/language";
import BoardJumper from "./BoardJumper";
import type { Jumper } from "./jumperRoute";
import { ambilPin, usePin } from "./usePin";
import { PJ } from "./pinStrings";
import { kindOf, splitPart } from "./PinDiagram";

/** The board's short name for the picker */
const PENDEK: Record<PapanId, string> = {
    esp32: "ESP32",
    esp32s2: "S2",
    esp32s3: "S3",
    esp32c3: "C3",
    esp32c6: "C6",
    picow: "Pico W",
};

/** Each board's jumpers from a table (names from `nama`, pins from `baris`).
 *  With `terpasang`, a wire it leaves out waits unplugged (label ""), and
 *  `rumah` gives each wire the module's own pin to ring while it is held. */
export function jumpersDari(
    modul: number,
    bawaan: BarisPin,
    nama: BarisPin,
    baris: BarisPin,
    pasang: number,
    terpasang?: (row: number, kolom: number) => boolean,
    rumah?: BarisPin,
): Jumper[] {
    const k = pasang * 2 + 1;
    const out: Jumper[] = [];
    nama.forEach((row, r) => {
        const comp = row[k - 1];
        const pin = baris[r]?.[k];
        if (!comp || !pin) return;
        const [part, sig] = splitPart(comp);
        out.push({
            row: r,
            part,
            signal: sig.split(",")[0].trim() || part,
            label: !terpasang || terpasang(r, k) ? pin : "",
            bawaan: rumah?.[r]?.[k],
            arah: arahSel(modul, bawaan, r, k),
            kind: kindOf(pin),
        });
    });
    return out;
}

export default function PinDialog({
    lang,
    modul,
    open,
    onOpenChange,
    nama,
    kolom,
}: {
    lang: Lang;
    modul: number;
    open: boolean;
    onOpenChange: (o: boolean) => void;
    /** The table in the page's language, for the part names */
    nama?: BarisPin;
    /** Its column heads ("Komponen (Central)"), for each board's name */
    kolom?: string[];
}) {
    const t = PJ[lang];
    const me = useMe();
    const boleh = me?.hak?.jadwal === true;
    const data = usePin();
    const bawaan = data?.bawaan[String(modul)] ?? null;
    const simpan = data?.pin[String(modul)] ?? null;
    const papanSimpan = data?.papan[String(modul)] ?? papanModul(modul);
    const kini = useMemo(() => (bawaan ? gabungPin(bawaan, simpan) : null), [bawaan, simpan]);
    const [baris, setBaris] = useState<BarisPin | null>(null);
    const [papan, setPapan] = useState<PapanId[]>(papanSimpan);
    const [busy, setBusy] = useState(false);
    const [tanya, setTanya] = useState(false);
    const [active, setActive] = useState<number | null>(null);

    // Each opening starts from what is saved.
    useEffect(() => {
        if (!open || !kini) return;
        setBaris(kini);
        setPapan(papanSimpan);
    }, [open, kini && JSON.stringify(kini), papanSimpan.join()]);

    if (!bawaan || !baris) return null;
    const label = modulLabel(modul, lang);
    const namaTabel = nama ?? bawaan;
    const salah = new Set(cekBarisPin(modul, bawaan, baris, papan));
    const berubah = JSON.stringify(baris) !== JSON.stringify(kini) || papan.join() !== papanSimpan.join();
    const bawaanPapan = papanModul(modul);
    const bedaBawaan = JSON.stringify(baris) !== JSON.stringify(bawaan) || papan.join() !== bawaanPapan.join();

    async function kirim(isi: BarisPin | null) {
        setBusy(true);
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/presentasi/pin-simpan", {
            modul,
            baris: isi,
            papan: isi ? papan : undefined,
        }).catch(() => ({ ok: false }) as { ok: boolean; kode?: string });
        setBusy(false);
        if (!r.ok) return window.Toast?.show(r.kode === "pin_salah" ? t.bad : t.fail, "danger");
        window.Toast?.show(isi ? t.saved(label) : t.restored(label), "ok");
        void ambilPin(true);
        onOpenChange(false);
    }

    const kepala = (p: number) => {
        const h = kolom?.[p * 2] ?? "";
        return /\((.*)\)/.exec(h)?.[1] ?? null;
    };

    return (
        <Dialog
            open={open}
            onClose={() => onOpenChange(false)}
            title={t.title(label)}
            sub={t.desc}
            size="sheet"
            lang={lang}
            actions={
                <>
                    {boleh &&
                        (simpan ? (
                            // A saved version goes back to the default on the server at once: hold, then confirm.
                            <HoldButton
                                label={t.restore}
                                disabled={busy || !bedaBawaan}
                                onHeld={() => setTanya(true)}
                            />
                        ) : (
                            <button
                                type="button"
                                className="btn"
                                disabled={busy || !bedaBawaan}
                                onClick={() => (setBaris(bawaan), setPapan(bawaanPapan))}
                            >
                                <ArrowCounterClockwiseIcon aria-hidden="true" />
                                {t.restore}
                            </button>
                        ))}
                    <button type="button" className="btn ml-auto" onClick={() => onOpenChange(false)}>
                        {t.cancel}
                    </button>
                    {boleh && (
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={busy || !berubah || salah.size > 0}
                            aria-busy={busy || undefined}
                            onClick={() => void kirim(baris)}
                        >
                            {t.save}
                        </button>
                    )}
                </>
            }
        >
            <div
                className="grid grid-cols-[minmax(0,1fr)] gap-4"
                style={{ "--mod-hue": `var(--mod-${modul})` } as CSSProperties}
            >
                {!boleh && (
                    <p
                        className="m-0 py-3 px-4 rounded-ctl border border-dashed border-hairline-strong bg-surface-3"
                        role="note"
                    >
                        {t.noRight}
                    </p>
                )}
                {papan.map((id, p) => {
                    const k = kepala(p);
                    return (
                        <section key={p} className="pindlg__board">
                            <div className="grid justify-items-start gap-1.5">
                                <span className="font-semibold">{k ? t.mcuFor(k) : t.mcu}</span>
                                <div className="seg seg--wrap" role="group" aria-label={k ? t.mcuFor(k) : t.mcu}>
                                    {PAPAN_ID.map((x) => (
                                        <button
                                            key={x}
                                            type="button"
                                            aria-pressed={x === id}
                                            onClick={() => {
                                                const ke = papan.map((y, i) => (i === p ? x : y));
                                                setPapan(ke);
                                                setBaris((b) => (b ? pindahPapan(modul, bawaan, b, ke) : b));
                                            }}
                                        >
                                            {PENDEK[x]}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <BoardJumper
                                papan={PAPAN[id]}
                                judul={k ? `${PAPAN[id].nama} · ${k}` : PAPAN[id].nama}
                                jumpers={jumpersDari(modul, bawaan, namaTabel, baris, p)}
                                modul={modul}
                                active={active}
                                setActive={setActive}
                                t={t}
                                onMove={(row, pad) =>
                                    setBaris((b) =>
                                        b
                                            ? b.map((r, i) =>
                                                  i === row
                                                      ? r.map((c, j) =>
                                                            j === p * 2 + 1 ? labelPad(PAPAN[id], pad) : c,
                                                        )
                                                      : r,
                                              )
                                            : b,
                                    )
                                }
                            />
                        </section>
                    );
                })}
                <p className="hint">{t.dragHint}</p>

                <table className="pindlg__table">
                    <caption className="text-faint text-[0.75rem] font-semibold tracking-[0.12em] uppercase">
                        {t.links}
                    </caption>
                    <thead>
                        <tr>
                            <th scope="col">{t.part}</th>
                            <th scope="col">{t.pin}</th>
                            <th scope="col">{t.inCode}</th>
                            <th scope="col">
                                <span className="sr">{t.changed}</span>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {baris.flatMap((row, r) =>
                            row
                                .map((v, k) => ({ v, k }))
                                .filter(({ k }) => k % 2 === 1 && namaTabel[r]?.[k - 1])
                                .map(({ v, k }) => {
                                    const tt = tautanSel(modul, r, k);
                                    const bad = salah.has(`${r}:${k}`);
                                    return (
                                        <tr
                                            key={`${r}:${k}`}
                                            data-on={active === r ? "yes" : undefined}
                                            onMouseEnter={() => setActive(r)}
                                            onMouseLeave={() => setActive(null)}
                                        >
                                            <td>{namaTabel[r][k - 1]}</td>
                                            <td>
                                                <span className="pintable__pin mono" data-kind={kindOf(v)}>
                                                    {v}
                                                </span>
                                            </td>
                                            <td>
                                                {tt ? (
                                                    <span className="mono hint">
                                                        {tt.jenis === "adc"
                                                            ? `ADC(${angkaPin(v) ?? "?"})`
                                                            : `${tt.nama} = ${angkaPin(v) ?? "?"}`}
                                                    </span>
                                                ) : (
                                                    <span className="hint">·</span>
                                                )}
                                            </td>
                                            <td>
                                                {bad ? (
                                                    <WarningIcon size={18} aria-label={t.bad} className="pindlg__bad" />
                                                ) : v !== bawaan[r][k] ? (
                                                    <Badge tone="accent">{t.changed}</Badge>
                                                ) : null}
                                            </td>
                                        </tr>
                                    );
                                }),
                        )}
                    </tbody>
                </table>
                {salah.size > 0 && <p className="hint pindlg__badline">{t.bad}</p>}
                {tanya && (
                    <Confirm
                        title={t.restoreAsk}
                        body={t.restoreBody}
                        no={t.cancel}
                        yes={t.restoreYes}
                        danger
                        busy={busy}
                        lang={lang}
                        onYes={() => void kirim(null).then(() => setTanya(false))}
                        onNo={() => setTanya(false)}
                    />
                )}
            </div>
        </Dialog>
    );
}
