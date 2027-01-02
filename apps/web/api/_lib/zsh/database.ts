/**
 * ZSH's way into the database. Reads and writes use two logins of their own that hold no right
 * on hidden columns (deploy/zsh-peran.sql), so what must not be seen or changed is refused by Postgres, not by this file.
 * One connection per call: nothing a query leaves behind reaches the next one.
 */
import pg from "pg";

/**
 * What ZSH never shows or writes: neither of its two database logins has any right on these columns
 * (deploy/zsh-peran.sql grants the rest, a test keeps the two lists the same).
 */
export const TERSEMBUNYI: Record<string, readonly string[]> = {
    asisten: ["password_hash"],
    // The PC console's ticket is among them.
    perintah: ["argumen"],
    rec_account: ["pass_hash", "klaim_hash"],
    // What a CaAs signs in with.
    rec_candidate: ["kode"],
    // With it every CaAs' draw of questions can be worked out.
    rec_exam_config: ["salt"],
    seelabs_akses: ["segel", "sidik_kunci"],
    seelabs_giliran: ["kunci"],
    seelabs_tugas: ["token"],
    // hotspot holds the network's password.
    server: ["agen_kunci_hash", "daftar_token_hash", "hotspot"],
    zsh_masuk: ["token_hash"],
};

/** Records: ZSH reads them and cannot change them. It may only add to audit_zsh. */
export const HANYA_BACA: readonly string[] = ["audit", "audit_zsh", "zsh_masuk"];

export interface Basis {
    baca: string;
    tulis: string;
}
/** Null unless both logins are set, each under its own name: ZSH's data views are then off. */
export function urusanBasis(env: Record<string, string | undefined>): Basis | null {
    const sah = (alamat: string | undefined, nama: string) => {
        try {
            return new URL(alamat ?? "").username === nama;
        } catch {
            return false;
        }
    };
    const { ZSH_DB_BACA: baca, ZSH_DB_TULIS: tulis } = env;
    return sah(baca, "iris_zsh_baca") && sah(tulis, "iris_zsh_tulis") ? { baca: baca!, tulis: tulis! } : null;
}

export type Baris = Record<string, string | null>;
export interface Ubahan {
    jenis: "ubah" | "tambah" | "hapus";
    tabel: string;
    /** The primary key of the row, as text. */
    kunci: Baris;
    /** What the page showed: the change is refused when the row says something else by now. */
    lama: Baris;
    baru: Baris;
}
interface Sasaran {
    tabel: string;
    kunci: string[];
}
/** A refusal with a reason the panel can show. */
export class GalatZsh extends Error {
    constructor(
        readonly kode: string,
        readonly rinci: Record<string, unknown> = {},
    ) {
        super(kode);
    }
}

const nama = pg.escapeIdentifier;
const nilai = (v: string | null) => (v === null ? "NULL" : pg.escapeLiteral(v));
const dimana = (kunci: Baris) =>
    Object.entries(kunci)
        .map(([k, v]) => `${nama(k)} = ${nilai(v)}`)
        .join(" AND ");

export function sqlUbah(u: Ubahan): string {
    const baru = Object.entries(u.baru);
    if (u.jenis === "tambah")
        return baru.length
            ? `INSERT INTO ${nama(u.tabel)} (${baru.map(([k]) => nama(k)).join(", ")}) VALUES (${baru.map(([, v]) => nilai(v)).join(", ")})`
            : `INSERT INTO ${nama(u.tabel)} DEFAULT VALUES`;
    if (!Object.keys(u.kunci).length) throw new GalatZsh("tanpa_kunci");
    if (u.jenis === "hapus") return `DELETE FROM ${nama(u.tabel)} WHERE ${dimana(u.kunci)}`;
    if (!baru.length) throw new GalatZsh("tanpa_isi");
    return `UPDATE ${nama(u.tabel)} SET ${baru.map(([k, v]) => `${nama(k)} = ${nilai(v)}`).join(", ")} WHERE ${dimana(u.kunci)}`;
}

const ambil = (b: Baris, kolom: string[]): Baris => Object.fromEntries(kolom.map((k) => [k, b[k] ?? null]));

/** The change that takes `sebelum` to `sesudah` back. */
export function balikan(s: Sasaran, sebelum: Baris | null, sesudah: Baris | null): Ubahan {
    if (!sesudah) return { jenis: "tambah", tabel: s.tabel, kunci: {}, lama: {}, baru: sebelum! };
    const kunci = ambil(sesudah, s.kunci);
    if (!sebelum) return { jenis: "hapus", tabel: s.tabel, kunci, lama: sesudah, baru: {} };
    const beda = Object.keys(sebelum).filter((k) => sebelum[k] !== sesudah[k]);
    return {
        jenis: "ubah",
        tabel: s.tabel,
        kunci,
        lama: ambil(sesudah, beda),
        baru: ambil(sebelum, beda),
    };
}

const MAKS_BARIS = 500;
const MAKS_UBAHAN = 50;
/** Values stay the text Postgres writes: a date or a number read back is the one that was there. */
const TEKS = { getTypeParser: () => (v: string) => v };

async function dengan<T>(url: string, f: (c: pg.Client) => Promise<T>): Promise<T> {
    const c = new pg.Client({
        connectionString: url,
        types: TEKS as unknown as pg.CustomTypesConfig,
        statement_timeout: 10_000,
        lock_timeout: 3_000,
        idle_in_transaction_session_timeout: 15_000,
        connectionTimeoutMillis: 5_000,
        application_name: "zsh",
    });
    // A dropped connection must reject the query below, not end the worker.
    c.on("error", () => {});
    await c.connect();
    try {
        return await f(c);
    } finally {
        await c.end().catch(() => {});
    }
}
/** Extended protocol: Postgres then takes one statement and no more. */
const satu = (c: pg.Client, text: string, values: unknown[] = []) =>
    c.query<Baris>({ text, values, queryMode: "extended" } as pg.QueryConfig);

const galatPg = (e: unknown): never => {
    if (e instanceof pg.DatabaseError)
        throw new GalatZsh("basis", { pesan: e.message, kodePg: e.code, posisi: e.position });
    throw e;
};

interface HasilTanya {
    kolom: string[];
    baris: (string | null)[][];
    lebih: boolean;
    ms: number;
}
/** One SELECT. A cursor takes nothing else, the transaction is read only, and the login may only read. */
export function tanya(basis: Basis, sql: string, maks = MAKS_BARIS): Promise<HasilTanya> {
    const mulai = performance.now();
    return dengan(basis.baca, async (c) => {
        await c.query("BEGIN READ ONLY");
        await satu(c, `DECLARE z NO SCROLL CURSOR FOR ${sql.trim().replace(/;$/, "")}`);
        const r = await c.query<(string | null)[]>({
            text: `FETCH ${maks + 1} FROM z`,
            rowMode: "array",
        });
        await c.query("ROLLBACK");
        return {
            kolom: r.fields.map((f) => f.name),
            baris: r.rows.slice(0, maks),
            lebih: r.rows.length > maks,
            ms: Math.round(performance.now() - mulai),
        };
    }).catch(galatPg);
}

interface TabelZsh {
    nama: string;
    /** An estimate; null while Postgres has none yet. */
    baris: number | null;
    ukuran: number;
    hanyaBaca: boolean;
    /** `ke`: the table this column points to. */
    kolom: { nama: string; tipe: string; kunci: boolean; ke: string | null }[];
}
export const daftarTabel = (basis: Basis): Promise<TabelZsh[]> =>
    dengan(basis.baca, async (c) => {
        const r = await c.query<Baris>(
            `select c.relname nama, case when c.reltuples >= 0 then c.reltuples::bigint else nullif(pg_stat_get_live_tuples(c.oid), 0) end baris, pg_total_relation_size(c.oid) ukuran,
         (select json_agg(json_build_object('nama', a.attname, 'tipe', format_type(a.atttypid, a.atttypmod),
            'kunci', exists (select from pg_index i where i.indrelid = c.oid and i.indisprimary and a.attnum = any (i.indkey)),
            'ke', (select t.relname from pg_constraint f join pg_class t on t.oid = f.confrelid
                   where f.conrelid = c.oid and f.contype = 'f' and a.attnum = any (f.conkey) limit 1)) order by a.attnum)
          from pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
            and has_column_privilege(c.oid, a.attnum, 'select')) kolom
       from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
         and has_any_column_privilege(c.oid, 'select') order by 1`,
        );
        return r.rows.map((x) => ({
            nama: x.nama!,
            baris: x.baris === null ? null : Number(x.baris),
            ukuran: Number(x.ukuran),
            hanyaBaca: HANYA_BACA.includes(x.nama!),
            kolom: JSON.parse(x.kolom!) as TabelZsh["kolom"],
        }));
    });

interface KolomZsh {
    nama: string;
    tipe: string;
    wajib: boolean;
    bawaan: string | null;
    kunci: boolean;
}
interface StrukturZsh {
    tabel: string;
    kolom: KolomZsh[];
    tersembunyi: readonly string[];
    kunci: string[];
    batas: { nama: string; isi: string }[];
    indeks: string[];
    dipakai: { tabel: string; isi: string }[];
    hanyaBaca: boolean;
}
async function bacaStruktur(c: pg.Client, tabel: string): Promise<StrukturZsh> {
    const oid = (
        await c.query<Baris>(
            `select oid from pg_class where relname = $1 and relnamespace = 'public'::regnamespace
         and relkind in ('r', 'p') and has_any_column_privilege(oid, 'select')`,
            [tabel],
        )
    ).rows[0]?.oid;
    if (!oid) throw new GalatZsh("tabel_tidak_ada", { tabel });
    const kolom = await c.query<Baris>(
        `select a.attname nama, format_type(a.atttypid, a.atttypmod) tipe, a.attnotnull wajib,
       pg_get_expr(d.adbin, d.adrelid) bawaan,
       exists (select from pg_index i where i.indrelid = a.attrelid and i.indisprimary and a.attnum = any (i.indkey)) kunci
     from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
     where a.attrelid = $1 and a.attnum > 0 and not a.attisdropped
       and has_column_privilege(a.attrelid, a.attnum, 'select') order by a.attnum`,
        [oid],
    );
    const batas = await c.query<Baris>(
        `select conname nama, pg_get_constraintdef(oid) isi from pg_constraint where conrelid = $1 and contype <> 'n' order by contype, 1`,
        [oid],
    );
    const indeks = await c.query<Baris>(
        `select pg_get_indexdef(indexrelid) isi from pg_index where indrelid = $1 order by 1`,
        [oid],
    );
    const dipakai = await c.query<Baris>(
        `select conrelid::regclass::text tabel, pg_get_constraintdef(oid) isi from pg_constraint
     where confrelid = $1 and contype = 'f' order by 1`,
        [oid],
    );
    const k = kolom.rows.map((x) => ({
        nama: x.nama!,
        tipe: x.tipe!,
        wajib: x.wajib === "t",
        bawaan: x.bawaan,
        kunci: x.kunci === "t",
    }));
    return {
        tabel,
        kolom: k,
        tersembunyi: TERSEMBUNYI[tabel] ?? [],
        kunci: k.filter((x) => x.kunci).map((x) => x.nama),
        batas: batas.rows as { nama: string; isi: string }[],
        indeks: indeks.rows.map((x) => x.isi!),
        dipakai: dipakai.rows as { tabel: string; isi: string }[],
        hanyaBaca: HANYA_BACA.includes(tabel),
    };
}
export const struktur = (basis: Basis, tabel: string) => dengan(basis.baca, (c) => bacaStruktur(c, tabel));

/** What a column is read as. A file's bytes show as their size: a page of them would fill the worker's memory. */
const pilih = (k: KolomZsh) =>
    k.tipe === "bytea" ? `octet_length(${nama(k.nama)}) || ' byte' ${nama(k.nama)}` : nama(k.nama);

/** One page of a table. `saring` is the person's own condition: it runs with the read login, like any SELECT. */
export async function barisTabel(
    basis: Basis,
    p: {
        tabel: string;
        saring: string;
        urut: string | null;
        turun: boolean;
        mulai: number;
        banyak: number;
    },
): Promise<HasilTanya & { struktur: StrukturZsh }> {
    const s = await struktur(basis, p.tabel);
    const kolom = s.kolom.map((k) => k.nama);
    if (p.urut !== null && !kolom.includes(p.urut)) throw new GalatZsh("kolom_tidak_ada");
    const urut = p.urut ? [`${nama(p.urut)} ${p.turun ? "DESC" : "ASC"} NULLS LAST`] : [];
    const sql =
        `SELECT ${s.kolom.map(pilih).join(", ")} FROM ${nama(p.tabel)}` +
        // On its own line, so a comment at the end of the condition does not swallow the rest.
        (p.saring.trim() ? ` WHERE (${p.saring}\n)` : "") +
        ` ORDER BY ${[...urut, ...(s.kunci.length ? s.kunci : kolom.slice(0, 1)).map(nama)].join(", ")}` +
        ` OFFSET ${Math.max(0, Math.trunc(p.mulai) || 0)}`;
    const banyak = Math.min(Math.max(Math.trunc(p.banyak) || 50, 1), MAKS_BARIS);
    return { ...(await tanya(basis, sql, banyak)), struktur: s };
}

interface Catatan {
    area: "db" | "akun" | "sistem";
    /** In words, where the SQL would say little (accounts and settings). */
    isi?: string;
    sasaran?: string;
    ip: string;
    urungDari?: number;
}
export interface HasilUbah {
    sql: string;
    sebelum: Baris | null;
    sesudah: Baris | null;
    /** Rows of other tables that changed along with it. */
    ikut: { tabel: string; ubah: number; hapus: number }[];
    bisaUrung: boolean;
}

/** Writes the audit row of something that is not a change of data (a restart, a link), then does it: no row, no deed. */
export function catatLalu<T>(
    basis: Basis,
    c: Required<Pick<Catatan, "isi" | "sasaran">> & Catatan,
    f: () => Promise<T>,
): Promise<T> {
    return dengan(basis.tulis, async (k) => {
        await k.query("BEGIN");
        await k.query(`insert into audit_zsh (area, sasaran, isi, ip) values ($1, $2, $3, $4)`, [
            c.area,
            c.sasaran,
            c.isi,
            c.ip,
        ]);
        const hasil = await f();
        await k.query("COMMIT");
        return hasil;
    });
}

interface HasilTulis {
    berubah: number;
    ikut: { tabel: string; ubah: number; hapus: number }[];
    kolom: string[];
    baris: (string | null)[][];
}
/** The SQL tab in Tulis: one INSERT, UPDATE, DELETE or MERGE of the person's own, with its audit row. No undo: the values before are not known. */
export async function tulisSql(basis: Basis, sql: string, ip: string, coba: boolean): Promise<HasilTulis> {
    const isi = sql.trim().replace(/;$/, "");
    if (!/^(insert|update|delete|merge|with)\b/i.test(isi)) throw new GalatZsh("bukan_tulis");
    // Written down for good, though nothing changes: a sequence keeps what a review or a failed statement did to it.
    const catat = (apa: string) =>
        catatLalu(basis, { area: "db", sasaran: "SQL", isi: `${apa}: ${isi}`, ip }, async () => {});
    if (coba) await catat("Tinjau");
    return dengan(basis.tulis, async (c) => {
        await c.query("BEGIN");
        const r = await c.query<(string | null)[]>({
            text: isi,
            values: [],
            queryMode: "extended",
            rowMode: "array",
        } as never);
        const audit = await c.query<Baris>(
            `select n_tup_ins n from pg_stat_xact_user_tables where relname = 'audit_zsh'`,
        );
        // This login may add audit rows, and only this file may use that.
        if (Number(audit.rows[0]?.n ?? 0) > 0) throw new GalatZsh("hanya_baca", { tabel: "audit_zsh" });
        const ikut = [...(await hitung(c))].map(([tabel, n]) => ({ tabel, ...n }));
        await c.query(`insert into audit_zsh (area, sasaran, isi, ip) values ('db', 'SQL', $1, $2)`, [
            `${isi} (${r.rowCount ?? 0} baris)`,
            ip,
        ]);
        await c.query(coba ? "ROLLBACK" : "COMMIT");
        return {
            berubah: r.rowCount ?? 0,
            ikut,
            kolom: r.fields.map((f) => f.name),
            baris: r.rows.slice(0, MAKS_BARIS),
        };
    }).catch(async (e) => {
        if (!coba) await catat("Gagal");
        return galatPg(e);
    });
}

/** Rows this transaction touched, per table. */
async function hitung(c: pg.Client): Promise<Map<string, { ubah: number; hapus: number }>> {
    await c.query("select pg_stat_clear_snapshot()");
    const r = await c.query<Baris>(
        `select relname nama, n_tup_upd ubah, n_tup_del hapus from pg_stat_xact_user_tables where n_tup_upd + n_tup_del > 0`,
    );
    return new Map(r.rows.map((x) => [x.nama!, { ubah: Number(x.ubah), hapus: Number(x.hapus) }]));
}

async function satuUbahan(c: pg.Client, u: Ubahan): Promise<HasilUbah> {
    const s = await bacaStruktur(c, u.tabel);
    if (s.hanyaBaca) throw new GalatZsh("hanya_baca", { tabel: u.tabel });
    const kolom = s.kolom.map((k) => k.nama);
    const asing = [...Object.keys(u.baru), ...Object.keys(u.lama)].find((k) => !kolom.includes(k));
    if (asing) throw new GalatZsh("kolom_tidak_ada", { kolom: asing });
    const isiBerkas = s.kolom.filter((k) => k.tipe === "bytea").map((k) => k.nama);
    if (isiBerkas.some((k) => k in u.baru)) throw new GalatZsh("hanya_baca", { tabel: u.tabel });
    const lihat = s.kolom.map(pilih).join(", ");
    let sebelum: Baris | null = null;
    if (u.jenis !== "tambah") {
        if (!s.kunci.length || s.kunci.some((k) => typeof u.kunci[k] !== "string")) throw new GalatZsh("tanpa_kunci");
        const kunci = ambil(u.kunci, s.kunci);
        u = { ...u, kunci };
        const r = await satu(c, `SELECT ${lihat} FROM ${nama(u.tabel)} WHERE ${dimana(kunci)} FOR UPDATE`);
        sebelum = r.rows[0] ?? null;
        if (!sebelum) throw new GalatZsh("baris_hilang", { tabel: u.tabel, kunci });
        const beda = Object.keys(u.lama).filter((k) => u.lama[k] !== sebelum![k]);
        if (beda.length)
            throw new GalatZsh("berubah", {
                tabel: u.tabel,
                kunci,
                kini: ambil(sebelum, beda),
                lama: ambil(u.lama, beda),
            });
    }
    const sql = sqlUbah(u);
    const awal = await hitung(c);
    const r = await satu(c, `${sql}${u.jenis === "hapus" ? "" : ` RETURNING ${lihat}`}`);
    if (r.rowCount !== 1) throw new GalatZsh("baris_hilang", { tabel: u.tabel });
    const sesudah = u.jenis === "hapus" ? null : r.rows[0];
    const ikut = [...(await hitung(c))]
        .map(([tabel, n]) => {
            const a = awal.get(tabel) ?? { ubah: 0, hapus: 0 };
            const sendiri = tabel === u.tabel;
            return {
                tabel,
                ubah: n.ubah - a.ubah - (sendiri && u.jenis === "ubah" ? 1 : 0),
                hapus: n.hapus - a.hapus - (sendiri && u.jenis === "hapus" ? 1 : 0),
            };
        })
        .filter((x) => x.ubah > 0 || x.hapus > 0);
    return {
        sql,
        sebelum,
        sesudah,
        ikut,
        // A deleted row with a hidden column or a file would come back without it.
        bisaUrung: !ikut.length && !(u.jenis === "hapus" && (s.tersembunyi.length || isiBerkas.length)),
    };
}

/**
 * The one way ZSH changes data: every change and its audit row in one transaction, or nothing. With `coba` the same
 * thing runs and is taken back, so the review shows what will really happen, cascades included.
 */
export function ubah(basis: Basis, daftar: Ubahan[], catatan: Catatan, coba: boolean): Promise<HasilUbah[]> {
    if (!daftar.length || daftar.length > MAKS_UBAHAN) throw new GalatZsh("terlalu_banyak");
    return dengan(basis.tulis, async (c) => {
        await c.query("BEGIN");
        const hasil: HasilUbah[] = [];
        for (const u of daftar) {
            const h = await satuUbahan(c, u);
            hasil.push(h);
            await c.query(
                `insert into audit_zsh (area, sasaran, isi, sebelum, sesudah, bisa_urung, urung_dari, ip)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
                [
                    catatan.area,
                    catatan.sasaran ?? u.tabel,
                    catatan.isi ?? h.sql,
                    h.sebelum && JSON.stringify({ tabel: u.tabel, baris: h.sebelum }),
                    h.sesudah && JSON.stringify({ tabel: u.tabel, baris: h.sesudah }),
                    h.bisaUrung,
                    catatan.urungDari ?? null,
                    catatan.ip,
                ],
            );
        }
        await c.query(coba ? "ROLLBACK" : "COMMIT");
        return hasil;
    }).catch(galatPg);
}

/** Takes one audited change back, as a new audited change. */
export async function urung(basis: Basis, id: number, ip: string, coba: boolean): Promise<HasilUbah[]> {
    const a = await dengan(basis.baca, async (c) => {
        const r = await c.query<Baris>(
            `select area, sasaran, isi, sebelum, sesudah, bisa_urung,
         exists (select from audit_zsh u where u.urung_dari = a.id) sudah
       from audit_zsh a where id = $1`,
            [id],
        );
        return r.rows[0];
    });
    if (!a) throw new GalatZsh("baris_hilang");
    if (a.sudah === "t") throw new GalatZsh("sudah_diurungkan");
    if (a.bisa_urung !== "t") throw new GalatZsh("tidak_bisa_urung");
    type Isi = { tabel: string; baris: Baris } | null;
    const [sebelum, sesudah] = [a.sebelum, a.sesudah].map((x) => JSON.parse(x ?? "null") as Isi);
    const tabel = (sebelum ?? sesudah)!.tabel;
    const s = await struktur(basis, tabel);
    const u = balikan({ tabel, kunci: s.kunci }, sebelum?.baris ?? null, sesudah?.baris ?? null);
    return ubah(
        basis,
        [u],
        {
            area: a.area as Catatan["area"],
            sasaran: a.sasaran!,
            isi: `Urungkan #${id}: ${a.isi}`,
            ip,
            urungDari: id,
        },
        coba,
    );
}
