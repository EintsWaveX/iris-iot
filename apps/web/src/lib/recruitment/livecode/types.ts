import type { RerollReason } from "../exam/room-api.js";

/** A topic is dealt only when it is ready; a draft is being written. */
export const TOPIC_STATUS = ["draft", "ready"] as const;

/** HTTP/WebSocket seats pick one of the two in the editor (9.1). */
export const LC_VARIANTS = ["http", "ws"] as const;

/** The chips a board can be (9.3a) and the arduino-cli targets they build for. */
export const CHIPS = ["esp32", "esp32s3"] as const;

/** The template keys: one per protocol, two for HTTP/WebSocket (9.3). */
export const TEMPLATE_KEYS = ["ble", "http", "ws", "mqtt"] as const;
export type Chip = (typeof CHIPS)[number];

/** The reasons a Master gives for a re-roll (11.3, a fixed list; recruitment/exam/room-api.ts owns it). */
export type RerollWhy = RerollReason;

/** One entry of the seat's spin log. */
export interface LcSpin {
    at: number;
    what: "topic" | "protocol";
    /** Topic id or protocol key */
    value: number | string;
    by: "seat" | "auto" | "master";
    /** For a re-roll: the fixed reason, shown to the seat as "oleh pengawas" */
    reason?: RerollWhy;
}

/** One board's editor state (9.3a). */
export interface LcBoard {
    n: 1 | 2;
    chip: Chip;
    code: string;
    rev: number;
    /** The hotspot the Master moved this board to, else null (the plan decides) */
    moved?: string | null;
}

/** A compile or flash the seat did; the newest 50 are kept (9.1). */
export interface LcRun {
    at: number;
    kind: "compile" | "flash";
    board: 1 | 2;
    ok: boolean;
    ms: number;
    kode?: string;
    job?: number;
    chip?: string;
}

/** The seat's MQTT account; the password is sealed with shared/secrets.ts. */
export interface LcMqtt {
    u: string;
    p: string;
}

/** Compile job states (9.4). */
export const JOB_STATUS = ["antre", "diambil", "selesai", "gagal"] as const;
