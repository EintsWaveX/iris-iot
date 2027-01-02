/**
 * The TP notices a Praktikan sees, and the automatic ones.
 *
 * GET  kabar
 * POST kabar { modul|null, jenis, sasaran, judul, isi, mulai?, sampai|null }
 *            { modul, sasaran: "satu", nim, isi, sampai }  one Praktikan (also for whoever grades their TP)
 * POST kabar-hapus { id }
 * POST kabar-oto   { buka, mepet }
 */
// ===== Imports =====

import { and, desc, eq, inArray, ne, or } from "drizzle-orm";
import { getDb, type Db } from "../../../src/lib/db.js";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { boleh, hakPenuh } from "../../../src/lib/rights.js";
import { pengaturan, praktikan, tpKabar } from "../../../src/lib/schema.js";
import {
    ISI_MAKS,
    jamMepet,
    JENIS_KABAR,
    JUDUL_MAKS,
    judulPesan,
    type JenisKabar,
    type KabarSimpan,
    type OtoKabar,
} from "../../../src/lib/tp/notices.js";
import { jsonBody, posIntTo, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { hakNilai } from "./grading.js";
import { petaKode, bacaSet, jendelaUntuk } from "./stored-settings.js";

// ===== Constants =====

/* ============================================================ notices */

const KUNCI_OTO = "tp_kabar_oto";

// ===== Helpers =====

export async function kabarSemester(
    db: Db,
    semester: string,
    /** A Praktikan's read: messages to anyone else never leave the database. */
    untuk?: string,
): Promise<KabarSimpan[]> {
    const rows = await db
        .select()
        .from(tpKabar)
        .where(
            and(
                eq(tpKabar.semester, semester),
                untuk === undefined ? undefined : or(ne(tpKabar.sasaran, "satu"), eq(tpKabar.nim, untuk)),
            ),
        )
        .orderBy(desc(tpKabar.mulai), desc(tpKabar.id));
    return rows.map((r) => ({
        id: r.id,
        modul: r.modul,
        jenis: r.jenis,
        sasaran: r.sasaran,
        nim: r.nim,
        judul: r.judul,
        isi: r.isi,
        mulai: r.mulai.toISOString(),
        sampai: r.sampai?.toISOString() ?? null,
    }));
}

/** Which automatic notices are on; both off until someone switches them on. */
export async function bacaOto(db: Db): Promise<OtoKabar> {
    const [r] = await db
        .select({ nilai: pengaturan.nilai })
        .from(pengaturan)
        .where(eq(pengaturan.kunci, KUNCI_OTO))
        .limit(1);
    const v = (r?.nilai ?? {}) as Partial<OtoKabar>;
    return { buka: v.buka === true, mepet: v.mepet === true, jam: jamMepet(v.jam) };
}

/** Notices are posted by the TP right or an Admin. */
async function bolehKabar(nim: string): Promise<boolean> {
    const orang = await muatOrang(nim);
    return !!orang && (boleh(orang, "tp") || hakPenuh(orang));
}

// ===== Handlers =====

/** Kelola TP › Pengumuman: every notice this semester, who posted it, the
 *  automatic ones' switches, and each module's window for the templates. */
export async function handleKabar(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const set = await bacaSet(db);
    const [rows, oto, kodeOf, bisa] = await Promise.all([
        db
            .select({ id: tpKabar.id, oleh: tpKabar.oleh, pada: tpKabar.pada })
            .from(tpKabar)
            .where(eq(tpKabar.semester, set.semester)),
        bacaOto(db),
        petaKode(db),
        bolehKabar(s.nim),
    ]);
    const olehOf = new Map(rows.map((r) => [r.id, r]));
    const kabar = await kabarSemester(db, set.semester);
    // A message names its Praktikan.
    const nims = [...new Set(kabar.flatMap((k) => (k.nim ? [k.nim] : [])))];
    const namaOf = new Map(
        nims.length
            ? (
                  await db
                      .select({ nim: praktikan.nim, nama: praktikan.nama })
                      .from(praktikan)
                      .where(inArray(praktikan.nim, nims))
              ).map((p) => [p.nim, p.nama])
            : [],
    );
    res.status(200).json({
        ok: true,
        boleh: bisa,
        oto,
        jendela: Object.fromEntries([1, 2, 3, 4].map((m) => [m, jendelaUntuk(set, m)])),
        kabar: kabar.map((k) => {
            const o = olehOf.get(k.id);
            return {
                ...k,
                nama: k.nim ? (namaOf.get(k.nim) ?? k.nim) : null,
                oleh: o ? (kodeOf.get(o.oleh) ?? o.oleh) : "",
                pada: o?.pada.toISOString() ?? k.mulai,
                // The sender may take back their own message.
                milikku: o?.oleh === s.nim,
            };
        }),
    });
}

export async function handleSimpanKabar(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const modul = b.modul === null || b.modul === undefined ? null : posIntTo(4, b.modul);
    // A message to one Praktikan (sasaran "satu"): its title names the sender.
    const pesan = b.sasaran === "satu";
    const nim = pesan && typeof b.nim === "string" ? b.nim.trim() : "";
    const jenis: JenisKabar | "pesan" | null = pesan
        ? "pesan"
        : JENIS_KABAR.includes(b.jenis as JenisKabar)
          ? (b.jenis as JenisKabar)
          : null;
    const sasaran = pesan ? "satu" : b.sasaran === "belum" ? "belum" : "semua";
    const teks = (x: unknown, maks: number) => {
        const o = (x ?? {}) as Record<string, unknown>;
        const id = typeof o.id === "string" ? o.id.trim() : "";
        const en = typeof o.en === "string" ? o.en.trim() : "";
        return id.length <= maks && en.length <= maks ? { id, en } : null;
    };
    const isi = teks(b.isi, ISI_MAKS);
    const tgl = (x: unknown) => (typeof x === "string" ? new Date(x) : null);
    const sampai = tgl(b.sampai);
    // Jadwalkan: it shows from then; a time already past means now.
    let mulai = tgl(b.mulai);
    if (
        !jenis ||
        (b.modul !== null && b.modul !== undefined && !modul) ||
        !isi?.id ||
        (sasaran === "belum" && !modul) ||
        (pesan && (!modul || !nim)) ||
        (sampai && Number.isNaN(sampai.getTime())) ||
        (mulai && Number.isNaN(mulai.getTime()))
    )
        return tolak(res, "format_salah");
    if (mulai && mulai.getTime() <= Date.now()) mulai = null;
    if (sampai && sampai.getTime() <= Date.now()) return tolak(res, "sudah_lewat");
    if (sampai && mulai && sampai.getTime() <= mulai.getTime()) return tolak(res, "sampai_sebelum_mulai");
    const db = getDb();
    const set = await bacaSet(db);
    // A message: the TP right and Admins, or the one who grades their TP.
    if (pesan) {
        const [p] = await db
            .select({ nim: praktikan.nim })
            .from(praktikan)
            .where(and(eq(praktikan.nim, nim), eq(praktikan.semester, set.semester)))
            .limit(1);
        if (!p) return tolak(res, "tidak_ada");
        if (!(await bolehKabar(s.nim)) && !(await hakNilai(db, set, modul!, nim, s.nim)).boleh)
            return tolak(res, "tidak_berhak", 403);
    } else if (!(await bolehKabar(s.nim))) return tolak(res, "tidak_berhak", 403);
    const judul = pesan ? judulPesan((await petaKode(db)).get(s.nim) ?? s.nim) : teks(b.judul, JUDUL_MAKS);
    if (!judul?.id) return tolak(res, "format_salah");
    const [r] = await db
        .insert(tpKabar)
        .values({
            semester: set.semester,
            modul,
            jenis,
            sasaran,
            nim: pesan ? nim : null,
            judul,
            isi,
            ...(mulai ? { mulai } : {}),
            sampai,
            oleh: s.nim,
        })
        .returning({ id: tpKabar.id });
    await writeAudit(s.nim, "tp_kabar", {
        id: r.id,
        modul,
        jenis,
        sasaran,
        ...(pesan ? { nim } : {}),
        judul: judul.id,
        ...(mulai ? { mulai: mulai.toISOString() } : {}),
    });
    res.status(200).json({ ok: true, id: r.id });
}

export async function handleHapusKabar(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const id = Number(jsonBody(req).id);
    if (!Number.isInteger(id) || id < 1) return tolak(res, "format_salah");
    // The TP right and Admins remove any; a sender their own message.
    const semua = await bolehKabar(s.nim);
    const db = getDb();
    const gone = await db
        .delete(tpKabar)
        .where(and(eq(tpKabar.id, id), semua ? undefined : and(eq(tpKabar.oleh, s.nim), eq(tpKabar.sasaran, "satu"))))
        .returning({ id: tpKabar.id, modul: tpKabar.modul, judul: tpKabar.judul });
    if (!gone.length && !semua) return tolak(res, "tidak_berhak", 403);
    if (!gone.length) return tolak(res, "tidak_ada");
    await writeAudit(s.nim, "tp_kabar_hapus", { id, modul: gone[0].modul, judul: gone[0].judul.id });
    res.status(200).json({ ok: true });
}

export async function handleOtoKabar(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    if (!(await bolehKabar(s.nim))) return tolak(res, "tidak_berhak", 403);
    const b = jsonBody(req);
    const db = getDb();
    const lama = await bacaOto(db);
    const oto: OtoKabar = {
        buka: typeof b.buka === "boolean" ? b.buka : lama.buka,
        mepet: typeof b.mepet === "boolean" ? b.mepet : lama.mepet,
        jam: b.jam === undefined ? lama.jam : jamMepet(b.jam),
    };
    await db
        .insert(pengaturan)
        .values({ kunci: KUNCI_OTO, nilai: oto, diubahOleh: s.nim })
        .onConflictDoUpdate({
            target: pengaturan.kunci,
            set: { nilai: oto, diubahOleh: s.nim, diubahPada: new Date() },
        });
    await writeAudit(s.nim, "tp_kabar_oto", { ...oto });
    res.status(200).json({ ok: true, oto });
}
