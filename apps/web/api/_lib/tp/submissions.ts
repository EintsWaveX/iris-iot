/**
 * Who handed in, and what happened to the files.
 *
 * GET  modul?modul=              the module's tab: window, counts per class and the server PC's copy
 * GET  kumpul?modul=             who handed in, by class (IRIS's roster)
 * GET  jejak?modul=[&nim=][&n=]  every change to the module's files
 */
// ===== Imports =====

import { and, desc, eq } from "drizzle-orm";
import { getDb, type Db } from "../../../src/lib/db.js";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { boleh } from "../../../src/lib/rights.js";
import { praktikan, tpJejak, tpKiriman } from "../../../src/lib/schema.js";
import { jendelaPribadi, masukPerpanjangan, nomorUntuk, telatMenit, tpLengkap } from "../../../src/lib/tp/tp.js";
import { posIntTo, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { bacaStatusCermin } from "./mirror.js";
import { bacaSet, jendelaUntuk, nimKecuali, perpanjangTp, ringkasJendela, type SetTp } from "./stored-settings.js";
import { nimAsistenTim, skorModul } from "./tp.js";

// ===== Constants =====

/** IRIS's two classes, in the shape the lists use. */
const KELAS = [
    { id: 1, label: "Reguler", kelas: "reguler" },
    { id: 2, label: "INT", kelas: "internasional" },
] as const;

// ===== Helpers =====

const kelasId = (k: string | null | undefined) => (k === "internasional" ? 2 : 1);

/** Registered Praktikan this semester, without the excluded: every TP count's whole. */
async function pesertaTerdaftar(db: Db, set: SetTp): Promise<number> {
    const rows = await db.select({ nim: praktikan.nim }).from(praktikan).where(eq(praktikan.semester, set.semester));
    const kec = nimKecuali(set);
    return rows.filter((r) => !kec.has(r.nim)).length;
}

// ===== Handlers =====

/**
 * Who handed in this module's TP, among the Praktikan registered in IRIS
 * (the excluded and the Asisten left out): their class, the newest file's
 * time, and whether it came after their own close.
 */
export async function handleKumpul(req: ApiRequest, res: ApiResponse) {
    const db = getDb();
    const set = await bacaSet(db);
    const m = posIntTo(4, req.query.modul) ?? 1;
    const j = jendelaUntuk(set, m);
    const kec = new Set([...nimKecuali(set), ...(await nimAsistenTim(db))]);
    const [kiriman, terdaftar] = await Promise.all([
        db
            .select({
                nim: tpKiriman.nim,
                berkas: tpKiriman.berkas,
                pada: tpKiriman.dikirimPada,
                tanda: tpKiriman.tanda,
            })
            .from(tpKiriman)
            .where(and(eq(tpKiriman.semester, set.semester), eq(tpKiriman.modul, m))),
        db
            .select({ nim: praktikan.nim, nama: praktikan.nama, kelas: praktikan.kelas })
            .from(praktikan)
            .where(eq(praktikan.semester, set.semester)),
    ]);
    const kirOf = new Map(kiriman.map((x) => [x.nim, x]));
    const sampaiOf = (await perpanjangTp(db, set)).get(m) ?? new Map<string, string>();
    const baris = terdaftar
        .filter((p) => !kec.has(p.nim))
        .map((p) => {
            const x = kirOf.get(p.nim);
            const ada = !!x && x.berkas.length > 0;
            const pada = ada ? (x.pada?.toISOString() ?? null) : null;
            const sampai = sampaiOf.get(p.nim);
            return {
                nim: p.nim,
                nama: p.nama,
                kursus: kelasId(p.kelas),
                status: ada ? "sudah" : x?.tanda === "kosong" ? "kosong" : "belum",
                pada,
                sumber: ada ? ("iris" as const) : null,
                // Late against their own close; in on an extension is Diperpanjang.
                telat: !!j && telatMenit(pada, jendelaPribadi(j, sampai)) !== null,
                panjang: masukPerpanjangan(pada, j, sampai),
            };
        })
        .sort((a, b) => a.nama.localeCompare(b.nama, "id"));
    res.status(200).json({ ok: true, modul: m, jendela: j, kelas: KELAS, baris });
}

/** Every change to this module's TP files, newest first (tp_jejak). */
export async function handleJejak(req: ApiRequest, res: ApiResponse) {
    const db = getDb();
    const set = await bacaSet(db);
    const m = posIntTo(4, req.query.modul) ?? 1;
    const nim = typeof req.query.nim === "string" ? req.query.nim.slice(0, 20) : null;
    // n: only the newest few (the live card's Baru Masuk), else up to 500.
    const batas = Math.min(500, Math.max(1, Math.floor(Number(req.query.n)) || 500));
    const kec = nimKecuali(set);
    const [rows, terdaftar] = await Promise.all([
        db
            .select()
            .from(tpJejak)
            .where(
                and(eq(tpJejak.semester, set.semester), eq(tpJejak.modul, m), ...(nim ? [eq(tpJejak.nim, nim)] : [])),
            )
            .orderBy(desc(tpJejak.dicatatPada), desc(tpJejak.id))
            .limit(batas),
        db
            .select({ nim: praktikan.nim, nama: praktikan.nama, kelas: praktikan.kelas })
            .from(praktikan)
            .where(eq(praktikan.semester, set.semester)),
    ]);
    const orangOf = new Map(terdaftar.map((p) => [p.nim, p]));
    res.status(200).json({
        ok: true,
        modul: m,
        jejak: rows
            // Only Praktikan registered in IRIS, as the counts.
            .filter((r) => orangOf.has(r.nim) && !kec.has(r.nim))
            .map((r) => ({
                id: r.id,
                nim: r.nim,
                nama: orangOf.get(r.nim)!.nama,
                kursus: KELAS[kelasId(orangOf.get(r.nim)!.kelas) - 1].label,
                jenis: r.jenis,
                sumber: r.sumber,
                berkas: r.berkas,
                dikirimPada: r.dikirimPada?.toISOString() ?? null,
                dicatatPada: r.dicatatPada.toISOString(),
            })),
        batas: rows.length === batas,
    });
}

/* ================================================================ Asisten */

export async function handleModul(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const m = posIntTo(4, req.query.modul);
    if (!m) return tolak(res, "format_salah");
    const db = getDb();
    const set = await bacaSet(db);
    const orang = await muatOrang(s.nim);
    const kiriman = await db
        .select({ nim: tpKiriman.nim, berkas: tpKiriman.berkas })
        .from(tpKiriman)
        .where(and(eq(tpKiriman.semester, set.semester), eq(tpKiriman.modul, m)));
    const kelasOf = new Map(
        (
            await db
                .select({ nim: praktikan.nim, kelas: praktikan.kelas })
                .from(praktikan)
                .where(eq(praktikan.semester, set.semester))
        ).map((p) => [p.nim, p.kelas]),
    );
    const cermin = Object.entries(await bacaStatusCermin(db)).map(([serverId, c]) => ({
        serverId: Number(serverId),
        ...c,
    }));
    const { per } = await skorModul(db, set.semester, m);
    const dinilai = [...per].filter(([nim, sk]) => tpLengkap(sk, nomorUntuk(nim))).length;
    const kec = new Set([...nimKecuali(set), ...(await nimAsistenTim(db))]);
    // Per class: Reguler and INT.
    const perKursus = (["reguler", "internasional"] as const).map((kelas) => {
        const nim = [...kelasOf].filter(([n, k]) => k === kelas && !kec.has(n)).map(([n]) => n);
        const ada = new Set(nim);
        return {
            label: kelas === "reguler" ? "Reguler" : "INT",
            peserta: nim.length,
            masuk: kiriman.filter((x) => ada.has(x.nim) && x.berkas.length).length,
            ada: true,
        };
    });
    res.status(200).json({
        ok: true,
        ...ringkasJendela(set, m),
        pola: set.jendela.pola,
        masuk: kiriman.filter((x) => x.berkas.length && !kec.has(x.nim)).length,
        // The registered Praktikan (IRIS's roster), not the LMS's lists.
        peserta: await pesertaTerdaftar(db, set),
        dinilai,
        perKursus,
        iris: { jumlah: kiriman.filter((x) => x.berkas.length).length },
        cermin,
        bolehUbah: !!orang && boleh(orang, "jadwal"),
        bolehKelola: !!orang && boleh(orang, "tp"),
    });
}
