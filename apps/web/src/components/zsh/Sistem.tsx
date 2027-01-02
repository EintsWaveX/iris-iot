/** ZSH's Sistem tab: what runs on the lab PC. The web only leaves a request; a job on the PC carries it out and answers
 *  (deploy/zsh-job.mjs), so this tab always says where that stands, also after a reload. */

// ===== Imports =====
import { useMemo, useRef, useState } from "react";
import { ArrowClockwiseIcon, FloppyDiskIcon, TableIcon } from "@phosphor-icons/react";
import { jamServer } from "../../lib/clock";
import WebUpgrade, { type Jalur } from "../server/WebUpgrade";
import { Paged } from "../ui/Pager";
import Switch from "../ui/Switch";
import PulihkanTabel from "./PulihkanTabel";
import { lama, ukuran, useBerkala, usePanel, waktu } from "./zsh";

// ===== Types =====
/** Where the job on the PC stands (api/_lib/zsh/system.ts, keadaanTugas). */
export interface Tugas {
    id: string | null;
    aksi?: string;
    arg?: string;
    tabel?: string;
    keadaan: "menunggu" | "jalan" | "macet" | "ok" | "gagal";
    sejak: number | null;
    alasan?: string;
    pesan?: string;
    hasil?: { hilang: number; beda: number; baru: number };
}
interface KeadaanSistem {
    saklar: { nama: string; nyala: boolean }[];
    layanan: { nama: string; detik: number | null }[];
    /** How many connections the tunnel holds; null when its numbers cannot be read */
    tunnel: number | null;
    cadangan: { nama: string; ukuran: number; pada: number }[];
    tugas: Tugas | null;
    pasang: boolean;
    uji: boolean;
}

// ===== Constants =====
const LAYANAN: Record<string, string> = {
    "iris-web": "Situs IRIS",
    postgresql: "PostgreSQL 18",
    cloudflared: "Cloudflare Tunnel",
};
const SAKLAR: Record<string, string> = {
    ROBOT_SEELABS: "Robot SeeLabs menerima tugas",
    GERBANG_SEELABS: "Asisten membuka SeeLabs lewat IRIS",
};
const TUGAS: Record<string, string> = {
    cadang: "Cadangan",
    pulihkan: "Pemulihan",
    "mulai-ulang": "Mulai ulang",
    "uji-setel": "Setel ulang salinan uji",
    "tabel-banding": "Perbandingan tabel",
    "tabel-pulihkan": "Pemulihan tabel",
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
    terlarang:
        "Tabel itu tidak bisa dipulihkan sendiri: ada isinya yang disembunyikan dari ZSH, atau tabelnya tidak ada.",
    tanpa_kunci: "Tabel itu tidak punya kunci utama, jadi barisnya tidak bisa dicocokkan.",
    tabel: "Tabel gagal dipulihkan. Isinya tetap seperti sebelumnya.",
};
/** The PC takes a request within a second; longer means that nobody there is looking. */
const LAMBAT_MS = 20_000;

// ===== Helpers =====
const alasanGagal = (t: Tugas) => ALASAN[t.alasan ?? ""] ?? "Tugasnya gagal.";

/** One line: what the PC does now, or how the last request ended. */
function StatusTugas({ t, terputus, onBatal }: { t: Tugas | null; terputus: boolean; onBatal(): void }) {
    if (terputus)
        return (
            <p className="small" role="status">
                Situs belum menjawab. Panel ini mencoba lagi sendiri.
            </p>
        );
    if (!t) return null;
    const nama = TUGAS[t.aksi ?? ""] ?? "Permintaan";
    const sejak = t.sejak ? waktu(new Date(t.sejak)) : "–";
    if (t.keadaan === "menunggu" && jamServer() - (t.sejak ?? 0) > LAMBAT_MS)
        return (
            <div className="zsh__err flex-wrap" role="alert">
                <span className="flex-1 min-w-60">
                    PC Server belum mengambil permintaan dari {sejak} ({nama}). Penjalan tugasnya mungkin mati; di PC
                    Server: <span className="mono">sudo systemctl enable --now iris-zsh.path</span>
                </span>
                <button type="button" className="btn btn--small" onClick={onBatal}>
                    Batalkan Permintaan
                </button>
            </div>
        );
    if (t.keadaan === "menunggu" || t.keadaan === "jalan")
        return (
            <p className="small" role="status" aria-busy="true">
                PC Server sedang mengerjakan: {nama}, sejak {sejak}…
            </p>
        );
    if (t.keadaan === "ok")
        return (
            <p className="small" role="status">
                Terakhir: {nama} selesai {sejak}.
            </p>
        );
    return (
        <p className="zsh__err" role="status">
            {nama} ({sejak}):{" "}
            {t.keadaan === "macet"
                ? "berhenti tanpa kabar. Lihat journalctl -u iris-zsh di PC Server."
                : [alasanGagal(t), t.pesan].filter(Boolean).join(" ")}
        </p>
    );
}

// ===== Component =====
export default function Sistem() {
    const { z, tahan, kabar } = usePanel();
    const [s, setS] = useState<KeadaanSistem | null>(null);
    const [terputus, setTerputus] = useState(false);
    const [sibuk, setSibuk] = useState(false);
    const [tabel, setTabel] = useState(false);
    /** The request of this tab, and what to say when it is done. */
    const ditunggu = useRef<{ id: string; ok: string } | null>(null);
    const berjalan = s?.tugas?.keadaan === "menunggu" || s?.tugas?.keadaan === "jalan";

    async function muat() {
        const r = await z<{ sistem: KeadaanSistem }>("sistem", { diam: true });
        setTerputus(!r.ok && r.kode === "jaringan");
        if (!r.ok) return;
        setS(r.sistem);
        const t = r.sistem.tugas;
        if (!t || t.id !== ditunggu.current?.id || t.keadaan === "menunggu" || t.keadaan === "jalan") return;
        if (t.keadaan === "ok") kabar(ditunggu.current.ok);
        else kabar(alasanGagal(t), "danger");
        ditunggu.current = null;
    }
    useBerkala(() => void muat(), berjalan ? 2_000 : 30_000);

    async function saklar(nama: string, nyala: boolean) {
        // The one switch that opens a door to the campus network (DECISIONS 54).
        const ya =
            nama !== "GERBANG_SEELABS" ||
            !nyala ||
            (await tahan({
                judul: "Nyalakan Gerbang SeeLabs?",
                isi: "Semua Asisten aktif bisa membuka SeeLabs dari luar kampus lewat PC Server, satu orang bergiliran. Nyalakan hanya kalau pengelola SeeLabs sudah mengizinkan.",
                tombol: "Tahan untuk Nyalakan",
            }));
        if (!ya) return;
        setSibuk(true);
        if ((await z("saklar", { nama, nyala })).ok) kabar(`${nama} ${nyala ? "nyala" : "mati"}.`);
        await muat();
        setSibuk(false);
    }
    async function tugas(aksi: string, isi: Record<string, unknown>, ok: string) {
        const r = await z<{ id: string }>(aksi, isi);
        if (r.ok) ditunggu.current = { id: r.id, ok };
        await muat();
    }
    async function batal() {
        if ((await z("tugas-batal")).ok) kabar("Permintaan dibatalkan.");
        await muat();
    }
    const jalurPembaruan = useMemo<Jalur>(
        () => ({
            status: () => z("pembaruan", { diam: true }),
            minta: (aksi, ref) => z("pembaruan-minta", { aksi, ref, diam: true }),
        }),
        [z],
    );
    if (!s) return <p className="small">{terputus ? "Situs belum menjawab. Mencoba lagi sendiri…" : "Memuat…"}</p>;
    const tutup = !s.pasang || berjalan;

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
            <StatusTugas t={s.tugas} terputus={terputus} onBatal={() => void batal()} />
            <div className="zsh__cols">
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
                                <Switch checked={f.nyala} disabled={sibuk} onChange={(on) => void saklar(f.nama, on)}>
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
                                    {l.nama === "cloudflared" && (
                                        <span className="small" data-tunnel={s.tunnel ?? "?"}>
                                            {s.tunnel === null
                                                ? "keadaannya tidak terbaca"
                                                : s.tunnel
                                                  ? `tersambung, ${s.tunnel} jalur`
                                                  : "tidak tersambung"}
                                        </span>
                                    )}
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
                    {s.cadangan.length > 0 && (
                        <div className="acts">
                            <button
                                type="button"
                                className="btn btn--small"
                                disabled={!s.pasang}
                                onClick={() => setTabel(true)}
                            >
                                <TableIcon aria-hidden="true" />
                                Pulihkan Satu Tabel
                            </button>
                        </div>
                    )}
                </section>
                {s.uji && (
                    <section className="card">
                        <div className="card__head">
                            <div>
                                <h2>Salinan Uji di PC Lab</h2>
                                <p className="small">
                                    IRIS kedua di PC yang sama, dengan data fiktif saja, untuk mencoba sebelum dipasang.
                                    Tidak pernah menyentuh data asli.
                                </p>
                            </div>
                        </div>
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
                    </section>
                )}
            </div>
            {tabel && (
                <PulihkanTabel
                    cadangan={s.cadangan.map((c) => c.nama)}
                    tugas={s.tugas}
                    sibuk={berjalan}
                    onMinta={tugas}
                    onTutup={() => setTabel(false)}
                />
            )}
            <WebUpgrade lang="id" jalur={jalurPembaruan} />
        </>
    );
}
