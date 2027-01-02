import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import * as schema from "../../../../src/lib/schema";
import { HANYA_BACA, TERSEMBUNYI } from "../../../../src/lib/zsh-hidden-columns";
import { balikan, sqlUbah, urusanBasis, type Ubahan } from "../database";

const semuaKolom = (Object.values(schema) as unknown[])
    .filter((x): x is PgTable => x instanceof PgTable)
    .flatMap((t) => {
        const c = getTableConfig(t);
        return c.columns.map((k) => `${c.name}.${k.name}`);
    });

/** Names that sound like a secret and are none. A new one belongs here or in TERSEMBUNYI: decide, then add it. */
const BUKAN_RAHASIA = `asisten.kode asisten.password_diatur_pada hadir_jam.kunci hadir_mengajar.kunci
  jawaban.soal_kode petunjuk_minta.soal_kode pengaturan.kunci rec_acceptance.usul_kode rec_c_submission.kode
  rec_compile_job.kode rec_compile_job.bin_key rec_document.r2_key rec_document.prev_r2_key rec_lc_template.key
  rec_livecode.traffic_key rec_mqtt_job.kode rec_reference.r2_key rec_tubes_file.key seelabs_ekspor.payload_hash
  seelabs_tugas.galat_kode seelabs_tugas.sidik seelabs_akses.jaga_sidik server.kode server.daftar_token_exp
  tp_unggah.kunci zsh_masuk.kode_pada`.split(/\s+/);

describe("what ZSH never shows", () => {
    const sembunyi = Object.entries(TERSEMBUNYI).flatMap(([t, k]) => k.map((x) => `${t}.${x}`));
    it("every hidden column exists", () => expect(sembunyi.filter((k) => !semuaKolom.includes(k))).toEqual([]));
    it("every column that sounds like a secret is decided on", () => {
        const mirip =
            /(^|_)(hash|sandi|pass|token|tiket|kunci|rahasia|secret|salt|key|kode|segel|sidik|cipher|argumen)(_|$)/;
        expect(
            semuaKolom.filter(
                (k) => mirip.test(k.split(".")[1]) && !sembunyi.includes(k) && !BUKAN_RAHASIA.includes(k),
            ),
        ).toEqual([]);
    });
    it("the database script hides the same columns and locks the same tables", () => {
        const sql = readFileSync(join(__dirname, "../../../../deploy/zsh-peran.sql"), "utf8");
        const isi = (nama: string) =>
            [
                ...sql
                    .split(`-- ${nama}`)[1]
                    .split("-- akhir")[0]
                    .matchAll(/'([\w.]+)'/g),
            ].map((m) => m[1]);
        expect(isi("TERSEMBUNYI").sort()).toEqual([...sembunyi].sort());
        expect(isi("HANYA_BACA").sort()).toEqual([...HANYA_BACA].sort());
        // Never a whole table: that right would cover a secret added later, before anybody decided on it.
        expect(sql).not.toMatch(/'grant (select|insert|update)[^(']* on/i);
        // Run as postgres, a function of the site's own login must not be the one that is called.
        expect(sql.replace(/^(--.*)?\n/gm, "")).toMatch(/^set search_path = pg_catalog, pg_temp;/);
    });
});

const ubah = (u: Partial<Ubahan> = {}): Ubahan => ({
    jenis: "ubah",
    tabel: "asisten",
    kunci: { nim: "1101" },
    lama: { nama: "Budi" },
    baru: { nama: "O'Brien \\ co" },
    ...u,
});
describe("the SQL a change becomes", () => {
    it("update: quoted, by key", () =>
        expect(sqlUbah(ubah())).toBe(`UPDATE "asisten" SET "nama" =  E'O''Brien \\\\ co' WHERE "nim" = '1101'`));
    it("empty text is not NULL", () => {
        expect(sqlUbah(ubah({ baru: { nama: "" } }))).toContain(`"nama" = ''`);
        expect(sqlUbah(ubah({ baru: { nama: null } }))).toContain(`"nama" = NULL`);
    });
    it("insert, also of nothing but defaults", () => {
        expect(sqlUbah(ubah({ jenis: "tambah", kunci: {}, lama: {}, baru: { nim: "9", nama: null } }))).toBe(
            `INSERT INTO "asisten" ("nim", "nama") VALUES ('9', NULL)`,
        );
        expect(sqlUbah(ubah({ jenis: "tambah", kunci: {}, lama: {}, baru: {} }))).toBe(
            `INSERT INTO "asisten" DEFAULT VALUES`,
        );
    });
    it("delete by every part of the key", () =>
        expect(sqlUbah(ubah({ jenis: "hapus", tabel: "a", kunci: { x: "1", y: "2" }, baru: {} }))).toBe(
            `DELETE FROM "a" WHERE "x" = '1' AND "y" = '2'`,
        ));
    it("a name that tries to be SQL stays a name", () =>
        expect(sqlUbah(ubah({ baru: { 'nama" = 1; --': "x" } }))).toContain(`SET "nama"" = 1; --" = 'x'`));
    it.each<[string, Partial<Ubahan>]>([
        ["an update without a key", { kunci: {} }],
        ["a delete without a key", { jenis: "hapus", kunci: {}, baru: {} }],
        ["an update of nothing", { baru: {} }],
    ])("refuses %s", (_n, u) => expect(() => sqlUbah(ubah(u))).toThrow());
});

describe("the change that takes a change back", () => {
    const sasaran = { tabel: "asisten", kunci: ["nim"] };
    it("update: only what was changed, and only while it still says that", () =>
        expect(
            balikan(sasaran, { nim: "1", nama: "Budi", divisi: "A" }, { nim: "1", nama: "Bodi", divisi: "A" }),
        ).toEqual({
            jenis: "ubah",
            tabel: "asisten",
            kunci: { nim: "1" },
            lama: { nama: "Bodi" },
            baru: { nama: "Budi" },
        }));
    it("update of the key itself: looks under the new key", () =>
        expect(balikan(sasaran, { nim: "1" }, { nim: "2" })).toMatchObject({
            kunci: { nim: "2" },
            baru: { nim: "1" },
        }));
    it("insert becomes delete, delete becomes insert", () => {
        expect(balikan(sasaran, null, { nim: "1", nama: null })).toMatchObject({
            jenis: "hapus",
            kunci: { nim: "1" },
            lama: { nim: "1", nama: null },
        });
        expect(balikan(sasaran, { nim: "1", nama: null }, null)).toMatchObject({
            jenis: "tambah",
            baru: { nim: "1", nama: null },
        });
    });
});

describe("where the two logins come from", () => {
    const baca = "postgresql://iris_zsh_baca:x@127.0.0.1:5432/iris";
    const tulis = "postgresql://iris_zsh_tulis:x@127.0.0.1:5432/iris";
    it("both, under their own names", () =>
        expect(urusanBasis({ ZSH_DB_BACA: baca, ZSH_DB_TULIS: tulis })).toEqual({ baca, tulis }));
    it.each([
        [{ ZSH_DB_BACA: baca }],
        [{ ZSH_DB_BACA: tulis, ZSH_DB_TULIS: tulis }],
        [{ ZSH_DB_BACA: "postgresql://iris:x@127.0.0.1/iris", ZSH_DB_TULIS: tulis }],
        [{ ZSH_DB_BACA: baca, ZSH_DB_TULIS: "postgresql://iris:x@127.0.0.1/iris" }],
        [{ ZSH_DB_BACA: "bukan alamat", ZSH_DB_TULIS: tulis }],
    ])("off otherwise: %#", (env) => expect(urusanBasis(env as Record<string, string>)).toBeNull());
});
