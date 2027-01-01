/** Kelola TP before its data is there: loading, or that it failed with the way to try again. */
import type { Lang } from "../../lib/kelas";
import StateView from "../v2/StateView";
import { KT } from "./kelolaStrings";

export default function Memuat({ lang, gagal, ulang }: { lang: Lang; gagal: boolean; ulang: () => void }) {
    const k = KT[lang];
    if (!gagal) return <StateView kind="loading" title={k.memuat} />;
    return (
        <StateView
            kind="error"
            title={k.gagalMuat}
            action={
                <button type="button" className="btn btn--primary" onClick={ulang}>
                    {k.coba}
                </button>
            }
        />
    );
}
