/**
 * Grading the TP. Only the group's Per Modul seat scores it, the same rule as the session's score table. Every
 * write is audited; a complete TP's total goes into the session's TP component.
 *
 * GET  kelompok?modul=       every slot's groups that module's week, each member's status and total
 * GET  praktikan?modul=&nim= one Praktikan's files, scores, notes and extension, and whether I may score them
 * GET  praktikum             every session this semester where I hold a group, with each group's score state
 * GET  hitung                the navbar badge: my groups' files to grade
 * POST nilai  { modul, nim, nomor, skor|null, catatan? }
 * POST tanda  { modul, nim, kosong }   Tidak Mengumpulkan (all 0)
 * POST telat  { modul, nim, terima }   a late file: accept, or 0
 * POST pegang { modul, hari, slot, nomor }  Pegang Kelompok Ini: a Volunteer seat on a free group
 */
// ===== Imports =====

import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { getDb, type Db } from "../../../src/lib/db.js";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { boleh, hakPenuh } from "../../../src/lib/rights.js";
import { semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import {
    asisten,
    kelompok,
    nilai,
    nilaiAbsen,
    nilaiKirim,
    penugasanSlot,
    praktikan,
    sesi,
    sesiAnggota,
    sesiAsisten,
    tpKabar,
    tpKiriman,
    tpNilai,
    tpPerpanjang,
} from "../../../src/lib/schema.js";
import { NILAI_KOMPONEN } from "../../../src/lib/scores/components.js";
import {
    jendelaPribadi,
    keadaanJendela,
    kelasTp,
    masukPerpanjangan,
    nomorUntuk,
    poinNomor,
    telatMenit,
} from "../../../src/lib/tp/tp.js";
import { bayarUlangSlot } from "../schedule/slot-edit.js";
import { seatTaken } from "../schedule/week.js";
import { jsonBody, posIntTo, tolak, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { ambilBersama, taruhBersama } from "../shared/workers.js";
import { bacaSet, jendelaUntuk, perpanjangTp, petaKode, ringkasJendela, type SetTp } from "./stored-settings.js";
import { kelompokTp, kursiModul, pegangTolak, pemegangTp, tulisTotal } from "./tp.js";

// ===== Helpers =====

/** Whether `me` may score `nim`'s TP for `modul`, and who holds them: only
 *  the Per Modul seat; a group with no seat, or a Praktikan in no group, is
 *  the Admin's and the Pencipta's. */
export async function hakNilai(db: Db, set: SetTp, modul: number, nim: string, me: string) {
    const p = await pemegangTp(db, set, modul, nim);
    const holder = p?.nim ?? null;
    if (holder) return { boleh: holder === me, pemegang: holder };
    const orang = await muatOrang(me);
    return { boleh: !!orang && hakPenuh(orang), pemegang: null };
}

/** Every question this NIM answers set to 0 (or the zeros taken off). */
async function nolSemua(db: Db, set: SetTp, m: number, nim: string, oleh: string, nol: boolean) {
    const nomor = nomorUntuk(nim);
    if (nol) {
        await db
            .insert(tpNilai)
            .values(
                nomor.map((no) => ({
                    semester: set.semester,
                    modul: m,
                    nim,
                    nomor: no,
                    skor: 0,
                    diubahOleh: oleh,
                })),
            )
            .onConflictDoUpdate({
                target: [tpNilai.semester, tpNilai.modul, tpNilai.nim, tpNilai.nomor],
                set: { skor: 0, diubahOleh: oleh, diubahPada: new Date() },
            });
    } else {
        await db
            .delete(tpNilai)
            .where(
                and(
                    eq(tpNilai.semester, set.semester),
                    eq(tpNilai.modul, m),
                    eq(tpNilai.nim, nim),
                    eq(tpNilai.skor, 0),
                ),
            );
    }
    await tulisTotal(db, set.semester, m, nim, oleh);
}

// ===== Handlers =====

export async function handleKelompok(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const m = posIntTo(4, req.query.modul);
    if (!m) return tolak(res, "format_salah");
    const db = getDb();
    const set = await bacaSet(db);
    const data = await kelompokTp(db, set, m, s.nim);
    // Each module's state and counts for the module picker (an unopened module has no counts), as handleHitung reads them.
    // The other modules' counts are kept 30 s per person: this answer is refetched on every "tp" broadcast (each score
    // saved), and rebuilding three more modules each time quadrupled the work; the chosen module is always fresh.
    const modul = await Promise.all(
        [1, 2, 3, 4].map(async (x) => {
            const r = ringkasJendela(set, x);
            const kunci = `tp-hitung:${set.semester}:${x}:${s.nim}`;
            let hitung: typeof data.hitung | null = x === m ? data.hitung : null;
            if (x !== m && r.keadaan && r.keadaan !== "belum") {
                hitung = ambilBersama<typeof data.hitung>(kunci) ?? null;
                if (!hitung) {
                    hitung = (await kelompokTp(db, set, x, s.nim)).hitung;
                    taruhBersama(kunci, hitung, 30_000); // only a fresh build is stored, so the 30 s never renews itself
                }
            }
            return { modul: x, ...r, hitung };
        }),
    );
    const orang = await muatOrang(s.nim);
    const [reminder] = await db
        .select({ mulai: tpKabar.mulai })
        .from(tpKabar)
        .where(and(eq(tpKabar.semester, set.semester), eq(tpKabar.modul, m), eq(tpKabar.jenis, "ingat")))
        .orderBy(desc(tpKabar.mulai))
        .limit(1);
    res.status(200).json({
        ok: true,
        ...ringkasJendela(set, m),
        modul,
        ...data,
        bolehKelola: !!orang && boleh(orang, "tp"),
        // Groups with no Per Modul seat and Tanpa Kelompok: Admin and Pencipta.
        bolehTanpaPemegang: !!orang && hakPenuh(orang),
        // When this module's newest reminder went out: the Overview offers it once.
        reminded: reminder?.mulai ?? null,
    });
}

export async function handlePraktikan(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const m = posIntTo(4, req.query.modul);
    const nim = typeof req.query.nim === "string" ? req.query.nim.trim() : "";
    if (!m || !nim) return tolak(res, "format_salah");
    const db = getDb();
    const set = await bacaSet(db);
    const [k] = await db
        .select()
        .from(tpKiriman)
        .where(and(eq(tpKiriman.semester, set.semester), eq(tpKiriman.modul, m), eq(tpKiriman.nim, nim)))
        .limit(1);
    const sk = await db
        .select()
        .from(tpNilai)
        .where(and(eq(tpNilai.semester, set.semester), eq(tpNilai.modul, m), eq(tpNilai.nim, nim)));
    const [p] = await db
        .select({ kelas: praktikan.kelas, nama: praktikan.nama })
        .from(praktikan)
        .where(and(eq(praktikan.nim, nim), eq(praktikan.semester, set.semester)))
        .limit(1);
    const hak = await hakNilai(db, set, m, nim, s.nim);
    const kodeOf = await petaKode(db);
    const lain = (oleh: string) => !!hak.pemegang && oleh !== hak.pemegang && kodeOf.has(oleh);
    const { jendela, keadaan } = ringkasJendela(set, m);
    const sampai = (await perpanjangTp(db, set)).get(m)?.get(nim) ?? null;
    const pada = k?.dikirimPada?.toISOString() ?? null;
    const [pj] = await db
        .select({ sampai: tpPerpanjang.sampai, alasan: tpPerpanjang.alasan, oleh: tpPerpanjang.oleh })
        .from(tpPerpanjang)
        .where(and(eq(tpPerpanjang.semester, set.semester), eq(tpPerpanjang.modul, m), eq(tpPerpanjang.nim, nim)))
        .limit(1);
    // The SeeLabs read-back's copy of their session TP stays until graded here.
    const salin = (
        await db
            .select({ skor: nilai.skor, tanggal: sesi.tanggal })
            .from(nilai)
            .innerJoin(sesi, eq(sesi.id, nilai.sesiId))
            .where(
                and(
                    eq(nilai.nim, nim),
                    eq(nilai.komponen, "TP"),
                    eq(nilai.diubahOleh, "seelabs"),
                    eq(sesi.modul, m),
                    ne(sesi.jenis, "tot"),
                ),
            )
            .orderBy(desc(nilai.diubahPada))
    ).find((r) => semesterDariTanggal(r.tanggal) === set.semester);
    res.status(200).json({
        ok: true,
        nim,
        nama: p?.nama ?? nim,
        kelas: kelasTp(p?.kelas),
        nomor: nomorUntuk(nim),
        keadaan,
        kiriman: k
            ? {
                  id: k.id,
                  berkas: k.berkas.map((b, i) => ({ i, nama: b.nama, ukuran: b.ukuran, mime: b.mime })),
                  dikirimPada: k.dikirimPada?.toISOString() ?? null,
                  // Late against their own close; in on an extension is not late.
                  telatMenit: telatMenit(pada, jendela && jendelaPribadi(jendela, sampai)),
                  perpanjangan: masukPerpanjangan(pada, jendela, sampai) ? sampai : null,
                  terimaTelat: k.terimaTelat,
                  tanda: k.tanda,
                  sumber: k.sumber,
              }
            : null,
        skor: Object.fromEntries(
            sk.map((r) => [
                r.nomor,
                {
                    skor: r.skor,
                    catatan: r.catatan,
                    oleh: r.diubahOleh,
                    // Given by someone else before the Per Modul list changed.
                    lain: lain(r.diubahOleh) ? kodeOf.get(r.diubahOleh)! : null,
                },
            ]),
        ),
        tpSeelabs: salin?.skor ?? null,
        // Their own extension (kept in IRIS).
        perpanjang: pj
            ? { sampai: pj.sampai.toISOString(), alasan: pj.alasan, oleh: pj.oleh }
            : sampai
              ? { sampai, alasan: null, oleh: null }
              : null,
        ...hak,
        pemegangKode: hak.pemegang ? (kodeOf.get(hak.pemegang) ?? hak.pemegang) : null,
    });
}

/** Penilaian › Praktikum: every session this semester where I hold a group. */
export async function handlePraktikum(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const set = await bacaSet(db);
    // Histori Praktikum's "Semua Sesi Lab": every Asisten may list the lab's sessions; changing a score still checks the holder.
    const lab = req.query.lingkup === "lab";
    const mine = await db
        .select({
            asistenNim: sesiAsisten.asistenNim,
            kode: asisten.kode,
            sesiId: sesi.id,
            tanggal: sesi.tanggal,
            slot: sesi.slot,
            mulai: sesi.mulai,
            modul: sesi.modul,
            kelas: sesi.kelas,
            status: sesi.status,
            jenis: sesi.jenis,
            nomor: kelompok.nomor,
        })
        .from(sesiAsisten)
        .innerJoin(sesi, eq(sesi.id, sesiAsisten.sesiId))
        .innerJoin(kelompok, eq(kelompok.id, sesiAsisten.kelompokId))
        .innerJoin(asisten, eq(asisten.nim, sesiAsisten.asistenNim))
        .where(
            and(
                lab ? undefined : eq(sesiAsisten.asistenNim, s.nim),
                ne(sesi.jenis, "tot"),
                inArray(sesi.status, ["berjalan", "selesai"]),
            ),
        )
        .orderBy(desc(sesi.tanggal), desc(sesi.slot), asc(kelompok.nomor));
    const rows = mine.filter((r) => semesterDariTanggal(r.tanggal) === set.semester);
    const ids = [...new Set(rows.map((r) => r.sesiId))];
    const [anggota, skor, absen, kirim] = ids.length
        ? await Promise.all([
              db
                  .select({
                      sesiId: sesiAnggota.sesiId,
                      nomor: sesiAnggota.kelompokNomor,
                      nim: sesiAnggota.nim,
                  })
                  .from(sesiAnggota)
                  .where(inArray(sesiAnggota.sesiId, ids)),
              db
                  .select({ sesiId: nilai.sesiId, nim: nilai.nim, komponen: nilai.komponen })
                  .from(nilai)
                  .where(inArray(nilai.sesiId, ids)),
              db
                  .select({ sesiId: nilaiAbsen.sesiId, nim: nilaiAbsen.nim })
                  .from(nilaiAbsen)
                  .where(inArray(nilaiAbsen.sesiId, ids)),
              db
                  .select({ sesiId: nilaiKirim.sesiId, nomor: nilaiKirim.kelompokNomor })
                  .from(nilaiKirim)
                  .where(inArray(nilaiKirim.sesiId, ids)),
          ])
        : [[], [], [], []];
    // L1 is never missing: unless typed it is the system's (rubric), so only
    // the other components are counted.
    const diisi = new Map<string, number>();
    for (const r of skor)
        if (r.komponen !== "L1") diisi.set(`${r.sesiId}|${r.nim}`, (diisi.get(`${r.sesiId}|${r.nim}`) ?? 0) + 1);
    const absenSet = new Set(absen.map((a) => `${a.sesiId}|${a.nim}`));
    const kirimSet = new Set(kirim.map((k) => `${k.sesiId}|${k.nomor}`));
    const sesiList = ids.map((id) => {
        const r0 = rows.find((r) => r.sesiId === id)!;
        const grup = rows
            .filter((r) => r.sesiId === id)
            .map((r) => {
                const ms = anggota.filter((a) => a.sesiId === id && a.nomor === r.nomor);
                const lengkap = ms.filter(
                    (a) =>
                        absenSet.has(`${id}|${a.nim}`) ||
                        (diisi.get(`${id}|${a.nim}`) ?? 0) >= NILAI_KOMPONEN.length - 1,
                ).length;
                const state = kirimSet.has(`${id}|${r.nomor}`)
                    ? "sent"
                    : ms.length && lengkap === ms.length
                      ? "ready"
                      : "todo";
                return { nomor: r.nomor, anggota: ms.length, lengkap, status: state, pemegang: r.kode };
            });
        return {
            sesiId: id,
            tanggal: r0.tanggal,
            slot: r0.slot,
            mulai: r0.mulai,
            modul: r0.modul,
            kelas: r0.kelas,
            jenis: r0.jenis,
            berjalan: r0.status === "berjalan",
            milikku: rows.some((r) => r.sesiId === id && r.asistenNim === s.nim),
            kelompok: grup,
        };
    });
    res.status(200).json({ ok: true, semester: set.semester, sesi: sesiList });
}

export async function handleHitung(_req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const db = getDb();
    const set = await bacaSet(db);
    let n = 0;
    for (const m of [1, 2, 3, 4]) {
        const k = keadaanJendela(jendelaUntuk(set, m));
        if (!k || k === "belum") continue;
        const d = await kelompokTp(db, set, m, s.nim);
        n += d.hitung.perluNilaiku;
    }
    res.setHeader("Cache-Control", "private, max-age=60");
    res.status(200).json({ ok: true, perluNilai: n });
}

export async function handleNilai(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const m = posIntTo(4, b.modul);
    const nim = typeof b.nim === "string" ? b.nim.trim() : "";
    const nomor = Number(b.nomor);
    const skor = b.skor === null ? null : Number(b.skor);
    const catatan = typeof b.catatan === "string" ? b.catatan.trim().slice(0, 500) || null : undefined;
    if (
        !m ||
        !nim ||
        !nomorUntuk(nim).includes(nomor) ||
        (skor !== null && (!Number.isFinite(skor) || skor < 0 || skor > poinNomor(nomor)))
    )
        return tolak(res, "format_salah");
    const db = getDb();
    const set = await bacaSet(db);
    const hak = await hakNilai(db, set, m, nim, s.nim);
    if (!hak.boleh) return res.status(200).json({ ok: false, kode: "bukan_pemegang", pemegang: hak.pemegang });
    const [k] = await db
        .select()
        .from(tpKiriman)
        .where(and(eq(tpKiriman.semester, set.semester), eq(tpKiriman.modul, m), eq(tpKiriman.nim, nim)))
        .limit(1);
    const umum = jendelaUntuk(set, m);
    // A file in on the Praktikan's own extension needs no Terima Telat.
    const j = umum && jendelaPribadi(umum, (await perpanjangTp(db, set)).get(m)?.get(nim));
    if (k && telatMenit(k.dikirimPada?.toISOString() ?? null, j) !== null && k.terimaTelat !== true)
        return tolak(res, "telat_belum_diterima");
    const kunci = and(
        eq(tpNilai.semester, set.semester),
        eq(tpNilai.modul, m),
        eq(tpNilai.nim, nim),
        eq(tpNilai.nomor, nomor),
    );
    if (skor === null) {
        await db.delete(tpNilai).where(kunci);
    } else {
        const v = Math.round(skor * 10) / 10;
        await db
            .insert(tpNilai)
            .values({
                semester: set.semester,
                modul: m,
                nim,
                nomor,
                skor: v,
                catatan: catatan ?? null,
                diubahOleh: s.nim,
            })
            .onConflictDoUpdate({
                target: [tpNilai.semester, tpNilai.modul, tpNilai.nim, tpNilai.nomor],
                set: {
                    skor: v,
                    ...(catatan !== undefined ? { catatan } : {}),
                    diubahOleh: s.nim,
                    diubahPada: new Date(),
                },
            });
    }
    const total = await tulisTotal(db, set.semester, m, nim, s.nim);
    await writeAudit(s.nim, "tp_nilai_set", { modul: m, nim, nomor, skor });
    res.status(200).json({ ok: true, total });
}

export async function handleTanda(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const m = posIntTo(4, b.modul);
    const nim = typeof b.nim === "string" ? b.nim.trim() : "";
    if (!m || !nim || typeof b.kosong !== "boolean") return tolak(res, "format_salah");
    const db = getDb();
    const set = await bacaSet(db);
    if (b.kosong && keadaanJendela(jendelaUntuk(set, m)) !== "tutup") return tolak(res, "belum_tutup");
    const hak = await hakNilai(db, set, m, nim, s.nim);
    if (!hak.boleh) return res.status(200).json({ ok: false, kode: "bukan_pemegang", pemegang: hak.pemegang });
    await db
        .insert(tpKiriman)
        .values({
            semester: set.semester,
            modul: m,
            nim,
            tanda: b.kosong ? "kosong" : null,
            ditandaiOleh: s.nim,
        })
        .onConflictDoUpdate({
            target: [tpKiriman.semester, tpKiriman.modul, tpKiriman.nim],
            set: { tanda: b.kosong ? "kosong" : null, ditandaiOleh: s.nim },
        });
    await nolSemua(db, set, m, nim, s.nim, b.kosong);
    await writeAudit(s.nim, "tp_tanda", { modul: m, nim, kosong: b.kosong });
    res.status(200).json({ ok: true });
}

export async function handleTelat(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const m = posIntTo(4, b.modul);
    const nim = typeof b.nim === "string" ? b.nim.trim() : "";
    if (!m || !nim || typeof b.terima !== "boolean") return tolak(res, "format_salah");
    const db = getDb();
    const set = await bacaSet(db);
    const hak = await hakNilai(db, set, m, nim, s.nim);
    if (!hak.boleh) return res.status(200).json({ ok: false, kode: "bukan_pemegang", pemegang: hak.pemegang });
    const upd = await db
        .update(tpKiriman)
        .set({ terimaTelat: b.terima })
        .where(and(eq(tpKiriman.semester, set.semester), eq(tpKiriman.modul, m), eq(tpKiriman.nim, nim)))
        .returning({ id: tpKiriman.id });
    if (!upd.length) return tolak(res, "tidak_ada");
    // Refused: the TP scores 0 and the file stays as a record.
    await nolSemua(db, set, m, nim, s.nim, !b.terima);
    await writeAudit(s.nim, "tp_telat", { modul: m, nim, terima: b.terima });
    res.status(200).json({ ok: true });
}

/** "Pegang Kelompok Ini" : seats the presser as an accepted Volunteer on a free group for the module's
 *  practicum date, so its TP becomes theirs (pemegangTpKursi); Jadwal shows the seat like any accepted Sukarela. An
 *  accepted helper with no group only gains the group; any other row of theirs that date refuses (pegangTolak). Answers
 *  `baru` (a fresh row) for the undo, `lepas: true` with that `baru`: the fresh row goes, a helper's group is taken off. */
export async function handlePegang(req: ApiRequest, res: ApiResponse, s: SessionPayload) {
    const b = jsonBody(req);
    const modul = posIntTo(4, b.modul);
    const [hari, slot, nomor] = [b.hari, b.slot, b.nomor].map((x) =>
        typeof x === "number" && Number.isInteger(x) && x > 0 ? x : 0,
    );
    if (!modul || !hari || !slot || !nomor) return tolak(res, "format_salah");
    const me = await muatOrang(s.nim);
    if (!me) return tolak(res, "tanpa_hak", 403);
    if (me.status !== "aktif") return tolak(res, "orang_tidak_aktif");
    const db = getDb();
    const k = (await kursiModul(db, await bacaSet(db), modul)).find((x) => x.hari === hari && x.slot === slot);
    if (!k) return tolak(res, "tidak_ditemukan");
    const mine = and(
        eq(penugasanSlot.jadwalId, k.jadwalId),
        eq(penugasanSlot.tanggal, k.tanggal),
        eq(penugasanSlot.nim, me.nim),
    );
    if (b.lepas === true) {
        // Undo: only the presser's own seat on this group; a fresh Pegang row (sukarela, asked and confirmed by them) goes.
        const [row] = await db.select().from(penugasanSlot).where(mine).limit(1);
        if (!row || row.kelompokNomor !== nomor || row.status !== "diterima") return tolak(res, "tidak_ditemukan");
        const fresh =
            b.baru === true &&
            row.jenis === "sukarela" &&
            row.dimintaOleh === me.nim &&
            row.dikonfirmasiOleh === me.nim;
        if (fresh) await db.delete(penugasanSlot).where(eq(penugasanSlot.id, row.id));
        else await db.update(penugasanSlot).set({ kelompokNomor: null }).where(eq(penugasanSlot.id, row.id));
        await bayarUlangSlot(db, k.jadwalId, k.tanggal);
        await writeAudit(s.nim, "tp_pegang_lepas", {
            modul,
            jadwalId: k.jadwalId,
            tanggal: k.tanggal,
            nomor,
        });
        return res.status(200).json({ ok: true });
    }
    const { no, baru } = await db.transaction(async (tx) => {
        const taken = await seatTaken(tx, k.jadwalId, k.tanggal, nomor, me.nim);
        const [row] = await tx.select().from(penugasanSlot).where(mine).limit(1);
        const no = taken ? "sudah_dipegang" : pegangTolak(k, nomor, row);
        if (no) return { no, baru: false };
        if (row) await tx.update(penugasanSlot).set({ kelompokNomor: nomor }).where(eq(penugasanSlot.id, row.id));
        else
            await tx.insert(penugasanSlot).values({
                jadwalId: k.jadwalId,
                tanggal: k.tanggal,
                nim: me.nim,
                kelompokNomor: nomor,
                jenis: "sukarela",
                status: "diterima",
                dimintaOleh: me.nim,
                dikonfirmasiOleh: me.nim,
            });
        return { no: null, baru: !row };
    });
    if (no) return tolak(res, no);
    // A seat changed on a session that may have ended: Bayar recounts it, as Jadwal's simpanMinggu does.
    await bayarUlangSlot(db, k.jadwalId, k.tanggal);
    await writeAudit(s.nim, "tp_pegang", { modul, jadwalId: k.jadwalId, tanggal: k.tanggal, nomor });
    res.status(200).json({ ok: true, baru });
}
