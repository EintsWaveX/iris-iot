/** ZSH's Kesehatan tab: the last 24 hours of the server, one chart per measure (server/health.ts takes the points). */

// ===== Imports =====
import { useMemo, useState } from "react";
import { EVERY_MS, POINTS, type HealthPoint } from "../../lib/health";
import { jamServer } from "../../lib/clock";
import ZoomChart, { useZoom, type Titik } from "../server/ZoomChart";
import { bilangan, useBerkala, usePanel } from "./zsh";

// ===== Constants =====
type Ukur = Exclude<keyof HealthPoint, "t">;
const UKURAN: { k: Ukur; nama: string; isi: string; satuan: string; c: string; maks?: number }[] = [
    { k: "cpu", nama: "Prosesor", isi: "Beban rata-rata", satuan: "%", c: "var(--accent)", maks: 100 },
    { k: "ram", nama: "Memori", isi: "Yang terpakai", satuan: "%", c: "var(--ok)", maks: 100 },
    { k: "p95", nama: "Kecepatan", isi: "95 dari 100 jawaban lebih cepat dari ini", satuan: "ms", c: "var(--violet)" },
    { k: "errors", nama: "Galat", isi: "Jawaban yang gagal dalam lima menit", satuan: "galat", c: "var(--danger)" },
];

// ===== Helpers =====
/** One place for every five minutes of the day, so a time without the server shows as a gap. */
export function sehari(titik: readonly HealthPoint[], kini: number): Titik[] {
    const awal = kini - POINTS * EVERY_MS;
    const hasil: Titik[] = Array.from({ length: POINTS }, (_, i) => ({ t: awal + (i + 1) * EVERY_MS, v: {} }));
    for (const { t, ...v } of titik) {
        const i = Math.ceil((t - awal) / EVERY_MS) - 1;
        if (hasil[i]) hasil[i] = { t, v };
    }
    return hasil;
}

// ===== Component =====
function Grafik({ u, seri, batas }: { u: (typeof UKURAN)[number]; seri: Titik[]; batas?: number }) {
    const zoom = useZoom(seri.length);
    const nilai = seri.map((s) => s.v[u.k]).filter((v): v is number => typeof v === "number");
    const maks = u.maks ?? Math.max(10, ...nilai);
    return (
        <section className="card">
            <div className="card__head">
                <div>
                    <h2>{u.nama}</h2>
                    <p className="small">{u.isi}</p>
                </div>
                <b className="mono">{nilai.length ? `${bilangan(nilai.at(-1)!)} ${u.satuan}` : "–"}</b>
            </div>
            <ZoomChart
                sm
                seri={seri}
                zoom={zoom}
                lang="id"
                label={`${u.nama} dalam 24 jam terakhir`}
                empty=""
                panels={[
                    {
                        k: u.k,
                        label: u.nama,
                        judul: `0 sampai ${bilangan(maks)} ${u.satuan}`,
                        lo: 0,
                        hi: maks,
                        c: u.c,
                        unit: u.satuan,
                        batas,
                    },
                ]}
            />
        </section>
    );
}

export default function Kesehatan() {
    const { z } = usePanel();
    const [{ titik, batasCpu }, setData] = useState<{ titik: HealthPoint[] | null; batasCpu?: number }>({
        titik: null,
    });
    useBerkala(
        () =>
            void z<{ titik: HealthPoint[]; batasCpu: number }>("kesehatan", { diam: true }).then(
                (r) => r.ok && setData(r),
            ),
        60_000,
    );
    const seri = useMemo(() => sehari(titik ?? [], jamServer()), [titik]);
    if (!titik) return <p className="small">Memuat…</p>;
    if (!titik.length)
        return (
            <p className="small">
                Belum ada catatan. Titik pertama muncul lima menit setelah web menyala, kalau folder ZSH sudah ada di PC
                Server (DEPLOY bagian 12).
            </p>
        );
    return (
        <div className="grid gap-4 @min-[1100px]/zsh:grid-cols-2">
            {UKURAN.map((u) => (
                <Grafik key={u.k} u={u} seri={seri} batas={u.k === "cpu" ? batasCpu : undefined} />
            ))}
        </div>
    );
}
