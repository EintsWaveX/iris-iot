/** What the robot read back from SeeLabs, per group (2026-10-17). The page's groups share one poll of the session's read state. */
import { getJson, postJson } from "../../../lib/app";
import { usePollBersama } from "../../../lib/hooks";
import type { NilaiTersimpan, StatusBaca } from "../../../lib/seelabs-baca";
import { BC } from "./bacaStrings";

export interface BacaKelompok {
    nomor: number;
    status: StatusBaca;
    akunNim: string;
    dibacaPada: string;
    seelabs: Record<string, NilaiTersimpan>;
    iris: Record<string, NilaiTersimpan>;
    nama: Record<string, string>;
}

export function useBacaSesi(sesiId: number | null) {
    return usePollBersama(
        `baca-sesi-${sesiId}`,
        () => getJson<{ ok: boolean; kelompok: BacaKelompok[] }>(`/api/session/robot?baca=${sesiId}`),
        120_000,
        sesiId !== null,
        ["seelabs", "nilai"],
    );
}

export const angka = (n: number | undefined) => (n === undefined ? "" : Number.isInteger(n) ? String(n) : n.toFixed(2));

/** Two means differ (SeeLabs rounds to two places). */
export const beda = (x?: number, y?: number) => x !== undefined && y !== undefined && Math.abs(x - y) > 0.006;

/** Who and which parts to set side by side: TP and TA only when they differ too (a group with no baseline). */
export function bandingkan(row: BacaKelompok) {
    const nims = [...new Set([...Object.keys(row.iris), ...Object.keys(row.seelabs)])].sort();
    const kolom = (["tp", "ta", "praktikum", "jurnal"] as const).filter(
        (c) => c === "praktikum" || c === "jurnal" || nims.some((n) => beda(row.iris[n]?.[c], row.seelabs[n]?.[c])),
    );
    return { nims, kolom };
}

/** Periksa Sekarang: queue a read of the session's groups in SeeLabs, and say how it went. */
export async function periksaSesi(sesiId: number, b: (typeof BC)[keyof typeof BC]) {
    const r = await postJson<{ ok: boolean; tugas?: number[] }>("/api/session/robot", {
        aksi: "periksa",
        sesiId,
    }).catch(() => ({ ok: false, tugas: [] }));
    window.Toast?.show(
        !r.ok ? b.gagal : r.tugas?.length ? b.periksaOk : b.periksaTanpa,
        r.ok && r.tugas?.length ? "ok" : "danger",
    );
}
