/** Closing the edition: when it happens by itself, for how long the data is kept, doing it by hand, and opening it again. */
import { useEffect, useState, type ReactNode } from "react";
import type { Lang } from "../../../../lib/kelas";
import { isFail, recPost, ubahSetelan } from "../../../../lib/recruitment/client";
import { ACCEPT_DEFAULT, KEEP_MAX, type AcceptSetting, type KeepUnit } from "../../../../lib/recruitment/settings";
import { simpanSampai } from "../../../../lib/recruitment/penerimaan";
import type { PnListResponse } from "../../../../lib/recruitment/terima-api";
import Confirm from "../../../ui/Confirm";
import Dialog from "../../../ui/Dialog";
import Field from "../../../ui/Field";
import HoldButton from "../../../ui/HoldButton";
import Stepper from "../../../ui/Stepper";
import { tgl } from "../../waktu";
import { bilang, wib } from "../jadwal/bantu";
import SetelanDialog from "../SetelanDialog";
import { jamWib, pesanPn, useKirim, type HalPn } from "./bantu";
import { TK } from "./terimaKata";
import Switch from "../../../ui/Switch";

/** The period and its unit are one row. */
type Kunci = Exclude<keyof AcceptSetting, "keepUnit">;
/** The smallest and largest value the server takes (settings.ts checkAccept). */
const BATAS = { closeDays: [0, 365], proposeDays: [0, 60], alumniYear: [0, 8], quota: [1, 200] } as const;
const SATUAN = { closeDays: "hari", proposeDays: "hari", alumniYear: undefined, quota: "orang" } as const;
const SEMUA: Kunci[] = ["autoClose", "closeDays", "keep", "proposeDays", "alumniYear", "quota"];

/** Longer than what the Privacy Notice says (legal.ts). */
const lebih = (a: AcceptSetting) =>
    simpanSampai(new Date(0), a.keep, a.keepUnit) >
    simpanSampai(new Date(0), ACCEPT_DEFAULT.keep, ACCEPT_DEFAULT.keepUnit);

/** The numbers of Penerimaan in a dialog. Only what was changed here is written, into what stands by then. */
export function AturDialog({
    lang,
    d,
    hanya = SEMUA,
    segar,
    tutup,
}: {
    lang: Lang;
    d: PnListResponse;
    hanya?: Kunci[];
    segar(): void;
    tutup(): void;
}) {
    const t = TK[lang].tutup,
        [awal] = useState(d.aturan),
        [isi, setIsi] = useState(awal);
    const milik: (keyof AcceptSetting)[] = hanya.includes("keep") ? [...hanya, "keepUnit"] : hanya;
    const beda = milik.filter((k) => isi[k] !== awal[k]);
    const catatan: Partial<Record<Kunci, string>> = {
        proposeDays: t.proposeIsi,
        alumniYear: t.alumniIsi,
        quota: t.quotaIsi,
    };
    /** About the same length in the other unit. */
    const satuan = (keepUnit: KeepUnit) =>
        keepUnit !== isi.keepUnit &&
        setIsi({
            ...isi,
            keepUnit,
            keep: keepUnit === "hari" ? isi.keep * 30 : Math.max(1, Math.round(isi.keep / 30)),
        });
    async function kirim() {
        const maks = KEEP_MAX[isi.keepUnit];
        if (isi.keep < 1 || isi.keep > maks) return t.keepSalah(maks, t[isi.keepUnit]);
        const r = await ubahSetelan("penerimaan", (kini) => ({
            ...ACCEPT_DEFAULT,
            ...kini,
            ...Object.fromEntries(beda.map((k) => [k, isi[k]])),
        }));
        if (isFail(r)) return pesanPn(r.kode, lang);
        segar();
        bilang(t.disimpan);
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={hanya[0] === "quota" ? TK[lang].tinjau.ubahTarget : t.ubah}
            kotor={beda.length > 0}
            bawaan={milik.every((k) => isi[k] === ACCEPT_DEFAULT[k])}
            onBawaan={() => setIsi((x) => ({ ...x, ...Object.fromEntries(milik.map((k) => [k, ACCEPT_DEFAULT[k]])) }))}
            kirim={kirim}
            onClose={tutup}
        >
            <div className="pan-angka">
                {hanya.map((k) => (
                    <div key={k} className="ed__row" data-atur={k}>
                        {k === "autoClose" ? (
                            <Switch checked={isi.autoClose} onChange={(on) => setIsi({ ...isi, autoClose: on })}>
                                {t.auto}
                            </Switch>
                        ) : k === "keep" ? (
                            <>
                                <span>
                                    <span id="pn-lama">{t.keep}</span>
                                    {lebih(isi) && <span className="small">{t.keepJanji(ACCEPT_DEFAULT.keep)}</span>}
                                </span>
                                <span className="grid-cols-[5rem_auto] items-center gap-2 font-normal fld">
                                    <input
                                        className="mono"
                                        inputMode="numeric"
                                        autoComplete="off"
                                        maxLength={4}
                                        aria-labelledby="pn-lama"
                                        value={isi.keep || ""}
                                        onChange={(e) =>
                                            setIsi({ ...isi, keep: Number(e.target.value.replace(/\D/g, "")) })
                                        }
                                    />
                                    <span className="seg" role="group" aria-label={t.keepSatuan}>
                                        {(["hari", "bulan"] as const).map((u) => (
                                            <button
                                                key={u}
                                                type="button"
                                                aria-pressed={isi.keepUnit === u}
                                                onClick={() => satuan(u)}
                                            >
                                                {t[u]}
                                            </button>
                                        ))}
                                    </span>
                                </span>
                            </>
                        ) : (
                            <>
                                <span>
                                    {t[k]}
                                    {catatan[k] && <span className="small">{catatan[k]}</span>}
                                </span>
                                <Stepper
                                    value={isi[k]}
                                    min={BATAS[k][0]}
                                    max={BATAS[k][1]}
                                    unit={SATUAN[k] && t[SATUAN[k]]}
                                    onChange={(v) => setIsi({ ...isi, [k]: v })}
                                    lang={lang}
                                />
                            </>
                        )}
                    </div>
                ))}
            </div>
        </SetelanDialog>
    );
}

type Data = { year: number; n: number; berkas: number; sampai: string | null; boleh: boolean };

/** The data of this edition once it is closed, and of the editions before it that still hold any. */
function HapusData({ lang, kunci, tutup, segar }: { lang: Lang; kunci: string; tutup: boolean; segar(): void }) {
    const [isi, setIsi] = useState<(Data & { lama: Data[] }) | null>(null),
        [ulang, setUlang] = useState(0);
    useEffect(() => {
        let batal = false;
        // Practice and who may not get no card at all.
        void recPost<Data & { ok: true; lama: Data[] }>("edition-purge", { preview: true }).then(
            (r) => !batal && setIsi(isFail(r) ? null : r),
        );
        return () => void (batal = true);
    }, [kunci, ulang]);
    const lagi = () => (setUlang((x) => x + 1), segar());
    return (
        <>
            {isi && tutup && <HapusSatu lang={lang} isi={isi} segar={lagi} />}
            {isi?.lama.map((x) => (
                <HapusSatu key={x.year} lang={lang} isi={x} lama segar={lagi} />
            ))}
        </>
    );
}

/** What was promised to be kept only for a while: deleted by hand, once its time is over, with the edition's year typed. */
function HapusSatu({ lang, isi, lama = false, segar }: { lang: Lang; isi: Data; lama?: boolean; segar(): void }) {
    const t = TK[lang].hapus,
        { sibuk, kirim } = useKirim(lang, segar),
        tahun = String(isi.year),
        ada = isi.n > 0;
    const [buka, setBuka] = useState(false),
        [ketik, setKetik] = useState("");
    async function hapus() {
        if (await kirim("edition-purge", { year: isi.year, confirm: ketik.trim() }, t.sudah)) setBuka(false);
    }
    return (
        <section className="card" data-hapus={tahun} aria-labelledby={`pn-hapus-${tahun}`}>
            <h3 id={`pn-hapus-${tahun}`}>{lama ? t.judulLama(isi.year, isi.n) : t.judul}</h3>
            {ada && <p className="small">{t.isi}</p>}
            <p className="small" data-kapan="">
                {!ada
                    ? t.sudah
                    : isi.boleh
                      ? t.boleh
                      : isi.sampai
                        ? t.mulai(tgl(wib(isi.sampai).tanggal, lang))
                        : t.tutupDulu}
            </p>
            {ada && isi.boleh && (
                <div className="acts">
                    <button
                        type="button"
                        className="btn btn--text-danger"
                        onClick={() => (setKetik(""), setBuka(true))}
                    >
                        {t.tombol}
                    </button>
                </div>
            )}
            {buka && (
                <Dialog
                    open
                    lang={lang}
                    title={lama ? t.tanyaLama(isi.year) : t.tanya}
                    onClose={() => setBuka(false)}
                    tahan={() => sibuk}
                    actions={
                        <>
                            <button
                                type="button"
                                className="btn dlg__left"
                                disabled={sibuk}
                                onClick={() => setBuka(false)}
                            >
                                {TK[lang].batal}
                            </button>
                            <button
                                type="button"
                                className="btn btn--danger"
                                disabled={sibuk || ketik.trim() !== tahun}
                                aria-busy={sibuk || undefined}
                                onClick={() => void hapus()}
                            >
                                {t.ya}
                            </button>
                        </>
                    }
                >
                    <p data-banyak="">{t.banyak(isi.n, isi.berkas)}</p>
                    <p className="small">{t.tinggal}</p>
                    <Field label={t.ketik(tahun)}>
                        <input
                            inputMode="numeric"
                            autoComplete="off"
                            maxLength={4}
                            value={ketik}
                            onChange={(e) => setKetik(e.target.value)}
                        />
                    </Field>
                </Dialog>
            )}
        </section>
    );
}

export default function Tutup({ lang, d, boleh, refresh }: HalPn) {
    const t = TK[lang].tutup,
        a = d.aturan,
        c = d.close,
        { sibuk, kirim } = useKirim(lang, refresh),
        [atur, setAtur] = useState(false),
        [tanya, setTanya] = useState(false);
    const hari = (iso: string) => tgl(wib(iso).tanggal, lang);
    const angka: [string, ReactNode][] = [
        [t.sendiri, !a.autoClose ? t.mati : c.closeAt ? hari(c.closeAt) : t.nanti(a.closeDays)],
        [t.simpan, c.keepUntil ? hari(c.keepUntil) : t.simpanNanti(a.keep, t[a.keepUnit])],
        [t.proposeDays, a.proposeDays ? `${a.proposeDays} ${t.hari}` : t.tidakDitawarkan],
        [t.alumniYear, a.alumniYear || "–"],
    ];
    const kapan = c.closedAt ?? c.closeAt;
    return (
        <>
            <section className="card" aria-labelledby="pn-aturan">
                <div className="card__head">
                    <h3 id="pn-aturan">{t.aturan}</h3>
                    {boleh && (
                        <button type="button" className="btn btn--small" onClick={() => setAtur(true)}>
                            {t.ubah}
                        </button>
                    )}
                </div>
                <dl className="figs pan-pntutup">
                    {angka.map(([k, v]) => (
                        <div key={k}>
                            <dt>{k}</dt>
                            <dd>{v}</dd>
                        </div>
                    ))}
                </dl>
            </section>
            {d.tanpaAkun > 0 && (
                <div className="gbanner gbanner--warn">
                    <p>{t.tanpaAkun(d.tanpaAkun)}</p>
                </div>
            )}
            <section className="card" aria-labelledby="pn-tutup">
                <h3 id="pn-tutup">
                    {c.closed
                        ? c.closedBy
                            ? t.oleh(c.closedBy, jamWib(kapan!, lang))
                            : t.olehJadwal(jamWib(kapan!, lang))
                        : t.judul}
                </h3>
                <ul className="grid gap-2 m-0 pl-5 list-disc max-w-[80ch]">
                    <li>{t.isi}</li>
                    <li>{t.isiAkun}</li>
                    <li>{t.isiBuka}</li>
                </ul>
                {!d.terkunci && !c.closed && <p className="pan-catat">{t.belumKunci}</p>}
                {d.boleh &&
                    (c.closed ? (
                        <button type="button" className="btn btn--primary" onClick={() => setTanya(true)}>
                            {t.buka}
                        </button>
                    ) : (
                        <HoldButton
                            label={t.tahan}
                            disabled={sibuk}
                            onHeld={() => void kirim("pn-close", { confirm: true }, t.ditutup)}
                        />
                    ))}
            </section>
            {d.boleh && (
                <HapusData lang={lang} kunci={`${c.closedAt} ${c.keepUntil}`} tutup={c.closed} segar={refresh} />
            )}
            {atur && <AturDialog lang={lang} d={d} segar={refresh} tutup={() => setAtur(false)} />}
            {tanya && (
                <Confirm
                    lang={lang}
                    title={t.bukaJudul}
                    body={t.bukaIsi}
                    no={TK[lang].batal}
                    yes={t.buka}
                    busy={sibuk}
                    onNo={() => setTanya(false)}
                    onYes={() => void kirim("pn-reopen", { confirm: true }, t.dibuka).then(() => setTanya(false))}
                />
            )}
        </>
    );
}
