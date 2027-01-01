/**
 * The Module 4 network switch (2026-11-11): IRIS_IOT (the PC's hotspot) or
 * the internet (phone hotspots, hunt.irisiotlab.com). One control, two homes:
 * the Server page's Pengaturan and the Konsol's Mulai Perburuan dialog, so the Asisten sees and can change it right where the
 * hunt starts (the guided fallback when the internet side isn't ready).
 * Changing it is refused once the hunt has started (api/_lib/jaringan-api.ts).
 */
import { useState } from "react";
import { getJson, postJson } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/kelas";
import { jaringanValid, type Jaringan } from "../../lib/jaringan";
import { J } from "./jaringanStrings";

interface Keadaan {
    ok: boolean;
    jaringan: Jaringan;
    terkunci: boolean;
    sesiModul4: boolean;
}

export default function JaringanHunt({ lang }: { lang: Lang }) {
    const t = J[lang];
    const baca = usePoll(
        () => getJson<Keadaan>("/api/session/jaringan"),
        60_000,
        true,
        ["sesi", "buru", "server"],
        0,
        "jaringan-hunt",
    );
    const [sibuk, setSibuk] = useState(false);
    const data = baca.data;
    const sekarang = data && jaringanValid(data.jaringan) ? data.jaringan : null;

    async function pilih(baru: string) {
        if (!jaringanValid(baru) || baru === sekarang || sibuk || data?.terkunci) return;
        setSibuk(true);
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/jaringan", {
            jaringan: baru,
        }).catch(() => ({ ok: false, kode: undefined }) as { ok: boolean; kode?: string });
        setSibuk(false);
        if (r.ok) window.Toast?.show(t.saved, "ok");
        else window.Toast?.show(r.kode === "hunt_berjalan" ? t.locked : t.fail, "danger");
        baca.refresh();
    }

    const pilihan: [Jaringan, string][] = [
        ["iris_iot", t.irisIot],
        ["internet", t.internet],
    ];
    return (
        <div className="opt10">
            <span>
                <b>{t.title}</b>
                <span className="small" role="status">
                    {data?.terkunci
                        ? t.lockedHint
                        : sekarang === "iris_iot"
                          ? t.irisIotHint
                          : sekarang === "internet"
                            ? t.internetHint
                            : ""}
                </span>
                {data?.sesiModul4 && !data.terkunci && <span className="small">{t.redownload}</span>}
            </span>
            <div className="seg" role="group" aria-label={t.label}>
                {pilihan.map(([v, l]) => (
                    <button
                        key={v}
                        type="button"
                        aria-pressed={sekarang === v}
                        disabled={!data || data.terkunci || sibuk}
                        onClick={() => void pilih(v)}
                    >
                        {l}
                    </button>
                ))}
            </div>
        </div>
    );
}
