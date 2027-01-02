/** A TP window as a card: its state, the time left, and the days it runs. The praktikan's and the asisten's TP step share it. */
import type { CSSProperties, ReactNode } from "react";
import { useDetik } from "../../lib/app";
import { jamServer } from "../../lib/clock";
import type { Lang } from "../../lib/language";
import { modulLabel } from "../../lib/labels";
import type { KeadaanJendela } from "../../lib/tp/tp";
import Badge from "../ui/Badge";
import { WinTrack, judulJendela, waktuPanjang, type JendelaInfo } from "./shared";
import { TPS } from "./tpStrings";

/** Days, hours, minutes and seconds to an instant on the lab's clock. */
export function Hitung({
    lang,
    ke,
    label,
    tutup,
}: {
    lang: Lang;
    ke: string;
    label: string;
    /** Counting to the close: the last three hours warn */ tutup?: boolean;
}) {
    useDetik();
    const s = Math.max(0, Math.ceil((Date.parse(ke) - jamServer()) / 1000));
    return (
        <div role="timer" aria-label={label} data-mepet={(tutup && s < 3 * 3600) || undefined}>
            <p className="small">{label}</p>
            <dl className="figs">
                {[Math.floor(s / 86400), Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60].map(
                    (x, i) => (
                        <div key={i}>
                            <dt>{TPS[lang].satuan[i]}</dt>
                            <dd className="mono">{i ? String(x).padStart(2, "0") : x}</dd>
                        </div>
                    ),
                )}
            </dl>
        </div>
    );
}

export default function Jendela({
    lang,
    modul,
    j,
    k,
    kosong,
    children,
}: {
    lang: Lang;
    modul: number;
    j: JendelaInfo | null;
    k: KeadaanJendela | null;
    /** Said when no window is set. */ kosong: string;
    children?: ReactNode;
}) {
    const t = TPS[lang];
    return (
        <section className="card mtp-jen" style={{ "--m": `var(--mod-${modul})` } as CSSProperties}>
            <div className="card__head">
                <div>
                    <h2>{judulJendela(k, j, lang)}</h2>
                    <p className="eyebrow">
                        {t.tp} · {modulLabel(modul, lang)}
                    </p>
                </div>
                <Badge tone={k === "buka" ? "ok" : "muted"}>{k ? t.keadaan[k] : t.tanpaJendela}</Badge>
            </div>
            {j ? (
                <div className="mtp-jen__isi">
                    {k !== "tutup" && (
                        <Hitung
                            lang={lang}
                            ke={k === "buka" ? j.tutup : j.buka}
                            label={k === "buka" ? t.tutupDalam : t.bukaDalam}
                            tutup={k === "buka"}
                        />
                    )}
                    <div>
                        <WinTrack j={j} lang={lang} />
                        <p className="small mtp-jen__kapan">
                            {t.sampai(waktuPanjang(j.buka, lang), waktuPanjang(j.tutup, lang))}
                        </p>
                    </div>
                </div>
            ) : (
                <p className="mtp-jen__kapan">{kosong}</p>
            )}
            {children}
        </section>
    );
}
