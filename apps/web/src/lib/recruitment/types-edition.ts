/**
 * The edition and everyone around it: stages, events, gates, rights, error codes, settings, the calendar and the committee.
 */
// ===== Imports =====

import type { DocSetting, SettingKey } from "./settings.js";
import type { CandidateStatus, Prodi } from "./types-candidate.js";

// ===== Types =====

export type StageKey = (typeof STAGES)[number];

export type EventKind = (typeof EVENT_KINDS)[number];

export type GateKey = (typeof GATES)[number];

export type Audience = (typeof AUDIENCES)[number];

export type Phase = (typeof PHASES)[number];

export type EditionStatus = (typeof EDITION_STATUS)[number];

export type CommitteeDivision = (typeof DIVISIONS)[number];

/** A calendar event as the API and the pure libs see it. Dates are WIB, inclusive. */
export interface RecEvent {
    id: number;
    kind: EventKind;
    title: string;
    /** YYYY-MM-DD */
    startsOn: string;
    /** YYYY-MM-DD, on or after startsOn */
    endsOn: string;
    /** HH:MM WIB; both set or both null */
    dayStart: string | null;
    dayEnd: string | null;
    place: string | null;
    internal: boolean;
    audience: Audience;
    gates: GateKey[];
    /** The journey stage the event belongs to. */
    stage: StageKey | null;
    /** Overrides the kind's colour when set. */
    color: string | null;
    sort: number;
    /** When it was last written; a save sends it back, so nobody overwrites a change they have not seen */
    versi?: string;
}

/** Who is asking, as far as calendar visibility and the banner care. */
export type ViewerKind = "visitor" | "praktikan" | "candidate" | "asisten" | "panitia";

export interface Viewer {
    kind: ViewerKind;
    /** Events the viewer is plotted into or was offered (audience own and offered). */
    ownEventIds?: readonly number[];
    /** hakPenuh holders see every event. */
    full?: boolean;
}

/** What a person may do in recruitment. rights.ts computes it. */
export interface RecRights {
    /** Edit the calendar */
    calendar: boolean;
    /** Seat the Panitia (everyone but the Ketua) */
    board: boolean;
    /** Seat or unseat the Ketua */
    seatKetua: boolean;
    /** See the candidate list: names, stage, status */
    candidates: boolean;
    /** Read Berkas and biodata contact details */
    documents: boolean;
    /** Approve an application or bounce it back */
    approve: boolean;
    /** Question bank and raw answers */
    bank: boolean;
    /** Plot rooms and slots */
    plotting: boolean;
    /** Plot pengawas for each test evening */
    plotPengawas: boolean;
    /** Propose Lolos or Gagal */
    cuttingPropose: boolean;
    /** Lock a stage's Cutting */
    cuttingLock: boolean;
    /** Attendance QR and manual override */
    attendance: boolean;
    /** Lend and take back the ESP32 kits */
    kitLoans: boolean;
    /** Jadikan Asisten */
    accept: boolean;
}

/* ============================================================== API shapes */

/** Every failure answers { ok: false, kode } with a status; these are the kode values. */
export type RecError =
    | "belum_masuk"
    | "peran_salah"
    | "tanpa_hak"
    | "aksi_tidak_dikenal"
    | "tidak_ada_edisi"
    | "tidak_ditemukan"
    | "data_salah"
    | "jendela_tutup"
    | "sudah_daftar"
    | "bukan_praktikan"
    | "berkas_kurang"
    | "format_salah"
    | "terlalu_besar"
    | "bukan_pdf"
    | "tiket_salah"
    | "penyimpanan_mati"
    | "perlu_konfirmasi"
    | "berubah"
    // Somebody saved the same setting, or the rights table, in the meantime
    | "setelan_berubah"
    | "edisi_ditutup"
    // A jurusan that CaAs of this edition belong to cannot go
    | "jurusan_dipakai"
    | "acara_dipakai"
    // The new time of a Pengumuman has passed while results are still sealed
    | "amplop_lewat"
    // Sealed results would move along, and only whoever may lock them may do that
    | "amplop_hak"
    | "ketua_sudah_ada"
    | "bukan_asisten"
    | "status_salah"
    | "sesi_berganti"
    // Cutting
    | "terkunci"
    | "rekap_belum"
    // Rollback
    | "terblokir"
    | "pakai_pn_undo"
    | "belum_dijadikan"
    | "amplop_sudah_dibuka"
    | "belum_ditutup"
    // The applicants' data is still within the time it is kept
    | "belum_waktunya"
    | "belum_lengkap"
    // A stage with someone still on Tahan cannot be locked
    | "ada_tahan"
    | "belum_dikunci"
    | "lewat_waktu"
    | "tanpa_pengumuman"
    | "bukan_peserta"
    // QR attendance
    | "qr_berganti"
    | "bukan_tahapmu"
    | "bukan_jadwalmu"
    | "absensi_belum"
    | "tidak_bisa_batal"
    | "latihan_tidak_bisa"
    // Pilih Jadwal
    | "sudah_pilih"
    | "penuh"
    | "slot_salah"
    | "belum_memilih"
    | "lewat_batas"
    | "sudah_ada_permintaan"
    | "slot_sama"
    | "slot_terisi"
    // Tubes: scores hang on it; a table still has groups
    | "ada_nilai"
    | "meja_terisi"
    // Oprec accounts
    | "belum_masuk_oprec"
    | "salah"
    | "terlalu_sering"
    | "terkunci_panitia"
    | "kode_habis"
    | "nim_asisten"
    // The question bank
    | "versi_lama"
    | "perlu_catatan"
    | "belum_diatur"
    | "bahasa_salah"
    | "struktur_terkunci"
    | "ruang_berjalan"
    | "ruang_sudah_dipakai"
    | "ruang_ada_jawaban"
    | "sudah_jadi_asisten"
    | "sudah_ada_hasil"
    // Penerimaan
    | "tanpa_kandidat"
    | "kode_bermasalah"
    | "sudah_dijadikan"
    | "belum_diumumkan"
    | "admin_terakhir"
    | "penerimaan_terkunci"
    | "usul_ditutup"
    | "pimpin_kelompok"
    | "sudah_tampil"
    | "gambar_hilang"
    | "tidak_ada"
    | "sudah_ada"
    | "url_salah"
    | "alamat_terlarang"
    | "jenis_salah"
    | "kosong"
    | "status_salah"
    | "tak_terjangkau"
    | "waktu_habis"
    | "terlalu_banyak_alihan"
    | "tidak_aman"
    // The Google Form is the way in
    | "daftar_lewat_formulir"
    // The Susulan offer
    | "bukan_susulan"
    | "tanpa_hari_susulan"
    | "sudah_ditawari"
    | "belum_ditawari"
    | "tanpa_kursi"
    | "sudah_dijawab"
    | "lewat_batas";

export interface EditionInfo {
    id: number;
    year: number;
    title: string;
    status: EditionStatus;
}

/** GET edition */
export interface EditionResponse {
    ok: true;
    edition: EditionInfo | null;
    viewer: ViewerKind;
    /** null unless the viewer sits on the committee or holds hakPenuh */
    rights: RecRights | null;
    /** Asisten without the attendance right: they are the outside PJ of a shift, so they may open that shift's QR screen */
    qrShift?: boolean;
    /** The viewer's seat, when they have one */
    seat: { division: CommitteeDivision; isKoor: boolean; title: string | null } | null;
    /** Mode Latihan: this request ran on the practice edition, as this side (Asisten only) */
    latihan?: "asisten" | "caas";
    /** Panitia with the Plotting right: slot change requests still open (the navbar badge) */
    plotRequests?: number;
    /** Panitia only: the stages whose results are locked, or already announced */
    kunci?: Partial<Record<StageKey, "kunci" | "umum">>;
    /** The documents a CaAs sends, as the Ketua and Admin set them (settings.ts) */
    docs?: DocSetting[];
    /** What a Kode CaAs looks like, for the sign-in page */
    kodeCaas?: { digit: number; jurusan: { huruf: string; nama: string }[] };
    /** Where to register and which LINE group to join; an empty link has no button */
    daftar?: { formulir: string; grupLine: string };
    /** Panitia only: how many applicants the lab hopes for */
    target?: number;
    /** Asisten only: Sembunyikan Oprec is on (nobody else sees recruitment) */
    hidden?: boolean;
    /** Asisten only: may flip it (the Ketua and hakPenuh) */
    canHide?: boolean;
    /** Asisten only: may add a candidate by hand from the Google Form (the Ketua and Admin seats, hakPenuh) */
    canAdd?: boolean;
    /** With canAdd: may change the document list (Atur Berkas), narrower than the documents right */
    canDocs?: boolean;
    /** With canAdd: the batches this edition takes */
    angkatan?: import("./registration.js").Angkatan;
    /** With canAdd: the jurusan a CaAs can come from (the kodeCaas setting) */
    jurusan?: { prodi: Prodi; nama: string }[];
}

/** GET calendar */
export interface CalendarResponse {
    ok: true;
    edition: EditionInfo;
    /** Already filtered by visibleEvents for this viewer */
    events: RecEvent[];
    /** Server clock, ISO, so pages can offset their countdowns */
    now: string;
}

/** GET settings: every editable setting, for a Panitia member. */
interface SettingView {
    key: SettingKey;
    label: { id: string; en: string };
    value: unknown;
    default: unknown;
    /** True when a row was saved; false means the built-in default stands */
    custom: boolean;
    by: string | null;
    at: string | null;
    canEdit: boolean;
}

export interface SettingsResponse {
    ok: true;
    settings: SettingView[];
}

/** GET rights-config: Hak Akses, what the server applies now (any Panitia) */
export interface HakConfigResponse {
    ok: true;
    config: import("./rights.js").HakConfig;
    defaults: import("./rights.js").HakConfig;
    /** false while it is the PRD table */
    custom: boolean;
    by: string | null;
    at: string | null;
    /** The Ketua and the Pencipta only, and nobody in practice */
    canManage: boolean;
    practice?: boolean;
}

export interface EventLite {
    id: number;
    kind: EventKind;
    title: string;
    startsOn: string;
    endsOn: string;
    dayStart: string | null;
    dayEnd: string | null;
    place: string | null;
    /** Only qr-events sets it: the QR wall names the stage it is taking attendance for */
    stage?: StageKey | null;
}

/** GET banner: the Home banner, one shape per viewer. */
export type BannerResponse =
    | { ok: true; kind: "none"; segera: boolean }
    | {
          ok: true;
          kind: "visitor";
          title: string;
          /** The registration window: first start to last end */
          opens: string | null;
          closes: string | null;
          daftarOpen: boolean;
      }
    | {
          ok: true;
          kind: "praktikan";
          title: string;
          daftarOpen: boolean;
          /** Instant Daftar closes, ISO (end of the last registration day, WIB) */
          closesAt: string | null;
      }
    | {
          ok: true;
          kind: "candidate";
          title: string;
          status: CandidateStatus;
          stage: StageKey;
          phase: Phase;
          next: EventLite | null;
          /** A reveal is waiting to be opened */
          envelope: boolean;
          /** The next locked reveal that has not come yet, ISO; the banner refetches then */
          nextReveal?: string | null;
          /** Server clock, ISO */
          now?: string;
      }
    | { ok: true; kind: "cut"; title: string; stage: StageKey }
    | { ok: true; kind: "panitia"; title: string; today: EventLite[]; seat: string | null }
    | { ok: true; kind: "asisten"; title: string; today: EventLite[] };

export interface SeatRow {
    nim: string;
    nama: string;
    kode: string;
    division: CommitteeDivision;
    isKoor: boolean;
    title: string | null;
}

/** GET committee (Panitia, or anyone with hakPenuh) */
export interface CommitteeResponse {
    ok: true;
    seats: SeatRow[];
    /** The Asisten who may be seated; only for the board or seatKetua right */
    pool?: { nim: string; nama: string; kode: string }[];
}

/** POST event-save: create (no id) or edit */
export interface EventSaveRequest {
    id?: number;
    /** The version being edited (RecEvent.versi); another one answers 409 `berubah` with the newer event */
    versi?: string;
    /** A deleted event made again: its own number and place, so what is kept by its number (the QR setup) still fits */
    dulu?: { id: number; sort: number };
    kind: EventKind;
    title: string;
    startsOn: string;
    endsOn: string;
    dayStart?: string | null;
    dayEnd?: string | null;
    place?: string | null;
    internal?: boolean;
    audience?: Audience;
    /** Left out: an edit keeps the event's own, a new registration opens registration */
    gates?: GateKey[];
    stage?: StageKey | null;
    color?: string | null;
    /** Send true to confirm editing an event whose stage already started */
    confirm?: boolean;
}

export interface EventResponse {
    ok: true;
    event: RecEvent | null;
    /** True when the change was written to the audit log */
    logged: boolean;
    /** Sealed envelopes that moved along with their Pengumuman */
    amplop: number;
}

export interface SeatResponse {
    ok: true;
    seats: SeatRow[];
}

// ===== Constants =====

/** The journey, in order. A candidate's `stage` is one of these. */
export const STAGES = ["berkas", "first_meet", "tes_tulis", "wawancara", "tubes", "mengajar", "penerimaan"] as const;

/** What an event is. It picks the colour. */
export const EVENT_KINDS = [
    "registration",
    "review",
    "announcement",
    "meeting",
    "pleno",
    "test",
    "makeup",
    "cutting",
    "interview",
    "work",
    "presentation",
    "teaching",
    "acceptance",
    // Pilih Jadwal: the window in which candidates pick their own slot.
    "pick",
] as const;

/** What an event opens while it runs. */
export const GATES = [
    "daftar",
    "review",
    "qr",
    "exam",
    "cutting",
    "reveal",
    "rubric",
    "topics",
    "checkin",
    "submission",
    "accept",
    "pick",
] as const;

/**
 * Who sees an event besides the Panitia.
 * all: everyone. own: only candidates plotted into it. offered: only those
 * offered a make-up.
 */
export const AUDIENCES = ["all", "own", "offered"] as const;

/** Where a stage stands, from its events (gates.ts phaseOf). */
const PHASES = ["before", "open", "review", "cutting", "announced"] as const;

/** "latihan" is the Mode Latihan copy (practice.ts): never the live edition, only an Asisten in practice reads it. */
export const EDITION_STATUS = ["draft", "live", "closed", "latihan"] as const;

export const DIVISIONS = ["ketua", "wakil", "acara", "akademik", "logistik", "admin", "pdd"] as const;

export const RIGHTS_KEYS: readonly (keyof RecRights)[] = [
    "calendar",
    "board",
    "seatKetua",
    "candidates",
    "documents",
    "approve",
    "bank",
    "plotting",
    "plotPengawas",
    "cuttingPropose",
    "cuttingLock",
    "attendance",
    "kitLoans",
    "accept",
];
