/** ZSH's Akun tab, the other list: who was here in the last five minutes, on which page, and since when. */
import { useState } from "react";
import Badge from "../ui/Badge";
import { Paged } from "../ui/Pager";
import { useBerkala, usePanel, waktu } from "./zsh";

interface Orang {
    jenis: "asisten" | "praktikan" | "caas";
    nim: string;
    nama: string;
    kode: string | null;
    kelompok: number | null;
    halaman: string;
    sejak: number;
}
const PERAN = { asisten: "Asisten", praktikan: "Praktikan", caas: "CaAs" };

export default function Online({
    jenis,
    cari,
    onKeluar,
}: {
    jenis: string;
    cari: string;
    /** Asks, signs the person out everywhere; true when it was done. */
    onKeluar(o: Orang): Promise<boolean>;
}) {
    const { z } = usePanel();
    const [semua, setSemua] = useState<Orang[] | null>(null);
    const [keluar, setKeluar] = useState<string[]>([]);
    useBerkala(
        () => void z<{ orang: Orang[] }>("online", { diam: true }).then((r) => r.ok && setSemua(r.orang)),
        10_000,
    );
    if (!semua) return <p className="small">Memuat…</p>;
    const c = cari.trim().toLowerCase();
    const tampil = semua.filter(
        (o) => (!jenis || o.jenis === jenis) && `${o.nama} ${o.kode ?? ""} ${o.nim}`.toLowerCase().includes(c),
    );
    if (!tampil.length) return <p className="small">Tidak ada yang cocok dalam lima menit terakhir.</p>;
    return (
        <Paged items={tampil} id="zsh-online" size={20}>
            {(hal) => (
                <div className="tw11">
                    <table className="zsh__grid zsh__people">
                        <thead>
                            <tr>
                                <th>Orang</th>
                                <th>Halaman</th>
                                <th>Sejak</th>
                                <th>
                                    <span className="sr">Tindakan</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {hal.map((o) => (
                                <tr key={`${o.jenis}-${o.nim}`}>
                                    <td>
                                        <b>{o.nama}</b>
                                        <span className="small">
                                            <span className="mono">{o.kode ?? o.nim}</span> · {PERAN[o.jenis]}
                                            {o.kelompok !== null && ` · Kelompok ${o.kelompok}`}
                                        </span>
                                    </td>
                                    <td className="mono small">{o.halaman || "–"}</td>
                                    <td className="small">{waktu(new Date(o.sejak))}</td>
                                    <td>
                                        {keluar.includes(o.nim) ? (
                                            <Badge tone="muted">Dikeluarkan</Badge>
                                        ) : (
                                            <button
                                                type="button"
                                                className="btn btn--small btn--danger"
                                                onClick={async () =>
                                                    (await onKeluar(o)) && setKeluar((k) => [...k, o.nim])
                                                }
                                            >
                                                Keluarkan
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </Paged>
    );
}
