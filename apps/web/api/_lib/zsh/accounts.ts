/** ZSH's Akun tab: every account, and what may be done with one. */
import { createHash, createHmac } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import pg from "pg";
import { safeEqual, setAsistenPassword } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { asisten, recAccount, sesiPutus } from "../../../src/lib/schema.js";
import { resolvePraktikan, resolvePraktikanTanpaSesi } from "../../../src/lib/session/sessions.js";
import type { Online } from "../../../server/zsh-jaga.js";
import { muatEdisiHidup } from "../recruitment/data.js";
import { OLEH_ZSH, ubahOrang } from "../team/team-edit.js";
import { catatLalu, GalatZsh, tanya, ubah, type Basis } from "./database.js";
import type { Dilihat } from "./view-as.js";

export const JENIS_AKUN = ["asisten", "praktikan", "caas"] as const;
export type JenisAkun = (typeof JENIS_AKUN)[number];
interface Akun {
    jenis: JenisAkun;
    nim: string;
    nama: string;
    kode: string | null;
    peran: string;
    status: string;
    terakhir: string | null;
}

const MAKS_AKUN = 1000;
/** Every Praktikan once. The loaded groups hold only the slot that started last, so the rest come from the semester's list,
 *  in the order of their sign-in (resolvePraktikanTanpaSesi). Without a group nobody can sign in. */
const PRAKTIKAN = `select distinct on (nim) * from (
         select 1 urut, g.nim, g.nama, k.nomor, k.aktif from anggota g join kelompok k on k.id = g.kelompok_id
         union all
         select 2, p.nim, p.nama, r.kelompok_nomor, coalesce(k.aktif, true) from praktikan p
           left join roster_slot r on r.nim = p.nim and r.semester = p.semester
           left join roster_kelompok k on (k.semester, k.hari, k.slot, k.nomor) = (r.semester, r.hari, r.slot, r.kelompok_nomor)
       ) d order by nim, urut`;

/** Read with ZSH's own read login, like everything else it shows. */
export async function daftarAkun(basis: Basis, jenis: JenisAkun | null, cari: string) {
    const c = pg.escapeLiteral(
        `%${cari
            .trim()
            .toLowerCase()
            .replace(/[%_\\]/g, "\\$&")}%`,
    );
    const masuk = (j: string, n: string) =>
        `(select max(p.pada) from percobaan_masuk p where p.nim = ${n} and p.jenis = '${j}' and p.berhasil)`;
    const r = await tanya(
        basis,
        `select * from (
       select 'asisten' jenis, a.nim, a.nama, a.kode,
         concat_ws(' · ', initcap(a.tier), a.divisi, (select string_agg(upper(b), ' · ') from jsonb_array_elements_text(a.badges) b)) peran,
         a.status, greatest(a.terakhir_aktif, ${masuk("asisten", "a.nim")}) terakhir from asisten a
       union all
       select 'praktikan', g.nim, g.nama, null, concat_ws(' ', case when g.nomor is null then 'Praktikan' else 'Kelompok' end, g.nomor),
         case when g.nomor is null then 'tanpa kelompok' when g.aktif then 'aktif' else 'nonaktif' end,
         ${masuk("praktikan", "g.nim")} from (${PRAKTIKAN}) g
       union all
       select 'caas', r.nim, r.nama, null, 'CaAs', 'aktif', r.last_signin_at from rec_account r
     ) x where ${jenis ? `jenis = ${pg.escapeLiteral(jenis)}` : "true"}
       and lower(concat_ws(' ', nim, nama, kode)) like ${c}
     order by terakhir desc nulls last, nama`,
        MAKS_AKUN,
    );
    return {
        akun: r.baris.map((b) => Object.fromEntries(r.kolom.map((k, i) => [k, b[i]])) as unknown as Akun),
        lebih: r.lebih,
    };
}

/** Who was here in the last minutes, one line each, newest first. Their codes and a CaAs' sign-in number come from the tables. */
export async function daftarOnline(basis: Basis, semua: readonly Online[]) {
    const orang = new Map<string, Online>();
    for (const o of semua) {
        const k = `${o.role}:${o.nim}`;
        const lama = orang.get(k);
        // Two workers may both know them: the longest stay, the latest page.
        const baru = !lama || o.terakhir > lama.terakhir ? o : lama;
        orang.set(k, { ...baru, sejak: Math.min(o.sejak, lama?.sejak ?? o.sejak) });
    }
    const nim = (role: Online["role"]) =>
        [...orang.values()].filter((o) => o.role === role).map((o) => pg.escapeLiteral(o.nim));
    const dalam = (daftar: string[]) => (daftar.length ? `in (${daftar.join(", ")})` : "is null");
    const r = await tanya(
        basis,
        `select nim, kode, null versi from asisten where nim ${dalam(nim("asisten"))}
         union all select nim, null, versi::text from rec_account where nim ${dalam(nim("caas"))}`,
    );
    const kode = new Map(r.baris.filter((b) => b[1]).map((b) => [b[0], b[1]]));
    const versi = new Map(r.baris.filter((b) => b[2]).map((b) => [b[0], Number(b[2])]));
    return [...orang.values()]
        .filter((o) => o.role !== "caas" || versi.get(o.nim) === o.versi)
        .sort((a, b) => b.terakhir - a.terakhir)
        .map(({ role, nim, nama, kelompok, halaman, sejak, terakhir }) => ({
            jenis: role,
            nim,
            nama,
            kode: role === "asisten" ? (kode.get(nim) ?? null) : null,
            kelompok,
            halaman,
            sejak,
            terakhir,
        }));
}

/** One Asisten's place in the lab, for the form that changes it. */
export async function orangZsh(basis: Basis, nim: string) {
    const r = await tanya(
        basis,
        `select a.status, coalesce(a.divisi, ''), coalesce(j.kategori, 'anggota'), a.badges ? 'dev'
     from asisten a left join jabatan_pemegang j on j.nim = a.nim and j.selesai is null
     where a.nim = ${pg.escapeLiteral(nim)}`,
    );
    if (!r.baris[0]) throw new GalatZsh("akun_tidak_ada");
    const [status, divisi, jabatan, dev] = r.baris[0];
    return { status, divisi, jabatan, dev: dev === "t" };
}

/** The Tim page's own change, also for whom the page may not touch (the Pencipta) and for an alumnus. */
export async function ubahOrangZsh(basis: Basis, isi: Record<string, unknown>, ip: string) {
    const mau = Object.fromEntries(
        ["status", "divisi", "jabatan", "dev"].flatMap((k) => (k in isi ? [[k, isi[k]]] : [])),
    );
    if (typeof isi.nim !== "string" || !Object.keys(mau).length) throw new GalatZsh("format_salah");
    await catatLalu(
        basis,
        { area: "akun", sasaran: isi.nim, isi: `Ubah Asisten: ${JSON.stringify(mau)}`, ip },
        async () => {
            const r = await ubahOrang({ nim: isi.nim, ...mau }, OLEH_ZSH, true);
            if (!r.ok) throw new GalatZsh(r.kode, "pemegang" in r ? { pemegang: r.pemegang } : {});
        },
    );
}

/** Who the visitor will be read as, or a refusal when there is nobody to be. */
export async function siapkanLihat(jenis: JenisAkun, nim: string): Promise<Dilihat> {
    const db = getDb();
    if (jenis === "asisten") {
        const [a] = await db.select({ nim: asisten.nim, nama: asisten.nama }).from(asisten).where(eq(asisten.nim, nim));
        if (a) return { jenis, ...a };
    } else if (jenis === "praktikan") {
        const p = (await resolvePraktikan(nim)) ?? (await resolvePraktikanTanpaSesi(nim));
        if (p)
            return {
                jenis,
                nim: p.nim,
                nama: p.nama,
                kelompokId: p.kelompokId,
                kelompokNomor: p.kelompokNomor,
                ...("sesiId" in p ? { sesiId: p.sesiId as number } : {}),
            };
    } else {
        const [[a], ed] = await Promise.all([
            db.select().from(recAccount).where(eq(recAccount.nim, nim)),
            muatEdisiHidup(db),
        ]);
        if (a && ed) return { jenis, nim: a.nim, nama: a.nama, v: a.versi, ed: ed.id };
    }
    throw new GalatZsh("akun_tidak_ada");
}

/** Ends every sign-in of this person, everywhere. The guard notices within five seconds. */
export async function keluarkan(basis: Basis, jenis: JenisAkun, nim: string, ip: string): Promise<void> {
    const c = { area: "akun" as const, sasaran: nim, isi: "Keluarkan dari semua perangkat", ip };
    if (jenis === "caas") {
        const [a] = await getDb().select().from(recAccount).where(eq(recAccount.nim, nim));
        if (!a) throw new GalatZsh("akun_tidak_ada");
        const lama = { versi: String(a.versi) };
        const baru = { versi: String(a.versi + 1) };
        await ubah(basis, [{ jenis: "ubah", tabel: "rec_account", kunci: { nim }, lama, baru }], c, false);
        return;
    }
    const [ada] = await getDb().select().from(sesiPutus).where(eq(sesiPutus.siapa, nim));
    const sejak = new Date().toISOString();
    await ubah(
        basis,
        [
            ada
                ? { jenis: "ubah", tabel: "sesi_putus", kunci: { siapa: nim }, lama: {}, baru: { sejak } }
                : {
                      jenis: "tambah",
                      tabel: "sesi_putus",
                      kunci: {},
                      lama: {},
                      baru: { siapa: nim, sejak },
                  },
        ],
        c,
        false,
    );
}

// ---------- the link that sets a new password ----------

const TAUTAN_MENIT = 30;
const tanda = (isi: string) => {
    const s = process.env.SESSION_SECRET;
    if (!s || s.length < 32) throw new Error("SESSION_SECRET must be set");
    return createHmac("sha256", s).update(`atur-sandi\n${isi}`).digest("base64url");
};
/** Changes with the password, so a link works once and dies when the password changes another way. */
const sidik = (hash: string | null) =>
    createHash("sha256")
        .update(hash ?? "awal")
        .digest("base64url")
        .slice(0, 16);

export const buatTautan = (nim: string, hash: string | null, kini = Date.now()): string => {
    const isi = Buffer.from(JSON.stringify({ nim, exp: kini + TAUTAN_MENIT * 60_000, h: sidik(hash) })).toString(
        "base64url",
    );
    return `${isi}.${tanda(isi)}`;
};
export function bacaTautan(
    token: unknown,
    kini = Date.now(),
): { nim: string; cocok: (hash: string | null) => boolean } | null {
    if (typeof token !== "string" || token.length > 400) return null;
    const [isi, t] = token.split(".");
    if (!isi || !t || !safeEqual(tanda(isi), t)) return null;
    const p = JSON.parse(Buffer.from(isi, "base64url").toString("utf8")) as {
        nim: string;
        exp: number;
        h: string;
    };
    return p.exp > kini ? { nim: p.nim, cocok: (hash) => sidik(hash) === p.h } : null;
}

const hashDari = async (nim: string) =>
    (
        await getDb()
            .select({ nim: asisten.nim, hash: asisten.passwordHash })
            .from(asisten)
            .where(and(eq(asisten.nim, nim), eq(asisten.status, "aktif")))
    )[0];

export async function tautanSandi(nim: string): Promise<string> {
    const a = await hashDari(nim);
    if (!a) throw new GalatZsh("akun_tidak_ada");
    return buatTautan(nim, a.hash);
}

/** The person with the link sets their password; sign-ins from before it end. */
export async function pakaiTautan(token: unknown, sandi: string): Promise<string | null> {
    const t = bacaTautan(token);
    const a = t && (await hashDari(t.nim));
    if (!t || !a || !t.cocok(a.hash)) return null;
    await setAsistenPassword(t.nim, sandi);
    await getDb()
        .insert(sesiPutus)
        .values({ siapa: t.nim, sejak: new Date() })
        .onConflictDoUpdate({ target: sesiPutus.siapa, set: { sejak: sql`excluded.sejak` } });
    return t.nim;
}
