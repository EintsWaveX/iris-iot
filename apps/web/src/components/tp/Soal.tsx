/** The TP's numbered questions. `mine` marks the others as not theirs; `kunci` puts the key under each one. */
import type { Lang } from "../../lib/language";
import { TP_NOMOR, poinNomor, sasaranNomor, type SoalTampil } from "../../lib/tp/tp";
import { TeksTp, type KunciTp } from "./shared";
import { TPS } from "./tpStrings";

export default function Soal({
    soal,
    lang,
    mine,
    tampil,
    kunci,
}: {
    soal: SoalTampil[];
    lang: Lang;
    mine?: number[];
    tampil?: number[];
    kunci?: KunciTp[] | null;
}) {
    const t = TPS[lang];
    const nomor = tampil ?? soal.map((_, i) => i + 1).slice(0, TP_NOMOR);
    return (
        <ol className="mtp-daftar">
            {nomor.map((no) => {
                const q = soal[no - 1];
                if (!q) return null;
                const milik = !mine || mine.includes(no);
                const k = kunci?.[no - 1];
                return (
                    <li key={no} data-mine={milik}>
                        <span className="mono mtp-daftar__no">{no}</span>
                        <div>
                            <p className="small">
                                {t.sasaran[sasaranNomor(no)]}
                                {!mine && ` · ${poinNomor(no)} ${t.poin}`}
                                {!milik && ` · ${t.bukanUntukmu}`}
                            </p>
                            <p>{q.teks}</p>
                            {q.bagian && (
                                <ol type="a">
                                    {q.bagian.map((b) => (
                                        <li key={b}>{b}</li>
                                    ))}
                                </ol>
                            )}
                            {kunci && (
                                <div className="mtp-kunci">
                                    <span className="lbl">{t.kunci}</span>
                                    {k?.teks.trim() ? (
                                        <TeksTp md={k.teks} gambar={k.gambar} lang={lang} />
                                    ) : (
                                        <p className="small">{t.kunciKosong}</p>
                                    )}
                                </div>
                            )}
                        </div>
                    </li>
                );
            })}
        </ol>
    );
}
