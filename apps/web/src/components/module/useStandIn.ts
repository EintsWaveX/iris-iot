/** Who answers for the group on this page: the Praktikan, or an Asisten standing in for the group they hold. */
import { useEffect, useState } from "react";
import { getJson } from "../../lib/app";
import { dengar } from "../../lib/live/broadcast";

/** Lihat Sebagai Praktikan: the group an Asisten views the page as. */
interface Wakil {
    nomor: number;
    /** This Asisten holds the group: full control. */
    own: boolean;
    sesiId: number;
    /** "Name (CODE)" of whoever holds it. */
    pemegang: string | null;
}

interface LabSaya {
    ok: boolean;
    sesi: { modul: number; kelompok: number; dari: number } | null;
    pegang?: number[];
    sesiId?: number;
    pemegang?: Record<string, string>;
}

/** `?lihat=N` for an Asisten: undefined while loading, null when it does not apply. */
export function useWakil(modul: number, asisten: boolean, pro: number | null): Wakil | null | undefined {
    const [dariUrl] = useState(() =>
        typeof location === "undefined" ? NaN : Number(new URLSearchParams(location.search).get("lihat")),
    );
    // Projector mode shows the group the Asisten holds, without ?lihat=.
    const lihat = pro ?? dariUrl;
    const minta = asisten && Number.isInteger(lihat) && lihat >= 1;
    const [w, setW] = useState<Wakil | null | undefined>(undefined);
    // Asked again when the session or a group's holder changes, or the
    // projector would keep acting as the group's holder after that.
    const [kali, setKali] = useState(0);
    useEffect(() => {
        if (!minta) return;
        return dengar(["sesi", "nilai"], () => setKali((n) => n + 1));
    }, [minta]);
    useEffect(() => {
        if (!minta) return;
        let alive = true;
        getJson<LabSaya>("/api/session/lab?saya=1")
            .then((d) => {
                if (!alive) return;
                const s = d.ok ? d.sesi : null;
                setW(
                    s && s.modul === modul && lihat > s.dari && lihat <= s.dari + s.kelompok && d.sesiId
                        ? {
                              nomor: lihat,
                              own: (d.pegang ?? []).includes(lihat),
                              sesiId: d.sesiId,
                              pemegang: d.pemegang?.[lihat] ?? null,
                          }
                        : null,
                );
            })
            .catch(() => alive && setW(null));
        return () => {
            alive = false;
        };
    }, [minta, modul, lihat, kali]);
    return minta ? w : null;
}
