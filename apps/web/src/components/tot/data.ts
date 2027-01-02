/** Mode TOT's one read (/api/session/tot?detail=1) and its actions; the three tabs share both. */
import { getJson, HttpError, postJson } from "../../lib/app";
import type { Divisi } from "../../lib/rights";
import { usePoll } from "../../lib/hooks";
import type { AturTot } from "../../lib/session/tot";
import { TOT_BERUBAH } from "../shell/TotNotice";
import type { Tx } from "./totStrings";

export interface Akun {
    nim: string;
    nama: string;
    divisi: Divisi;
    /** On the roster as the participants are saved now. */
    ikut: boolean;
    masuk: boolean;
    masukPada: string | null;
}

export interface Berjalan {
    id: number;
    modul: number;
    mulaiPada: string;
    durasiMenit: number;
    kelompok: {
        id: number;
        nomor: number;
        divisi: Divisi | null;
        hadir: number;
        benar: number;
        tangkap: number;
    }[];
}

interface Lalu {
    id: number;
    modul: number;
    tanggal: string;
    mulai: string;
    status: string;
    jumlahKelompok: number;
    hadir: number;
    benar: number;
    tangkap: number;
}

export interface TotData {
    aktif: boolean;
    sejak: string | null;
    olehKode: string | null;
    /** Any session runs, a real one too: the switch and the participants wait for it. */
    adaSesi: boolean;
    /** Finished TOT sessions in all; `lalu` holds the newest sixty. */
    riwayat: number;
    atur: AturTot;
    akun: Akun[];
    berjalan: Berjalan | null;
    lalu: Lalu[];
}

interface Jawab {
    ok: boolean;
    kode?: string;
    /** How many sessions a delete took. */
    dihapus?: number;
}
/** Refusals that mean somebody else was first. */
const SUDAH = ["sudah_aktif", "sudah_mati", "tidak_ada", "sesi_tidak_ada"];

/** What every tab gets. */
export interface CTot {
    d: TotData;
    k: Tx;
    /** May change things (the Jadwal right). */
    boleh: boolean;
    /** Sends one action; a refusal is told, success is said with `ok` and read again. True when nothing is left to ask: done, or somebody did it first. */
    kirim: (body: Record<string, unknown>, ok: string | ((r: Jawab) => string)) => Promise<boolean>;
    /** Puts what was just saved on the page, before the next read brings it. */
    ubah: (f: (d: TotData) => TotData) => void;
    muat: () => void;
}

export function useTot(aktif: boolean, k: Tx) {
    const tot = usePoll(
        () =>
            getJson<{ ok: boolean } & TotData>("/api/session/tot?detail=1").then((d) =>
                d.ok ? d : Promise.reject(new Error("tot")),
            ),
        60_000,
        aktif,
        ["tot", "sesi", "roster", "jawaban", "tangkapan"],
    );
    async function kirim(body: Record<string, unknown>, ok: string | ((r: Jawab) => string)): Promise<boolean> {
        const r = await postJson<Jawab>("/api/session/tot", body).catch((e): Jawab => ({
            ok: false,
            kode: e instanceof HttpError ? e.kode : undefined,
        }));
        window.Toast?.show(
            r.ok ? (typeof ok === "string" ? ok : ok(r)) : (k.errors[r.kode ?? ""] ?? k.fail),
            r.ok ? "ok" : "danger",
        );
        // Also after a refusal: it usually means somebody else was first.
        if (r.ok) window.dispatchEvent(new Event(TOT_BERUBAH));
        tot.refresh();
        return r.ok || SUDAH.includes(r.kode ?? "");
    }
    return { tot, kirim };
}
