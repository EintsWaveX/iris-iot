/**
 * What the Tubes routes answer (R5), shared by the API and the pages.
 *
 * GET  tubes             a CaAs: waiting (groups not locked yet), or their team, topic and submission
 * GET  tubes-board       Panitia: everything of the stage
 * GET  tubes-file        a link to read one submitted part (the team, or Panitia)
 * POST tubes-file-ticket | tubes-file-save | tubes-file-delete   the submission
 * POST tubes-team-admin | tubes-team-auto | tubes-team-lock      Panitia build and lock the groups
 * POST tubes-topic-save | tubes-topic-delete | tubes-topic-set   topics
 * POST tubes-roulette | tubes-roulette-reveal | tubes-draw | tubes-draw-reset   the double roulette
 * POST tubes-override | tubes-override-clear               the Ketua lets a late submission in
 * POST tubes-tables-make | tubes-order-deal | tubes-order-set   the Presentasi order
 */
import type { SubmissionStatus, SubmitState, TeamProblem, TubesSetting } from "./tubes.js";

export type TubesGalat =
  | "bukan_tahap"
  | "sudah_punya_tim"
  | "belum_punya_tim"
  | "bukan_pemimpin"
  | "penuh"
  | "belum_buka"
  | "tutup"
  | "bagian_salah"
  | "ekstensi"
  | "terlalu_besar"
  | "kosong"
  | "link_salah"
  | "berkas_hilang"
  | "berkas_beda"
  | "belum_diatur"
  | "tidak_ada";

export interface TubesMemberView {
  candidateId: number;
  nim: string;
  nama: string;
  kelas: string;
  leader: boolean;
  me: boolean;
}

export interface TubesTopicView {
  id: number;
  title: string;
  brief: string;
}

export interface TubesFileView {
  part: string;
  kind: "file" | "link";
  name: string;
  size: number;
  /** Only for a link */
  url: string | null;
  at: string;
  by: string;
}

export interface TubesOverrideView {
  note: string;
  by: string;
  until: string | null;
  at: string;
}

export interface TubesTimes {
  now: string;
  /** Panitia locked the groups: a CaAs may see theirs */
  locked: boolean;
  /** The first day of the Pengerjaan starts: files can be sent */
  openAt: string | null;
  /** The submission closes (the last day of the Pengerjaan ends) */
  closeAt: string | null;
  submit: SubmitState;
  techmeetAt: string | null;
  presentasiAt: string | null;
}

export interface TubesTeamView {
  id: number;
  name: string;
  /** The assistant mentoring this group, "" until Panitia set one */
  mentor: string;
  members: TubesMemberView[];
  size: number;
  /** Null until the roulette reveals it */
  topic: TubesTopicView | null;
  files: TubesFileView[];
  status: SubmissionStatus;
  override: TubesOverrideView | null;
  /** The Presentasi turn, once Panitia dealt the order: table name and start */
  turn: { table: string; startsAt: string; place: string } | null;
}

export interface TubesMine {
  ok: true;
  /** In the Tubes stage and still going */
  eligible: boolean;
  setting: TubesSetting;
  times: TubesTimes;
  /** Null while the groups are not locked (the CaAs waits) */
  team: TubesTeamView | null;
}

/* ------------------------------------------------------------ the Panitia board */

export interface TubesBoardMember {
  candidateId: number;
  nim: string;
  nama: string;
  leader: boolean;
}

export interface TubesBoardTeam {
  id: number;
  name: string;
  mentor: string;
  members: TubesBoardMember[];
  size: number;
  /** The size Panitia set for this group, null when none */
  target: number | null;
  problem: TeamProblem;
  topicId: number | null;
  /** The roulette revealed the topic to the members */
  drawn: boolean;
  files: TubesFileView[];
  status: SubmissionStatus;
  override: TubesOverrideView | null;
  /** The Presentasi table (slot id) and place in its order, 0 based */
  table: { slotId: number; pos: number } | null;
}

export interface TubesBoardCandidate {
  id: number;
  nim: string;
  nama: string;
  kelas: string;
  teamId: number | null;
}

export interface TubesBoardTopic {
  id: number;
  title: string;
  brief: string;
  cap: number;
  /** Teams holding it */
  used: number;
}

export interface TubesBoardTable {
  slotId: number;
  room: string;
  startsAt: string;
  endsAt: string;
  capacity: number;
  teamIds: number[];
}

export interface TubesBoardRights {
  topics: boolean;
  teams: boolean;
  override: boolean;
  config: boolean;
  order: boolean;
}

export interface TubesBoard {
  ok: true;
  setting: TubesSetting;
  times: TubesTimes;
  teamsLock: "open" | "closed" | null;
  rights: TubesBoardRights;
  candidates: TubesBoardCandidate[];
  teams: TubesBoardTeam[];
  topics: TubesBoardTopic[];
  tables: TubesBoardTable[];
  /** The event id the QR attendance of the Presentasi hangs on */
  presentasiEventId: number | null;
  /** Minutes one team gets at its Presentasi table (the template's, which Akademik edit) */
  turnMinutes: number;
  /** Practice edition */
  practice: boolean;
}

export interface TubesFileLink {
  ok: true;
  url: string;
  kind: "file" | "link";
  name: string;
  mime: string | null;
}

export interface TubesTicket {
  ok: true;
  /** True when R2 already holds these exact bytes */
  sama: boolean;
  url: string | null;
  ticket: string;
  key: string;
}
