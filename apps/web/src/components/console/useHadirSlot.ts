/**
 * Who teaches the running slot and when they came (GET /api/session/hadir, api/_lib/sesi-hadir.ts), with the acts on
 * it. Console holds one, so the band's Absensi Asisten sheet and Persiapan read the same answer.
 */
import { getJson, HttpError, postJson } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import { pesan, type Strings } from "./strings";
import type { HadirSlot } from "./HadirTrack";

export type Jenis = "tetap" | "pengganti" | "sukarela" | "izin";

export interface Mengajar {
    nim: string;
    kode: string;
    nama: string;
    jenis: Jenis;
    pegang: number[];
    hadirPada: string | null;
    alasan?: string | null;
    tugasId?: number;
    status?: "diminta" | "diterima" | "ditolak";
}

export interface Anggota {
    nim: string;
    nama: string;
    masukPada: string | null;
    manual: boolean;
    /** Moved here for this session only: the group they came from. */
    asal?: number;
    /** Too many wrong session codes: seconds until this NIM may try again. */
    terkunci?: number;
}

interface Kelompok {
    id: number;
    nomor: number;
    nama: string;
    aktif: boolean;
    anggota: Anggota[];
}

interface Hadir {
    ok: boolean;
    kode?: string;
    mengajar: Mengajar[];
    kelompok: Kelompok[];
    /** Phase 18: each Asisten's standing against the slot's clock; null for TOT. */
    hadir?: HadirSlot | null;
}

export type HadirSlotState = ReturnType<typeof useHadirSlot>;

/** `sesiId`: the running session's id, or null when none runs (then nothing is fetched). */
export function useHadirSlot(t: Strings, sesiId: number | null, onChanged: () => void) {
    const poll = usePoll(
        () => getJson<Hadir>("/api/session/hadir"),
        60_000,
        sesiId !== null,
        ["sesi", "roster", "hadir"],
        0,
        sesiId,
    );
    const data = poll.data?.ok ? poll.data : null;

    /** One write to /api/session/hadir; true when it was saved. */
    async function kirim(body: Record<string, unknown>, ok: string): Promise<boolean> {
        try {
            const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/hadir", body);
            if (!r.ok) {
                window.Toast?.show(pesan(t, r.kode), "danger");
                poll.refresh(); // refused: what the page shows is likely out of date
                return false;
            }
            window.Toast?.show(ok, "ok");
            poll.refresh();
            onChanged();
            return true;
        } catch (e) {
            const kode = e instanceof HttpError ? e.kode : undefined;
            window.Toast?.show(kode ? pesan(t, kode) : t.fail, "danger");
            return false;
        }
    }

    /** A PJ act on the slot, sent with the slot's key. */
    const pj = (body: Record<string, unknown>, ok: string) => kirim({ ...body, kunci: data?.hadir?.kunci }, ok);

    /** Accepts or declines a volunteer's offer. */
    async function jawab(m: Mengajar, terima: boolean) {
        try {
            const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/penugasan", {
                aksi: "konfirmasi",
                id: m.tugasId,
                terima,
            });
            if (!r.ok) return window.Toast?.show(pesan(t, r.kode), "danger");
            window.Toast?.show(terima ? t.lp.accepted(m.kode) : t.lp.declined, terima ? "ok" : undefined);
            poll.refresh();
        } catch {
            window.Toast?.show(t.fail, "danger");
        }
    }

    return { data, refresh: poll.refresh, kirim, pj, jawab };
}
