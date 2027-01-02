/**
 * The SeeLabs robot as an Asisten sees it: /api/session/robot. The rules live in src/lib/seelabs/robot.ts.
 *
 * GET  ?kunci=1      the approved PC key the browser seals a password to
 * GET  (none)        my connection, plus my latest jobs
 * GET  ?sesiId=      the robot's state for each group of a session
 * GET  ?baca=        the read-back's state for each group of a session
 * GET  ?sumber=1     Periksa SeeLabs (Pencipta, Admin): switch, keys, accounts, log, Cocokkan Nilai
 * POST { aksi: "hubung", segel, sidik, bawaan }   connect my account (then an uji)
 * POST { aksi: "putus" }                           forget my seal and my waiting jobs
 * POST { aksi: "uji" }                             sign in again to check
 * POST { aksi: "ulang", tugasId }                  run a failed job again
 * POST { aksi: "token", tugasId, token }           a Token Khusus for a butuh_token job
 * POST { aksi: "kelompok" }                        pull the KLP list with my account
 * POST { aksi: "jaga" }                            register my missing Input Jaga slots
 * POST { aksi: "periksa", semua? }                 Periksa Sekarang: read SeeLabs back now
 * POST { aksi: "kirim_ulang", sesiId, kelompok }   Kirim Ulang ke SeeLabs (the scorer, Admin)
 * POST { aksi: "robot", nyala }                    the kill switch       (Pencipta, Admin)
 * POST { aksi: "kunci", setujui: sidik }           approve the PC's key  (Pencipta, Admin)
 * POST { aksi: "alamat", alamat }                  kampus or athena      (Pencipta, Admin)
 * POST { aksi: "sufiks", sufiks }                  the Laboran default's suffix (Pencipta, Admin)
 *
 * The seal arrives RSA-OAEP-3072 to the PC's key and is kept wrapped again with AES-256-GCM (shared/secrets.ts); it is
 * unwrapped only into the PC's job.
 */
// ===== Imports =====

import { and, asc, desc, eq, isNotNull, ne, or } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { boleh, bolehPenuh } from "../../../src/lib/rights.js";
import { asisten, seelabsAkses, seelabsEkspor, seelabsTugas, server } from "../../../src/lib/schema.js";
import {
    ALAMAT_SEELABS,
    bacaInfoSeelabs,
    gagalBasi,
    KUNCI_ROBOT,
    ringkasBukti,
    sufiksSah,
    type AlamatSeelabs,
    type KelompokTarik,
    type KunciRobot,
} from "../../../src/lib/seelabs/robot.js";
import { siarkan } from "../shared/broadcast.js";
import { jsonBody, posInt, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import { LABEL_SEGEL } from "../shared/secrets-rekey.js";
import { bungkus } from "../shared/secrets.js";
import { tulisSet } from "../tp/stored-settings.js";
import { muatSeelabs } from "./export.js";
import { akunAktif, akunUntukPeriksa, antreBaca } from "./readback-queue.js";
import { bacaanSesi, bacaku, bacaSesi, cocokSemester } from "./readback-views.js";
import { antreJaga } from "./robot-duty.js";
import { aksesDari, akunMasihSah, antre, antreNilai, aturanRobot, bacaKunci, pindahAkun } from "./robot-queue.js";

// ===== Helpers =====

async function pengelolaRobot(nim: string): Promise<boolean> {
    const o = await muatOrang(nim);
    return !!o && bolehPenuh(o, "full");
}

function ringkasTugas(t: typeof seelabsTugas.$inferSelect) {
    return {
        id: t.id,
        jenis: t.jenis,
        akun: t.akunNim,
        sesiId: t.sesiId,
        kelompok: t.kelompokNomor,
        klp: t.klp,
        status: t.status,
        percobaan: t.percobaan,
        galat: t.galatKode,
        rinci: t.galatRinci,
        bukti: ringkasBukti(t.bukti),
        dibuat: t.dibuat.toISOString(),
        jalanPada: t.jalanPada.toISOString(),
        selesai: t.selesai?.toISOString() ?? null,
    };
}

// ===== Handlers =====

export async function handleRobotGet(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const db = getDb();
    const aturan = await aturanRobot(db);

    if (req.query.kunci) {
        // Only an approved key is ever offered for sealing.
        res.status(200).json(
            aturan.kunci
                ? { ok: true, spki: aturan.kunci.spki, sidik: aturan.kunci.sidik, sufiks: aturan.sufiks }
                : { ok: false, kode: "kunci_belum_disetujui" },
        );
        return;
    }

    if (req.query.kelompok) {
        // The last KLP pull, for Cocokkan KLP (names and NIMs only).
        const tarik = await bacaKunci<{ pada?: string; kelompok?: Record<string, KelompokTarik[]> }>(
            db,
            KUNCI_ROBOT.kelompok,
        );
        res.status(200).json({ ok: true, pada: tarik?.pada ?? null, kelompok: tarik?.kelompok ?? null });
        return;
    }

    const baca = posInt(req.query.baca);
    if (baca) {
        // The read-back's state per group of one session.
        res.status(200).json({ ok: true, kelompok: await bacaSesi(db, baca) });
        return;
    }

    const sesiId = posInt(req.query.sesiId);
    if (sesiId) {
        const rows = await db
            .select()
            .from(seelabsTugas)
            .where(and(eq(seelabsTugas.sesiId, sesiId), eq(seelabsTugas.jenis, "nilai")))
            .orderBy(desc(seelabsTugas.id));
        // The newest save of each group: a failure older than it is history
        const simpan = await db
            .select({ nomor: seelabsEkspor.kelompokNomor, pada: seelabsEkspor.disimpanPada })
            .from(seelabsEkspor)
            .where(and(eq(seelabsEkspor.sesiId, sesiId), isNotNull(seelabsEkspor.disimpanPada)));
        const terbaru = new Map<number, Date>();
        for (const s of simpan) if (s.pada && (terbaru.get(s.nomor) ?? 0) < s.pada) terbaru.set(s.nomor, s.pada);
        res.status(200).json({
            ok: true,
            nyala: aturan.nyala && !!aturan.kunci,
            tugas: rows.filter((t) => !gagalBasi(t, terbaru)).map(ringkasTugas),
        });
        return;
    }

    if (req.query.sumber) {
        if (!(await pengelolaRobot(session.nim))) {
            res.status(403).json({ ok: false, kode: "bukan_pengelola" });
            return;
        }
        const servers = await db
            .select({
                id: server.id,
                nama: server.nama,
                info: server.infoSistem,
                pada: server.infoSistemPada,
            })
            .from(server);
        const kunciPc = servers
            .map((s) => ({
                serverId: s.id,
                nama: s.nama,
                info: bacaInfoSeelabs(s.info),
                protokol: (s.info as { protokol?: number } | null)?.protokol ?? null,
                pada: s.pada?.toISOString() ?? null,
            }))
            .filter((s) => s.info);
        const akun = await db
            .select({
                nim: asisten.nim,
                kode: asisten.kode,
                nama: asisten.nama,
                status: seelabsAkses.status,
                galat: seelabsAkses.galat,
                bawaan: seelabsAkses.bawaan,
                berhasil: seelabsAkses.berhasilPada,
            })
            .from(asisten)
            .leftJoin(seelabsAkses, eq(seelabsAkses.nim, asisten.nim))
            .where(eq(asisten.status, "aktif"))
            .orderBy(asc(asisten.kode));
        // Reads run every few minutes: only a failed one belongs in the log.
        const log = await db
            .select()
            .from(seelabsTugas)
            .where(or(ne(seelabsTugas.jenis, "baca"), eq(seelabsTugas.status, "gagal")))
            .orderBy(desc(seelabsTugas.id))
            .limit(60);
        const tarik = await bacaKunci<{ pada?: string; oleh?: string }>(db, KUNCI_ROBOT.kelompok);
        res.status(200).json({
            ok: true,
            nyala: aturan.nyala,
            alamat: aturan.alamat,
            sufiks: aturan.sufiks,
            kunci: aturan.kunci
                ? {
                      serverId: aturan.kunci.serverId,
                      sidik: aturan.kunci.sidik,
                      oleh: aturan.kunci.oleh,
                      pada: aturan.kunci.pada,
                  }
                : null,
            kunciPc: kunciPc.map((k) => ({
                serverId: k.serverId,
                nama: k.nama,
                sidik: k.info!.sidik,
                jangkau: k.info!.jangkau ?? null,
                protokol: k.protokol,
                pada: k.pada,
            })),
            akun,
            tarik: tarik ? { pada: tarik.pada ?? null, oleh: tarik.oleh ?? null } : null,
            log: log.map(ringkasTugas),
            // Periksa SeeLabs › Cocokkan Nilai
            cocok: await cocokSemester(db),
        });
        return;
    }

    const akses = await aksesDari(db, session.nim);
    const [orang] = await db
        .select({ akun: asisten.seelabsAkun })
        .from(asisten)
        .where(eq(asisten.nim, session.nim))
        .limit(1);
    const tugas = await db
        .select()
        .from(seelabsTugas)
        // The robot's reads are not the Asisten's jobs; they show as the read-back panels.
        .where(
            and(
                or(eq(seelabsTugas.akunNim, session.nim), eq(seelabsTugas.oleh, session.nim)),
                ne(seelabsTugas.jenis, "baca"),
            ),
        )
        .orderBy(desc(seelabsTugas.id))
        .limit(20);
    res.status(200).json({
        ok: true,
        nyala: aturan.nyala,
        kunci: aturan.kunci ? { sidik: aturan.kunci.sidik, serverId: aturan.kunci.serverId } : null,
        pengguna: orang?.akun || session.nim,
        akses: akses
            ? {
                  status: akses.status,
                  bawaan: akses.bawaan,
                  galat: akses.galat,
                  kunciSama: !!aturan.kunci && akses.sidikKunci === aturan.kunci.sidik,
                  dibuatPada: akses.dibuatPada.toISOString(),
                  diujiPada: akses.diujiPada?.toISOString() ?? null,
                  berhasilPada: akses.berhasilPada?.toISOString() ?? null,
              }
            : null,
        tugas: tugas.map(ringkasTugas),
        bacaku: await bacaku(db, session.nim),
    });
}

export async function handleRobotPost(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const aksi = typeof body.aksi === "string" ? body.aksi : "";
    const db = getDb();
    const aturan = await aturanRobot(db);
    const jawab = (isi: Record<string, unknown>) => res.status(200).json(isi);

    if (aksi === "hubung") {
        const segel = typeof body.segel === "string" ? body.segel : "";
        // 3072-bit RSA gives 384 bytes, 512 base64 characters.
        if (!aturan.kunci) return jawab({ ok: false, kode: "kunci_belum_disetujui" });
        if (body.sidik !== aturan.kunci.sidik) return jawab({ ok: false, kode: "kunci_berubah" });
        if (!/^[A-Za-z0-9+/]{510,700}={0,2}$/.test(segel)) return jawab({ ok: false, kode: "format_salah" });
        const nilai = {
            segel: bungkus(segel, session.nim, LABEL_SEGEL),
            sidikKunci: aturan.kunci.sidik,
            status: "menunggu_uji" as const,
            bawaan: body.bawaan === true,
            galat: null,
            jagaSidik: null,
            dibuatPada: new Date(),
        };
        await db
            .insert(seelabsAkses)
            .values({ nim: session.nim, ...nilai })
            .onConflictDoUpdate({ target: seelabsAkses.nim, set: nilai });
        // Jobs that failed on the old password may run again with the new one.
        await db
            .update(seelabsTugas)
            .set({ status: "batal" })
            .where(and(eq(seelabsTugas.akunNim, session.nim), eq(seelabsTugas.status, "antre")));
        const id = await antre(db, { jenis: "uji", akunNim: session.nim, oleh: session.nim });
        await writeAudit(session.nim, "seelabs_hubung", {
            bawaan: nilai.bawaan,
            sidik: aturan.kunci.sidik,
        });
        jawab({ ok: true, tugas: id });
        await siarkan(["seelabs"]);
        return;
    }

    if (aksi === "putus") {
        await db.delete(seelabsAkses).where(eq(seelabsAkses.nim, session.nim));
        await db
            .update(seelabsTugas)
            .set({ status: "batal", token: null })
            .where(and(eq(seelabsTugas.akunNim, session.nim), eq(seelabsTugas.status, "antre")));
        await writeAudit(session.nim, "seelabs_putus", {});
        jawab({ ok: true });
        await siarkan(["seelabs"]);
        return;
    }

    if (aksi === "uji" || aksi === "kelompok" || aksi === "jaga") {
        const akses = await aksesDari(db, session.nim);
        if (!akses) return jawab({ ok: false, kode: "akun_belum_terhubung" });
        if (aksi === "uji")
            return jawab({
                ok: true,
                tugas: await antre(db, { jenis: "uji", akunNim: session.nim, oleh: session.nim }),
            });
        if (akses.status !== "aktif") return jawab({ ok: false, kode: "akun_belum_terhubung" });
        if (aksi === "kelompok")
            return jawab({
                ok: true,
                tugas: await antre(db, {
                    jenis: "kelompok",
                    akunNim: session.nim,
                    oleh: session.nim,
                    isi: { praktikum: [237, 238] },
                }),
            });
        const r = await antreJaga(db, session.nim, session.nim, true);
        jawab({ ok: true, ...r });
        await siarkan(["seelabs"]);
        return;
    }

    if (aksi === "periksa") {
        // Periksa Sekarang: my account and the lenders' my groups went through,
        // plus the accounts and module of the session it was pressed on (an older
        // session's module is outside the usual 7 days); every account and the
        // whole semester for whoever sees Bayar's Admin cards.
        const o = await muatOrang(session.nim);
        const semua = body.semua === true && !!o && (bolehPenuh(o, "full") || boleh(o, "tim"));
        const dari = !semua && posInt(body.sesiId) ? await bacaanSesi(db, posInt(body.sesiId)!) : null;
        const akun = semua
            ? await akunAktif(
                  db,
                  (await db.select({ nim: seelabsAkses.nim }).from(seelabsAkses)).map((r) => r.nim),
              )
            : await akunAktif(db, [...new Set([...(await akunUntukPeriksa(db, session.nim)), ...(dari?.akun ?? [])])]);
        const tugas: number[] = [];
        for (const nim of akun) {
            const id = await antreBaca(db, nim, session.nim, { semua, tambah: dari?.modul });
            if (id) tugas.push(id);
        }
        if (tugas.length) await siarkan(["seelabs"]);
        return jawab({ ok: true, tugas });
    }

    if (aksi === "kirim_ulang") {
        // Kirim Ulang ke SeeLabs: IRIS's values go again, even when marked saved.
        const sesi = posInt(body.sesiId);
        const nomor = posInt(body.kelompok);
        if (!sesi || !nomor) return jawab({ ok: false, kode: "format_salah" });
        const data = await muatSeelabs(db, sesi);
        const g = data?.kelompok.find((x) => x.nomor === nomor);
        if (!g) return jawab({ ok: false, kode: "tidak_ada" });
        if (g.penilai !== session.nim && !(await pengelolaRobot(session.nim))) {
            res.status(403).json({ ok: false, kode: "bukan_penilai" });
            return;
        }
        return jawab({ ok: true, ...(await antreNilai(db, sesi, nomor, session.nim, 0, true)) });
    }

    if (aksi === "ulang" || aksi === "token") {
        const id = posInt(body.tugasId);
        const [t] = id ? await db.select().from(seelabsTugas).where(eq(seelabsTugas.id, id)).limit(1) : [];
        if (!t || t.status !== "gagal") return jawab({ ok: false, kode: "tugas_tidak_ada" });
        const pengelola = await pengelolaRobot(session.nim);
        if (t.akunNim !== session.nim && t.oleh !== session.nim && !pengelola) {
            res.status(403).json({ ok: false, kode: "bukan_pemilik" });
            return;
        }
        // The group changed hands: its save goes again through the account it
        // has now, never the old one.
        if (!(await akunMasihSah(db, t))) {
            const hasil = await pindahAkun(db, t, session.nim);
            await siarkan(["seelabs"]);
            return jawab(hasil.antre ? { ok: true, tugas: hasil.tugas[0] } : { ok: false, kode: hasil.alasan });
        }
        let token: string | null = null;
        if (aksi === "token") {
            token = typeof body.token === "string" ? body.token.trim() : "";
            if (!/^[A-Za-z0-9-]{3,40}$/.test(token)) return jawab({ ok: false, kode: "format_salah" });
        }
        // The same job again, fresh; a score edit since would have queued its own already.
        const baru = await antre(db, {
            jenis: t.jenis,
            akunNim: t.akunNim,
            oleh: session.nim,
            isi: t.isi,
            sesiId: t.sesiId,
            kelompokNomor: t.kelompokNomor,
            klp: t.klp,
            sidik: t.sidik,
        });
        if (token) await db.update(seelabsTugas).set({ token }).where(eq(seelabsTugas.id, baru));
        await db.update(seelabsTugas).set({ status: "batal" }).where(eq(seelabsTugas.id, t.id));
        jawab({ ok: true, tugas: baru });
        await siarkan(["seelabs"]);
        return;
    }

    if (aksi === "robot" || aksi === "kunci" || aksi === "alamat" || aksi === "sufiks") {
        if (!(await pengelolaRobot(session.nim))) {
            res.status(403).json({ ok: false, kode: "bukan_pengelola" });
            return;
        }
        if (aksi === "robot") {
            const nyala = body.nyala === true;
            await tulisSet(db, KUNCI_ROBOT.robot, { nyala }, session.nim);
            await writeAudit(session.nim, "seelabs_robot", { nyala });
        } else if (aksi === "alamat") {
            if (!ALAMAT_SEELABS.includes(body.alamat as AlamatSeelabs))
                return jawab({ ok: false, kode: "format_salah" });
            await tulisSet(db, KUNCI_ROBOT.alamat, body.alamat, session.nim);
            await writeAudit(session.nim, "seelabs_robot", { alamat: body.alamat });
        } else if (aksi === "sufiks") {
            // Only the suffix's shape is checked; connected accounts keep their seal.
            if (!sufiksSah(body.sufiks)) return jawab({ ok: false, kode: "format_salah" });
            await tulisSet(db, KUNCI_ROBOT.sufiks, { sufiks: body.sufiks }, session.nim);
            await writeAudit(session.nim, "seelabs_robot", { sufiks: true });
        } else {
            // Approving a key: the PC that reports exactly this fingerprint.
            const sidik = typeof body.setujui === "string" ? body.setujui : "";
            const servers = await db.select({ id: server.id, info: server.infoSistem }).from(server);
            const cocok = servers
                .map((s) => ({ id: s.id, info: bacaInfoSeelabs(s.info) }))
                .find((s) => s.info?.sidik === sidik);
            if (!cocok?.info) return jawab({ ok: false, kode: "kunci_tidak_ada" });
            const lama = aturan.kunci;
            const kunci: KunciRobot = {
                serverId: cocok.id,
                spki: cocok.info.spki,
                sidik,
                oleh: session.nim,
                pada: new Date().toISOString(),
            };
            await tulisSet(db, KUNCI_ROBOT.kunci, kunci, session.nim);
            // Every seal made for another key is useless now; its owner connects again.
            if (!lama || lama.sidik !== sidik)
                await db.update(seelabsAkses).set({ status: "kunci_lain" }).where(ne(seelabsAkses.sidikKunci, sidik));
            await writeAudit(session.nim, "seelabs_kunci", {
                serverId: cocok.id,
                sidik,
                lama: lama?.sidik ?? null,
            });
        }
        jawab({ ok: true });
        await siarkan(["seelabs"]);
        return;
    }

    res.status(400).json({ ok: false, kode: "format_salah" });
}
