/**
 * The voice recording of an interview: uploading a part, the list, and playing one.
 *
 * Which audio types are taken and whether the first bytes agree with the type, the size and count limits, and the
 * byte range a player asks for when it seeks are plain functions, tested on their own.
 */
// ===== Imports =====

import { and, asc, eq, sql } from "drizzle-orm";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { recCandidate, recIvAudio } from "../../../src/lib/schema.js";
import { tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { wajibEdisi } from "./data.js";
import { bolehNilai, bukaAkses, kodeMap } from "./interview-common.js";
import { muatPelaku } from "./rights.js";

// ===== Constants =====

/**
 * The pure parts of the Wawancara voice recording (the handlers are in recruitment/interviews.ts): which audio types
 * are taken and whether the first bytes agree with the type, the size and count limits, and the byte range a
 * player asks for when it seeks.
 */

/** What MediaRecorder gives: WebM or Ogg (Chrome, Firefox, Edge), MP4 (Safari). */
export const AUDIO_TIPE = ["audio/webm", "audio/ogg", "audio/mp4"] as const;

/** One part: five minutes at 32 kbit/s is about 1.2 MB; this leaves room for a better bit rate. */
export const AUDIO_BAGIAN_MAKS = 12 * 1024 * 1024;

/** The longest one part may claim (the device rotates every 5 minutes; this is the sanity limit). */
export const AUDIO_MS_MAKS = 20 * 60_000;

/** Parts per CaAs, over every examiner who records: 5 minute parts, a long interview and a second device. */
export const AUDIO_BAGIAN_BANYAK = 60;

// ===== Helpers =====

/** True when the first bytes are what the declared type says (the type alone is the client's word). */
export function audioCocok(tipe: string, isi: Buffer): boolean {
    switch (tipe) {
        case "audio/webm":
            return isi.length > 4 && isi[0] === 0x1a && isi[1] === 0x45 && isi[2] === 0xdf && isi[3] === 0xa3;
        case "audio/ogg":
            return isi.length > 4 && isi.subarray(0, 4).toString("latin1") === "OggS";
        case "audio/mp4":
            return isi.length > 12 && isi.subarray(4, 8).toString("latin1") === "ftyp";
        default:
            return false;
    }
}

/** A recorder reports `audio/webm;codecs=opus`; only the type before the semicolon is stored. */
export const tipeDasar = (v: unknown): string =>
    String(v ?? "")
        .split(";")[0]!
        .trim()
        .toLowerCase();

/**
 * A `Range: bytes=a-b` header against a file of `size` bytes: the first and last byte to send, null when
 * there is no range (send it all), or "salah" when it cannot be met (answer 416).
 */
export function bacaRentang(header: unknown, size: number): { mulai: number; akhir: number } | null | "salah" {
    if (typeof header !== "string" || header === "") return null;
    const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
    if (!m || (m[1] === "" && m[2] === "")) return "salah";
    let mulai: number;
    let akhir: number;
    if (m[1] === "") {
        // the last n bytes
        const n = Number(m[2]);
        if (n === 0) return "salah";
        mulai = Math.max(0, size - n);
        akhir = size - 1;
    } else {
        mulai = Number(m[1]);
        akhir = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
    }
    if (mulai >= size || mulai > akhir) return "salah";
    return { mulai, akhir };
}

/** Who may hear a CaAs's recording: the Penilaian seats, and the examiners of that booth. Null after answering a refusal. */
async function bolehDengar(res: ApiResponse, s: SessionPayload, idRaw: unknown): Promise<number | null> {
    const id = Number(idRaw);
    if (!Number.isInteger(id) || id <= 0) {
        tolak(res, "data_salah", 400);
        return null;
    }
    const db = getDb();
    const edisi = await wajibEdisi(res, db);
    if (!edisi) return null;
    const p = await muatPelaku(db, edisi.id, s.nim);
    if (bolehNilai(p)) {
        const [k] = await db
            .select({ id: recCandidate.id })
            .from(recCandidate)
            .where(and(eq(recCandidate.id, id), eq(recCandidate.editionId, edisi.id)))
            .limit(1);
        if (!k) {
            tolak(res, "kandidat_tidak_ada", 404);
            return null;
        }
        return k.id;
    }
    const a = await bukaAkses(res, s, "wawancara", id, false);
    return a ? a.kandidat.id : null;
}

// ===== Handlers =====

/**
 * One part of the voice recording of a Wawancara, uploaded by the examiner's browser as the part ends: the
 * audio bytes in the body (`?stage=wawancara&id=<candidate>&ms=<length>&at=<start, ISO>`). Only an examiner of
 * that CaAs's booth records; the control seats hear, they do not record. Closed with the sheet's stage lock.
 */
export async function handleAudioUp(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    if (req.query?.stage !== "wawancara") return void tolak(res, "data_salah", 400);
    const tipe = tipeDasar(req.headers["content-type"]);
    if (!(AUDIO_TIPE as readonly string[]).includes(tipe)) return void tolak(res, "tipe_salah", 415);
    const isi = Buffer.isBuffer(req.body) ? req.body : null;
    if (!isi || isi.length === 0) return void tolak(res, "kosong", 400);
    if (isi.length > AUDIO_BAGIAN_MAKS) return void tolak(res, "terlalu_besar", 413);
    if (!audioCocok(tipe, isi)) return void tolak(res, "isi_tidak_cocok", 400);
    const ms = Number(req.query?.ms);
    const mulai = new Date(String(req.query?.at ?? ""));
    if (!Number.isInteger(ms) || ms < 1 || ms > AUDIO_MS_MAKS || Number.isNaN(mulai.getTime()))
        return void tolak(res, "data_salah", 400);
    const a = await bukaAkses(res, s, "wawancara", req.query?.id, true);
    if (!a) return;
    if (!a.penguji) return void tolak(res, "tanpa_hak", 403);
    const db = getDb();
    const [{ n }] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(recIvAudio)
        .where(and(eq(recIvAudio.candidateId, a.kandidat.id), eq(recIvAudio.stage, "wawancara")));
    if (n >= AUDIO_BAGIAN_BANYAK) return void tolak(res, "terlalu_banyak", 409);
    const [baris] = await db
        .insert(recIvAudio)
        .values({
            candidateId: a.kandidat.id,
            stage: "wawancara",
            recordedBy: s.nim,
            mime: tipe,
            durationMs: ms,
            size: isi.length,
            isi,
            startedAt: mulai,
        })
        .returning({ id: recIvAudio.id });
    return void res.status(200).json({ ok: true, id: baris.id });
}

/** The parts of a CaAs's recording in order: who recorded, how long, and the address to play (iv-audio). */
export async function handleAudioList(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    if (req.query?.stage !== "wawancara") return void tolak(res, "data_salah", 400);
    const id = await bolehDengar(res, s, req.query?.id);
    if (id === null) return;
    const db = getDb();
    const rows = await db
        .select({
            id: recIvAudio.id,
            by: recIvAudio.recordedBy,
            ms: recIvAudio.durationMs,
            size: recIvAudio.size,
            at: recIvAudio.startedAt,
        })
        .from(recIvAudio)
        .where(and(eq(recIvAudio.candidateId, id), eq(recIvAudio.stage, "wawancara")))
        .orderBy(asc(recIvAudio.startedAt), asc(recIvAudio.id));
    const kode = await kodeMap(db);
    return void res.status(200).json({
        ok: true,
        parts: rows.map((r) => ({
            id: r.id,
            by: kode.get(r.by) ?? r.by,
            mine: r.by === s.nim,
            ms: r.ms,
            size: r.size,
            at: r.at.toISOString(),
        })),
    });
}

/** One part's audio, with byte ranges so a player can seek (`?id=<candidate>&part=<id>`). */
export async function handleAudio(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    if (req.query?.stage !== "wawancara") return void tolak(res, "data_salah", 400);
    const kandidatId = await bolehDengar(res, s, req.query?.id);
    if (kandidatId === null) return;
    const part = Number(req.query?.part);
    if (!Number.isInteger(part) || part <= 0) return void tolak(res, "data_salah", 400);
    const db = getDb();
    const [r] = await db
        .select({ mime: recIvAudio.mime, isi: recIvAudio.isi })
        .from(recIvAudio)
        .where(and(eq(recIvAudio.id, part), eq(recIvAudio.candidateId, kandidatId), eq(recIvAudio.stage, "wawancara")))
        .limit(1);
    if (!r) return void tolak(res, "tidak_ada", 404);
    const size = r.isi.length;
    const rentang = bacaRentang(req.headers.range, size);
    res.setHeader("Content-Type", r.mime);
    res.setHeader("Accept-Ranges", "bytes");
    // An examiner's recording is an interview: kept in this browser only, for the session.
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.setHeader("X-Content-Type-Options", "nosniff");
    if (rentang === "salah") {
        res.setHeader("Content-Range", `bytes */${size}`);
        res.statusCode = 416;
        return void res.end();
    }
    if (rentang) {
        res.statusCode = 206;
        res.setHeader("Content-Range", `bytes ${rentang.mulai}-${rentang.akhir}/${size}`);
        res.setHeader("Content-Length", String(rentang.akhir - rentang.mulai + 1));
        return void res.end(r.isi.subarray(rentang.mulai, rentang.akhir + 1));
    }
    res.statusCode = 200;
    res.setHeader("Content-Length", String(size));
    return void res.end(r.isi);
}
