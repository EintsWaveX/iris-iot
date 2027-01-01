/** First Meet's part of the panel (mockup 14): who came, and from when they may sign in. It has no result, so no Cutting. */
import { useState } from "react";
import type { Lang } from "../../../lib/kelas";
import { AKHIR_MENIT } from "../../../lib/recruitment/gates";
import { isFail, ubahSetelan, useRecSettings } from "../../../lib/recruitment/client";
import { HADIR_MENIT } from "../../../lib/recruitment/settings";
import type { RecEvent } from "../../../lib/recruitment/types";
import Kehadiran from "../qr/Kehadiran";
import { HD } from "../qr/kehadiranStrings";
import SetelanDialog from "./SetelanDialog";
import NumberRow from "../../v2/NumberRow";

function Aturan({
    lang,
    menit,
    tutup,
    segar,
}: {
    lang: Lang;
    menit: number;
    tutup(): void;
    segar(menit: number): void;
}) {
    const t = HD[lang].aturan;
    const [awal] = useState(menit);
    const [isi, setIsi] = useState(awal);
    async function kirim() {
        if (isFail(await ubahSetelan("kehadiran", () => ({ menit: isi })))) return false;
        segar(isi);
        window.Toast?.show(t.disimpan, "ok");
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={t.judul}
            sub={t.isi}
            kotor={isi !== awal}
            bawaan={isi === AKHIR_MENIT}
            onBawaan={() => setIsi(AKHIR_MENIT)}
            kirim={kirim}
            onClose={tutup}
        >
            <div className="pan-angka">
                <NumberRow
                    lang={lang}
                    name={t.buka}
                    value={isi}
                    min={HADIR_MENIT[0]}
                    max={HADIR_MENIT[1]}
                    step={5}
                    fmt={(n) => t.menit(n)}
                    onChange={setIsi}
                />
            </div>
        </SetelanDialog>
    );
}

export default function FirstMeet({ lang, event }: { lang: Lang; event: RecEvent }) {
    const t = HD[lang].aturan;
    const q = useRecSettings(true),
        s = q.data?.settings.find((x) => x.key === "kehadiran");
    const menit = (s?.value as { menit: number } | undefined)?.menit;
    const [atur, setAtur] = useState(false);
    return (
        <div className="v2">
            <div className="pan-plot">
                <section className="card">
                    <Kehadiran lang={lang} event={event} />
                </section>
                {menit !== undefined && (
                    <div className="ed__row" data-absen="">
                        <p className="small">{t.kini(menit)}</p>
                        {s?.canEdit && (
                            <button type="button" className="btn" onClick={() => setAtur(true)}>
                                {t.judul}
                            </button>
                        )}
                    </div>
                )}
            </div>
            {atur && menit !== undefined && (
                <Aturan
                    lang={lang}
                    menit={menit}
                    tutup={() => setAtur(false)}
                    segar={(n) => (
                        q.ubah(
                            (d) =>
                                d && {
                                    ...d,
                                    settings: d.settings.map((x) =>
                                        x.key === "kehadiran" ? { ...x, value: { menit: n } } : x,
                                    ),
                                },
                        ),
                        q.refresh()
                    )}
                />
            )}
        </div>
    );
}
