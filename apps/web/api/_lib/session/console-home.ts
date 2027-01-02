/**
 * The Console home's data, in one call so
 * the page draws at once:
 *
 * GET  /api/session/beranda
 *   today (WIB) and its four slots from the schedule, each with its own or
 *   the default start window and its roster size; this Asisten's slots
 *   this week; the open modules; the active slides; the server's last Ready
 *   check; and the ended sessions where one of this Asisten's groups still
 *   has a Praktikan without all their scores.
 *   `jalan`, what each of today's slots ran (module,
 *   end, groups, attendance, scores sent of groups), and `belumKirim`, the
 *   groups this Asisten holds whose every Praktikan has scores but that
 *   were never sent with Kirim Nilai.
 *
 * POST /api/session/jendela { hari, slot, menit | null }
 *   a slot's own start window (5 to 30 minutes; null goes back to the
 *   default). The slot's own Asisten may set it, and so may anyone with
 *   the Jadwal right.
 */
import { diSlotMinggu, muatMinggu, muatPengaturanJendela } from "../schedule/week.js";
import { gantiKursi, kursiSaya, orangTanggal } from "../../../src/lib/schedule/week.js";
import { klpSlot } from "../schedule/module-pairing.js";
import { kunciSlot, modulHari, tolakOtomatis } from "../team/teaching-attendance.js";
import { muatNilaiBanner } from "../team/teaching-attendance-routes.js";
import { baseSlot } from "../../../src/lib/team/teaching-attendance.js";
import { totAktif } from "../../../src/lib/session/tot-setting.js";
import { and, asc, desc, eq, gt, gte, inArray, ne, sql } from "drizzle-orm";
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { jsonBody } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { getDb } from "../../../src/lib/db.js";
import { skemaBawaan } from "../../../src/lib/module/default-schematic.js";
import {
    denyut,
    hadirJam,
    jadwal,
    pengaturan,
    perintah,
    presentasi,
    skema,
    rosterSlot,
    server,
    sesi,
    sesiAnggota,
    sesiAsisten,
    kelompok,
    nilai,
    nilaiAbsen,
    nilaiKirim,
    percobaanMasuk,
} from "../../../src/lib/schema.js";
import { writeAudit } from "../../../src/lib/auth.js";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { boleh } from "../../../src/lib/rights.js";
import { hariIniWib } from "../../../src/lib/schedule/timetable.js";
import { hariDariTanggal, semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { getModulTerbuka } from "../../../src/lib/module/access.js";
import { bacaHasilSiap } from "../../../src/lib/pc/server-facts.js";
import { NILAI_KOMPONEN } from "../../../src/lib/scores/components.js";
import { JENDELA_MAX, JENDELA_MIN, jendelaValid } from "../../../src/lib/session/start-rules.js";

/** Ended sessions older than this no longer ask for scores on the home. */
const PERLU_NILAI_HARI = 21;

export async function handleBerandaGet(_req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const db = getDb();
    const tanggal = hariIniWib();
    const hari = hariDariTanggal(tanggal);
    const semester = semesterDariTanggal(tanggal);
    const saya = await muatOrang(session.nim);
    const kode = (saya?.kode ?? "").toUpperCase();

    const [minggu, [jendelaRow], terbuka, slides, srv, rosterHitung, skemaRows] = await Promise.all([
        db.select().from(jadwal).where(eq(jadwal.semester, semester)).orderBy(asc(jadwal.hari), asc(jadwal.slot)),
        db
            .select({ nilai: pengaturan.nilai })
            .from(pengaturan)
            .where(eq(pengaturan.kunci, "jendela_mulai_default"))
            .limit(1),
        getModulTerbuka(),
        db
            .select({ nama: presentasi.namaBerkas, jenis: presentasi.jenis, modul: presentasi.modul })
            .from(presentasi)
            .where(eq(presentasi.aktif, true))
            // The PDF first, like /api/presentasi/slides, so this names the deck
            // the Praktikan see.
            .orderBy(sql`case when ${presentasi.jenis} = 'berkas' then 0 else 1 end`),
        db.select({ id: server.id, nama: server.nama }).from(server).orderBy(asc(server.id)).limit(1),
        db
            .select({
                slot: rosterSlot.slot,
                kelompok: sql<number>`count(distinct ${rosterSlot.kelompokNomor})::int`,
                praktikan: sql<number>`count(*)::int`,
            })
            .from(rosterSlot)
            .where(and(eq(rosterSlot.semester, semester), eq(rosterSlot.hari, hari)))
            .groupBy(rosterSlot.slot),
        db.select({ modul: skema.modul, jenis: skema.jenis }).from(skema).where(eq(skema.aktif, true)),
    ]);

    // The server's last heartbeat and its last finished Ready check.
    let serverInfo: {
        id: number;
        nama: string;
        denyutPada: string | null;
        siap: { lulus: boolean; gagal: number; waktu: string | null } | null;
    } | null = null;
    if (srv[0]) {
        const [[beat], [cek]] = await Promise.all([
            db
                .select({ pada: denyut.pada })
                .from(denyut)
                .where(eq(denyut.serverId, srv[0].id))
                .orderBy(desc(denyut.pada))
                .limit(1),
            db
                .select({ keluaran: perintah.keluaran, selesaiPada: perintah.selesaiPada })
                .from(perintah)
                .where(
                    and(
                        eq(perintah.serverId, srv[0].id),
                        eq(perintah.aksi, "diag.siap"),
                        eq(perintah.status, "selesai"),
                    ),
                )
                .orderBy(desc(perintah.selesaiPada))
                .limit(1),
        ]);
        const hasil = bacaHasilSiap(cek?.keluaran);
        serverInfo = {
            // The Ready check links straight to this server.
            id: srv[0].id,
            nama: srv[0].nama,
            denyutPada: beat?.pada?.toISOString() ?? null,
            siap: hasil
                ? {
                      lulus: hasil.lulus,
                      gagal: hasil.gagal,
                      waktu: cek?.selesaiPada?.toISOString() ?? hasil.waktu,
                  }
                : null,
        };
    }

    // Sessions that still need scores: ended in the last three weeks, in a
    // group this Asisten holds, with a member still short of a score: the rule of
    // Kirim Nilai and Lupa Input Nilai (absent is done, L1 is the system's).
    const sejak = new Date(Date.now() - PERLU_NILAI_HARI * 86_400_000);
    const kurang = await db
        .select({
            sesiId: sesi.id,
            modul: sesi.modul,
            tanggal: sesi.tanggal,
            slot: sesi.slot,
            mulai: sesi.mulai,
            nomor: sesiAnggota.kelompokNomor,
            kelompokId: sesiAsisten.kelompokId,
            tanpaNilai: sql<number>`count(*) filter (where not exists (
        select 1 from ${nilaiAbsen} a where a.sesi_id = ${sesi.id} and a.nim = ${sesiAnggota.nim})
        and (select count(*) from ${nilai} n where n.sesi_id = ${sesi.id} and n.nim = ${sesiAnggota.nim}
          and n.komponen <> 'L1') < ${NILAI_KOMPONEN.length - 1})::int`,
        })
        .from(sesiAsisten)
        .innerJoin(sesi, eq(sesi.id, sesiAsisten.sesiId))
        .innerJoin(kelompok, eq(kelompok.id, sesiAsisten.kelompokId))
        .innerJoin(sesiAnggota, and(eq(sesiAnggota.sesiId, sesi.id), eq(sesiAnggota.kelompokNomor, kelompok.nomor)))
        .where(
            and(
                eq(sesiAsisten.asistenNim, session.nim),
                eq(sesi.status, "selesai"),
                ne(sesi.jenis, "tot"),
                gte(sesi.dibuatPada, sejak),
            ),
        )
        .groupBy(
            sesi.id,
            sesi.modul,
            sesi.tanggal,
            sesi.slot,
            sesi.mulai,
            sesiAnggota.kelompokNomor,
            sesiAsisten.kelompokId,
        )
        .orderBy(desc(sesi.tanggal), asc(sesiAnggota.kelompokNomor));
    const perluNilai: {
        sesiId: number;
        modul: number;
        tanggal: string;
        slot: number | null;
        mulai: string;
        kelompok: { nomor: number; tanpaNilai: number }[];
    }[] = [];
    for (const r of kurang) {
        if (r.tanpaNilai === 0) continue;
        let s = perluNilai.find((x) => x.sesiId === r.sesiId);
        if (!s) {
            s = {
                sesiId: r.sesiId,
                modul: r.modul,
                tanggal: r.tanggal,
                slot: r.slot,
                mulai: r.mulai,
                kelompok: [],
            };
            perluNilai.push(s);
        }
        s.kelompok.push({ nomor: r.nomor, tanpaNilai: r.tanpaNilai });
    }

    // Today's sessions per slot: what ran and how it went.
    const hariIniSesi = await db
        .select({
            id: sesi.id,
            slot: sesi.slot,
            modul: sesi.modul,
            status: sesi.status,
            selesaiPada: sesi.selesaiPada,
            jumlahKelompok: sesi.jumlahKelompok,
        })
        .from(sesi)
        .where(and(eq(sesi.tanggal, tanggal), ne(sesi.jenis, "tot"), ne(sesi.status, "batal")))
        .orderBy(asc(sesi.id));
    // The lab clock never starts a slot again after its session was cancelled (api/_lib/session/lab-clock.ts).
    const batal = await db
        .select({ slot: sesi.slot })
        .from(sesi)
        .where(and(eq(sesi.tanggal, tanggal), eq(sesi.jenis, "reguler"), eq(sesi.status, "batal")));
    // Sessions whose groups are stored after another's (src/lib/session/parallel.ts): pages take this off.
    const kelompokDari = await db
        .select({ id: sesi.id, dari: sesi.kelompokDari })
        .from(sesi)
        .where(and(gt(sesi.kelompokDari, 0), gte(sesi.dibuatPada, sejak)));
    const idsHariIni = hariIniSesi.map((x) => x.id);
    const [isiHariIni, hadirHariIni, kirimHariIni] = idsHariIni.length
        ? await Promise.all([
              db
                  .select({
                      sesiId: sesiAnggota.sesiId,
                      kelompok: sql<number>`count(distinct ${sesiAnggota.kelompokNomor})::int`,
                      orang: sql<number>`count(*)::int`,
                  })
                  .from(sesiAnggota)
                  .where(inArray(sesiAnggota.sesiId, idsHariIni))
                  .groupBy(sesiAnggota.sesiId),
              db
                  .select({
                      sesiId: percobaanMasuk.sesiId,
                      n: sql<number>`count(distinct ${percobaanMasuk.nim})::int`,
                  })
                  .from(percobaanMasuk)
                  .where(
                      and(
                          inArray(percobaanMasuk.sesiId, idsHariIni),
                          eq(percobaanMasuk.jenis, "praktikan"),
                          eq(percobaanMasuk.berhasil, true),
                      ),
                  )
                  .groupBy(percobaanMasuk.sesiId),
              db
                  .select({ sesiId: nilaiKirim.sesiId, n: sql<number>`count(*)::int` })
                  .from(nilaiKirim)
                  .where(inArray(nilaiKirim.sesiId, idsHariIni))
                  .groupBy(nilaiKirim.sesiId),
          ])
        : [[], [], []];
    const jalan: Record<
        number,
        {
            sesiId: number;
            modul: number;
            status: string;
            selesaiPada: string | null;
            kelompok: number;
            hadir: number;
            orang: number;
            kirim: number;
        }
    > = {};
    for (const x of hariIniSesi) {
        if (x.slot === null || (x.status !== "berjalan" && x.status !== "selesai")) continue;
        const isi = isiHariIni.find((r) => r.sesiId === x.id);
        jalan[x.slot] = {
            sesiId: x.id,
            modul: x.modul,
            status: x.status,
            selesaiPada: x.selesaiPada?.toISOString() ?? null,
            kelompok: isi?.kelompok ?? x.jumlahKelompok,
            hadir: hadirHariIni.find((r) => r.sesiId === x.id)?.n ?? 0,
            orang: isi?.orang ?? 0,
            kirim: kirimHariIni.find((r) => r.sesiId === x.id)?.n ?? 0,
        };
    }

    // My groups with every Praktikan scored but never sent (Kirim Nilai).
    const kurangSet = new Set(kurang.filter((r) => r.tanpaNilai > 0).map((r) => `${r.sesiId}.${r.nomor}`));
    const terkirim = await db
        .select({ sesiId: nilaiKirim.sesiId, nomor: nilaiKirim.kelompokNomor })
        .from(nilaiKirim)
        .innerJoin(sesi, eq(sesi.id, nilaiKirim.sesiId))
        .where(gte(sesi.dibuatPada, sejak));
    const kirimSet = new Set(terkirim.map((r) => `${r.sesiId}.${r.nomor}`));
    const belumKirim: {
        sesiId: number;
        modul: number;
        tanggal: string;
        slot: number | null;
        kelompok: { nomor: number; id: number }[];
    }[] = [];
    for (const r of kurang) {
        const k = `${r.sesiId}.${r.nomor}`;
        if (kurangSet.has(k) || kirimSet.has(k)) continue;
        let s = belumKirim.find((x) => x.sesiId === r.sesiId);
        if (!s) {
            s = { sesiId: r.sesiId, modul: r.modul, tanggal: r.tanggal, slot: r.slot, kelompok: [] };
            belumKirim.push(s);
        }
        if (!s.kelompok.some((g) => g.nomor === r.nomor)) s.kelompok.push({ nomor: r.nomor, id: r.kelompokId });
    }

    // Lupa Input Nilai: my groups sent but not saved in SeeLabs, my
    // missed records, and the open groups of sessions I am PJ of today.
    const tagih = await muatNilaiBanner(db, session.nim, new Date(), true);
    const belumSimpan = (tagih?.saya ?? []).filter((g) => g.terkirim && !g.tersimpan);

    const roster = Object.fromEntries(rosterHitung.map((r) => [r.slot, r]));
    // Decks are per module: the one that counts is today's
    // module (its TP week, a postponed week left out) when it is open, else
    // the latest open module's (Module 2 opened early read as
    // this week's while Module 1 was still taught).
    const hariModul = await modulHari(db, tanggal);
    const modulKini =
        hariModul && terbuka.includes(hariModul) ? hariModul : terbuka.length ? Math.max(...terbuka) : null;
    const slide = slides.find((d) => d.modul === modulKini);
    // Each slot's next date this week (today's for today's slots): the
    // pairing (its module's while the semester pairs per module) with that
    // date's izin, covers and volunteers.
    const slotKini = minggu.filter((j) => j.hari === hari);
    const kunci = slotKini.map((j) => kunciSlot(j.id, tanggal));
    // When each of today's slots starts by itself (api/_lib/session/lab-clock.ts): its shift for the date, else its base clock, and the clock's refusal.
    const [kursiMinggu, klpOf, modeTot, geser, tolak] = await Promise.all([
        muatMinggu(db, minggu, tanggal),
        klpSlot(db, semester),
        totAktif(),
        kunci.length
            ? db
                  .select({ kunci: hadirJam.kunci, menit: hadirJam.baseMenit })
                  .from(hadirJam)
                  .where(inArray(hadirJam.kunci, kunci))
            : [],
        Promise.all(kunci.map((k) => tolakOtomatis(db, k, tanggal))),
    ]);
    res.status(200).json({
        ok: true,
        tanggal,
        hari,
        semester,
        jendelaDefault: jendelaValid(jendelaRow?.nilai),
        modulHari: hariModul,
        modeTot,
        hariIni: slotKini.map((j, i) => {
            const m = kursiMinggu.get(j.id)!;
            const bantu = [...orangTanggal(m.kursi, m.tugas)].filter((k) => !m.kursi.some((x) => x.kode === k));
            return {
                slot: j.slot,
                kelas: j.kelas,
                status: m.status,
                // One code per group today ("" for an open seat), then helpers.
                asisten: m.kursi.map((x) => x.kode ?? ""),
                bantu,
                // Who is there only as a cover today, as what, for whom.
                ganti: Object.fromEntries([
                    ...m.kursi.flatMap((x) => {
                        const g = gantiKursi(x);
                        return g && x.kode ? [[x.kode, g]] : [];
                    }),
                    ...bantu.map((k) => [k, { jenis: "sukarela", untuk: null }]),
                ]),
                izin: m.izin.filter((x) => x.status !== "dibatalkan").map((x) => x.kode),
                pengganti: j.pengganti,
                jumlahKelompok: j.jumlahKelompok,
                jendelaMulaiMenit: j.jendelaMulaiMenit,
                jendelaDiaturOleh: j.jendelaDiaturOleh,
                roster: roster[j.slot] ?? { kelompok: 0, praktikan: 0 },
                otomatis: {
                    menit: geser.find((g) => g.kunci === kunci[i])?.menit ?? baseSlot(tanggal, j.slot),
                    tolak: batal.some((x) => x.slot === j.slot) ? "dibatalkan" : (tolak[i]?.kode ?? null),
                },
            };
        }),
        // My slots this week: my own (each seat as it stands that date) and
        // any I cover or help on that date, each marked.
        mingguSaya: minggu
            .filter((j) => j.status === "aktif")
            .flatMap((j) => {
                const m = kursiMinggu.get(j.id);
                const tetap = j.asisten.some((k) => k.toUpperCase() === kode);
                const bantu = !!m && orangTanggal(m.kursi, m.tugas).has(kode);
                if (!tetap && !bantu) return [];
                const kursi = kursiSaya(m?.kursi ?? [], kode);
                return [
                    {
                        hari: j.hari,
                        slot: j.slot,
                        kelas: j.kelas,
                        kelompok: kursi.map((k) => k.nomor),
                        // Each of those groups' SeeLabs KLP (null when not matched yet).
                        klp: kursi.map((k) => klpOf[`${j.hari}-${j.slot}`]?.[String(k.nomor)] ?? null),
                        kursi,
                        // Not on the slot's semester list: there only as a cover or helper.
                        ganti: !tetap,
                        status: m?.status ?? j.status,
                    },
                ];
            }),
        terbuka,
        // The module Start picks first.
        modulKini,
        presentasiAktif: slide ? { nama: slide.nama, jenis: slide.jenis } : null,
        // The latest open module's schematic: an uploaded image, else the
        // built-in one (Module 4 has none), and whether a link is active.
        skemaAktif: modulKini
            ? {
                  modul: modulKini,
                  gambar: skemaRows.some((r) => r.modul === modulKini && r.jenis === "berkas")
                      ? "unggahan"
                      : skemaBawaan(modulKini)
                        ? "bawaan"
                        : null,
                  tautan: skemaRows.some((r) => r.modul === modulKini && r.jenis === "tautan"),
              }
            : null,
        server: serverInfo,
        perluNilai,
        kelompokDari: Object.fromEntries(kelompokDari.map((x) => [x.id, x.dari])),
        jalan,
        belumKirim,
        belumSimpan,
        lupa: tagih?.lupa ?? [],
        pjBelum: tagih?.pj ?? [],
        batasNilai: tagih?.batas ?? null,
    });
}

export async function handleJendelaPost(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const hari = Number(body.hari);
    const slot = Number(body.slot);
    const menit = body.menit === null ? null : Number(body.menit);
    if (
        !Number.isInteger(hari) ||
        hari < 1 ||
        hari > 6 ||
        ![1, 2, 3, 4].includes(slot) ||
        (menit !== null && (!Number.isInteger(menit) || menit < JENDELA_MIN || menit > JENDELA_MAX))
    ) {
        return res.status(200).json({ ok: false, kode: "format_salah" });
    }
    const db = getDb();
    const semester = semesterDariTanggal(hariIniWib());
    const [row] = await db
        .select()
        .from(jadwal)
        .where(and(eq(jadwal.semester, semester), eq(jadwal.hari, hari), eq(jadwal.slot, slot)))
        .limit(1);
    if (!row) return res.status(200).json({ ok: false, kode: "tidak_ditemukan" });
    const orang = await muatOrang(session.nim);
    const m = (await muatMinggu(db, [row])).get(row.id);
    const diSlot = !!orang && diSlotMinggu(row, m, orang.kode);
    if (!orang || (!diSlot && !boleh(orang, "jadwal"))) {
        return res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "jadwal" });
    }
    // The slot's own Asisten stay inside the bounds from Schedule Settings.
    if (menit !== null && !boleh(orang, "jadwal")) {
        const b = await muatPengaturanJendela(db);
        if (menit < b.min || menit > b.max) return res.status(200).json({ ok: false, kode: "di_luar_batas", batas: b });
    }
    await db
        .update(jadwal)
        .set({ jendelaMulaiMenit: menit, jendelaDiaturOleh: menit === null ? null : session.nim })
        .where(eq(jadwal.id, row.id));
    await writeAudit(session.nim, "jadwal_jendela", { hari, slot, menit });
    res.status(200).json({ ok: true });
}
