/** Penerimaan on the wire: what api/_lib/recruitment-s5.ts answers and the pages read. */
import type { StatusOrang } from "../hak.js";
import type { KodeCek } from "./penerimaan.js";
import type { AcceptSetting } from "./settings.js";

/** Why somebody on the final list does not become an Asisten; ACCEPT_REASON in schema.ts */
export type PnAlasan = "Kuota" | "Mundur" | "Pleno" | "Lain";
type Vonis = "lolos" | "ragu" | "cut";

export interface PnRow {
  id: number;
  nim: string;
  nama: string;
  kelas: string | null;
  /** Also on the Praktikan list */
  alsoPraktikan: boolean;
  scores: {
    berkas: number | null;
    tes: number | null;
    wawancara: number | null;
    wawancaraVerdict: Vonis | null;
    tubes: number | null;
    /** Mengajar has a verdict and no number */
    mengajarVerdict: Vonis | null;
  };
  /** Theirs, else the one saved, else a proposal from their name; null while not accepted */
  code: string | null;
  saved: boolean;
  decision: "terima" | "tolak";
  reason: PnAlasan | null;
  /** Already an Asisten: keeps that code */
  punya: { kode: string; status: StatusOrang } | null;
  /** The other code they asked for, until somebody answers */
  usul: { kode: string; at: string } | null;
  promotedNim: string | null;
  /** What their final envelope says, once the list is confirmed */
  hasil: "lolos" | "gagal" | null;
}

export interface PnClose {
  closed: boolean;
  closedAt: string | null;
  /** Kode of who closed it by hand */
  closedBy: string | null;
  /** The day it closes by itself, once the final envelopes have a time */
  closeAt: string | null;
  /** Until when documents and answers are kept, once a closing day is known */
  keepUntil: string | null;
}

export interface PnRiwayat {
  at: string;
  /** Kode of who pressed it */
  by: string;
  apa: "kunci" | "akun" | "batal";
  n: number;
}

export interface PnListResponse {
  ok: true;
  rows: PnRow[];
  /** Names of who passed Mengajar and withdrew after it */
  mundur: string[];
  /** The codes of the other Asisten, with who holds them; of who left (`pergi`) it may be given on */
  taken: { kode: string; nama: string; pergi: boolean }[];
  aturan: AcceptSetting;
  /** Whether the reader may decide */
  boleh: boolean;
  /** The announcement in the Kalender */
  umum: string | null;
  terkunci: { at: string; by: string; revealAt: string } | null;
  diumumkan: boolean;
  /** Accepted, and no account yet */
  tanpaAkun: number;
  close: PnClose;
  riwayat: PnRiwayat[];
  /** The server's clock: the page wakes up at the announcement by it */
  now: string;
  latihan?: true;
}

export interface PnAkun {
  nim: string;
  nama: string;
  kode: string;
}
export interface PnConfirmResponse {
  ok: true;
  revealAt: string;
  diterima: number;
  tidak: number;
}
export interface PnActivateResponse {
  ok: true;
  created: PnAkun[];
  /** Asisten already: kept, and active again when they were not */
  again: PnAkun[];
  latihan?: true;
}
/** With 409 `kode_bermasalah` */
export type PnMasalah = { masalah: KodeCek[] };

/** `MeResponse.akhir`: an accepted CaAs who opened the last envelope. */
export interface PnAkhir {
  kode: string;
  usul: string | null;
  /** The committee kept its own code */
  ditolak: boolean;
  /** Until when another code may be proposed; null when not (any more) */
  sampai: string | null;
  /** Their Asisten account exists */
  aktif: boolean;
}
