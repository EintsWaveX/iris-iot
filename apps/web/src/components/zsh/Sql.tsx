import { useState } from "react";
import { LockSimpleIcon, PencilSimpleIcon } from "@phosphor-icons/react";
import { jamMenit } from "../../lib/app";
import { sqlMenulis } from "./tabel";
import { bilangan, usePanel } from "./zsh";
import { Paged } from "../ui/Pager";

export interface Ikut {
    tabel: string;
    ubah: number;
    hapus: number;
}

export const sebutIkut = (ikut: Ikut[]): string =>
    ikut
        .map(
            (i) =>
                `${i.tabel} (${[i.ubah && `${i.ubah} berubah`, i.hapus && `${i.hapus} terhapus`].filter(Boolean).join(", ")})`,
        )
        .join(", ");

interface Hasil {
    kolom: string[];
    baris: (string | null)[][];
    info: string;
}

/** One statement at a time. Tulis is a choice of its own: until then a change is not even sent. */
export default function Sql() {
    const { z, kode, tahan, kabar, tulisSampai } = usePanel();
    const [q, setQ] = useState("SELECT kode, nama, status\nFROM asisten\nWHERE status <> 'aktif'\nORDER BY kode;");
    const [maunya, setMaunya] = useState(false);
    const [h, setH] = useState<Hasil | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const [riwayat, setRiwayat] = useState<{ q: string; pada: number }[]>([]);
    const tulis = maunya && tulisSampai > Date.now();

    async function pilihTulis() {
        if (
            tulisSampai > Date.now() ||
            (await kode(
                "Aktifkan Mode Tulis?",
                "Kueri UPDATE, INSERT dan DELETE berjalan langsung di basis data selama 10 menit.",
            ))
        )
            setMaunya(true);
    }
    async function jalankan() {
        if (!q.trim() || sibuk) return;
        setSibuk(true);
        setH(null);
        const selesai = (x: Hasil) => {
            setH(x);
            setRiwayat((r) => [{ q, pada: Date.now() }, ...r.filter((y) => y.q !== q)].slice(0, 20));
        };
        if (!sqlMenulis(q)) {
            const r = await z<{
                kolom: string[];
                baris: (string | null)[][];
                lebih: boolean;
                ms: number;
            }>("db-tanya", { sql: q });
            if (r.ok)
                selesai({
                    ...r,
                    info: `${r.baris.length}${r.lebih ? " baris pertama" : " baris"} · ${r.ms} ms`,
                });
        } else if (!tulis) kabar("Mode Hanya Baca: hanya SELECT. Pilih Tulis untuk mengubah data.", "warn");
        else {
            type Tulis = {
                hasil: { berubah: number; ikut: Ikut[]; kolom: string[]; baris: (string | null)[][] };
            };
            const t = await z<Tulis>("sql-tinjau", { sql: q });
            if (
                t.ok &&
                (await tahan({
                    judul: "Jalankan di Basis Data?",
                    isi: `${bilangan(t.hasil.berubah)} baris akan berubah:`,
                    sql: q.trim(),
                    catatan: `${t.hasil.ikut.length ? `Yang tersentuh: ${sebutIkut(t.hasil.ikut)}. ` : ""}Tercatat di Audit, tetapi tidak bisa diurungkan dari panel.`,
                    tombol: "Tahan untuk Jalankan",
                }))
            ) {
                const r = await z<Tulis>("sql-jalan", { sql: q });
                if (r.ok)
                    selesai({
                        ...r.hasil,
                        info: `${bilangan(r.hasil.berubah)} baris berubah · tercatat di Audit`,
                    });
            }
        }
        setSibuk(false);
    }

    return (
        <>
            <div className="zsh__sqlbar">
                <div className="seg" role="group" aria-label="Mode SQL">
                    <button type="button" aria-pressed={!tulis} onClick={() => setMaunya(false)}>
                        <LockSimpleIcon aria-hidden="true" />
                        Hanya Baca
                    </button>
                    <button type="button" aria-pressed={tulis} onClick={() => void pilihTulis()}>
                        <PencilSimpleIcon aria-hidden="true" />
                        Tulis
                    </button>
                </div>
                <span className="small">
                    {tulis
                        ? `Mode Tulis aktif sampai ${jamMenit(new Date(tulisSampai))}. Setiap kueri tercatat di Audit.`
                        : "SELECT saja. Tulis meminta kode autentikator dan tercatat di Audit."}
                </span>
            </div>
            <textarea
                className="zsh__in mono h-auto py-3 font-mono text-[0.95rem] leading-relaxed"
                rows={5}
                aria-label="Kueri SQL"
                spellCheck={false}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                        e.preventDefault();
                        void jalankan();
                    }
                }}
            />
            <div className="acts">
                <button
                    type="button"
                    className="btn btn--primary"
                    disabled={sibuk || !q.trim()}
                    aria-busy={sibuk || undefined}
                    onClick={() => void jalankan()}
                >
                    Jalankan
                </button>
                <span className="small">Ctrl+Enter</span>
            </div>
            <div aria-live="polite" className="zsh__pane">
                {h && h.kolom.length > 0 && (
                    <Paged items={h.baris} id="zsh-sql" size={20}>
                        {(hal) => (
                            <div className="tw11 zsh__hasil">
                                <table className="zsh__grid">
                                    <thead>
                                        <tr>
                                            {h.kolom.map((k, i) => (
                                                <th key={i}>{k}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {hal.map((b, i) => (
                                            <tr key={i}>
                                                {b.map((v, j) => (
                                                    <td key={j} className={v === null ? "zsh__null" : undefined}>
                                                        {v ?? "NULL"}
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Paged>
                )}
                {h && <p className="small">{h.info}</p>}
            </div>
            {riwayat.length > 0 && (
                <details>
                    <summary className="small">Riwayat kueri</summary>
                    <Paged items={riwayat} id="zsh-sql-riwayat" size={5}>
                        {(hal) => (
                            <ul className="zsh__list mono small">
                                {hal.map((r) => (
                                    <li key={r.pada}>
                                        <button type="button" className="zsh__link" onClick={() => setQ(r.q)}>
                                            {r.q.replace(/\s+/g, " ").slice(0, 160)}
                                        </button>
                                        <span>{jamMenit(new Date(r.pada))}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Paged>
                </details>
            )}
        </>
    );
}
