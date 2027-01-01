/**
 * Says so when this page's live updates stop (2026-10-05): a tab whose
 * socket died kept showing Mode TOT as on after it was switched off
 * elsewhere. While the banner shows, lib/siaran.ts refetches the page's
 * data every 30 s and keeps reconnecting; it goes away once live again.
 * A short grace period keeps it from flashing on every page load.
 */
import RailRow from "../v2/shell/RailRow";
import { useEffect, useState } from "react";
import { ArrowClockwiseIcon, CloudSlashIcon, WifiSlashIcon } from "@phosphor-icons/react";
import { dict } from "../../lib/app";
import { segarkanSemua, useSiaranStatus } from "../../lib/siaran";
import type { Lang } from "../../lib/kelas";
import { usePresence } from "../ui/usePresence";

const T = dict({
    id: {
        h: "Halaman ini tidak live",
        p: "Menyambung ulang. Sementara itu datanya diambil ulang tiap 30 detik.",
        go: "Ambil Ulang",
        back: "Live lagi, data sudah terbaru.",
    },
    en: {
        h: "This page isn't live",
        p: "Reconnecting. Meanwhile its data is fetched again every 30 seconds.",
        go: "Refresh Now",
        back: "Live again, the data is up to date.",
    },
});

const TENGGANG_MS = 4000;

export default function LiveNotice({ lang }: { lang: Lang }) {
    const t = T[lang];
    const status = useSiaranStatus();
    const [tampil, setTampil] = useState(false);

    useEffect(() => {
        if (status !== "putus") {
            if (tampil && status === "live") window.Toast?.show(t.back, "ok");
            setTampil(false);
            return;
        }
        const id = setTimeout(() => {
            if (!document.hidden) setTampil(true);
        }, TENGGANG_MS);
        return () => clearTimeout(id);
    }, [status]);

    const pres = usePresence(tampil);
    if (!pres.shown) return null;
    return (
        <RailRow
            className={pres.className}
            icon={<CloudSlashIcon size={20} aria-hidden="true" />}
            title={t.h}
            text={t.p}
        >
            <button type="button" className="btn btn--small" onClick={segarkanSemua}>
                <ArrowClockwiseIcon size={16} weight="bold" aria-hidden="true" />
                {t.go}
            </button>
        </RailRow>
    );
}

const L = dict({
    id: { putus: "Menyambung ulang", why: "Menyambung ulang. Data diambil ulang tiap 30 detik." },
    en: { putus: "Reconnecting", why: "Reconnecting. The data is fetched again every 30 seconds." },
});

/** The header's reconnect mark (mockup 01-shell .conn): shown only while this page's live updates are down. */
export function LiveStatus({ lang }: { lang: Lang }) {
    const t = L[lang];
    if (useSiaranStatus() !== "putus") return null;
    return (
        <span className="conn" role="status" title={t.why}>
            <WifiSlashIcon aria-hidden="true" />
            <span>{t.putus}</span>
        </span>
    );
}
