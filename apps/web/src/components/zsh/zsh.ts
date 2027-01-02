/** What every part of the ZSH panel shares: the calls, the words for a refusal, and the shapes the server answers with.
 *  Indonesian only: one person uses this panel, and its audit rows are written in Indonesian. */
import { createContext, useContext, useEffect, useRef } from "react";
import { jamMenit } from "../../lib/app";
import { isianWib, isoWib } from "../../lib/tp/tp";

export type Isi = Record<string, unknown>;
export type Jawaban<T = object> =
    ({ ok: true } & T) | { ok: false; kode: string; pesan?: string; tabel?: string; kolom?: string };

/** How many calls are on their way now. */
export const diJalan = { n: 0 };

/** An expired Cloudflare Access sign-in answers with a redirect to its own site: that is "akses", not an error. */
export async function kirim<T = object>(aksi: string, isi: Isi = {}): Promise<Jawaban<T>> {
    diJalan.n++;
    try {
        const r = await fetch(`/api/zsh/${aksi}`, {
            method: "POST",
            redirect: "manual",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(isi),
            signal: AbortSignal.timeout(30_000),
        });
        if (r.type === "opaqueredirect") return { ok: false, kode: "akses" };
        return (await r.json()) as Jawaban<T>;
    } catch {
        return { ok: false, kode: "jaringan" };
    } finally {
        diJalan.n--;
    }
}

const PESAN: Record<string, string> = {
    jaringan: "Tidak ada jawaban dari server. Coba lagi.",
    salah: "Kata sandi atau kode salah, atau kodenya sudah dipakai. Pakai kode yang baru.",
    terlalu_sering: "Terlalu banyak percobaan. Tunggu 15 menit.",
    berubah: "Baris ini sudah diubah orang lain. Muat ulang tabelnya, lalu ulangi.",
    baris_hilang: "Barisnya sudah tidak ada.",
    terlalu_banyak: "Paling banyak 50 perubahan sekali simpan.",
    tanpa_kunci: "Tabel ini tidak punya kunci utama, jadi barisnya tidak bisa diubah dari sini.",
    hanya_baca: "Tabel ini hanya bisa dibaca.",
    bukan_tulis: "Hanya INSERT, UPDATE, DELETE atau MERGE, satu per satu.",
    sudah_diurungkan: "Sudah diurungkan.",
    tidak_bisa_urung: "Ini tidak bisa diurungkan.",
    akun_tidak_ada: "Akun itu tidak bisa dibuka.",
    jabatan_dipegang: "Jabatan itu masih dipegang orang lain. Jadikan pemegangnya Anggota dulu.",
    admin_terakhir: "Harus ada satu Asisten aktif dengan hak Tim. Beri hak itu ke orang lain dulu.",
    tugas_sibuk: "Tugas sebelumnya masih menunggu. Tunggu sebentar.",
    tugas_diambil: "Sudah diambil PC Server, jadi tidak bisa dibatalkan lagi.",
    waktu_salah: "Waktunya harus nanti, dan selesai sesudah mulai (paling jauh 90 hari).",
    format_salah: "Isiannya belum lengkap atau tidak dikenal.",
    nama_beda: "Nama tabel yang diketik belum sama.",
    belum_dibandingkan: "Bandingkan dulu tabel ini dengan cadangannya.",
    tugas_tidak_ada: "Penjalan tugas belum dipasang di PC Server (DEPLOY bagian 12).",
};
export const pesanZsh = (r: { kode: string; pesan?: string; kolom?: string }): string =>
    (r.kode === "basis" && r.pesan) ||
    PESAN[r.kode] ||
    (r.kolom ? `Kolom ${r.kolom} tidak ada.` : `Ditolak (${r.kode}).`);

/** sessionStorage: the page that opens next shows the panel again. */
export const BUKA_LAGI = "zsh-buka";

export interface Tanya {
    judul: string;
    isi: string;
    tombol: string;
    /** Shown as it is, above the button: the SQL that will run. */
    sql?: string;
    catatan?: string;
}
export interface Panel {
    /** One call. Asks for a code when the server wants a fresh one, and says what went wrong unless `isi.diam`. */
    z<T = object>(aksi: string, isi?: Isi): Promise<Jawaban<T>>;
    /** Hold to go on. */
    tahan(t: Tanya): Promise<boolean>;
    /** Asks for a code; true when it was right. */
    kode(judul?: string, isi?: string): Promise<boolean>;
    kabar(pesan: string, nada?: "ok" | "warn" | "danger"): void;
    /** Until when a write needs no new code (ms), 0 when it does. */
    tulisSampai: number;
    buka(tab: string): void;
    /** Maintenance mode is on or off: the panel's bar says so on every tab. */
    rawat(nyala: boolean): void;
}
export const PanelZsh = createContext<Panel | null>(null);
export const usePanel = (): Panel => useContext(PanelZsh)!;

/** Calls `f` now and every `ms` while the tab is looked at; with `diam`, or a site that is away says so every time. */
export function useBerkala(f: () => void, ms: number | null) {
    const kini = useRef(f);
    kini.current = f;
    useEffect(() => {
        kini.current();
        if (ms === null) return;
        const t = window.setInterval(() => document.hidden || kini.current(), ms);
        return () => clearInterval(t);
    }, [ms]);
}

export interface BarisAudit {
    id: string;
    pada: string;
    area: "masuk" | "db" | "akun" | "sistem";
    sasaran: string | null;
    isi: string;
    ip: string | null;
    bisa: "t" | "f";
}

/** Postgres writes "2026-12-29 10:20:30.12+00", which is not quite the ISO form. */
export const dariPg = (t: string): Date => new Date(t.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00"));
export const waktu = (d: Date): string =>
    Date.now() - d.getTime() < 20 * 3_600_000
        ? jamMenit(d)
        : `${new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "Asia/Jakarta" }).format(d)} ${jamMenit(d)}`;

const angka = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 });
export const bilangan = (n: number): string => angka.format(n);
export function ukuran(b: number): string {
    const s = ["B", "KB", "MB", "GB", "TB"];
    const i = b < 1 ? 0 : Math.min(Math.floor(Math.log(b) / Math.log(1024)), s.length - 1);
    return `${bilangan(b / 1024 ** i)} ${s[i]}`;
}
/** What a date and time field holds, as a moment, and back; an empty field is null. */
export const dariIsian = (v: string): number | null => (v ? Date.parse(isoWib(v.slice(0, 10), v.slice(11))) : null);
export const keIsian = (ms: number | null): string => (ms === null ? "" : isianWib(new Date(ms).toISOString()));
export function lama(detik: number): string {
    if (detik < 3600) return `${Math.floor(detik / 60)} menit`;
    return detik < 172_800 ? `${Math.floor(detik / 3600)} jam` : `${Math.floor(detik / 86_400)} hari`;
}
