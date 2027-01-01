/**
 * Mode TOT banner (2026-10-05): under the nav on every Asisten page while
 * TOT is on, so nobody forgets that real Praktikan cannot join a session. Links to
 * the Mode TOT page (/tot). useTotAktif keeps the state for the nav's TOT
 * chip and this banner, refreshed on the `tot` live update.
 */
import RailRow from "../v2/shell/RailRow";
import { useCallback, useEffect, useState } from "react";
import { ChalkboardTeacherIcon } from "@phosphor-icons/react";
import { dict, getJson, href } from "../../lib/app";
import { useSiaran } from "../../lib/siaran";
import type { Lang } from "../../lib/kelas";
import { usePresence } from "../ui/usePresence";

/** Fired by Preparation's switch so this page's banner follows at once. */
export const TOT_BERUBAH = "iris:tot";

const T = dict({
    id: {
        h: "Mode TOT aktif",
        p: "Praktikan asli tidak bisa ikut sesi sampai Mode TOT dimatikan.",
        go: "Buka Mode TOT",
    },
    en: {
        h: "TOT Mode is on",
        p: "Real Praktikan can't join a session until TOT Mode is switched off.",
        go: "Open TOT Mode",
    },
});

/** Whether Mode TOT is on; null until known */
export function useTotAktif(enabled: boolean): boolean | null {
    const [on, setOn] = useState<boolean | null>(null);
    const load = useCallback(() => {
        if (!enabled) return;
        getJson<{ ok: boolean; aktif?: boolean }>("/api/session/tot")
            .then((d) => d.ok && setOn(!!d.aktif))
            .catch(() => {});
    }, [enabled]);
    useEffect(() => {
        load();
        window.addEventListener(TOT_BERUBAH, load);
        return () => window.removeEventListener(TOT_BERUBAH, load);
    }, [load]);
    useSiaran(["tot"], load, enabled);
    return on;
}

export default function TotNotice({ lang, on }: { lang: Lang; on: boolean }) {
    const t = T[lang];
    const pres = usePresence(on);
    if (!pres.shown) return null;
    return (
        <RailRow
            className={pres.className}
            icon={<ChalkboardTeacherIcon size={20} aria-hidden="true" />}
            title={t.h}
            text={t.p}
        >
            <a className="btn btn--small" href={href(lang, "/tot")}>
                {t.go}
            </a>
        </RailRow>
    );
}
