/**
 * What a Praktikan does with their own TP.
 *
 * GET  saya[?modul=]    my TP per module: window, my file and its receipt, and my scores once my group's were sent.
 *                       With ?modul= also the final set's questions in my class's language and the instructions.
 * GET  berkas?id=&i=[&unduh=1]  a file: my own, or any Praktikan's for an Asisten (a redirect to R2)
 * POST tiket { modul, ukuran, sha256, halaman }  where to PUT my PDF
 * POST unggah { modul, tiket }                   the PDF I put becomes my TP
 */
// ===== Imports =====

import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import {
    asisten,
    nilaiKirim,
    praktikan,
    sesi,
    sesiAnggota,
    tpJejak,
    tpKiriman,
    tpNilai,
    tpPerpanjang,
    tpUnggah,
} from "../../../src/lib/schema.js";
import { kabarUntuk } from "../../../src/lib/tp/notices.js";
import {
    bahasaKelas,
    jendelaPribadi,
    keadaanJendela,
    kelasTp,
    masukPerpanjangan,
    nomorUntuk,
    statusTp,
    telatMenit,
    totalTp,
    tpLengkap,
} from "../../../src/lib/tp/tp.js";
import { jsonBody, posIntTo, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { ringkasJendela, bacaSet, jendelaUntuk, perpanjangTp } from "./stored-settings.js";
import { bacaOto, kabarSemester } from "./notices.js";
import { muatPaket, soalPaket } from "./question-set.js";
import { ambilIsiTp, bacaR2, mintaTiket, terimaUnggah } from "./upload.js";

// ===== Handlers =====

/* ============================================================= Praktikan */

export async function handleSaya(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const set = await bacaSet(db);
    const satu = posIntTo(4, req.query.modul);
    const modul = satu ? [satu] : [1, 2, 3, 4];
    const [p] = await db
        .select({ kelas: praktikan.kelas })
        .from(praktikan)
        .where(and(eq(praktikan.nim, s.nim), eq(praktikan.semester, set.semester)))
        .limit(1);
    const kiriman = await db
        .select()
        .from(tpKiriman)
        .where(and(eq(tpKiriman.semester, set.semester), eq(tpKiriman.nim, s.nim), inArray(tpKiriman.modul, modul)));
    // Sent: the group's scores of that module's session went out (Kirim Nilai).
    const kirim = await db
        .select({ modul: sesi.modul, pada: nilaiKirim.dikirimPada })
        .from(sesiAnggota)
        .innerJoin(sesi, eq(sesi.id, sesiAnggota.sesiId))
        .innerJoin(
            nilaiKirim,
            and(eq(nilaiKirim.sesiId, sesiAnggota.sesiId), eq(nilaiKirim.kelompokNomor, sesiAnggota.kelompokNomor)),
        )
        .where(and(eq(sesiAnggota.nim, s.nim), ne(sesi.jenis, "tot")));
    const terkirim = new Set(kirim.map((k) => k.modul));
    const unggahan = await db
        .select({
            id: tpUnggah.id,
            modul: tpUnggah.modul,
            sha256: tpUnggah.sha256,
            halaman: tpUnggah.halaman,
            asal: tpUnggah.asal,
        })
        .from(tpUnggah)
        .where(and(eq(tpUnggah.semester, set.semester), eq(tpUnggah.nim, s.nim), inArray(tpUnggah.modul, modul)))
        .orderBy(desc(tpUnggah.id));
    const skorRows = await db
        .select()
        .from(tpNilai)
        .where(and(eq(tpNilai.semester, set.semester), eq(tpNilai.nim, s.nim), inArray(tpNilai.modul, modul)));
    const kodeRows = await db.select({ nim: asisten.nim, kode: asisten.kode }).from(asisten);
    const kodeOf = new Map(kodeRows.map((a) => [a.nim, a.kode.toUpperCase()]));
    const nomor = nomorUntuk(s.nim);
    const kelas = kelasTp(p?.kelas);
    const perpanjang = await perpanjangTp(db, set);
    const out = modul.map((m) => {
        const umum = ringkasJendela(set, m);
        // Their own extension moves their own close.
        const sampai = perpanjang.get(m)?.get(s.nim) ?? null;
        const jendela = umum.jendela && jendelaPribadi(umum.jendela, sampai);
        const keadaan = jendela && jendela !== umum.jendela ? keadaanJendela(jendela) : umum.keadaan;
        const k = kiriman.find((x) => x.modul === m);
        const sk = skorRows.filter((r) => r.modul === m);
        const per = Object.fromEntries(sk.map((r) => [r.nomor, r.skor]));
        const lengkap = tpLengkap(per, nomor);
        const telat = telatMenit(k?.dikirimPada?.toISOString() ?? null, jendela);
        const panjang = masukPerpanjangan(k?.dikirimPada?.toISOString() ?? null, umum.jendela, sampai);
        const kirimDone = terkirim.has(m);
        const u = k?.unggahId ? unggahan.find((x) => x.id === k.unggahId) : undefined;
        const oleh = sk.sort((a, b) => b.diubahPada.getTime() - a.diubahPada.getTime())[0]?.diubahOleh;
        return {
            modul: m,
            jendela,
            keadaan,
            status: statusTp({
                adaBerkas: !!k?.berkas.length,
                tanda: k?.tanda ?? null,
                telat: telat !== null,
                panjang,
                lengkap: lengkap && kirimDone,
            }),
            perpanjangan: jendela && jendela !== umum.jendela ? sampai : null,
            berkas: k?.berkas.map((b, i) => ({ i, nama: b.nama, ukuran: b.ukuran, mime: b.mime })) ?? [],
            kirimanId: k?.id ?? null,
            dikirimPada: k?.dikirimPada?.toISOString() ?? null,
            diambilPada: k?.diambilPada?.toISOString() ?? null,
            telatMenit: telat,
            terkirim: kirimDone,
            // Scores only after the group's Kirim Nilai.
            skor: kirimDone ? Object.fromEntries(sk.map((r) => [r.nomor, { skor: r.skor, catatan: r.catatan }])) : null,
            total: kirimDone && lengkap ? totalTp(per, nomor) : null,
            dinilaiOleh: kirimDone && oleh ? (kodeOf.get(oleh) ?? null) : null,
            // The receipt: pages and the code (the file's SHA-256, first 8).
            tandaTerima:
                u && k?.berkas.length ? { kode: u.sha256.slice(0, 8).toUpperCase(), halaman: u.halaman } : null,
            // Registered and the window is open: the upload card takes a file.
            bolehUnggah: !!p && keadaan === "buka",
        };
    });
    // The notices they see now, in their class's language; their
    // own extension (when it was given) and their score (when it went out).
    const pj = await db
        .select({ modul: tpPerpanjang.modul, sampai: tpPerpanjang.sampai, pada: tpPerpanjang.pada })
        .from(tpPerpanjang)
        .where(and(eq(tpPerpanjang.semester, set.semester), eq(tpPerpanjang.nim, s.nim)));
    const kirimPada = (m: number) =>
        kirim
            .filter((k) => k.modul === m)
            .map((k) => k.pada.toISOString())
            .sort()
            .at(-1);
    const kabar = kabarUntuk({
        simpan: await kabarSemester(db, set.semester, s.nim),
        nim: s.nim,
        oto: await bacaOto(db),
        jendela: new Map(out.map((x) => [x.modul, x.jendela ?? null])),
        belum: new Set(out.filter((x) => x.berkas.length === 0).map((x) => x.modul)),
        kelas,
        now: Date.now(),
        modul: satu ?? undefined,
        pribadi: {
            panjang: new Map(pj.map((x) => [x.modul, { sampai: x.sampai.toISOString(), pada: x.pada.toISOString() }])),
            nilai: new Map(
                out.flatMap((x) => {
                    const pada = kirimPada(x.modul);
                    return x.total !== null && pada ? [[x.modul, { total: x.total, pada }] as const] : [];
                }),
            ),
        },
    });
    // One module: their own submission history, newest first.
    const riwayat = satu
        ? (
              await db
                  .select()
                  .from(tpJejak)
                  .where(and(eq(tpJejak.semester, set.semester), eq(tpJejak.modul, satu), eq(tpJejak.nim, s.nim)))
                  .orderBy(desc(tpJejak.dicatatPada), desc(tpJejak.id))
                  .limit(20)
          ).map((r) => ({
              id: r.id,
              jenis: r.jenis,
              berkas: r.berkas.map((b) => b.nama),
              pada: r.dicatatPada.toISOString(),
          }))
        : undefined;
    // One module: its final set, only once its window has opened (open or
    // closed); a module whose window is still ahead or not set yet shows none.
    const kSatu = satu ? keadaanJendela(jendelaUntuk(set, satu)) : null;
    const paket = satu && (kSatu === "buka" || kSatu === "tutup") ? await muatPaket(db, satu) : null;
    res.status(200).json({
        ok: true,
        semester: set.semester,
        kelas,
        nomor,
        soal: paket ? soalPaket(paket, bahasaKelas(kelas)) : undefined,
        petunjuk: paket ? { [bahasaKelas(kelas)]: paket.petunjuk[bahasaKelas(kelas)] } : undefined,
        modul: out,
        kabar,
        riwayat,
    });
}

/* ============================================================== the files */

export async function handleBerkas(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const id = Number(req.query.id);
    const i = Number(req.query.i ?? 0);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(i) || i < 0) return tolak(res, "format_salah");
    const db = getDb();
    const [k] = await db.select().from(tpKiriman).where(eq(tpKiriman.id, id)).limit(1);
    if (!k || (s.role === "praktikan" && k.nim !== s.nim)) return tolak(res, "tidak_ada", 404);
    const b = k.berkas[i];
    if (!b) return tolak(res, "tidak_ada", 404);
    const isi = await ambilIsiTp(db, b);
    if (!isi.ok) return tolak(res, isi.kode, isi.status);
    // A 10-minute read link straight on the relay, which serves ranges and
    // caches, and sandboxes what is not a PDF or an image; nothing streams
    // through this function.
    let url: string;
    try {
        url = await bacaR2(isi.kunci, b.nama, isi.mime || b.mime, req.query.unduh === "1");
    } catch {
        return tolak(res, "penyimpanan_mati", 503);
    }
    res.statusCode = 302;
    res.setHeader("Location", url);
    res.setHeader("Cache-Control", "private, no-store");
    res.end();
}

/** Step 1 of an upload: where to PUT the file (_lib/tp/upload.ts). */
export async function handleTiket(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const m = posIntTo(4, b.modul);
    if (!m) return tolak(res, "format_salah");
    const db = getDb();
    const r = await mintaTiket(db, await bacaSet(db), s.nim, m, {
        ukuran: b.ukuran,
        sha256: b.sha256,
        halaman: b.halaman,
    });
    if (!r.ok) return tolak(res, r.kode);
    res.status(200).json(r);
}

/** Step 2: the file the page put in R2 becomes the Praktikan's TP. */
export async function handleUnggah(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const m = posIntTo(4, b.modul);
    if (!m) return tolak(res, "format_salah");
    const db = getDb();
    const r = await terimaUnggah(db, await bacaSet(db), s.nim, m, b.tiket);
    if (!r.ok) return tolak(res, r.kode);
    if (!r.sama)
        await writeAudit(s.nim, "tp_unggah", {
            modul: m,
            ukuran: r.ukuran,
            halaman: r.halaman,
            id: r.id,
        });
    res.status(200).json(r);
}
