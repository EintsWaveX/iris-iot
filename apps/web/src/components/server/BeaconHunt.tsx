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
import Stepper from "../v2/Stepper";
import { B } from "./beaconStrings";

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
