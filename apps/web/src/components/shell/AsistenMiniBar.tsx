/**
 * The Asisten's own running-session bar (Phase 9, mockup G6 "ABanner"):
 * under the nav on every page except the Console while a session they
 * teach runs (`mengajar` from /api/session/now): the module, the clock
 * strip, and a way back to the session. The nav clock steps aside for it.
 */
import { dict, href, menitBerjalan, useTick, type SesiNow } from "../../lib/app";
import { durasiSesi } from "../../lib/jadwal";
import type { Lang } from "../../lib/kelas";
import { modulLabel } from "../../lib/labels";
import KodeMasuk from "./KodeMasuk";

const T = dict({
    id: {
        region: "Sesimu berjalan",
        name: "Sesimu Berjalan",
        open: "Buka Sesi",
        left: (m: number) => `sisa ${m} menit`,
    },
    en: {
        region: "Your session is running",
        name: "Your Session Is Running",
        open: "Open Session",
        left: (m: number) => `${m} minutes left`,
    },
});

export default function AsistenMiniBar({ lang, s }: { lang: Lang; s: SesiNow }) {
    const t = T[lang];
    const tick = useTick(30_000);
    const left = Math.max(0, durasiSesi(s) - menitBerjalan(s.mulaiPada, tick));
    return (
        <div className="minibar" role="region" aria-label={t.region}>
            <div className="wrap minibar__in">
                <b>
                    {modulLabel(s.modul, lang)} · {t.name}
                </b>
                <span>{t.left(left)}</span>
                <span className="minibar__acts">
                    {s.kodeMasuk && <KodeMasuk kode={s.kodeMasuk} lang={lang} />}
                    <a className="btn btn--small" href={href(lang, "/session")}>
                        {t.open}
                    </a>
                </span>
            </div>
        </div>
    );
}
