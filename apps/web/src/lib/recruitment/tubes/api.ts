/**
 * What the Tubes routes answer, shared by the API and the pages.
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
 * POST tubes-penguji | tubes-pj | tubes-plot-lock          who examines whom, the PJ of the evening, and the lock
 * GET  tubes-giliran       an Asisten: the groups they examine or mentor; Panitia: all of them
 * POST tubes-hadir | tubes-desk                            who came, what the group builds and its questions
 * GET  tubes-lembar?team=[&oleh=]  one examiner's sheet: their own, or another's for whoever may read it
 * POST tubes-lembar-simpan | tubes-lembar-kirim | tubes-lembar-kosong   write it, send it, take it away
 * GET  tubes-rekap         the control seats: every sheet together, the gaps and the totals
 * POST tubes-sepakat       settles a gap (stage-send then hands the recap to the Cutting)
 */
import type { Bi } from "../interview/interview.js";
import type { AturTubes, DeskripsiTb, Hadir, IsiTb, MasalahPlot, TanyaTb } from "./scores.js";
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
    | "tidak_ada"
    | "masalah"
    | "belum_kirim"
    | "tahap_terkirim";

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
    /** The assistant mentoring this group: whom Panitia set, else the examiners once the plotting is locked */
    mentor: string;
    /** What the group builds, null until somebody wrote it */
    deskripsi: DeskripsiTb | null;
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
    /** Came to the Presentasi: what somebody wrote, else the scan */
    hadir: Hadir | null;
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
    /** Start and end of its turn */
    giliran: [string, string] | null;
    /** NIMs of its examiners, in order */
    penguji: string[];
}

export interface TubesAsisten {
    nim: string;
    kode: string;
    nama: string;
}

/** One group as its examiners and Panitia see it on the evening. */
export interface TubesGiliran {
    id: number;
    name: string;
    mentor: string;
    topic: { title: string; brief: string } | null;
    penguji: TubesAsisten[];
    table: string | null;
    giliran: [string, string] | null;
    anggota: TubesBoardMember[];
    files: TubesFileView[];
    deskripsi: DeskripsiTb | null;
    tanya: TanyaTb[] | null;
    /** The reader examines this group */
    periksa: boolean;
    /** The reader may note who came */
    catat: boolean;
    /** The reader may write the description and the questions */
    tulis: boolean;
    /** The reader's own sheet */
    sheet: { sent: boolean } | null;
}

export interface TubesGiliranJawab {
    ok: true;
    panitia: boolean;
    plot: TubesBoard["plot"];
    /** The recap went on to the Cutting: nothing changes any more */
    terkirim: boolean;
    place: string;
    parts: TubesSetting["parts"];
    minutes: number;
    presentasiAt: string | null;
    /** The PJ of the evening: in the room for every group */
    pj: TubesAsisten[];
    /** By hour, then by table; those without a turn last */
    groups: TubesGiliran[];
}

export interface TubesLembarJawab {
    ok: true;
    /** Whose sheet it is */
    oleh: TubesAsisten;
    form: AturTubes;
    isi: IsiTb;
    sentAt: string | null;
    /** The last change to a score after it was sent */
    editedAt: string | null;
    /** The reader may write it */
    tulis: boolean;
    /** The reader holds a control seat: they may empty a sheet */
    kendali: boolean;
    /** The recap is with the Cutting */
    terkirim: boolean;
    /** The other examiners; what they gave shows once the reader's own sheet is sent */
    lain: (TubesAsisten & { sent: boolean; isi: IsiTb | null })[];
}

/** Scores stand under the names `datar` gives them: `g:<criterion>`, `b`, `p:<member>`, `k:<member>`. */
export interface RekapGrupTb {
    id: number;
    name: string;
    kriteria: { key: string; label: Bi }[];
    penguji: (TubesAsisten & {
        sent: string | null;
        editedAt: string | null;
        /** What the sheet still owes, as `kurangTb` names it */
        kurang: string[];
    })[];
    /** Nothing is owed any more: the recap can go */
    siap: boolean;
    /** The reader still owes their own sheet of this group: no score is told */
    tutup: boolean;
    /** Per examiner (by NIM) who sent */
    oleh: Record<string, Record<string, number>>;
    /** The mean of each, or what was agreed */
    nilai: Record<string, number>;
    sepakat: Record<string, number>;
    beda: { key: string; oleh: Record<string, number> }[];
    sistem: number | null;
    bonus: number | null;
    anggota: {
        id: number;
        nim: string;
        nama: string;
        hadir: Hadir | null;
        p: number | null;
        k: number | null;
        total: number | null;
    }[];
}

export interface TubesRekapJawab {
    ok: true;
    minPenguji: number;
    selisih: number;
    bobot: AturTubes["bobot"];
    terkirim: { at: string; by: string } | null;
    /** A result of Tubes is locked in the Cutting: the recap stays */
    terkunci: boolean;
    latihan?: true;
    /** In Tubes, but in no group */
    tanpaKelompok: string[];
    grup: RekapGrupTb[];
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
    /** How many turns fall after the Presentasi ends */
    lewat: number;
}

export interface TubesBoardRights {
    topics: boolean;
    teams: boolean;
    override: boolean;
    config: boolean;
    order: boolean;
    penguji: boolean;
    /** Sees every group's scores and sends them to the Cutting */
    recap: boolean;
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
    /** Everybody who can examine */
    asisten: TubesAsisten[];
    /** The PJ of the evening */
    pj: string[];
    /** The plotting is final since, by whom */
    plot: { at: string; by: string } | null;
    /** What keeps the plotting from being locked */
    masalah: MasalahPlot[];
    /** The event id the QR attendance of the Presentasi hangs on */
    presentasiEventId: number | null;
    /** Minutes one team gets at its Presentasi table (the template's, which Akademik edit) */
    turnMinutes: number;
    /** Minutes between two turns */
    jeda: number;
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
