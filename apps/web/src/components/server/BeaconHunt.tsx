/**
 * The Module 4 board layout (2026-11-13): how many Beacons the lab uses, and which groups each one
 * serves (src/lib/beacon-bersama.ts). One control, two homes like JaringanHunt: the Server page's
 * Pengaturan and the Konsol's Mulai Perburuan dialog. Changing it is refused
 * once the hunt has started (api/_lib/beacon-api.ts).
 */
import { useState } from "react";
import { getJson, postJson } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/kelas";
import {
    bacaBeacon,
    jumlahBeaconEfektif,
    kelompokDilayani,
    type PengaturanBeacon,
    type PolaBeacon,
} from "../../lib/beacon-bersama";
import Stepper from "../ui/Stepper";

/**
 * Strings for the Module 4 board layout control (BeaconHunt.tsx), 2026-11-13.
 * Indonesian first, then English.
 */
interface BeaconTeks {
    title: string;
    sub: string;
    label: string;
    perGroup: string;
    shared: string;
    less: string;
    more: string;
    pattern: string;
    interleaved: string;
    contiguous: string;
    /** "Beacon 1: kelompok 1, 3, 5" */
    line: (beacon: number, groups: number[]) => string;
    ownHint: string;
    sharedHint: string;
    lockedHint: string;
    redownload: string;
    saved: string;
    locked: string;
    fail: string;
}

const B: Record<Lang, BeaconTeks> = {
    id: {
        title: "Beacon Modul 4",
        sub: "Berapa Beacon yang dipakai lab, dan kelompok mana yang dilayani tiap Beacon.",
        label: "Jumlah Beacon Modul 4",
        perGroup: "Satu per kelompok",
        shared: "Dibagi",
        less: "Kurangi jumlah Beacon",
        more: "Tambah jumlah Beacon",
        pattern: "Pembagian kelompok",
        interleaved: "Selang",
        contiguous: "Berurutan",
        line: (b, g) => `Beacon ${b}: kelompok ${g.join(", ")}`,
        ownHint: "Tiap kelompok punya Beacon sendiri.",
        sharedHint:
            "Kelompok yang berbagi satu Beacon memburu tempat sembunyi yang sama. Tiap Beacon dipasang lewat Upload oleh salah satu kelompoknya, dan papan itu memancar untuk semua kelompok yang dilayaninya.",
        lockedHint: "Perburuan sudah dimulai, jadi jumlah Beacon tidak bisa diganti lagi.",
        redownload:
            "Beacon yang sudah dipasang harus dipasang ulang lewat Upload, karena kelompok yang dilayaninya berubah.",
        saved: "Jumlah Beacon diganti",
        locked: "Perburuan sudah dimulai, jumlah Beacon tidak bisa diganti.",
        fail: "Jumlah Beacon belum bisa diganti. Coba lagi.",
    },
    en: {
        title: "Module 4 Beacons",
        sub: "How many Beacons the lab uses, and which groups each Beacon serves.",
        label: "Module 4 Beacon count",
        perGroup: "One per group",
        shared: "Shared",
        less: "Fewer Beacons",
        more: "More Beacons",
        pattern: "How groups are split",
        interleaved: "Alternating",
        contiguous: "In order",
        line: (b, g) => `Beacon ${b}: group ${g.join(", ")}`,
        ownHint: "Each group has its own Beacon.",
        sharedHint:
            "Groups that share a Beacon hunt the same hiding spot. Each Beacon is set up through Upload by one of its groups, and that board transmits for every group it serves.",
        lockedHint: "The hunt has started, so the Beacon count can't be changed any more.",
        redownload: "A Beacon that was already set up must be uploaded again, because the groups it serves changed.",
        saved: "Beacon count changed",
        locked: "The hunt has started, the Beacon count can't be changed.",
        fail: "Couldn't change the Beacon count. Try again.",
    },
};

interface Keadaan {
    ok: boolean;
    jumlah: number | null;
    pola: PolaBeacon;
    jumlahKelompok: number;
    terkunci: boolean;
    sesiModul4: boolean;
}

export default function BeaconHunt({ lang }: { lang: Lang }) {
    const t = B[lang];
    const baca = usePoll(
        () => getJson<Keadaan>("/api/session/beacons"),
        60_000,
        true,
        ["sesi", "buru", "server"],
        0,
        "beacon-hunt",
    );
    const [sibuk, setSibuk] = useState(false);
    const data = baca.data;
    const p: PengaturanBeacon | null = data ? bacaBeacon({ jumlah: data.jumlah, pola: data.pola }) : null;
    const G = data?.jumlahKelompok ?? 0;
    const dibagi = !!p && p.jumlah !== null && p.jumlah < G;

    async function simpan(baru: PengaturanBeacon) {
        if (!p || sibuk || data?.terkunci) return;
        if (baru.jumlah === p.jumlah && baru.pola === p.pola) return;
        setSibuk(true);
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/beacons", baru).catch(
            () => ({ ok: false, kode: undefined }) as { ok: boolean; kode?: string },
        );
        setSibuk(false);
        if (r.ok) window.Toast?.show(t.saved, "ok");
        else window.Toast?.show(r.kode === "hunt_berjalan" ? t.locked : t.fail, "danger");
        baca.refresh();
    }

    // One line per Beacon: which groups it serves
    const garis: string[] = [];
    if (p && dibagi) {
        const dilihat = new Set<number>();
        for (let g = 1; g <= G && garis.length < jumlahBeaconEfektif(p, G); g++) {
            if (dilihat.has(g)) continue;
            const lingkup = kelompokDilayani(g, G, p);
            lingkup.forEach((x) => dilihat.add(x));
            garis.push(t.line(garis.length + 1, lingkup));
        }
    }

    const kunci = !data || data.terkunci || sibuk;
    const pilihan = <T extends string>(label: string, nilai: T, opsi: [T, string][], onPilih: (v: T) => void) => (
        <div className="seg" role="group" aria-label={label}>
            {opsi.map(([v, l]) => (
                <button key={v} type="button" aria-pressed={nilai === v} disabled={kunci} onClick={() => onPilih(v)}>
                    {l}
                </button>
            ))}
        </div>
    );
    return (
        <div className="opt10">
            <span>
                <b>{t.title}</b>
                <span className="small" role="status">
                    {data?.terkunci ? t.lockedHint : dibagi ? t.sharedHint : t.ownHint}
                </span>
                {garis.map((x) => (
                    <span key={x} className="small text-text">
                        {x}
                    </span>
                ))}
                {data?.sesiModul4 && !data.terkunci && dibagi && <span className="small">{t.redownload}</span>}
            </span>
            {p && G > 1 && (
                <span className="grid gap-2 justify-items-start wide:justify-items-end">
                    {pilihan(
                        t.label,
                        p.jumlah === null ? "satu" : "bagi",
                        [
                            ["satu", t.perGroup],
                            ["bagi", t.shared],
                        ],
                        (v) => void simpan({ ...p, jumlah: v === "satu" ? null : Math.max(1, G - 1) }),
                    )}
                    {p.jumlah !== null && !data?.terkunci && (
                        <>
                            <span role="group" aria-label={t.label}>
                                <Stepper
                                    value={Math.min(p.jumlah, G)}
                                    min={1}
                                    max={G}
                                    unit="Beacon"
                                    onChange={(v) => void simpan({ ...p, jumlah: v })}
                                    lang={lang}
                                />
                            </span>
                            {pilihan<PolaBeacon>(
                                t.pattern,
                                p.pola,
                                [
                                    ["selang", t.interleaved],
                                    ["berurutan", t.contiguous],
                                ],
                                (v) => void simpan({ ...p, pola: v }),
                            )}
                        </>
                    )}
                </span>
            )}
        </div>
    );
}
