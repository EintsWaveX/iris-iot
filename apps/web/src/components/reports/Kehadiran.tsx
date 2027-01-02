/** One person's teaching attendance this semester: the six counts, the cuts, and what happened. */
import type { Lang } from "../../lib/language";
import Beberapa from "../ui/Beberapa";
import { barisRiwayat, ubin, type RekapOrang } from "./hadir-orang";
import { H } from "./hadirStrings";
import { rupiahSingkat } from "../../lib/team/teaching-attendance";

export default function Kehadiran({
    data,
    ulang,
    lang,
}: {
    data: RekapOrang | "gagal" | null;
    ulang: () => void;
    lang: Lang;
}) {
    const t = H[lang];
    if (data === null)
        return <div className="h-24 rounded-ctl bg-surface-1 motion-safe:animate-pulse" aria-busy="true" />;
    if (data === "gagal")
        return (
            <p className="ed__row" role="alert">
                {t.loadFail}
                <button type="button" className="btn btn--small" onClick={ulang}>
                    {t.retry}
                </button>
            </p>
        );
    const baris = barisRiwayat(lang, data);
    const potongan = [data.potong ? rupiahSingkat(data.potong) : "", data.sesiNol ? t.unpaid(data.sesiNol) : ""]
        .filter(Boolean)
        .join(" · ");
    return (
        <>
            <dl className="figs org-hadir">
                {ubin(lang, data).map((u) => (
                    <div key={u.l}>
                        <dt>{u.l}</dt>
                        <dd data-tone={u.n ? u.tone : undefined}>{u.n}</dd>
                    </div>
                ))}
            </dl>
            {data.potong !== undefined && (
                <p className="ed__row">
                    <span>{t.cutsLine}</span>
                    <b className={potongan ? "mono" : undefined}>{potongan || t.noCuts}</b>
                </p>
            )}
            {baris.length === 0 ? (
                <p className="small">{t.listEmpty}</p>
            ) : (
                <Beberapa id="laporan-potongan" className="org-log" awal={3} lang={lang}>
                    {baris.map((b, i) => (
                        <li key={`${b.urut}-${i}`}>
                            <span className="small">{b.tgl}</span>
                            <span>{b.teks}</span>
                        </li>
                    ))}
                </Beberapa>
            )}
        </>
    );
}
