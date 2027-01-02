/** Penerimaan on the wire: what api/_lib/recruitment/admission.ts answers and the pages read. */
import type { Kategori, StatusOrang } from "../../rights.js";
import type { AcceptSetting } from "../settings.js";
import type { CodeWindow, WindowState } from "../../team/assistant-code.js";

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
    /** The codes they asked the committee for, and why it refused those */
    wanted: string[];
    refused: string | null;
    /** They took this code themselves */
    chosen: boolean;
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

export interface PnGraduate {
    nim: string;
    nama: string;
    kode: string;
    /** Their head role, which becomes empty */
    role: Kategori | null;
    /** Holds the Tim right */
    admin: boolean;
    /** Whoever reads this */
    me: boolean;
    /** Kept as an Asisten when accounts were made before */
    stay: boolean;
}

export interface PnListResponse {
    ok: true;
    rows: PnRow[];
    /** Names of who passed Mengajar and withdrew after it */
    mundur: string[];
    /** The codes of the other Asisten, with who holds them; of who left, or will (`graduate`), it may be given on */
    taken: { kode: string; nama: string; pergi: boolean; graduate: boolean }[];
    /** Who becomes alumni when the accounts are made; only for who may decide */
    graduates: PnGraduate[];
    /** The codes of the Asisten with the Tim right who are not among them */
    admins: string[];
    aturan: AcceptSetting;
    /** Whether the reader may decide */
    boleh: boolean;
    /** The announcement in the Kalender */
    umum: string | null;
    terkunci: { at: string; by: string; revealAt: string } | null;
    diumumkan: boolean;
    /** Until when the accepted CaAs choose their own code; null while or once they cannot */
    chooseUntil: string | null;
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
    /** How many became alumni in the same step */
    alumni: number;
    latihan?: true;
}

/** A code somebody asked for, and whether they can have it. "graduate": of somebody who left, so they can. */
export interface CodeWish {
    kode: string;
    state: "free" | "graduate" | "taken" | "refused";
}

/** `GET code-list`: the Asisten whose code can be changed in the panel. */
export interface CodeList {
    ok: true;
    window: CodeWindow & { state: WindowState };
    /** Who waits for an answer comes first, in the order they asked; empty for who may not decide */
    people: {
        nim: string;
        nama: string;
        kode: string;
        wanted: CodeWish[];
        /** Only what they asked for can be given: a Pencipta. Nothing at all can to whoever looks (`mine`). */
        fixed: boolean;
        mine: boolean;
    }[];
}

/** `GET code-mine`: an Asisten's own code and what they asked for. */
export interface MyCode {
    ok: true;
    kode: string;
    window: CodeWindow & { state: WindowState };
    request: { wanted: CodeWish[]; status: "waiting" | "given" | "refused"; reason: string | null } | null;
}

/** `MeResponse.akhir`: an accepted CaAs who opened the last envelope. */
export interface PnAkhir {
    kode: string;
    /** They took it themselves */
    chosen: boolean;
    /** What they asked the committee for, and whether they can have it */
    wanted: CodeWish[];
    /** Why the committee refused those */
    refused: string | null;
    /** Until when they may choose; null when not (any more) */
    sampai: string | null;
    /** Their Asisten account exists */
    aktif: boolean;
}
