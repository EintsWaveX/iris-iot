/** Shapes the console reads from the API (api/session/[aksi].ts, api/_lib/phase8.ts, api/server). */
import type { Kelas } from "../../lib/kelas";

export interface SesiRunning {
  id: number;
  modul: number;
  tanggal: string;
  mulai: string;
  mulaiPada: string | null;
  slot: number | null;
  butuhAp: boolean;
  status?: string;
  kelas?: Kelas;
  pengumuman?: string | null;
  pengumumanPada?: string | null;
  /** Phase 9: this session's own length (30 to 150) and group count. */
  durasiMenit?: number;
  jumlahKelompok?: number;
  /** Where its groups are stored from; shown from 1 (src/lib/nomor-tampil.ts). */
  kelompokDari?: number;
  jenis?: "reguler" | "susulan" | "tot";
  /** The hand-over's kit count (c-next), once someone set it. */
  kit?: { kembali: number; rusak: number; total: number } | null;
  /** The four digits Praktikan type to sign in to this session. */
  kodeMasuk?: string;
  /** May this Asisten end, extend and announce (its slot, a held group,
   *  Pengelola or Admin; anyone in TOT)? Others only watch. */
  kendali?: boolean;
  /** Module 4: the Asisten's Mulai/Selesai Perburuan (2026-10-08). */
  perburuan?: { mulai: string | null; selesai: string | null; oleh: string | null } | null;
}

export interface RosterGroup {
  id: number;
  nomor: number;
  nama: string;
  /** Its members' SeeLabs KLPs, for the badge (KlpBadge). */
  klp?: string[];
  aktif?: boolean;
  sesiAktif?: boolean;
  anggota: { nim: string; nama: string }[];
}

export interface Anggota {
  nim: string;
  nama: string;
  hadir: boolean;
}

export interface BlankRinci {
  soalKode: string;
  benar: boolean;
  percobaan: number;
  diubahPada: string;
}

export interface GroupRow {
  id: number;
  nomor: number;
  nama: string;
  /** Its members' SeeLabs KLPs, for the badge (KlpBadge). */
  klp?: string[];
  sesiAktif: boolean;
  catatan: string | null;
  peran: "beacon" | "hunter" | null;
  anggotaTotal: number;
  hadir: number;
  benar: number;
  total: number;
  anggota: Anggota[];
  blankRinci?: BlankRinci[];
  telemetri?: {
    count: number;
    delayMinMs: number | null;
    delayMedianMs: number | null;
    delayMaxMs: number | null;
    delayRataMs?: number | null;
    hilangPct?: number | null;
  };
}

export interface Stuck {
  kelompokId: number;
  nomor: number | null;
  soalKode: string;
  percobaan: number;
}

export interface Laporan {
  ok: boolean;
  sesi: {
    id: number;
    modul: number;
    tanggal: string;
    mulai: string;
    status: string;
    kelas?: Kelas;
    durasiDetik: number;
    kit?: { kembali: number; rusak: number; total: number } | null;
  } | null;
  kelompok: GroupRow[];
  stuck: Stuck[];
  pemilik?: Record<string, string>;
}

export interface AsistenRef {
  nim: string;
  kode: string;
  nama: string;
}

export interface Penugasan {
  kelas: Kelas;
  penugasan: { kelompokId: number; asistenNim: string; kode: string; nama: string }[];
  jadwal: {
    asisten: string[];
    pengganti: { kode: string; tag: "fit" | "a24" | null }[];
    kelas: Kelas;
  } | null;
  asisten: AsistenRef[];
}

export interface Heartbeat {
  pada: string;
  jamSelaras: boolean;
  modeJaringan: string | null;
  layanan: Record<string, string> | null;
  cpu?: number | null;
  suhu?: number | null;
  uptimeSec?: number | null;
}

export interface ServerRow {
  id: number;
  nama: string;
  kode: string;
  /** The PC's own LAN address, reported by the agent. */
  alamatLan?: string | null;
  /** The heartbeat's kondisi block (read with bacaKondisi). */
  kondisi?: unknown;
  denyutTerakhir: Heartbeat | null;
  batasLuringDetik: number;
}

export interface Perintah {
  id: number;
  aksi: string;
  argumen?: Record<string, string> | null;
  status: string;
  dimintaOleh: string | null;
  dimintaPada: string;
  terkirimPada: string | null;
  selesaiPada: string | null;
  keluaran: string | null;
}

export interface ServerDetail {
  server: ServerRow;
  denyutTerakhir: Heartbeat | null;
  batasLuringDetik: number;
  perintah: Perintah[];
}

export interface NilaiAnggota {
  nim: string;
  nama: string;
  skor: Partial<Record<string, number>>;
  total: number;
  lengkap: boolean;
  /** Marked Tidak Hadir for this session: fields start at 0, Sama Rata skips them. */
  absen: boolean;
  /** The stored L1 is the system's (Kirim Nilai wrote it), not typed. */
  l1Sistem?: boolean;
}

export interface NilaiKelompok {
  id: number;
  nomor: number;
  nama: string;
  /** The group's automatic L1 (rubric): shown for a member with no stored L1. */
  l1: number;
  anggota: NilaiAnggota[];
}

export interface NilaiData {
  komponen: string[];
  kelompok: NilaiKelompok[];
  pemilik: Record<string, string>;
  /** Groups whose scores were sent (Kirim Nilai), by group number. */
  terkirim: Record<string, { pada: string; oleh: string }>;
  /** Phase 13: NIMs whose TP comes from TP grading (read only here). */
  tpDari?: string[];
  /** Phase 18: may I hand a group of this ended session to another Asisten? */
  bolehAlih?: boolean;
}

export type View = "prep" | "board" | "table" | "matrix";

export interface FeedItem {
  id: string;
  at: number;
  g: number | null;
  kind: "hand" | "wrong" | "right" | "done" | "login" | "score" | "device" | "note";
  text: string;
}

export function isOnline(hb: Heartbeat | null, batasDetik: number): boolean {
  if (!hb) return false;
  return Date.now() - new Date(hb.pada).getTime() < batasDetik * 1000;
}
