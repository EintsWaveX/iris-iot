/**
 * Editable oprec settings on the server (src/lib/recruitment/settings.ts holds
 * the registry, defaults and checks). Kept in `pengaturan`; no row means the
 * default. Every change writes an audit line with the before and after.
 *
 * GET  /api/recruitment/settings        every setting for the Panitia: value, default, who and when, and whether the viewer may change it
 * POST /api/recruitment/setting-save    { key, value, at? }   the right in the registry; `at` is the time of the
 *      value it was made from (null: none was saved): 409 `setelan_berubah` when somebody saved since
 * POST /api/recruitment/setting-reset   { key }          back to the default, same right
 */
import { and, inArray, eq, sql } from "drizzle-orm";
import type { ApiRequest, ApiResponse } from "./http.js";
import { jsonBody, tolak } from "./http.js";
import { writeAudit, type SessionPayload } from "../../src/lib/auth.js";
import type { getDb } from "../../src/lib/db.js";
import { pengaturan, recCandidate } from "../../src/lib/schema.js";
import type { KodeCaas } from "../../src/lib/recruitment/kode-caas.js";
import {
    SETTINGS,
    SETTING_KEYS,
    bolehUbah,
    isSettingKey,
    settingRow,
    type SettingKey,
} from "../../src/lib/recruitment/settings.js";
import { DOC_MAX_BYTES, type DocKind } from "../../src/lib/recruitment/types.js";
import { anggotaPanitia, muatPelaku } from "./recruitment-rights.js";
import { konteksLatihan } from "./recruitment-latihan-ctx.js";

type Db = ReturnType<typeof getDb>;

/**
 * Mode Latihan keeps its own copy of a setting beside the live one, so editing
 * in practice never changes what real candidates see: reads try the practice
 * row first and fall back to the live one, writes only touch the practice row.
 */
const kunciTulis = (key: SettingKey): string => (konteksLatihan() ? `${settingRow(key)}.latihan` : settingRow(key));
/** A `rahasia` one never falls back: everybody may read everything in practice. */
const kunciBaca = (key: SettingKey): string[] =>
    konteksLatihan() && !SETTINGS[key].rahasia ? [kunciTulis(key), settingRow(key)] : [kunciTulis(key)];

/** The saved value of one setting, or its default. Used by the other handlers. */
export async function bacaSetting<K extends SettingKey>(db: Db, key: K): Promise<(typeof SETTINGS)[K]["def"]> {
    const urut = kunciBaca(key);
    const rows = await db
        .select({ kunci: pengaturan.kunci, nilai: pengaturan.nilai })
        .from(pengaturan)
        .where(inArray(pengaturan.kunci, urut));
    // In practice its own row wins, then the live one, then the default.
    const r = urut.length === 1 ? rows[0] : urut.map((k) => rows.find((x) => x.kunci === k)).find(Boolean);
    if (!r) return SETTINGS[key].def;
    return (SETTINGS[key].check(r.nilai) ?? SETTINGS[key].def) as (typeof SETTINGS)[K]["def"];
}

/**
 * Save one setting from code (a rollback turning auto-close off), the same
 * row Simpan writes. The caller audits it.
 */
export async function tulisSetting<K extends SettingKey>(
    db: Pick<Db, "insert">,
    key: K,
    value: (typeof SETTINGS)[K]["def"],
    nim: string,
): Promise<void> {
    await db
        .insert(pengaturan)
        .values({ kunci: kunciTulis(key), nilai: value, diubahOleh: nim, diubahPada: sql`now()` })
        .onConflictDoUpdate({
            target: pengaturan.kunci,
            set: { nilai: value, diubahOleh: nim, diubahPada: sql`now()` },
        });
}

/**
 * Saves a row of `pengaturan` only when it is still the one last read: `at` is its time then, null when there was none.
 * One statement, so of two people saving at once only the first finds the time it read.
 */
export async function simpanBila(
    db: Db,
    kunci: string,
    nilai: unknown,
    nim: string,
    at: string | null,
): Promise<boolean> {
    const isi = { nilai, diubahOleh: nim, diubahPada: sql`now()` };
    if (at !== null) {
        const r = await db
            .update(pengaturan)
            .set(isi)
            .where(
                and(
                    eq(pengaturan.kunci, kunci),
                    sql`date_trunc('milliseconds', ${pengaturan.diubahPada}) = ${new Date(at).toISOString()}::timestamptz`,
                ),
            )
            .returning({ kunci: pengaturan.kunci });
        if (r.length) return true;
        // In practice the value that was read may be the live one; its own copy is only made now.
        if (!konteksLatihan()) return false;
    }
    const r = await db
        .insert(pengaturan)
        .values({ kunci, ...isi })
        .onConflictDoNothing()
        .returning({ kunci: pengaturan.kunci });
    return r.length > 0;
}

/** The time a caller read: undefined when none was sent, false when it is no time. */
export const waktuBaca = (at: unknown): string | null | undefined | false =>
    at === undefined || at === null ? at : typeof at === "string" && !Number.isNaN(Date.parse(at)) && at;

/** A jurusan that would go although CaAs of this edition belong to it. */
async function jurusanDipakai(db: Db, edisiId: number, lama: KodeCaas, baru: KodeCaas) {
    const hilang = lama.jurusan.filter((j) => !baru.jurusan.some((b) => b.prodi === j.prodi));
    if (!hilang.length) return null;
    const prodi = sql<string>`${recCandidate.biodata}->>'prodi'`;
    const rows = await db
        .select({ prodi, n: sql<number>`count(*)::int` })
        .from(recCandidate)
        .where(
            and(
                eq(recCandidate.editionId, edisiId),
                inArray(
                    prodi,
                    hilang.map((j) => j.prodi),
                ),
            ),
        )
        .groupBy(prodi);
    const j = hilang.find((x) => rows.some((r) => r.prodi === x.prodi));
    return j ? { nama: j.nama, n: rows.find((r) => r.prodi === j.prodi)!.n } : null;
}

export async function handleSettings(_req: ApiRequest, res: ApiResponse, s: SessionPayload, db: Db, edisiId: number) {
    const p = await muatPelaku(db, edisiId, s.nim);
    if (!anggotaPanitia(p)) return tolak(res, "tanpa_hak", 403);
    const rows = await db
        .select({
            kunci: pengaturan.kunci,
            nilai: pengaturan.nilai,
            oleh: pengaturan.diubahOleh,
            pada: pengaturan.diubahPada,
        })
        .from(pengaturan)
        .where(inArray(pengaturan.kunci, SETTING_KEYS.flatMap(kunciBaca)));
    const byKey = new Map(rows.map((r) => [r.kunci, r]));
    const settings = SETTING_KEYS.map((key) => {
        const row = kunciBaca(key)
            .map((k) => byKey.get(k))
            .find(Boolean);
        const saved = row ? SETTINGS[key].check(row.nilai) : null;
        const canEdit = bolehUbah(key, p);
        return {
            key,
            label: SETTINGS[key].label,
            value: (SETTINGS[key].rahasia && !canEdit ? null : saved) ?? SETTINGS[key].def,
            default: SETTINGS[key].def,
            custom: saved !== null,
            by: saved !== null ? (row?.oleh ?? null) : null,
            // Also of a value that no longer passes the check: setting-save compares with it.
            at: row ? new Date(row.pada).toISOString() : null,
            canEdit,
        };
    });
    res.status(200).json({ ok: true, settings });
}

async function ubah(req: ApiRequest, res: ApiResponse, s: SessionPayload, db: Db, edisiId: number, reset: boolean) {
    const body = jsonBody(req);
    const key = body.key;
    if (!isSettingKey(key)) return tolak(res, "data_salah", 400, { field: "key" });
    const p = await muatPelaku(db, edisiId, s.nim);
    if (!bolehUbah(key, p)) return tolak(res, "tanpa_hak", 403, { hak: `setting_${key}` });
    const { rahasia } = SETTINGS[key];
    const before = await bacaSetting(db, key);
    const value = reset ? SETTINGS[key].def : (SETTINGS[key].check as (v: unknown) => unknown)(body.value);
    if (value === null) return tolak(res, "data_salah", 400, { field: "value" });
    if (key === "kodeCaas") {
        const dipakai = await jurusanDipakai(db, edisiId, before as KodeCaas, value as KodeCaas);
        if (dipakai) return tolak(res, "jurusan_dipakai", 409, dipakai);
    }
    if (reset) {
        await db.delete(pengaturan).where(eq(pengaturan.kunci, kunciTulis(key)));
        await writeAudit(s.nim, "rec_setting", { key, reset: true, ...(!rahasia && { before }) });
        return void res.status(200).json({ ok: true, key, value, custom: false });
    }
    const at = waktuBaca(body.at);
    if (at === false) return tolak(res, "data_salah", 400, { field: "at" });
    if (at === undefined) await tulisSetting(db, key, value as (typeof SETTINGS)[typeof key]["def"], s.nim);
    else if (!(await simpanBila(db, kunciTulis(key), value, s.nim, at))) return tolak(res, "setelan_berubah", 409);
    await writeAudit(s.nim, "rec_setting", { key, ...(!rahasia && { before, after: value }) });
    res.status(200).json({ ok: true, key, value, custom: true });
}

export const handleSettingSave = (req: ApiRequest, res: ApiResponse, s: SessionPayload, db: Db, edisiId: number) =>
    ubah(req, res, s, db, edisiId, false);

export const handleSettingReset = (req: ApiRequest, res: ApiResponse, s: SessionPayload, db: Db, edisiId: number) =>
    ubah(req, res, s, db, edisiId, true);

/** The document rules the Ketua and Admin set (Atur Berkas), or the 2026 defaults. */
interface AturanDokumen {
    /** Every document asked for, required or not */
    semua: DocKind[];
    required: DocKind[];
    /** The largest PDF of a kind, in bytes */
    batas(kind: DocKind): number;
}

export async function aturanDokumen(db: Db): Promise<AturanDokumen> {
    const docs = await bacaSetting(db, "docs");
    return {
        semua: docs.filter((d) => d.mode !== "typed").map((d) => d.kind),
        required: docs.filter((d) => d.required && d.mode !== "typed").map((d) => d.kind),
        batas: (kind) => {
            const d = docs.find((x) => x.kind === kind);
            return d ? d.maxMb * 1024 * 1024 : DOC_MAX_BYTES;
        },
    };
}
