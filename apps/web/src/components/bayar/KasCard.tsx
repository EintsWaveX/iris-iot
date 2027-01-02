/** Uang kas: today's percentage, the next one when it is already set, exceptions per person and the history. A new percentage counts from its own date. */
import { useState } from "react";
import { PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { tanggalPanjang } from "../../lib/app";
import { KAS_MAKS, KAS_MIN, pisah, rupiah, tarifPada, TARIF_UNIT_AWAL } from "../../lib/team/payments";
import { semesterDariTanggal } from "../../lib/schedule/parser";
import { hariIni } from "../schedule/tanggal";
import type { Ctx } from "../team/data";
import Badge from "../ui/Badge";
import Dialog from "../ui/Dialog";
import Field from "../ui/Field";
import Stepper from "../ui/Stepper";
import { kirimBayar, type BayarData } from "./data";
import { B, pesanB } from "./strings";
import { Paged } from "../ui/Pager";
import DateInput from "../ui/DateInput";

type Isi = { c: Ctx; data: BayarData; muat: () => Promise<void> };
const persenTeks = (n: number) => `${n}%`;

/** The rate in force on a date, exceptions aside; the server lists this semester's and every later one. */
const tarifDi = (data: BayarData, tanggal: string) =>
    tarifPada(
        data.kas.riwayat.map((r) => ({ ...r, semester: data.semester })),
        data.semester,
        tanggal,
    );

/** Sends one change and says how it went; true when it is in. */
async function kirim(
    { c, muat }: Isi,
    body: Record<string, unknown>,
    pesan: string,
    undo?: () => void,
): Promise<boolean> {
    const t = B[c.lang];
    const r = await kirimBayar(body);
    window.Toast?.show(r.ok ? pesan : pesanB(t, r.kode), r.ok ? "ok" : "danger", r.ok && undo ? { undo } : undefined);
    await muat();
    return r.ok;
}

function UbahKas(p: Isi & { onClose: () => void }) {
    const { c, data, onClose } = p;
    const { lang } = c;
    const t = B[lang];
    const [persen, setPersen] = useState(data.kas.persen);
    const [mulai, setMulai] = useState(hariIni);
    const [alasan, setAlasan] = useState("");
    const [busy, setBusy] = useState(false);
    /** What it would change: the rate on that date, which may be one already scheduled. */
    const semula = tarifDi(data, mulai)?.persen ?? data.kas.persen;
    const contoh = pisah(data.tarifUnit.reguler || TARIF_UNIT_AWAL.reguler, persen);
    return (
        <Dialog
            open
            onClose={onClose}
            title={t.kasAsk}
            sub={t.kasAskDesc(semula, persen, t.semester(mulai ? semesterDariTanggal(mulai) : data.semester))}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn" onClick={onClose}>
                        {t.cancel}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={persen === semula || !mulai || busy}
                        aria-busy={busy || undefined}
                        onClick={async () => {
                            setBusy(true);
                            const nanti = mulai > hariIni();
                            const ok = await kirim(
                                p,
                                { aksi: "kas", persen, berlakuMulai: mulai, alasan },
                                nanti ? t.kasNext(tanggalPanjang(mulai, lang), persen) : t.kasSaved(persen),
                            );
                            setBusy(false);
                            if (ok) onClose();
                        }}
                    >
                        {t.save}
                    </button>
                </>
            }
        >
            <div className="fld" role="group" aria-label={t.kasPercent}>
                <span>{t.kasPercent}</span>
                <Stepper
                    value={persen}
                    min={KAS_MIN}
                    max={KAS_MAKS}
                    fmt={persenTeks}
                    onChange={setPersen}
                    lang={lang}
                />
                <p className="small">
                    {t.kasExample}: {t.kasExampleLine(rupiah(contoh.kotor), rupiah(contoh.kas), rupiah(contoh.bersih))}
                </p>
            </div>
            <Field label={t.kasFrom} hint={t.kasRule}>
                <DateInput type="date" value={mulai} onChange={setMulai} />
            </Field>
            <Field label={t.kasWhy}>
                <input
                    value={alasan}
                    maxLength={200}
                    placeholder={t.kasWhyPh}
                    onChange={(e) => setAlasan(e.target.value)}
                />
            </Field>
        </Dialog>
    );
}

function Pengecualian(p: Isi & { onClose: () => void }) {
    const { c, data, onClose } = p;
    const t = B[c.lang];
    const orang = c.data.orang.filter((o) => o.status === "aktif").map((o) => ({ nim: o.nim, nama: c.w.who(o.nim) }));
    const [nim, setNim] = useState("");
    const [persen, setPersen] = useState(5);
    const [alasan, setAlasan] = useState("");
    const [busy, setBusy] = useState(false);
    /** Somebody who has one already: it opens on what they have. */
    const pilih = (n: string) => {
        const ada = data.kas.pengecualian.find((e) => e.nim === n);
        setNim(n);
        if (!ada) return;
        setPersen(ada.persen);
        setAlasan(ada.alasan ?? "");
    };
    return (
        <Dialog
            open
            onClose={onClose}
            title={t.excAddTitle}
            lang={c.lang}
            actions={
                <>
                    <button type="button" className="btn" onClick={onClose}>
                        {t.cancel}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!nim || busy}
                        aria-busy={busy || undefined}
                        onClick={async () => {
                            setBusy(true);
                            const ok = await kirim(
                                p,
                                { aksi: "pengecualian", nim, persen, alasan, semester: data.semester },
                                t.excSaved(c.w.who(nim), persen),
                            );
                            setBusy(false);
                            if (ok) onClose();
                        }}
                    >
                        {t.save}
                    </button>
                </>
            }
        >
            <Field label={t.excWho}>
                <select value={nim} onChange={(e) => pilih(e.target.value)}>
                    <option value="" disabled>
                        {t.excPick}
                    </option>
                    {orang
                        .sort((a, b) => a.nama.localeCompare(b.nama))
                        .map((o) => (
                            <option key={o.nim} value={o.nim}>
                                {o.nama}
                            </option>
                        ))}
                </select>
            </Field>
            <div className="fld" role="group" aria-label={t.excPct}>
                <span>{t.excPct}</span>
                <Stepper
                    value={persen}
                    min={KAS_MIN}
                    max={KAS_MAKS}
                    fmt={persenTeks}
                    onChange={setPersen}
                    lang={c.lang}
                />
            </div>
            <Field label={t.kasWhy}>
                <input value={alasan} maxLength={200} onChange={(e) => setAlasan(e.target.value)} />
            </Field>
        </Dialog>
    );
}

export default function KasCard(p: Isi) {
    const { c, data } = p;
    const { lang, w } = c;
    const t = B[lang];
    const k = data.kas;
    const [dialog, setDialog] = useState<"kas" | "orang" | null>(null);
    const kini = tarifDi(data, hariIni());
    const oleh = k.riwayat.find((r) => r.id === kini?.id)?.oleh;
    const nanti = k.riwayat.filter((r) => r.berlakuMulai > hariIni());
    const tanggal = [...new Set(nanti.map((r) => r.berlakuMulai))]
        .sort()
        .find((x) => tarifDi(data, x)!.persen !== k.persen);
    const berikut = tanggal && tarifDi(data, tanggal);
    const contoh = pisah(data.tarifUnit.reguler || TARIF_UNIT_AWAL.reguler, k.persen);
    return (
        <section className="card byr-kas" aria-labelledby="byr-ks-h">
            <div className="card__head">
                <h2 id="byr-ks-h">{t.kas}</h2>
                <button type="button" className="btn btn--small" onClick={() => setDialog("kas")}>
                    <PencilSimpleIcon aria-hidden="true" />
                    {t.change}
                </button>
            </div>
            <p className="byr-besar">{persenTeks(k.persen)}</p>
            {kini && (
                <p className="small">{t.kasSince(tanggalPanjang(kini.berlakuMulai, lang), oleh ? w.who(oleh) : "")}</p>
            )}
            {berikut && (
                <p>
                    <b>{t.kasNext(tanggalPanjang(berikut.berlakuMulai, lang), berikut.persen)}</b>
                </p>
            )}
            <p className="small">
                {t.kasExample}: {t.kasExampleLine(rupiah(contoh.kotor), rupiah(contoh.kas), rupiah(contoh.bersih))}
            </p>
            <h3>{t.exc}</h3>
            {k.pengecualian.length === 0 ? (
                <p className="small">{t.excNone}</p>
            ) : (
                <Paged items={k.pengecualian} id="kas-pengecualian" size={5} lang={lang}>
                    {(hal) => (
                        <ul className="byr-exc">
                            {hal.map((e) => (
                                <li key={e.nim}>
                                    <Badge tone="accent">{persenTeks(e.persen)}</Badge>
                                    <span>
                                        <b>{w.who(e.nim)}</b>
                                        {e.alasan && <span className="small">{e.alasan}</span>}
                                    </span>
                                    <button
                                        type="button"
                                        className="icon-btn icon-btn--sm"
                                        aria-label={`${t.excRemove}: ${w.who(e.nim)}`}
                                        title={t.excRemove}
                                        onClick={() =>
                                            void kirim(
                                                p,
                                                { aksi: "hapus_pengecualian", nim: e.nim, semester: data.semester },
                                                t.excRemoved,
                                                () =>
                                                    void kirim(
                                                        p,
                                                        {
                                                            aksi: "pengecualian",
                                                            nim: e.nim,
                                                            persen: e.persen,
                                                            alasan: e.alasan ?? "",
                                                            semester: data.semester,
                                                        },
                                                        t.excSaved(w.who(e.nim), e.persen),
                                                    ),
                                            )
                                        }
                                    >
                                        <TrashIcon aria-hidden="true" />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </Paged>
            )}
            <button type="button" className="btn btn--small byr-tambah" onClick={() => setDialog("orang")}>
                <PlusIcon aria-hidden="true" />
                {t.excAdd}
            </button>
            {k.riwayat.length > 0 && (
                <details className="teks11">
                    <summary>{t.history}</summary>
                    <Paged items={[...k.riwayat].reverse()} id="kas-riwayat" size={5} lang={lang}>
                        {(hal) => (
                            <ul className="byr-exc">
                                {hal.map((h) => (
                                    <li key={h.id}>
                                        <Badge tone="muted">{persenTeks(h.persen)}</Badge>
                                        <span>
                                            <b>{t.histFrom(tanggalPanjang(h.berlakuMulai, lang))}</b>
                                            <span className="small">
                                                {[h.oleh && w.who(h.oleh), h.alasan].filter(Boolean).join(" · ")}
                                            </span>
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Paged>
                </details>
            )}
            {dialog === "kas" && <UbahKas {...p} onClose={() => setDialog(null)} />}
            {dialog === "orang" && <Pengecualian {...p} onClose={() => setDialog(null)} />}
        </section>
    );
}
