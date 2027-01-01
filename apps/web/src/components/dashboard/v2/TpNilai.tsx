/** One module's TP, a mark and the grader's note per question. */
import { href } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { modulLabel } from "../../../lib/labels";
import { poinNomor } from "../../../lib/tp";
import { useTpSaya } from "../../tp/shared";
import Dialog from "../../v2/Dialog";
import { DS } from "../dashStrings";
import { DB } from "./dasborStrings";

export default function TpNilai({ lang, modul, onClose }: { lang: Lang; modul: number; onClose: () => void }) {
    const v = DB[lang];
    const { data, errors } = useTpSaya(true, modul);
    const m = data?.modul.find((x) => x.modul === modul);
    return (
        <Dialog
            open
            onClose={onClose}
            size="wide"
            title={v.tpJudul(modulLabel(modul, lang))}
            sub={m?.total != null ? v.tpSub(m.total, m.dinilaiOleh) : undefined}
            lang={lang}
            actions={
                <a className="btn" href={href(lang, `/modules/${modul}?step=tp`)}>
                    {v.tpSoal}
                </a>
            }
        >
            {data ? (
                <ol className="das-soal">
                    {data.nomor.map((no) => {
                        const x = m?.skor?.[no];
                        return (
                            <li key={no}>
                                <span className="mono">{no}</span>
                                <span>
                                    {data.soal?.[no - 1]?.teks}
                                    {x?.catatan && <span className="small">{x.catatan}</span>}
                                </span>
                                <b className="mono">
                                    {x?.skor ?? "-"}/{poinNomor(no)}
                                </b>
                            </li>
                        );
                    })}
                </ol>
            ) : (
                <p aria-busy={!errors}>{errors ? DS[lang].gagal : v.memuat}</p>
            )}
        </Dialog>
    );
}
