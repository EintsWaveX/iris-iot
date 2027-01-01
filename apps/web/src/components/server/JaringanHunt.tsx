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

/**
 * Strings for the Module 4 network switch (JaringanHunt.tsx), 2026-11-11.
 * Indonesian first, then English.
 */
interface JaringanTeks {
    title: string;
    sub: string;
    irisIot: string;
    internet: string;
    irisIotHint: string;
    internetHint: string;
    lockedHint: string;
    redownload: string;
    saved: string;
    locked: string;
    fail: string;
    label: string;
}

const J: Record<Lang, JaringanTeks> = {
    id: {
        title: "Jaringan Modul 4",
        sub: "Dipakai Beacon, Hunter, dan HP anggota di perburuan. Pilih sebelum praktikan mengunduh sketsa.",
        irisIot: "IRIS_IOT",
        internet: "Internet",
        irisIotHint:
            "PC lab membuat Wi-Fi IRIS_IOT. Beacon, Hunter, dan HP anggota menyambung ke situ, papan skor di 192.168.4.1, tanpa internet.",
        internetHint:
            "Tiap kelompok menyalakan hotspot di satu HP (IRIS-G<n>). Papan skor di hunt.irisiotlab.com lewat tunnel, HP anggota pakai data seluler.",
        lockedHint: "Perburuan sudah dimulai, jadi jaringannya tidak bisa diganti lagi.",
        redownload:
            "Praktikan yang sudah mengunduh sketsa harus mengunduhnya lagi, karena nama Wi-Fi dan alamat papan skor berubah.",
        saved: "Jaringan perburuan diganti",
        locked: "Perburuan sudah dimulai, jaringan tidak bisa diganti.",
        fail: "Jaringan belum bisa diganti. Coba lagi.",
        label: "Jaringan perburuan Modul 4",
    },
    en: {
        title: "Module 4 Network",
        sub: "Used by the Beacon, the Hunter and the members' phones in the hunt. Pick it before the students download the sketches.",
        irisIot: "IRIS_IOT",
        internet: "Internet",
        irisIotHint:
            "The lab PC makes the IRIS_IOT Wi-Fi. The Beacon, the Hunter and the members' phones join it, the scoreboard is at 192.168.4.1, no internet needed.",
        internetHint:
            "Each group turns on a hotspot on one phone (IRIS-G<n>). The scoreboard is at hunt.irisiotlab.com through the tunnel, members' phones use mobile data.",
        lockedHint: "The hunt has started, so the network can't be changed any more.",
        redownload:
            "Students who already downloaded a sketch must download it again, because the Wi-Fi name and the scoreboard address change.",
        saved: "Hunt network changed",
        locked: "The hunt has started, the network can't be changed.",
        fail: "Couldn't change the network. Try again.",
        label: "Module 4 hunt network",
    },
};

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
