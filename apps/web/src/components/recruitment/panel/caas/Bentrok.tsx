/** A colleague wrote something else in this box meanwhile: whose text stays is chosen here, nothing is written over. */
import type { Lang } from "../../../../lib/language";
import { LACI } from "./laciStrings";
import type { Simpan } from "./useSimpan";

export default function Bentrok({ lang, s }: { lang: Lang; s: Simpan }) {
    const t = LACI[lang].rincian;
    if (s.lain === null) return null;
    return (
        <div className="gbanner gbanner--warn" role="alert">
            <p>{s.lain ? t.bentrok(s.lain) : t.bentrokKosong}</p>
            <span className="acts">
                <button type="button" className="btn btn--small" onClick={() => void s.pilih(false)}>
                    {t.pakaiDia}
                </button>
                <button type="button" className="btn btn--small" onClick={() => void s.pilih(true)}>
                    {t.pakaiAku}
                </button>
            </span>
        </div>
    );
}
