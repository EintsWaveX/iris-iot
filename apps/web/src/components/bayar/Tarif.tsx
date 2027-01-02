/** The rates per group and the attendance cuts. Only what I touched is a draft; a colleague's change to the rest shows at once and is never sent back. */
import { useState, type RefObject } from "react";
import { useTahanPergi } from "../../lib/unsaved";
import { rupiah } from "../../lib/team/payments";
import { TELAT_MAKS } from "../../lib/team/teaching-attendance";
import type { Lang } from "../../lib/language";
import { useJaga, type Jaga } from "../schedule/fokus";
import Stepper from "../ui/Stepper";
import { kirimBayar, type BayarData } from "./data";
import { B, pesanB } from "./strings";

const KELAS = ["reguler", "internasional"] as const;

export default function Tarif({
    lang,
    data,
    jaga,
    muat,
}: {
    lang: Lang;
    data: BayarData;
    jaga: RefObject<Jaga | null>;
    muat: () => Promise<void>;
}) {
    const t = B[lang];
    const kini = { ...data.tarifUnit, ...data.tarifPotongan };
    const [draf, setDraf] = useState<Partial<typeof kini>>({});
    const [busy, setBusy] = useState(false);
    const v = { ...kini, ...draf };
    const beda = (k: keyof typeof kini) => v[k] !== kini[k];
    const kotor = (Object.keys(draf) as (keyof typeof kini)[]).some(beda);
    const sah = KELAS.every((k) => v[k] > 0);
    useTahanPergi(kotor);

    async function simpan(): Promise<boolean> {
        if (!sah) {
            window.Toast?.show(pesanB(t, "format_salah"), "danger");
            return false;
        }
        setBusy(true);
        const kelas = KELAS.filter(beda);
        const kirim = [
            ...(kelas.length
                ? [
                      {
                          body: { aksi: "tarif", ...Object.fromEntries(kelas.map((k) => [k, v[k]])) },
                          pesan: t.ratesSaved,
                          k: kelas as readonly string[],
                      },
                  ]
                : []),
            ...(beda("perMenit") || beda("maks")
                ? [
                      {
                          body: { aksi: "potongan", perMenit: v.perMenit, maks: v.maks },
                          pesan: t.cutSaved,
                          k: ["perMenit", "maks"],
                      },
                  ]
                : []),
        ];
        let ok = true;
        const beres: string[] = [];
        for (const x of kirim) {
            const r = await kirimBayar(x.body);
            window.Toast?.show(r.ok ? x.pesan : pesanB(t, r.kode), r.ok ? "ok" : "danger");
            if (r.ok) beres.push(...x.k);
            else ok = false;
        }
        await muat();
        setDraf((d) =>
            Object.fromEntries(
                Object.entries(d).filter(([k, x]) => !(beres.includes(k) && x === v[k as keyof typeof kini])),
            ),
        );
        setBusy(false);
        return ok;
    }
    const buang = () => setDraf({});
    useJaga(jaga, kotor ? { body: t.leaveRates, simpan, buang } : null);

    return (
        <section className="card byr-tarif" aria-labelledby="byr-tf-h">
            <div className="card__head">
                <div>
                    <h2 id="byr-tf-h">{t.rates}</h2>
                    <p className="small">{t.ratesHint}</p>
                </div>
            </div>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(11.5rem,1fr))] gap-4">
                {KELAS.map((k) => (
                    <label key={k} className="fld">
                        <span>{t[k]}</span>
                        <span className="byr-rp">
                            Rp
                            <input
                                className="mono"
                                inputMode="numeric"
                                value={v[k] ? v[k].toLocaleString("id-ID") : ""}
                                aria-invalid={!v[k] || undefined}
                                onChange={(e) =>
                                    setDraf({ ...draf, [k]: Number(e.target.value.replace(/\D/g, "").slice(0, 8)) })
                                }
                            />
                        </span>
                    </label>
                ))}
            </div>
            <h3>{t.cutsHead}</h3>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(11.5rem,1fr))] gap-4">
                <div className="fld" role="group" aria-label={t.cutRateLabel}>
                    <span>{t.cutRateLabel}</span>
                    <Stepper
                        value={v.perMenit}
                        min={0}
                        max={10_000}
                        step={500}
                        fmt={rupiah}
                        onChange={(perMenit) => setDraf({ ...draf, perMenit })}
                        lang={lang}
                    />
                </div>
                <div className="fld" role="group" aria-label={t.cutMax}>
                    <span>{t.cutMax}</span>
                    <Stepper
                        value={v.maks}
                        min={1}
                        max={TELAT_MAKS}
                        fmt={t.cutMin}
                        onChange={(maks) => setDraf({ ...draf, maks })}
                        lang={lang}
                    />
                </div>
            </div>
            <p className="small byr-maks">{t.cutHint(rupiah(v.perMenit * v.maks))}</p>
            <div className="acts">
                {kotor && (
                    <button type="button" className="btn" disabled={busy} onClick={buang}>
                        {t.cancel}
                    </button>
                )}
                <button
                    type="button"
                    className="btn btn--primary"
                    disabled={!kotor || !sah || busy}
                    aria-busy={busy || undefined}
                    onClick={() => void simpan()}
                >
                    {t.save}
                </button>
            </div>
        </section>
    );
}
