/**
 * IRIS Open Recruitment (OPREC 2026): the shared vocabulary and the exact
 * request and response shapes of /api/recruitment/:aksi. Browser safe and
 * pure: the pages (prompt 03 on) build against these types only.
 *
 * Names follow docs/recruitment/PRD.md sections 3 to 6 and ARCHITECTURE.md
 * section 2. Where this file adds to the architecture, the reason is in
 * docs/recruitment/prompts/handoffs/02.md.
 */
import type { Ajar, RingkasAjar } from "./mengajar.js";
import type { Hadir } from "./tubes-nilai.js";
import type { DocSetting, SettingKey, SettingMap } from "./settings.js";
import type { PlottingSetting } from "./slots.js";
import type { PnAkhir } from "./terima-api.js";
import type { TesDetail } from "./score-api.js";

/* ------------------------------------------------------------ vocabulary */

/** The journey, in order (PRD 5.2). A candidate's `stage` is one of these. */
export const STAGES = [
  "berkas",
  "first_meet",
  "tes_tulis",
  "wawancara",
  "tubes",
  "mengajar",
  "penerimaan",
] as const;
export type StageKey = (typeof STAGES)[number];

/** What an event is (PRD 3, the Kind column). It picks the colour. */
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
  // Pilih Jadwal: the window in which candidates pick their own slot (S2).
  "pick",
] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** What an event opens while it runs (PRD 3, the Gates column). */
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
export type GateKey = (typeof GATES)[number];

/**
 * Who sees an event besides the Panitia (PRD 3, the Internal column).
 * all: everyone. own: only candidates plotted into it. offered: only those
 * offered a make-up.
 */
export const AUDIENCES = ["all", "own", "offered"] as const;
export type Audience = (typeof AUDIENCES)[number];

/** Where a stage stands, from its events (gates.ts phaseOf). */
export const PHASES = ["before", "open", "review", "cutting", "announced"] as const;
export type Phase = (typeof PHASES)[number];

/** "latihan" is the Mode Latihan copy (latihan.ts): never the live edition, only an Asisten in practice reads it. */
export const EDITION_STATUS = ["draft", "live", "closed", "latihan"] as const;
export type EditionStatus = (typeof EDITION_STATUS)[number];

export const CANDIDATE_STATUS = [
  "applied",
  "revision",
  "approved",
  "withdrawn",
  "out",
  "accepted",
] as const;
export type CandidateStatus = (typeof CANDIDATE_STATUS)[number];

/**
 * Every PDF kind a candidate may have. The keys never change once stored;
 * `letter` and `other` are from the first plan and no longer asked for.
 */
export const DOC_KINDS = [
  "cv",
  "letter",
  "vision",
  "biodata",
  "other",
  "ktm",
  "khs",
  "ksm",
  "portofolio",
] as const;
export type DocKind = (typeof DOC_KINDS)[number];

/**
 * Keys for a document added in Atur Berkas (Tambah Berkas), after the
 * defaults are all in the list: the retired `letter` and `other`. The upload
 * relay's key pattern (tp-r2.ts) lists the kinds, so a new key needs the
 * relay redeployed; these two already pass. The key never changes once stored.
 */
export const DOC_SPARE: readonly DocKind[] = ["letter", "other"];

/**
 * The PDFs an application needs, the team's list on the Google Form (user,
 * 2026-10-25): Biodata, CV ATS, Visi Misi (with Motivasi and Ide Inovasi),
 * KHS, KSM and KTM.
 */
export const DOC_REQUIRED: readonly DocKind[] = ["biodata", "cv", "vision", "khs", "ksm", "ktm"];
/** Asked for, never needed: shown when there is one. */
export const DOC_OPTIONAL: readonly DocKind[] = ["portofolio"];

/** The three study programmes oprec 2026 is open to: S1 Teknik Elektro, Telekomunikasi, Biomedis. */
export const PRODI = ["te", "tt", "tb"] as const;
/** A key of the `kodeCaas` setting's jurusan; PRODI are the three it starts with */
export type Prodi = string;

export const DIVISIONS = [
  "ketua",
  "wakil",
  "acara",
  "akademik",
  "logistik",
  "admin",
  "pdd",
] as const;
export type CommitteeDivision = (typeof DIVISIONS)[number];

/**
 * What a Panitia member proposes per candidate. "tahan" is a hold: not decided yet. It is never a result: a stage
 * cannot be locked while anyone is held, so a locked row, an envelope and the candidate's standing only ever
 * carry a FinalResult.
 */
export const PROPOSALS = ["lolos", "gagal", "tahan"] as const;
export type Proposal = (typeof PROPOSALS)[number];
/** What an envelope can hold: the proposals a lock lets through. */
export type FinalResult = Exclude<Proposal, "tahan">;

/** "uji" is a scan made while the QR wall's test mode was on (before the real window); it is purged, never counted. */
export const ATTENDANCE_VIA = ["qr", "manual", "uji"] as const;

/** Admin's check of one uploaded file. */
export const DOC_VERDICTS = ["ok", "fix"] as const;
export type DocVerdict = (typeof DOC_VERDICTS)[number];

/** Who put a candidate in a slot: themself, Auto Isi, or Panitia. */
export const SLOT_VIA = ["self", "auto", "panitia"] as const;
export type SlotVia = (typeof SLOT_VIA)[number];

export const SLOT_CHANGE_STATUS = ["open", "approved", "declined", "withdrawn"] as const;
export type SlotChangeStatus = (typeof SLOT_CHANGE_STATUS)[number];

/** PDF only, 5 MB each (PRD 5.3). */
export const DOC_MAX_BYTES = 5 * 1024 * 1024;

/* ----------------------------------------------------------------- rows */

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

export interface Biodata {
  /** Entry year, e.g. 2025 */
  angkatan: number;
  /** e.g. TT-49-03 */
  kelas: string;
  /** Digits, with an optional leading + */
  phone: string;
  lineId: string;
  /** Address in Bandung. Only the in-IRIS form asked for it. */
  address?: string;
  /** One line. Only the in-IRIS form asked for it. */
  motivation?: string;
  /** The Google Form's answers (2026-10-25), on candidates the Panitia added by hand */
  prodi?: Prodi;
  /** Takes the IoT course */
  mkIot?: boolean;
  /** Takes the IoT practicum; asked of Teknik Elektro only, null for the others */
  praktikumIot?: boolean | null;
}

export interface RecDocument {
  kind: DocKind;
  size: number;
  uploadedAt: string;
  note: string | null;
  /** The Admin's check of this file, shown to the CaAs only while a revision is asked */
  verdict?: DocVerdict | null;
}

/* ------------------------------------------------------------- the viewer */

/** Who is asking, as far as calendar visibility and the banner care. */
export type ViewerKind = "visitor" | "praktikan" | "candidate" | "asisten" | "panitia";

export interface Viewer {
  kind: ViewerKind;
  /** Events the viewer is plotted into or was offered (audience own and offered). */
  ownEventIds?: readonly number[];
  /** hakPenuh holders see every event. */
  full?: boolean;
}

/* ------------------------------------------------------------------ rights */

/** What a person may do in recruitment (PRD 4). rights.ts computes it. */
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
  // S2: Cutting
  | "terkunci"
  | "rekap_belum"
  // Rollback (2026-11-05)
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
  // S2: QR attendance
  | "qr_berganti"
  | "bukan_tahapmu"
  | "bukan_jadwalmu"
  | "absensi_belum"
  | "tidak_bisa_batal"
  | "latihan_tidak_bisa"
  // S2: Pilih Jadwal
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
  // Oprec accounts (2026-10-24)
  | "belum_masuk_oprec"
  | "salah"
  | "terlalu_sering"
  | "terkunci_panitia"
  | "kode_habis"
  | "nim_asisten"
  // S3: the question bank (prompt 09)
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
  // The Google Form is the way in (2026-10-25)
  | "daftar_lewat_formulir"
  // The Susulan offer
  | "bukan_susulan"
  | "tanpa_hari_susulan"
  | "sudah_ditawari"
  | "belum_ditawari"
  | "tanpa_kursi"
  | "sudah_dijawab"
  | "lewat_batas";

export interface RecFail {
  ok: false;
  kode: RecError;
  /** Extra fields some failures carry (e.g. perlu_konfirmasi names what changes). */
  [extra: string]: unknown;
}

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
  angkatan?: import("./pendaftaran.js").Angkatan;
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

export interface CandidateSelf {
  id: number;
  status: CandidateStatus;
  stage: StageKey;
  appliedAt: string;
  biodata: Biodata;
  /** The note Admin left when asking for a revision */
  reviewNote: string | null;
}

/** GET me (Praktikan only) */
/** A CaAs signed in with NIM and Kode CaAs, apart from the practicum sign-in */
export interface OprecAccount {
  nim: string;
  nama: string;
  /** Null when the Panitia took the CaAs out of the edition, or never gave a code */
  kode: string | null;
}
/** GET account; POST account-signin answers the same shape */
export interface AccountResponse {
  ok: true;
  account: OprecAccount | null;
}
/** POST account-reset: a new Kode CaAs; every device is signed out */
export interface AccountResetResponse {
  ok: true;
  kode: string;
}
/** POST account-codes: codes for every CaAs without one */
export interface AccountCodesResponse {
  ok: true;
  dibuat: number;
  /** Still without: no jurusan on file, or its letter is full */
  tanpa: { id: number; nim: string }[];
}

/** GET settings: every editable setting, for a Panitia member. */
export interface SettingView {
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

export interface MeResponse {
  ok: true;
  edition: EditionInfo | null;
  candidate: CandidateSelf | null;
  /** Their own, with the id berkas needs to open one */
  documents: (RecDocument & { id: number })[];
  /** Revealed envelopes only; a sealed one carries no result (see EnvelopeView) */
  envelopes: EnvelopeView[];
  /** Locked but not yet revealed: stage and time only */
  pending: { stage: CutStage; revealAt: string }[];
  /** Accepted, and they opened the envelope that says so: their code */
  akhir: PnAkhir | null;
  /** Whether Daftar is open right now (the server's own gate check) */
  daftarOpen: boolean;
  /** The envelope wording the editors changed (Ubah Teks Amplop); an envelope not listed keeps the built-in text */
  words?: SettingMap["words"];
  /** Server clock, ISO: the envelope timer counts from it, never from the device clock */
  now: string;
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
      /** A reveal is waiting to be opened (S2) */
      envelope: boolean;
      /** The next locked reveal that has not come yet, ISO; the banner refetches then */
      nextReveal?: string | null;
      /** Server clock, ISO */
      now?: string;
    }
  | { ok: true; kind: "cut"; title: string; stage: StageKey }
  | { ok: true; kind: "panitia"; title: string; today: EventLite[]; seat: string | null }
  | { ok: true; kind: "asisten"; title: string; today: EventLite[] };

export interface CandidateRow {
  id: number;
  nim: string;
  /** Kode CaAs; null when none was given yet */
  kode: string | null;
  nama: string;
  kelas: string | null;
  angkatan: number | null;
  status: CandidateStatus;
  stage: StageKey;
  appliedAt: string;
  /** How many of the required documents are uploaded */
  docs: number;
  /** The Google Form's prodi, on candidates the Panitia added by hand; null otherwise */
  prodi: Prodi | null;
  /** IPK as a number (2.85), null when none was entered */
  ipk: number | null;
  /** Potensi Cut: flagged by the Panitia while checking the files */
  potensiCut: boolean;
  /** How many times a revision was asked; with the status "applied" it means "resubmitted, check again" */
  revisions: number;
}

/** GET candidates (Panitia). Query: stage, status, q. */
export interface CandidatesResponse {
  ok: true;
  candidates: CandidateRow[];
}

/** GET candidate?id= (Panitia). biodata and documents are null without the documents right. */
export interface CandidateDetailResponse {
  ok: true;
  candidate: CandidateRow & {
    /** The practicum roster's name for this NIM, null when it is not on the roster */
    namaRoster: string | null;
    reviewNote: string | null;
    reviewedBy: string | null;
    reviewedAt: string | null;
    /** Nilai Berkas, only with the documents right */
    berkasScore: number | null;
    /** Catatan Panitia: only the Panitia see it */
    panitiaNote: string | null;
  };
  biodata: Biodata | null;
  documents: BerkasFile[] | null;
  /** The Cutting of Berkas is locked for them: no more revision, and an approval stays */
  berkasLocked: boolean;
  /** What happened so far, oldest first; a result only once it was announced */
  riwayat: {
    apa: "daftar" | "berkas" | "hadir" | "alpa" | "lolos" | "gagal";
    stage: StageKey | null;
    /** The event's name, for attendance */
    judul: string | null;
    /** An instant; for an absence the day */
    at: string;
    /** Code of the Asisten who did it */
    by: string | null;
  }[];
}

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

/** POST apply */
export interface ApplyRequest {
  biodata: Biodata;
  /** Confirmation tokens from `ticket`, one per required document */
  docs: { kind: DocKind; tiket: string }[];
  /** Must be true: the data use and the 6 month retention (a Checkbox) */
  consent: true;
}
export interface ApplyResponse {
  ok: true;
  candidate: CandidateSelf;
}

/** POST ticket: where to PUT one PDF */
export interface TicketRequest {
  kind: DocKind;
  ukuran: number;
  /** SHA-256 of the file, hex */
  sha256: string;
  /** Page count; the relay stores it as metadata */
  halaman?: number;
}
export type TicketResponse =
  { ok: true; sama: true } | { ok: true; sama: false; url: string; tiket: string };

/** POST document: confirm an upload after the PUT */
export interface DocumentRequest {
  kind: DocKind;
  tiket: string;
}
export interface DocumentResponse {
  ok: true;
  document: RecDocument;
  /** applied again after a revision upload */
  status: CandidateStatus;
}

/** POST candidate-add (hakPenuh): a candidate from the Google Form, account included */
export interface CandidateAddRequest {
  nim: string;
  nama: string;
  biodata: Biodata;
  /** Correct a candidate already added instead of adding one */
  ubah?: boolean;
}
export interface CandidateAddResponse {
  ok: true;
  /** `kode` is what they sign in with; null when their jurusan has no letter */
  candidate: { id: number; nim: string; nama: string; kode: string | null };
}

/** POST withdraw */
export interface WithdrawResponse {
  ok: true;
  status: "withdrawn";
}

/** POST review */
export interface ReviewRequest {
  id: number;
  /** `mark` keeps the marks and the score as they are made, and decides nothing */
  decision: "approve" | "revision" | "withdraw" | "mark";
  /** Required with a revision */
  note?: string;
  /** uploadedAt of each file as it was read; a file replaced meanwhile answers 409 `berubah` */
  seen?: Partial<Record<DocKind, string>>;
}
export interface ReviewResponse {
  ok: true;
  status: "approved" | "revision" | "applied";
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
export interface EventMoveRequest {
  id: number;
  versi?: string;
  startsOn: string;
  endsOn: string;
  confirm?: boolean;
}
export interface EventDeleteRequest {
  id: number;
  versi?: string;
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

/** POST seat */
export interface SeatRequest {
  nim: string;
  division: CommitteeDivision;
  isKoor?: boolean;
  title?: string | null;
}
export interface UnseatRequest {
  nim: string;
}
export interface SeatResponse {
  ok: true;
  seats: SeatRow[];
}

/** GET berkas?id=[&unduh=1][&v=1]: answers 302 to a 10 minute link (v=1 is the file a re-upload replaced), or { ok:false, kode }. */

/* ===================================================================== S2 */

/** The stages that end in a Cutting and an envelope. */
export const CUT_STAGES = [
  "berkas",
  "tes_tulis",
  "wawancara",
  "tubes",
  "mengajar",
  "penerimaan",
] as const;
export type CutStage = (typeof CUT_STAGES)[number];

/** One file as Admin sees it while checking Berkas. */
export interface BerkasFile {
  id: number;
  kind: DocKind;
  size: number;
  uploadedAt: string;
  note: string | null;
  verdict: DocVerdict | null;
  /** A re-upload replaced an earlier file (V1); V2 is this one */
  hasPrev: boolean;
  prevUploadedAt: string | null;
}

/** POST review, S2 additions: a score and a verdict per file. */
export interface ReviewRequestS2 extends ReviewRequest {
  /** 0 to 100, or null to clear; ignored by Cutting */
  score?: number | null;
  files?: Partial<Record<DocKind, DocVerdict | null>>;
}

/** A row of the Cutting board. */
export interface CutRowView {
  id: number;
  nim: string;
  /** Kode CaAs */
  kode: string | null;
  nama: string;
  kelas: string | null;
  /** First Meet and Tes Tulis attendance */
  fm: boolean;
  tt: boolean;
  /** Logika, FITB, Debugging, Live Coding (S3 fills them) */
  parts: (number | null)[];
  total: number | null;
  /** Berkas only: the status and the optional score */
  berkas: { status: CandidateStatus; score: number | null; docs: number } | null;
  /** From the Berkas review, shown as reasons in every stage (3 Nov 2026) */
  ipk: number | null;
  potensiCut: boolean;
  revisions: number;
  /** The Catatan Panitia, first 140 characters; hasPanitiaNote says whether there is any */
  panitiaNote: string | null;
  hasPanitiaNote: boolean;
  proposal: Proposal | null;
  /** The proposer's 3-letter code */
  proposedBy: string | null;
  locked: boolean;
  note: string | null;
  /** The candidate opened their envelope (after the reveal) */
  opened: boolean | null;
  /** Wawancara and Mengajar only: what the examiners' sheets say */
  iv?: {
    mean: number | null;
    spread: number | null;
    wide: boolean;
    /** A red flag: Attitude or Komitmen rated low, so a Fix Lolos is held at Ragu-ragu */
    flag: boolean;
    /** Catatan Khusus: the label and how many red notes and plus points (null with no checklist) */
    label: "jago" | "perhatian" | "banyak" | "standar" | null;
    red: number;
    plus: number;
    verdict: "lolos" | "ragu" | "cut" | null;
    suggested: "lolos" | "ragu" | "cut" | null;
    sheets: number;
    expected: number;
    case: { kind: string; status: "susulan" | "gugur" | null } | null;
    /** Mengajar only: the interview score, for the order */
    waw?: number | null;
  } | null;
  /** Tubes only: the CaAs's team, its topic and how complete its submission is */
  tubes?: {
    team: string | null;
    topic: string | null;
    submission: "none" | "partial" | "complete" | "late" | "over" | null;
    hadir: Hadir | null;
  } | null;
}

export interface CutLock {
  /** Everyone on the board is locked */
  locked: boolean;
  /** Added after the lock and not locked yet; 0 while nobody is locked */
  sisa: number;
  lockedBy: string | null;
  lockedAt: string | null;
  /** When the envelopes open, once locked */
  revealAt: string | null;
  /** What locking would use now: the stage's Pengumuman start */
  defaultRevealAt: string | null;
  /** Past revealAt: unlocking is over */
  revealed: boolean;
  opened: number;
}

/** GET results?stage= (cuttingPropose) */
export interface CutBoardResponse {
  ok: true;
  stage: CutStage;
  rows: CutRowView[];
  tally: { lolos: number; gagal: number; tahan: number; belum: number; total: number };
  lock: CutLock;
  /** What the deck aims for, from PRD 3 targets, for the threshold card */
  target: { min: number; max: number } | null;
  /** What a score of this stage is out of */
  skala: number;
  /** Tes Tulis only: the scores are frozen by Finalkan (true) or still provisional (false) */
  scoreFinal?: boolean | null;
  /** Tubes and Mengajar only: the recap has not been sent, so the rows say nothing of it */
  belumDikirim?: boolean;
  /** Mengajar only: what its form calls Lolos, Ragu-ragu and Cut */
  hasil?: Ajar["hasil"];
  now: string;
}

/**
 * GET cutting-detail?id=&stage= (cuttingPropose): everything the Cutting drawer shows for one candidate, so
 * nobody has to open Kandidat, Berkas or Penilaian to see why a row sits where it does (3 Nov 2026).
 */
export interface CutDetailResponse {
  ok: true;
  stage: CutStage;
  candidate: {
    id: number;
    nim: string;
    nama: string;
    kelas: string | null;
    angkatan: string | number | null;
    prodi: string | null;
    /** The Berkas status as stored */
    status: string;
    ipk: number | null;
    potensiCut: boolean;
    revisions: number;
    reviewNote: string | null;
    reviewedBy: string | null;
    reviewedAt: string | null;
    berkasScore: number | null;
    /** The whole Catatan Panitia */
    panitiaNote: string | null;
    /** The candidates right: may change the Catatan from here */
    canEditNote: boolean;
  };
  /** Files with Admin's verdicts; null without the documents right */
  files:
    { kind: DocKind; verdict: DocVerdict | null; note: string | null; replaced: boolean }[] | null;
  /** First Meet and test evenings so far: when and how they checked in, or that they did not */
  attendance: {
    title: string;
    stage: StageKey | null;
    kind: EventKind;
    on: string;
    at: string | null;
    via: string | null;
    by: string | null;
    reason: string | null;
  }[];
  /** The stages before this one: the result and score each gave */
  trail: {
    stage: CutStage;
    score: number | null;
    max: number;
    verdict: "lolos" | "ragu" | "cut" | null;
    proposal: Proposal | null;
    locked: boolean;
  }[];
  /** Wawancara, Tubes and Mengajar only */
  iv: {
    mean: number | null;
    spread: number | null;
    wide: boolean;
    flag: boolean;
    verdict: "lolos" | "ragu" | "cut" | null;
    suggested: "lolos" | "ragu" | "cut" | null;
    sheets: { by: string; score: number; editedAt?: string | null; edits?: number }[];
    expected: number;
    case: { kind: string; status: "susulan" | "gugur" | null } | null;
    /** The examiners' shared conclusion per parameter, empty text when none was written */
    conclusions: { label: { id: string; en: string }; text: string }[];
    /** Catatan Khusus written out: null when the template has no checklist */
    catatan: {
      label: "jago" | "perhatian" | "banyak" | "standar";
      /** The label was picked by hand */
      manual: boolean;
      red: { id: string; en: string }[];
      plus: { id: string; en: string }[];
      /** `who` is an examiner's code, or pjDalam, pjLuar, lain */
      notes: { who: string; text: string }[];
      final: string;
    } | null;
    /** Mengajar only: what the pair wrote */
    ajar?: RingkasAjar | null;
    /** Tubes only: what the total (`mean`) is made of; Sistem IoT and Bonus are the group's */
    tubes?: {
      hadir: Hadir | null;
      p: number | null;
      k: number | null;
      sistem: number | null;
      bonus: number | null;
    };
  } | null;
  /** Who proposed what and when in this stage, newest first */
  history: { proposal: Proposal | null; by: string; at: string; note: string | null }[];
  /**
   * Tes Tulis only (15 Nov 2026): every part, question and Live Coding problem behind the score.
   * Null when the candidate never sat the test. Always absent in other stages.
   */
  tes?: TesDetail | null;
}

/** POST propose */
export interface ProposeRequest {
  stage: CutStage;
  /** Left out, the choice or the note stays as it is. `dari` is the note this one started from: another one there now refuses it (berubah). */
  items: { id: number; proposal?: Proposal | null; note?: string | null; dari?: string }[];
}
export interface ProposeResponse {
  ok: true;
  changed: number;
  /** Proposals by someone else that this call replaced */
  overwrote: { id: number; by: string }[];
  /** After the write: a board with a later `now` has it in */
  now: string;
}

/** POST lock and unlock */
export interface LockRequest {
  stage: CutStage;
  /** Only the Ketua, to bring the reveal forward or back (a rehearsal); default is the Pengumuman's start */
  revealAt?: string;
}
export interface LockResponse {
  ok: true;
  locked: boolean;
  revealAt: string | null;
}

/** An envelope as the candidate's inbox sees it. */
export interface EnvelopeView {
  stage: CutStage;
  opened: boolean;
  /** Null until it is opened: a sealed envelope carries nothing about the result */
  result: FinalResult | null;
  /** When the envelope became available */
  revealAt: string;
  /** When the candidate opened it */
  openedAt: string | null;
  /** What they got through (stages passed), for the Gagal copy; no scores */
  through: StageKey[];
}

/** GET envelopes (the candidate) */
export interface EnvelopesResponse {
  ok: true;
  envelopes: EnvelopeView[];
  /** Locked but not yet revealed: only the stage and the time, never the result */
  pending: { stage: CutStage; revealAt: string }[];
  now: string;
}

/** POST envelope-open */
export interface EnvelopeOpenResponse {
  ok: true;
  stage: CutStage;
  result: FinalResult;
  openedAt: string;
  /** The next event after a Lolos */
  next: EventLite | null;
}

/** GET qr-events (attendance): the events a QR can be shown for right now. */
export interface QrEventsResponse {
  ok: true;
  events: (EventLite & {
    here: number;
    expected: number;
    /** Running now; false is an event within the Asisten's lead days, shown to prepare its QR */
    live: boolean;
    /** Which QR the event shows: IRIS's own, or one made from a pasted link (qr-luar.ts) */
    qr: { mode: "iris" | "luar"; link: string; sheet: string };
    /** Attendance counts right now (a gathering: only in its closing 30 minutes, or once Panitia open it) */
    open: boolean;
    /** When a gathering's closing window opens (HH:MM WIB); null for events that take it all along */
    opensAt: string | null;
    /** Panitia opened the attendance early by hand */
    manual: boolean;
    /** Test mode is on: the wall behaves as if the event were running and open, and scans are marked as tests */
    test: boolean;
    /** How many test scans are saved for this event (what Reset Data Uji would remove) */
    testCount: number;
  })[];
  now: string;
}

/** POST qr-test-reset { event } (attendance): removes the test scans of one event. */
export interface QrTestResetResponse {
  ok: true;
  removed: number;
}

/** GET qr-recent?event= (attendance): the last scans read from the event's responses sheet */
export interface QrRecentResponse {
  ok: true;
  scans: { nama: string; jam: string }[];
  now: string;
}

/** GET qr-token?event= (attendance) */
export interface QrTokenResponse {
  ok: true;
  token: string;
  /** 6 characters for a phone that cannot scan */
  code: string;
  period: number;
  /** ISO instant this token stops being the wall's */
  until: string;
  /** the server's clock when it answered: the wall times its swap from it, not from its own */
  now: string;
  event: EventLite;
  here: number;
  expected: number;
}

/** POST attend: a token from the QR, or the typed code. */
export interface AttendRequest {
  token?: string;
  code?: string;
}
export interface AttendResponse {
  ok: true;
  /** Already marked present before this scan */
  sudah: boolean;
  event: EventLite;
}

/** GET attendance?event= (attendance): the Kehadiran drawer. */
export interface AttendanceRow {
  id: number;
  nim: string;
  nama: string;
  present: boolean;
  via: "qr" | "manual" | "uji" | null;
  reason: string | null;
  by: string | null;
  at: string | null;
}
export interface AttendanceResponse {
  ok: true;
  event: EventLite;
  rows: AttendanceRow[];
  live: boolean;
  /** When a gathering's code starts to count (HH:MM, WIB); null for an event that takes it at the door */
  opensAt: string | null;
}

/** POST attend-manual */
export interface AttendManualRequest {
  id: number;
  event: number;
  reason?: string;
  /** Take a manual mark back (QR marks cannot be taken back) */
  undo?: boolean;
  /** Take back a scan too: only a seat that may roll back */
  force?: boolean;
}

/** A seat count in a slot, with no names. */
export interface SlotSeat {
  id: number;
  stage: StageKey;
  eventId: number | null;
  room: string;
  startsAt: string;
  endsAt: string;
  capacity: number;
  taken: number;
}

export interface PickWindowInfo {
  stage: StageKey;
  eventId: number;
  opensAt: string;
  closesAt: string;
  open: boolean;
}

export interface MySlotChange {
  id: number;
  toSlot: number | null;
  reason: string;
  status: SlotChangeStatus;
  /** What Panitia wrote when declining */
  note: string | null;
  decidedAt: string | null;
}

/** What one stage's Pilih Jadwal looks like to the candidate who is in it. */
export interface CandidateSlotsStage {
  stage: StageKey;
  /** Null when the stage has no Pilih Jadwal: the Panitia gave the seat */
  window: PickWindowInfo | null;
  slots: SlotSeat[];
  mine: { slotId: number; via: SlotVia; at: string } | null;
  /** When asking for another slot ends (H-1 23.59 unless the committee set more days); an ISO instant */
  changeUntil: string | null;
  canChange: boolean;
  /** The shortest reason a request takes */
  alasanMin: number;
  /** Their latest request, open or decided */
  change: MySlotChange | null;
  /** Their attendance at this stage is in (a test scan does not count) */
  hadir: boolean;
  /** Mengajar with a seat: minutes to come early, late before they are out, and before which to excuse */
  tata?: { datang: number; late: number; excuse: number; bukti: boolean };
}

/** GET slots (a candidate): stages they may pick in; no other candidate's name or number ever. */
export interface CandidateSlotsResponse {
  ok: true;
  stages: CandidateSlotsStage[];
  now: string;
}

/** The Panitia board. */
export interface BoardSeat {
  candidateId: number;
  nim: string;
  kode: string | null;
  nama: string;
  via: SlotVia;
  /** Another slot (any stage) the same candidate holds at the same time, if any */
  clash?: { stage: StageKey; room: string; startsAt: string; endsAt: string } | null;
}
export interface BoardRequest {
  id: number;
  candidateId: number;
  nim: string;
  kode: string | null;
  nama: string;
  fromSlot: number | null;
  toSlot: number | null;
  reason: string;
  status: SlotChangeStatus;
  note: string | null;
  createdAt: string;
  /** The code of the Asisten who decided */
  decidedBy: string | null;
  decidedAt: string | null;
}
export interface PlotBoardResponse {
  ok: true;
  stage: StageKey;
  window: PickWindowInfo | null;
  slots: (SlotSeat & { susulan: boolean; seats: BoardSeat[] })[];
  /** In the stage with no seat yet */
  unplaced: { candidateId: number; nim: string; kode: string | null; nama: string }[];
  requests: BoardRequest[];
  /** The committee's rules: what a new room starts from */
  aturan: PlottingSetting;
  now: string;
}

/** POST slot-pick / slot-change / slot-decide / slot-set / slot-autofill */
export interface SlotPickRequest {
  slotId: number;
}
export interface SlotChangeRequest {
  toSlot?: number;
  reason?: string;
  withdraw?: boolean;
}
export interface SlotDecideRequest {
  id: number;
  approve: boolean;
  /** Approve although the target is full (Setujui Melebihi Kapasitas) */
  over?: boolean;
  note?: string;
}
export type SlotSetRequest =
  | {
      op: "create";
      stage: StageKey;
      room: string;
      startsAt: string;
      endsAt: string;
      capacity: number;
      eventId?: number | null;
    }
  | { op: "edit"; id: number; room?: string; startsAt?: string; endsAt?: string; capacity?: number }
  | { op: "delete"; id: number }
  /** `from`: where the screen showed them; elsewhere by now is refused (berubah) */
  | {
      op: "move";
      candidateId: number;
      stage: StageKey;
      from?: number | null;
      toSlot: number | null;
      over?: boolean;
    }
  | { op: "window"; stage: StageKey; mode: "extend" | "close" };
export interface SlotAutofillRequest {
  stage: StageKey;
  /** The `at` of an earlier run: take that run back */
  undo?: string;
}
export interface SlotAutofillResponse {
  ok: true;
  placed: number;
  left: number;
  /** ISO instant that names this run, for one Urungkan */
  at: string | null;
}
