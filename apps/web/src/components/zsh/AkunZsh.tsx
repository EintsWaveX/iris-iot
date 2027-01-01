import { useEffect, useState } from "react";
import { EyeIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import Badge from "../ui/Badge";
import Dialog from "../ui/Dialog";
import { simpanLihat } from "./lihat";
import UbahAsisten from "./UbahAsisten";
import { dariPg, usePanel, waktu } from "./zsh";
import { Paged } from "../ui/Pager";

interface Akun {
    jenis: "asisten" | "praktikan" | "caas";
    nim: string;
    nama: string;
    kode: string | null;
    peran: string;
    status: string;
    terakhir: string | null;
}
const JENIS = [
    ["", "Semua"],
    ["asisten", "Asisten"],
    ["praktikan", "Praktikan"],
    ["caas", "CaAs"],
] as const;

export default function AkunZsh() {
    const { z, tahan, kabar } = usePanel();
    const [jenis, setJenis] = useState("");
    const [cari, setCari] = useState("");
    const [d, setD] = useState<{ akun: Akun[]; lebih: boolean } | null>(null);
    const [ubah, setUbah] = useState<Akun | null>(null);
    const [muat, setMuat] = useState(0);
    const [tautan, setTautan] = useState<{ nama: string; alamat: string } | null>(null);
    useEffect(() => {
        let batal = false;
        const t = setTimeout(async () => {
            const r = await z<{ akun: Akun[]; lebih: boolean }>("akun", { jenis, cari });
            if (r.ok && !batal) setD(r);
        }, 250);
        return () => {
            batal = true;
            clearTimeout(t);
        };
    }, [jenis, cari, z, muat]);

    async function lihat(a: Akun) {
        const r = await z("lihat", { jenis: a.jenis, nim: a.nim });
        if (!r.ok) return;
        simpanLihat(a.kode ?? a.nama);
        location.assign(a.jenis === "caas" ? "/recruitment" : "/");
    }
    async function sandi(a: Akun) {
        const r = await z<{ tautan: string }>("akun-sandi", { nim: a.nim });
        if (r.ok) setTautan({ nama: a.nama, alamat: r.tautan });
    }
    async function keluar(a: Akun) {
        const ya = await tahan({
            judul: `Keluarkan ${a.nama}?`,
            isi: "Semua perangkatnya keluar dalam beberapa detik. Akunnya tetap ada dan bisa masuk lagi.",
            tombol: "Tahan untuk Keluarkan",
        });
        if (ya && (await z("akun-keluar", { jenis: a.jenis, nim: a.nim })).ok)
            kabar(`${a.nama} dikeluarkan dari semua perangkat.`);
    }

    return (
        <>
            <div className="fb">
                <div className="seg" role="group" aria-label="Peran">
                    {JENIS.map(([id, nama]) => (
                        <button key={id} type="button" aria-pressed={jenis === id} onClick={() => setJenis(id)}>
                            {nama}
                        </button>
                    ))}
                </div>
                <label className="field field--grow">
                    <MagnifyingGlassIcon aria-hidden="true" />
                    <input
                        type="search"
                        placeholder="Cari nama, kode atau NIM"
                        aria-label="Cari akun"
                        value={cari}
                        onChange={(e) => setCari(e.target.value)}
                    />
                </label>
            </div>
            {!d ? (
                <p className="small">Memuat…</p>
            ) : d.akun.length ? (
                <Paged items={d.akun} id="zsh-akun" size={20}>
                    {(hal) => (
                        <div className="tw11">
                            <table className="zsh__grid zsh__people">
                                <thead>
                                    <tr>
                                        <th>Akun</th>
                                        <th>Terakhir masuk</th>
                                        <th>
                                            <span className="sr">Tindakan</span>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {hal.map((a) => (
                                        <tr key={`${a.jenis}-${a.nim}`}>
                                            <td>
                                                <b>{a.nama}</b>
                                                <span className="small">
                                                    <span className="mono">{a.kode ?? a.nim}</span> · {a.peran}
                                                </span>
                                                {a.status !== "aktif" && <Badge tone="warn">{a.status}</Badge>}
                                            </td>
                                            <td className="small">{a.terakhir ? waktu(dariPg(a.terakhir)) : "–"}</td>
                                            <td>
                                                <span className="acts zsh__acts">
                                                    {a.status === "aktif" && (
                                                        <button
                                                            type="button"
                                                            className="btn btn--small"
                                                            onClick={() => void lihat(a)}
                                                        >
                                                            <EyeIcon aria-hidden="true" />
                                                            Lihat Sebagai
                                                        </button>
                                                    )}
                                                    {a.jenis === "asisten" && (
                                                        <button
                                                            type="button"
                                                            className="btn btn--small"
                                                            onClick={() => setUbah(a)}
                                                        >
                                                            Ubah
                                                        </button>
                                                    )}
                                                    {a.jenis === "asisten" && a.status === "aktif" && (
                                                        <button
                                                            type="button"
                                                            className="btn btn--small"
                                                            onClick={() => void sandi(a)}
                                                        >
                                                            Atur Ulang Sandi
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        className="btn btn--small btn--danger"
                                                        onClick={() => void keluar(a)}
                                                    >
                                                        Keluarkan
                                                    </button>
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Paged>
            ) : (
                <p className="small">Tidak ada akun yang cocok.</p>
            )}
            {d?.lebih && <p className="small">Hanya 200 akun pertama yang tampil. Cari untuk sisanya.</p>}
            {ubah && (
                <UbahAsisten
                    a={ubah}
                    onTutup={(tersimpan) => {
                        setUbah(null);
                        if (tersimpan) setMuat((n) => n + 1);
                    }}
                />
            )}
            <Dialog
                open={!!tautan}
                onClose={() => setTautan(null)}
                title="Tautan Sandi Baru"
                sub={`Kirim ke ${tautan?.nama ?? ""} sendiri. Berlaku 30 menit dan sekali pakai.`}
                actions={
                    <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() =>
                            void navigator.clipboard.writeText(tautan!.alamat).then(
                                () => kabar("Tautan disalin."),
                                () => kabar("Tidak bisa menyalin. Salin sendiri dari kotaknya.", "warn"),
                            )
                        }
                    >
                        Salin Tautan
                    </button>
                }
            >
                <label className="fld">
                    <span>Tautan</span>
                    <input readOnly className="mono" value={tautan?.alamat ?? ""} onFocus={(e) => e.target.select()} />
                </label>
            </Dialog>
        </>
    );
}
