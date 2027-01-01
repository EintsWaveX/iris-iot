/**
 * ZSH's second and third lock, and the session behind them (BUILD-PROMPT section 4). One sign-in at a time; it locks
 * after 15 minutes in which the person did nothing, and ends after 12 hours whatever happens. The browser holds a
 * random token, the table only its hash.
 */
import { createHash, randomBytes } from "node:crypto";
import { and, count, eq, gte, isNull, max, sql } from "drizzle-orm";
import { verifyPasswordHashAsync } from "../../src/lib/auth.js";
import { getDb } from "../../src/lib/db.js";
import { auditZsh, percobaanMasuk, zshMasuk } from "../../src/lib/schema.js";
import { pakaiSekali } from "./bersama.js";
import { cocokKode, dariBase32 } from "./zsh-totp.js";

export const DIAM_MENIT = 15;
/** A write needs a code this fresh. */
export const TULIS_MENIT = 10;
const UMUR_JAM = 12;
const MAKS_GAGAL = 5;
const JEDA_GAGAL_MENIT = 15;
export const KUE_ZSH = "__Host-zsh";

export type SesiZsh = typeof zshMasuk.$inferSelect;
type Keadaan = "terbuka" | "terkunci" | "habis";

export interface RahasiaZsh {
    sandiHash: string;
    totp: Buffer;
}
/** Null when either is missing or unreadable: ZSH is then off. */
export function rahasiaDari(env: Record<string, string | undefined>): RahasiaZsh | null {
    const totp = dariBase32(env.ZSH_TOTP_RAHASIA ?? "");
    const sandiHash = env.ZSH_SANDI_HASH ?? "";
    return totp && totp.length >= 20 && sandiHash.startsWith("a2id$") ? { sandiHash, totp } : null;
}

const menit = (n: number) => n * 60_000;

export function keadaanSesi(
    s: Pick<SesiZsh, "mulai" | "aktif" | "kodePada" | "terkunci" | "selesai">,
    kini: number,
): Keadaan {
    if (s.selesai || kini - s.mulai.getTime() >= menit(UMUR_JAM * 60)) return "habis";
    const terakhir = Math.max(s.aktif.getTime(), s.kodePada.getTime());
    return s.terkunci || kini - terakhir >= menit(DIAM_MENIT) ? "terkunci" : "terbuka";
}
export const bolehTulis = (s: Pick<SesiZsh, "kodePada">, kini: number) =>
    kini - s.kodePada.getTime() < menit(TULIS_MENIT);

const sidik = (token: string) => createHash("sha256").update(token).digest("hex");

/** The open sign-in this cookie belongs to, locked or not. */
export async function sesiDari(token: string | undefined): Promise<SesiZsh | null> {
    if (!token || !/^[\w-]{43}$/.test(token)) return null;
    const [s] = await getDb()
        .select()
        .from(zshMasuk)
        .where(and(eq(zshMasuk.tokenHash, sidik(token)), isNull(zshMasuk.selesai)))
        .limit(1);
    return s && keadaanSesi(s, Date.now()) !== "habis" ? s : null;
}

/**
 * One of the tries, or null when they are used up. It is written down as a wrong one before the password or the code is
 * looked at, one request at a time, so guesses sent all at once are counted like any others.
 */
const ambilCoba = (ip: string): Promise<number | null> =>
    getDb().transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext('zsh-coba'))`);
        const [r] = await tx
            .select({ n: count() })
            .from(percobaanMasuk)
            .where(
                and(
                    eq(percobaanMasuk.jenis, "zsh"),
                    eq(percobaanMasuk.berhasil, false),
                    gte(percobaanMasuk.pada, new Date(Date.now() - menit(JEDA_GAGAL_MENIT))),
                ),
            );
        if ((r?.n ?? 0) >= MAKS_GAGAL) return null;
        const [coba] = await tx
            .insert(percobaanMasuk)
            .values({ nim: "ZSH", ip, jenis: "zsh", berhasil: false })
            .returning({ id: percobaanMasuk.id });
        return coba.id;
    });
const cobaBenar = (id: number) =>
    getDb().update(percobaanMasuk).set({ berhasil: true }).where(eq(percobaanMasuk.id, id));

/** The step of a right code nobody has used yet, on any worker, before or after a restart. */
async function pakaiKode(rahasia: RahasiaZsh, kode: unknown): Promise<number | null> {
    const [r] = await getDb()
        .select({ l: max(zshMasuk.langkah) })
        .from(zshMasuk);
    const langkah = cocokKode(rahasia.totp, kode, Date.now(), r?.l ?? 0);
    return langkah !== null && (await pakaiSekali(`zsh-kode:${langkah}`, menit(3))) ? langkah : null;
}

type Gagal = { ok: false; kode: "salah" | "terlalu_sering" };

/** Password and code together: the answer never says which of them was wrong. */
export async function masukZsh(
    rahasia: RahasiaZsh,
    sandi: unknown,
    kode: unknown,
    ip: string,
): Promise<{ ok: true; token: string } | Gagal> {
    const coba = await ambilCoba(ip);
    if (coba === null) return { ok: false, kode: "terlalu_sering" };
    const sandiBenar =
        typeof sandi === "string" && sandi.length <= 200 && (await verifyPasswordHashAsync(sandi, rahasia.sandiHash));
    // A right code is not used up by a wrong password.
    const langkah = sandiBenar ? await pakaiKode(rahasia, kode) : null;
    if (langkah === null) return { ok: false, kode: "salah" };
    await cobaBenar(coba);
    const token = randomBytes(32).toString("base64url");
    const kini = new Date();
    await getDb().transaction(async (tx) => {
        await tx.update(zshMasuk).set({ selesai: kini }).where(isNull(zshMasuk.selesai));
        await tx.insert(zshMasuk).values({
            tokenHash: sidik(token),
            mulai: kini,
            aktif: kini,
            kodePada: kini,
            langkah,
            ip,
        });
        await tx.insert(auditZsh).values({ area: "masuk", sasaran: "ZSH", isi: "Masuk", ip });
    });
    return { ok: true, token };
}

/** A fresh code: opens the lock, and allows writes for the next ten minutes. */
export async function kodeSegar(
    rahasia: RahasiaZsh,
    s: SesiZsh,
    kode: unknown,
    ip: string,
): Promise<{ ok: true } | Gagal> {
    const coba = await ambilCoba(ip);
    if (coba === null) return { ok: false, kode: "terlalu_sering" };
    const langkah = await pakaiKode(rahasia, kode);
    if (langkah === null) return { ok: false, kode: "salah" };
    await cobaBenar(coba);
    const kini = new Date();
    const r = await getDb()
        .update(zshMasuk)
        .set({ kodePada: kini, aktif: kini, langkah, terkunci: false })
        .where(and(eq(zshMasuk.id, s.id), isNull(zshMasuk.selesai)));
    return r.rowCount ? { ok: true } : { ok: false, kode: "salah" };
}

/** The person did something. Never opens a lock: a locked sign-in stays as it is, by hand or by the 15 minutes. */
export async function catatAktif(s: SesiZsh): Promise<void> {
    if (keadaanSesi(s, Date.now()) !== "terbuka") return;
    await getDb()
        .update(zshMasuk)
        .set({ aktif: new Date() })
        .where(and(eq(zshMasuk.id, s.id), isNull(zshMasuk.selesai), eq(zshMasuk.terkunci, false)));
}
export const kunciZsh = (s: SesiZsh) => getDb().update(zshMasuk).set({ terkunci: true }).where(eq(zshMasuk.id, s.id));
export const keluarZsh = (s: SesiZsh) =>
    getDb().update(zshMasuk).set({ selesai: new Date() }).where(eq(zshMasuk.id, s.id));
