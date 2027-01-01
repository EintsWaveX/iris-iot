import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowClockwiseIcon, FloppyDiskIcon } from "@phosphor-icons/react";
import WebUpgrade, { type Jalur } from "../server/WebUpgrade";
import Badge from "../v2/Badge";
import { lama, ukuran, useBerkala, usePanel, waktu } from "./zsh";
import { Paged } from "../ui/Pager";
import Switch from "../v2/Switch";

interface Tugas {
    id: string | null;
    keadaan: "jalan" | "ok" | "gagal";
    alasan?: string;
    pesan?: string;
    cadangan?: string;
}
interface KeadaanSistem {
    perawatan: { nyala: boolean; pesan: string };
    saklar: { nama: string; nyala: boolean }[];
    layanan: { nama: string; detik: number | null }[];
    cadangan: { nama: string; ukuran: number; pada: number }[];
    tugas: Tugas | null;
    pasang: boolean;
    uji: boolean;
}

const LAYANAN: Record<string, string> = {
    "iris-web": "Situs IRIS",
    postgresql: "PostgreSQL 18",
    cloudflared: "Cloudflare Tunnel",
};
const SAKLAR: Record<string, string> = {
    ROBOT_SEELABS: "Robot SeeLabs menerima tugas",
    GERBANG_SEELABS: "Asisten membuka SeeLabs lewat IRIS",
};
const ALASAN: Record<string, string> = {
    permintaan: "Permintaannya tidak dikenal.",
    basi: "Permintaannya terlalu lama menunggu, jadi tidak dijalankan. Tekan lagi.",
    unggah: "Cadangan ada di PC Server, tetapi salinannya ke R2 gagal diunggah.",
    galat: "Tugasnya berhenti di tengah jalan. Lihat journalctl -u iris-zsh di PC Server.",
    cadangan: "Cadangan gagal dibuat, jadi tidak ada yang diubah.",
    struktur:
        "Cadangan itu dari susunan tabel yang lain. Pulihkan dengan tangan, bersama versi web saat itu (DEPLOY bagian 12).",
    pulihkan: "Pemulihan gagal. Basis data tetap seperti sebelumnya.",
    hak: "Data sudah pulih, tetapi hak ZSH belum terpasang lagi. Jalankan zsh-peran.sql di PC Server.",
    perintah: "Perintahnya ditolak di PC Server.",
};
const PESAN_AWAL = "IRIS sedang diperbarui sebentar. Coba lagi dalam 10 menit.";

export default function Sistem() {
    const { z, tahan, kabar, rawat } = usePanel();
    const [s, setS] = useState<KeadaanSistem | null>(null);
    const [pesan, setPesan] = useState<string | null>(null);
    /** The request that is being carried out, and what to say when it is done. */
    const [jalan, setJalan] = useState<{ id: string; ok: string } | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const mulai = useRef(0);

    async function muat() {
        const r = await z<{ sistem: KeadaanSistem }>("sistem", { diam: true });
        if (r.ok) {
            setS(r.sistem);
            rawat(r.sistem.perawatan.nyala);
        }
        return r.ok ? r.sistem : null;
    }
    useBerkala(() => void muat(), 30_000);
    const periksa = useRef(async () => {});
    periksa.current = async () => {
        const t = (await muat())?.tugas;
        if (jalan && t?.id === jalan.id && t.keadaan !== "jalan") {
            kabar(
                t.keadaan === "ok" ? jalan.ok : (ALASAN[t.alasan ?? ""] ?? "Tugasnya gagal."),
                t.keadaan === "ok" ? "ok" : "danger",
            );
            setJalan(null);
        } else if (Date.now() - mulai.current > 15 * 60_000) {
            kabar("Belum ada kabar dari penjalan tugas di PC Server setelah 15 menit.", "danger");
            setJalan(null);
        }
    };
    useEffect(() => {
        if (!jalan) return;
        mulai.current = Date.now();
        const t = setInterval(() => void periksa.current(), 2_000);
        return () => clearInterval(t);
    }, [jalan]);

    async function ubah(aksi: string, isi: Record<string, unknown>, ok: string) {
        setSibuk(true);
        if ((await z(aksi, isi)).ok) kabar(ok);
        await muat();
        setSibuk(false);
    }
    async function tugas(aksi: string, isi: Record<string, unknown>, ok: string) {
        const r = await z<{ id: string }>(aksi, isi);
        if (r.ok) setJalan({ id: r.id, ok });
    }
    const jalurPembaruan = useMemo<Jalur>(
        () => ({
            status: () => z("pembaruan", { diam: true }),
            minta: (aksi, ref) => z("pembaruan-minta", { aksi, ref }, true),
        }),
        [z],
    );
    if (!s) return <p className="small">Memuat…</p>;
    const isiPesan = pesan ?? (s.perawatan.pesan || PESAN_AWAL);
    const tutup = !s.pasang || !!jalan;

    async function perawatan(nyala: boolean) {
        if (
            nyala &&
            !(await tahan({
                judul: "Nyalakan Mode Perawatan?",
                isi: "Semua orang selain ZSH langsung melihat pesan ini, juga yang sedang praktikum. Tidak ada yang bisa mengubah data.",
                sql: isiPesan,
                tombol: "Tahan untuk Nyalakan",
            }))
        )
            return;
        await ubah(
            "perawatan",
            { nyala, pesan: isiPesan },
            nyala ? "Mode Perawatan nyala. Selain ZSH melihat pesannya." : "Mode Perawatan mati.",
        );
    }
    async function mulaiUlang(nama: string) {
        if (
            await tahan({
                judul: `Mulai Ulang ${LAYANAN[nama] ?? nama}?`,
                isi: "Situs terputus beberapa detik untuk semua orang.",
                tombol: "Tahan untuk Mulai Ulang",
            })
        )
            await tugas("mulai-ulang", { nama }, `${LAYANAN[nama] ?? nama} nyala lagi.`);
    }

    return (
        <>
            {!s.pasang && (
                <p className="zsh__err">
                    Penjalan tugas belum dipasang di PC Server, jadi Mulai Ulang dan Cadangan belum bisa dipakai dari
                    sini (DEPLOY bagian 12).
                </p>
            )}
            {jalan && (
                <p className="small" role="status" aria-busy="true">
                    PC Server sedang mengerjakannya…
                </p>
            )}
            <div className="zsh__cols">
                <section className="card">
                    <div className="card__head">
                        <div>
                            <h2>Mode Perawatan</h2>
                            <p className="small">
                                Semua orang selain ZSH melihat pesan ini, dan tidak ada yang bisa mengubah data.
                            </p>
                        </div>
                        <Switch
                            aria-label="Mode Perawatan"
                            checked={s.perawatan.nyala}
                            disabled={sibuk}
                            onChange={(on) => void perawatan(on)}
                        >
                            <span>{s.perawatan.nyala ? "Nyala" : "Mati"}</span>
                        </Switch>
                    </div>
                    <label className="fld">
                        <span>Pesan</span>
                        <textarea
                            rows={2}
                            value={isiPesan}
                            maxLength={300}
                            onChange={(e) => setPesan(e.target.value)}
                        />
                    </label>
                    {s.perawatan.nyala && (
                        <p className="small">
                            Anda tetap melihat situs karena ZSH terbuka di peramban ini. Di jendela samaran tampil
                            seperti bagi orang lain.
                        </p>
                    )}
                    {s.perawatan.nyala && isiPesan !== s.perawatan.pesan && (
                        <div className="acts">
                            <button
                                type="button"
                                className="btn"
                                disabled={sibuk}
                                onClick={() =>
                                    void ubah("perawatan", { nyala: true, pesan: isiPesan }, "Pesan diganti.")
                                }
                            >
                                Ganti Pesan
                            </button>
                        </div>
                    )}
                </section>
                <section className="card">
                    <div className="card__head">
                        <h2>Bendera Fitur</h2>
                    </div>
                    <ul className="zsh__list">
                        {s.saklar.map((f) => (
                            <li key={f.nama}>
                                <span className="flex-1 min-w-0">
                                    <b className="mono">{f.nama}</b> <span className="small">{SAKLAR[f.nama]}</span>
                                </span>
                                <Switch
                                    checked={f.nyala}
                                    disabled={sibuk}
                                    onChange={(on) =>
                                        void ubah(
                                            "saklar",
                                            { nama: f.nama, nyala: on },
                                            `${f.nama} ${on ? "nyala" : "mati"}.`,
                                        )
                                    }
                                >
                                    <span className="sr">{f.nama}</span>
                                </Switch>
                            </li>
                        ))}
                    </ul>
                </section>
                <section className="card">
                    <div className="card__head">
                        <h2>Layanan</h2>
                    </div>
                    <ul className="zsh__list">
                        {s.layanan.map((l) => (
                            <li key={l.nama}>
                                <span className="flex-1 min-w-0">
                                    <b>{LAYANAN[l.nama] ?? l.nama}</b>{" "}
                                    {l.detik !== null && <span className="small">nyala {lama(l.detik)}</span>}
                                </span>
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    disabled={tutup}
                                    onClick={() => void mulaiUlang(l.nama)}
                                >
                                    <ArrowClockwiseIcon aria-hidden="true" />
                                    Mulai Ulang
                                </button>
                            </li>
                        ))}
                    </ul>
                </section>
                <section className="card">
                    <div className="card__head">
                        <h2>Cadangan</h2>
                        <button
                            type="button"
                            className="btn"
                            disabled={tutup}
                            onClick={() => void tugas("cadang", {}, "Cadangan selesai.")}
                        >
                            <FloppyDiskIcon aria-hidden="true" />
                            Cadangkan Sekarang
                        </button>
                    </div>
                    {s.cadangan.length ? (
                        <Paged items={s.cadangan} id="zsh-cadangan" size={10}>
                            {(hal) => (
                                <ul className="zsh__list zsh__list--gulir">
                                    {hal.map((c) => (
                                        <li key={c.nama}>
                                            <span className="flex-1 min-w-0">
                                                <span className="mono small">{c.nama}</span>
                                                <br />
                                                <span className="small">
                                                    {waktu(new Date(c.pada))} · {ukuran(c.ukuran)}
                                                </span>
                                            </span>
                                            <button
                                                type="button"
                                                className="btn btn--small btn--danger"
                                                disabled={tutup}
                                                onClick={async () => {
                                                    const ya = await tahan({
                                                        judul: "Pulihkan Cadangan?",
                                                        isi: `Basis data kembali ke ${c.nama} (${waktu(new Date(c.pada))}). Perubahan sesudahnya hilang, juga sandi yang diganti; semua CaAs masuk lagi. Situs berhenti beberapa menit, dan cadangan saat ini dibuat dulu otomatis.`,
                                                        tombol: "Tahan untuk Pulihkan",
                                                    });
                                                    if (ya)
                                                        await tugas(
                                                            "pulihkan",
                                                            { nama: c.nama },
                                                            "Dipulihkan. Cadangan sebelum pemulihan tersimpan.",
                                                        );
                                                }}
                                            >
                                                Pulihkan
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Paged>
                    ) : (
                        <p className="small">Belum ada cadangan yang terlihat dari web.</p>
                    )}
                </section>
                <section className="card">
                    <div className="card__head">
                        <div>
                            <h2>Salinan Uji di PC Lab</h2>
                            <p className="small">
                                IRIS kedua di PC yang sama, dengan data fiktif saja, untuk mencoba sebelum dipasang.
                                Tidak pernah menyentuh data asli.
                            </p>
                        </div>
                        <Badge tone={s.uji ? "ok" : "muted"}>{s.uji ? "Terpasang" : "Belum dipasang"}</Badge>
                    </div>
                    {s.uji && (
                        <div className="acts">
                            <button
                                type="button"
                                className="btn btn--danger"
                                disabled={tutup}
                                onClick={async () => {
                                    if (
                                        await tahan({
                                            judul: "Setel Ulang Salinan Uji?",
                                            isi: "Salinan uji kembali ke snapshot golden. Data asli tidak tersentuh.",
                                            tombol: "Tahan untuk Setel Ulang",
                                        })
                                    )
                                        await tugas("uji-setel", {}, "Salinan uji disetel ulang.");
                                }}
                            >
                                Setel Ulang ke golden
                            </button>
                        </div>
                    )}
                </section>
            </div>
            <WebUpgrade lang="id" jalur={jalurPembaruan} />
        </>
    );
}
