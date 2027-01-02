// What ZSH may ask of the machine: restart a service, make a backup, put one or one of its tables back, reset the test copy. The web
// process cannot start a program; it leaves a request in ZSH_DIR, and iris-zsh.path starts this as iris-web. Root is
// reached only through the exact lines in sudoers (deploy/DEPLOY.md, section 12).
//
// Plain ESM without dependencies, like upgrade-job.mjs. Everything it touches goes through `d`, so the order is tested
// with fakes (api/__tests__/zsh-job.test.ts).
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { link, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const LAYANAN = ["iris-web", "postgresql", "cloudflared"];
/** A request that waited longer, because the PC was off or the job was, is not carried out any more. */
const BASI_MS = 5 * 60_000;
export const NAMA_CADANGAN = /^iris-\d{4}-\d\d-\d\dT\d{4}Z\.dump$/;

const NAMA_TABEL = /^[a-z_][a-z0-9_]{0,62}$/;

/** The request, or null when it is not exactly one of these. */
export function cekTugas(v) {
    if (!v || typeof v !== "object" || !/^[0-9a-f]{16}$/.test(v.id)) return null;
    const { id, aksi, arg, tabel } = v;
    if (aksi === "cadang" || aksi === "uji-setel") return { id, aksi };
    if (aksi === "mulai-ulang" && LAYANAN.includes(arg)) return { id, aksi, arg };
    if (aksi === "pulihkan" && typeof arg === "string" && NAMA_CADANGAN.test(arg)) return { id, aksi, arg };
    if (aksi === "tabel-banding" || aksi === "tabel-pulihkan") {
        const sah =
            [arg, tabel].every((x) => typeof x === "string") && NAMA_CADANGAN.test(arg) && NAMA_TABEL.test(tabel);
        return sah ? { id, aksi, arg, tabel } : null;
    }
    return null;
}

/** Not put back: ZSH's own records, so a restore takes no audit rows away, and who was signed out, who stays out. */
export const saringDaftar = (toc) =>
    toc
        .split("\n")
        .filter((b) => b.startsWith(";") || !/ public (audit_zsh|zsh_masuk|sesi_putus)(_\w+)?( |$)/.test(b))
        .join("\n");

/** The tables' shape as one value; pg_dump's comments and random \restrict keys do not count. */
export const sidikSkema = (sql) =>
    createHash("sha256")
        .update(
            sql
                .split("\n")
                .filter((b) => b && !b.startsWith("--") && !b.startsWith("\\"))
                .join("\n"),
        )
        .digest("hex");

/** One table as the database has it: its columns and key, already quoted. Nothing when ZSH's own login may not change all of
 *  it, so what is hidden from ZSH is refused here too; who was signed out comes back only with the whole backup. */
const SUSUNAN = `
select json_build_object('nama', quote_ident(c.relname),
  'kolom', json_agg(quote_ident(a.attname) order by a.attnum),
  'kunci', (select json_agg(quote_ident(k.attname)) from pg_index i join pg_attribute k on k.attrelid = c.oid and k.attnum = any (i.indkey)
            where i.indrelid = c.oid and i.indisprimary))
from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped and a.attgenerated = ''
where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relname = :'tabel' and c.relname <> 'sesi_putus'
group by c.oid, c.relname
having bool_and(has_column_privilege('iris_zsh_tulis', c.oid, a.attnum, 'insert')
  and has_column_privilege('iris_zsh_tulis', c.oid, a.attnum, 'update'));
`;

/** Counts what a backup's rows (in a temporary table of the same name) would change, and changes it when `terap`. Rows that are
 *  only in the table now stay: taking them away would take rows of other tables with them. */
export function sqlTabel({ nama, kolom, kunci }, terap) {
    const sama = kunci.map((k) => `l.${k} = b.${k}`).join(" and ");
    const isi = (t) => `row(${kolom.map((k) => `${t}.${k}`).join(", ")})::text`;
    const [kini, lama] = [`public.${nama} l`, `pg_temp.${nama} b`];
    const lain = kolom.filter((k) => !kunci.includes(k));
    const hitung = `select json_build_object(
  'hilang', (select count(*) from ${lama} where not exists (select from ${kini} where ${sama})),
  'beda', (select count(*) from ${lama} join ${kini} on ${sama} where ${isi("l")} <> ${isi("b")}),
  'baru', (select count(*) from ${kini} where not exists (select from ${lama} where ${sama})));
`;
    if (!terap) return hitung;
    const ubah = `update ${kini} set ${lain.map((k) => `${k} = b.${k}`).join(", ")} from ${lama} where ${sama} and ${isi("l")} <> ${isi("b")};
`;
    return `${hitung}${lain.length ? ubah : ""}insert into public.${nama} (${kolom.join(", ")}) overriding system value
  select ${kolom.map((k) => `b.${k}`).join(", ")} from ${lama} where not exists (select from ${kini} where ${sama});
`;
}

export async function jalankan(d) {
    const mentah = await d.ambil();
    if (mentah === null) return;
    let isi = null;
    try {
        isi = JSON.parse(mentah);
    } catch {
        /* refused below */
    }
    const t = cekTugas(isi);
    const mulai = d.kini();
    const tutup = (lebih) => d.status({ id: null, ...t, mulai, selesai: d.kini(), ...lebih });
    const gagal = (alasan, r, lebih) =>
        tutup({ keadaan: "gagal", alasan, pesan: (r?.out ?? "").trim().slice(-400), ...lebih });
    if (!t) return gagal("permintaan");
    if (!(typeof isi.pada === "number" && Math.abs(mulai - isi.pada) <= BASI_MS)) return gagal("basi");
    await d.status({ ...t, keadaan: "jalan", mulai });
    try {
        await kerjakan(d, t, (lebih) => tutup({ keadaan: "ok", ...lebih }), gagal);
    } catch (e) {
        await gagal("galat", { out: String(e) });
    }
}

const sistem = (d, ...args) => d.sudo(["/usr/bin/systemctl", ...args]);

async function kerjakan(d, t, ok, gagal) {
    if (t.aksi === "mulai-ulang" || t.aksi === "uji-setel") {
        // For the web itself the page that asked ends here; it finds the answer when it is back.
        const r = await (t.aksi === "uji-setel" ? sistem(d, "start", "iris-uji-setel") : sistem(d, "restart", t.arg));
        return r.code ? gagal("perintah", r) : ok();
    }

    /** The new backup, also when only its upload failed; `nama` is null when there is none. */
    const cadangkan = async () => {
        const lama = await d.terbaru();
        const r = await sistem(d, "start", "iris-backup");
        const nama = await d.terbaru();
        return { r, nama: r.code && nama === lama ? null : nama };
    };
    if (t.aksi === "cadang") {
        const { r, nama } = await cadangkan();
        if (!nama) return gagal("cadangan", r);
        return r.code ? gagal("unggah", r, { cadangan: nama }) : ok({ cadangan: nama });
    }

    if (t.aksi === "tabel-banding" || t.aksi === "tabel-pulihkan") {
        const terap = t.aksi === "tabel-pulihkan";
        const berkas = await d.pegang(t.arg);
        try {
            const c = terap ? await cadangkan() : null;
            if (c && !c.nama) return await gagal("cadangan", c.r);
            const r = await d.tabel(berkas, t.tabel, terap);
            if (r.code) return await gagal(r.alasan ?? "tabel", r);
            return await ok({ hasil: JSON.parse(r.out.trim().split("\n").at(-1)), ...(c && { cadangan: c.nama }) });
        } finally {
            await d.lepas(berkas);
        }
    }

    // Under a name of its own first: the new backup may remove the oldest one, or have the same name.
    const berkas = await d.pegang(t.arg);
    try {
        // Nobody saves anything between the backup and the restore, and no worker keeps old data in memory.
        const henti = await sistem(d, "stop", "iris-web");
        if (henti.code) return await gagal("perintah", henti);
        const { r, nama } = await cadangkan();
        if (!nama) return await gagal("cadangan", r);
        if ((await d.skema(berkas)) !== (await d.skema(nama))) return await gagal("struktur");
        const rawat = await d.rawat();
        const p = await d.pulihkan(berkas, rawat);
        if (p.code) return await gagal("pulihkan", p);
        const h = await d.peran(); // only what ZSH may see: without it the site is no more open than before
        if (h.code) return await gagal("hak", h);
        await ok({ cadangan: nama });
    } catch (e) {
        await gagal("galat", { out: String(e) });
    } finally {
        await d.lepas(berkas).catch(() => {}); // the site comes back whatever happens
        const r = await sistem(d, "restart", "iris-web");
        if (r.code) await gagal("perintah", r);
    }
}

function proses(cmd, args, { env = process.env, masuk } = {}) {
    return new Promise((selesai) => {
        const p = spawn(cmd, args, { env, stdio: ["pipe", "pipe", "pipe"] });
        let out = "";
        let err = "";
        p.stdout.on("data", (b) => (out += b));
        p.stderr.on("data", (b) => (err += b));
        p.on("error", (e) => selesai({ code: 127, out: e.message }));
        p.on("close", (code) => selesai({ code: code ?? 1, out: code ? err || out : out }));
        p.stdin.on("error", () => {});
        p.stdin.end(masuk ?? "");
    });
}

export function nyata(env = process.env) {
    const dir = env.ZSH_DIR || "/var/lib/iris-web/zsh";
    const cadangan = env.IRIS_BACKUP_DIR || "/var/lib/iris-backup";
    const ruang = join(cadangan, ".dipulihkan");
    // Through the environment: a password on a command line shows in the list of processes.
    const u = new URL(env.DATABASE_URL);
    const pg = {
        ...env,
        PGHOST: u.hostname,
        PGPORT: u.port || "5432",
        PGUSER: decodeURIComponent(u.username),
        PGPASSWORD: decodeURIComponent(u.password),
        PGDATABASE: u.pathname.slice(1),
    };
    /** The rights of ZSH's logins (zsh-peran.sql), as the site's own login. */
    const peran = async () =>
        proses("psql", ["-X", "-q", "-v", "ON_ERROR_STOP=1"], {
            env: pg,
            masuk: await readFile(new URL("zsh-peran.sql", import.meta.url), "utf8"),
        });
    return {
        kini: () => Date.now(),
        ambil: async () => {
            const punya = join(dir, "request.taken.json");
            try {
                await rename(join(dir, "request.json"), punya);
            } catch {
                return null;
            }
            return readFile(punya, "utf8");
        },
        status: async (s) => {
            const p = join(dir, "status.json");
            // A file of its own: the web process can write in this folder, and a link it left there must not be followed.
            await rm(`${p}.tmp`, { force: true });
            await writeFile(`${p}.tmp`, JSON.stringify(s), { flag: "wx" });
            await rename(`${p}.tmp`, p);
        },
        sudo: (args) => proses("sudo", ["-n", ...args]),
        terbaru: async () =>
            (await readdir(cadangan))
                .filter((n) => NAMA_CADANGAN.test(n))
                .sort()
                .at(-1) ?? null,
        pegang: async (nama) => {
            await rm(ruang, { recursive: true, force: true });
            await mkdir(ruang, { mode: 0o700 });
            await link(join(cadangan, nama), join(ruang, "dump"));
            return ".dipulihkan/dump";
        },
        lepas: () => rm(ruang, { recursive: true, force: true }),
        rawat: async () => {
            const r = await proses("psql", ["-XAtc", "select nilai from pengaturan where kunci = 'perawatan'"], {
                env: pg,
            });
            if (r.code) throw new Error(r.out);
            return r.out.trim() || '{"nyala":false}';
        },
        skema: async (nama) => {
            const r = await proses("pg_restore", [
                "--schema-only",
                "--no-owner",
                "--no-acl",
                "--file=-",
                join(cadangan, nama),
            ]);
            return r.code ? `gagal ${nama}` : sidikSkema(r.out);
        },
        pulihkan: async (nama, rawat) => {
            const berkas = join(cadangan, nama);
            const [daftar, isi] = [join(ruang, "daftar"), join(ruang, "sql")];
            const toc = await proses("pg_restore", ["--list", berkas]);
            if (toc.code) return toc;
            await writeFile(daftar, saringDaftar(toc.out));
            const pilih = ["--clean", "--if-exists", "--no-owner", "--no-acl", `--use-list=${daftar}`];
            // Written out whole first: read through a pipe, half a backup would look like its end.
            const r = await proses("pg_restore", [...pilih, `--file=${isi}`, berkas]);
            if (r.code) return r;
            // One transaction, all of it or the database as it was: the data, open or closed as before, and every CaAs signed
            // out. The count comes from the clock (int4 lasts until 2094): the backup's own may have been given out before.
            const arg = ["-X", "-q", "-1", "-v", "ON_ERROR_STOP=1", "-v", `rawat=${rawat}`];
            return proses("psql", [...arg, "-o", "/dev/null", "-f", isi, "-f", "-"], {
                env: pg,
                masuk: `
insert into public.pengaturan (kunci, nilai) values ('perawatan', :'rawat')
  on conflict (kunci) do update set nilai = excluded.nilai;
update public.rec_account
  set versi = greatest(versi, extract(epoch from now() - timestamptz '2026-01-01')::int) + 1;
`,
            });
        },
        tabel: async (nama, tabel, terap) => {
            const tolak = (alasan, out = "") => ({ code: 1, out, alasan });
            const s = await proses("psql", ["-XAt", "-v", "ON_ERROR_STOP=1", "-v", `tabel=${tabel}`], {
                env: pg,
                masuk: SUSUNAN,
            });
            if (s.code) return s;
            if (!s.out.trim()) return tolak("terlarang");
            const susunan = JSON.parse(s.out);
            if (!susunan.kunci) return tolak("tanpa_kunci");
            const [siap, isi, akhir] = ["siap", "sql", "akhir"].map((n) => join(ruang, n));
            const pilih = ["--data-only", "--no-owner", "--no-acl", "--schema=public", `--table=${tabel}`];
            const r = await proses("pg_restore", [...pilih, `--file=${isi}`, join(cadangan, nama)]);
            if (r.code) return r;
            // The same columns, or the rows would land in the wrong ones.
            const baris = (await proses("grep", ["-m1", "^COPY ", isi])).out.trim();
            if (baris !== `COPY public.${susunan.nama} (${susunan.kolom.join(", ")}) FROM stdin;`)
                return tolak("struktur");
            const ganti = await proses("sed", ["-i", "0,/^COPY public\\./s//COPY pg_temp./", isi]);
            if (ganti.code) return ganti;
            await writeFile(siap, `create temporary table ${susunan.nama} (like public.${susunan.nama});\n`);
            await writeFile(akhir, sqlTabel(susunan, terap));
            const arg = ["-XqAt", "-1", "-v", "ON_ERROR_STOP=1"];
            return proses("psql", [...arg, "-f", siap, "-f", isi, "-f", akhir], { env: pg });
        },
        peran,
    };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    if (process.argv[2] === "peran") {
        const r = await nyata().peran(); // by hand after a migration (DEPLOY.md, section 12)
        console.log(r.out.trim() || "ok");
        process.exitCode = r.code;
    } else await jalankan(nyata());
}
