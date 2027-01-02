import { useEffect, useRef, useState } from "react";
import { EyeIcon, KeyIcon, MagnifyingGlassIcon, PencilSimpleIcon, SignOutIcon } from "@phosphor-icons/react";
import { jamServer } from "../../lib/clock";
import Badge from "../ui/Badge";
import Dialog from "../ui/Dialog";
import { simpanLihat } from "./lihat";
import Memuat from "./Memuat";
import Online from "./Online";
import UbahAsisten from "./UbahAsisten";
import { dariPg, usePanel, waktu, type Isi } from "./zsh";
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
    const [online, setOnline] = useState(false);
    const [jenis, setJenis] = useState("");
    const [cari, setCari] = useState("");
    const [d, setD] = useState<{ akun: Akun[]; lebih: boolean } | null>(null);
    const [ubah, setUbah] = useState<Akun | null>(null);
    const [tautan, setTautan] = useState<{ nama: string; alamat: string } | null>(null);
    /** Who was signed out here, and when: until they sign in again there is nothing left to end. */
    const [keluarPada, setKeluarPada] = useState<Record<string, number>>({});
    const urutan = useRef(0);

    async function muat(isi?: Isi) {
        const n = ++urutan.current;
        const r = await z<{ akun: Akun[]; lebih: boolean }>("akun", { jenis, cari, ...isi });
        if (r.ok && n === urutan.current) setD(r);
    }
    useEffect(() => {
        const t = setTimeout(muat, 250);
        return () => clearTimeout(t);
    }, [jenis, cari]);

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
    async function keluar(a: Pick<Akun, "jenis" | "nim" | "nama">): Promise<void> {
        const ya = await tahan({
            judul: `Keluarkan ${a.nama}?`,
            isi: "Semua perangkatnya keluar dalam beberapa detik. Akunnya tetap ada dan bisa masuk lagi.",
            tombol: "Tahan untuk Keluarkan",
        });
        if (!ya || !(await z("akun-keluar", { jenis: a.jenis, nim: a.nim })).ok) return;
        kabar(`${a.nama} dikeluarkan dari semua perangkat.`);
        setKeluarPada((k) => ({ ...k, [`${a.jenis}-${a.nim}`]: jamServer() }));
    }
    const sudahKeluar = (a: Pick<Akun, "jenis" | "nim">, masuk: number) =>
        masuk <= (keluarPada[`${a.jenis}-${a.nim}`] ?? -1);

    return (
        <>
            <div className="fb">
                <div className="seg" role="group" aria-label="Daftar">
                    <button type="button" aria-pressed={!online} onClick={() => setOnline(false)}>
                        Semua Akun
                    </button>
                    <button type="button" aria-pressed={online} onClick={() => setOnline(true)}>
                        Sedang Online
                    </button>
                </div>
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
            {online ? (
                <Online jenis={jenis} cari={cari} sudahKeluar={sudahKeluar} onKeluar={keluar} />
            ) : !d ? (
                <Memuat lagi={muat} />
            ) : d.akun.length ? (
                <Paged items={d.akun} id="zsh-akun" size={20} reset={[jenis, cari]}>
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
                                                            title="Lihat Sebagai"
                                                            onClick={() => void lihat(a)}
                                                        >
                                                            <EyeIcon aria-hidden="true" />
                                                            <span>Lihat Sebagai</span>
                                                        </button>
                                                    )}
                                                    {a.jenis === "asisten" && (
                                                        <button
                                                            type="button"
                                                            className="btn btn--small"
                                                            title="Ubah"
                                                            onClick={() => setUbah(a)}
                                                        >
                                                            <PencilSimpleIcon aria-hidden="true" />
                                                            <span>Ubah</span>
                                                        </button>
                                                    )}
                                                    {a.jenis === "asisten" && a.status === "aktif" && (
                                                        <button
                                                            type="button"
                                                            className="btn btn--small"
                                                            title="Atur Ulang Sandi"
                                                            onClick={() => void sandi(a)}
                                                        >
                                                            <KeyIcon aria-hidden="true" />
                                                            <span>Atur Ulang Sandi</span>
                                                        </button>
                                                    )}
                                                    {sudahKeluar(a, a.terakhir ? dariPg(a.terakhir).getTime() : 0) ? (
                                                        <Badge tone="muted">Dikeluarkan</Badge>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            className="btn btn--small btn--danger"
                                                            title="Keluarkan"
                                                            onClick={() => void keluar(a)}
                                                        >
                                                            <SignOutIcon aria-hidden="true" />
                                                            <span>Keluarkan</span>
                                                        </button>
                                                    )}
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
            {!online && d?.lebih && <p className="small">Hanya 1000 akun pertama yang tampil. Cari untuk sisanya.</p>}
            {ubah && (
                <UbahAsisten
                    a={ubah}
                    onTutup={(tersimpan) => {
                        setUbah(null);
                        if (tersimpan) void muat();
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
