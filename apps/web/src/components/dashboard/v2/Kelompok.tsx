/** Kelompokmu: initials, the names on request, and the group's asisten. */
import { useState } from "react";
import type { Lang } from "../../../lib/kelas";
import { namaAsisten } from "../../../lib/people";
import { inisial } from "../../tp/shared";
import { DS } from "../dashStrings";
import type { Hasil } from "./jenis";

export default function Kelompok({ lang, hasil, me }: { lang: Lang; hasil: Hasil | null; me: string }) {
    const t = DS[lang];
    const [buka, setBuka] = useState(false);
    const k = hasil?.kelompok;
    if (!k) return null;
    return (
        <section className="card das-grp">
            <div className="card__head">
                <h2>{t.groupH}</h2>
                <span className="small">{t.anggotaN(k.anggota.length)}</span>
            </div>
            <ul data-buka={buka || undefined}>
                {k.anggota.map((x) => (
                    <li key={x} data-me={x === me || undefined}>
                        <span className="avatar" aria-hidden="true">
                            {inisial(x)}
                        </span>
                        <span className={buka ? undefined : "sr"}>{x === me ? `${x} · ${t.kamu}` : x}</span>
                    </li>
                ))}
            </ul>
            <div className="endrow">
                <span className="small">{t.asistenLine(hasil.asisten ? namaAsisten(hasil.asisten) : t.belumAda)}</span>
                <button type="button" className="btn btn--small" aria-expanded={buka} onClick={() => setBuka(!buka)}>
                    {buka ? t.tutupNama : t.lihatNama}
                </button>
            </div>
        </section>
    );
}
