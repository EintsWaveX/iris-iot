/**
 * The controls of a running session. Each change leaves one line in the session's incident log (incident-log.ts).
 *
 * POST durasi     { menit, sesiId? }  extend or shorten: 15 minutes from now at the least, 150 at most
 * POST siarkan    { pesan }           set or clear the broadcast
 * POST catatan    { sesiId, kelompokId, catatan, peran }  a group's note and role
 * POST kit        { sesiId, kembali, rusak }  how many kits came back, and how many broken
 * POST end        end the running session
 * POST cancel     { sesiId }          mark a session "batal", freeing its slot
 * POST lanjutkan  { sesiId }          reopen an ended session until 150 minutes after its start
 */
// ===== Imports =====

import { and, eq, sql } from "drizzle-orm";
import { writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { durasiSesi, SESI_CAP_DETIK, SESI_CAP_MENIT } from "../../../src/lib/schedule/timetable.js";
import { sesi, sesiKejadian, sesiKelompok } from "../../../src/lib/schema.js";
import { caraLanjut, pulihkanRoster, rentangKelompok } from "../../../src/lib/session/parallel.js";
import { currentSesi, serahkanRentang, sesiBerjalanSemua } from "../../../src/lib/session/sessions.js";
import { bacaDurasiBaru, durasiPalingPendek } from "../../../src/lib/session/start-rules.js";
import { totAktif } from "../../../src/lib/session/tot-setting.js";
import { tutupPerburuan } from "../hunt/hunt-switch.js";
import { jsonBody, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { kembalikanPindahan } from "./attendance.js";
import { catatKejadian } from "./incident-log.js";
import { salinRosterKeSesi } from "./roster.js";
import { KUNCI_MULAI } from "./start.js";

// ===== Constants =====

const PESAN_MAX_LEN = 200;

const CATATAN_MAX_LEN = 300;

const PERAN_VALID = new Set(["beacon", "hunter"]);

// ===== Helpers =====

/** An order from a page that names its session (`sesiId`) is never carried out on another one that runs by now. */
export const sesiLain = (sesiId: unknown, running: { id: number }) =>
    sesiId !== undefined && Number(sesiId) !== running.id;

// ===== Handlers =====

export async function handleDurasi(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const running = await currentSesi();
    if (!running || sesiLain(jsonBody(req).sesiId, running)) {
        res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
        return;
    }
    const mulai = (running.mulaiPada ?? running.dibuatPada).getTime();
    const berjalan = (Date.now() - mulai) / 60_000;
    const dari = durasiSesi(running);
    // A page that adds minutes says to what (`dari`): a length somebody changed meanwhile is not cut back.
    const dariHalaman = jsonBody(req).dari;
    if (dariHalaman !== undefined && dariHalaman !== dari) {
        res.status(200).json({ ok: false, kode: "durasi_berubah" });
        return;
    }
    const ke = bacaDurasiBaru(jsonBody(req).menit, berjalan);
    if (ke === null) {
        res.status(200).json({
            ok: false,
            kode: "durasi_salah",
            paling: { pendek: durasiPalingPendek(berjalan), panjang: 150 },
        });
        return;
    }
    if (ke === dari) {
        res.status(200).json({ ok: true, durasiMenit: dari });
        return;
    }
    const db = getDb();
    await db.update(sesi).set({ durasiMenit: ke }).where(eq(sesi.id, running.id));
    await db
        .insert(sesiKejadian)
        .values({ sesiId: running.id, jenis: "durasi", detail: { dari, ke }, aktorNim: session.nim });
    await writeAudit(session.nim, "sesi_durasi", { sesiId: running.id, dari, ke });
    res.status(200).json({ ok: true, durasiMenit: ke });
}

/** The hand-over's "Papan dan kit" count: kits back and broken, out of one
 *  per group. Any Asisten may set it for a session that ran today. */
export async function handleKit(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const sesiId = Number(body.sesiId);
    const kembali = Number(body.kembali);
    const rusak = Number(body.rusak);
    if (!Number.isInteger(sesiId) || sesiId <= 0) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const db = getDb();
    const [row] = await db
        .select({ id: sesi.id, status: sesi.status, jumlahKelompok: sesi.jumlahKelompok })
        .from(sesi)
        .where(eq(sesi.id, sesiId))
        .limit(1);
    if (!row || row.status === "batal" || row.status === "terjadwal") {
        res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
        return;
    }
    const total = row.jumlahKelompok;
    const ok = (n: number) => Number.isInteger(n) && n >= 0 && n <= total;
    if (!ok(kembali) || !ok(rusak)) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const kit = { kembali, rusak, total, oleh: session.nim, pada: new Date().toISOString() };
    await db.update(sesi).set({ kit }).where(eq(sesi.id, sesiId));
    await writeAudit(session.nim, "sesi_kit", { sesiId, kembali, rusak, total });
    res.status(200).json({ ok: true, kit });
}

export async function handleCancel(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const sesiId = Number(body.sesiId);
    if (!Number.isInteger(sesiId) || sesiId <= 0) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }

    const db = getDb();
    const [row] = await db
        .select({ status: sesi.status, modul: sesi.modul })
        .from(sesi)
        .where(eq(sesi.id, sesiId))
        .limit(1);
    if (!row) {
        res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
        return;
    }
    if (row.status === "selesai" || row.status === "batal") {
        res.status(200).json({ ok: false, kode: "sudah_selesai" });
        return;
    }

    await db.update(sesi).set({ status: "batal" }).where(eq(sesi.id, sesiId));
    await catatKejadian(sesiId, "batal", {}, session.nim);
    await kembalikanPindahan(sesiId, "pulih");
    await writeAudit(session.nim, "sesi_batal", { sesiId });

    // Same as handleEnd: a cancelled Module 4 session closes its hunt, so the
    // hotspot and the scoreboard never outlive it.
    if (row.status === "berjalan") {
        await tutupPerburuan(sesiId, row.modul, session.nim);
    }
    res.status(200).json({ ok: true });
}

export async function handleEnd(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const running = await currentSesi();
    if (!running || sesiLain(jsonBody(req).sesiId, running)) {
        res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
        return;
    }

    const db = getDb();
    const [updated] = await db
        .update(sesi)
        .set({
            status: "selesai",
            selesaiPada: sql`now()`,
            durasiDetik: sql`extract(epoch from now() - coalesce(${sesi.mulaiPada}, ${sesi.dibuatPada}))::int`,
        })
        .where(and(eq(sesi.id, running.id), eq(sesi.status, "berjalan")))
        .returning();
    // Akhiri pressed twice at once: the second changes nothing,
    // so it logs nothing and queues no second hotspot command.
    if (!updated) {
        const [nanti] = await db.select().from(sesi).where(eq(sesi.id, running.id)).limit(1);
        res.status(200).json({ ok: true, sesi: nanti });
        return;
    }

    await catatKejadian(running.id, "akhiri", {}, session.nim);
    await kembalikanPindahan(running.id, "pulih");
    // Others still running: this session's groups are switched off (src/lib/session/parallel.ts).
    if ((await sesiBerjalanSemua()).some((s) => s.id !== running.id)) await serahkanRentang(running);
    await writeAudit(session.nim, "sesi_akhiri", { sesiId: running.id });

    // A Module 4 session closes its hunt: the hotspot and the scoreboard go
    // off without anyone remembering the Server page.
    await tutupPerburuan(running.id, running.modul, session.nim);

    res.status(200).json({ ok: true, sesi: updated });
}

/** POST /api/session/siarkan { pesan } — an empty/whitespace-only
 *  pesan clears the broadcast rather than being rejected, since "take down
 *  what I just said" is a normal thing an assistant does with this. */
export async function handleSiarkan(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const running = await currentSesi();
    if (!running) {
        res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
        return;
    }

    const body = jsonBody(req);
    const pesanMentah = typeof body.pesan === "string" ? body.pesan.trim() : "";
    if (pesanMentah.length > PESAN_MAX_LEN) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const pesan = pesanMentah.length > 0 ? pesanMentah : null;

    const db = getDb();
    await db.update(sesi).set({ pengumuman: pesan, pengumumanPada: new Date() }).where(eq(sesi.id, running.id));

    if (pesan) await catatKejadian(running.id, "siarkan", { pesan }, session.nim);
    await writeAudit(session.nim, "sesi_siarkan", { sesiId: running.id, pesan });
    res.status(200).json({ ok: true });
}

/** A group's note and role. */
export async function handleCatatan(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const body = jsonBody(req);
    const sesiId = Number(body.sesiId);
    const kelompokId = Number(body.kelompokId);
    const catatanMentah = typeof body.catatan === "string" ? body.catatan.trim() : "";
    const peranMentah = typeof body.peran === "string" ? body.peran : null;

    if (
        !Number.isInteger(sesiId) ||
        sesiId <= 0 ||
        !Number.isInteger(kelompokId) ||
        kelompokId <= 0 ||
        catatanMentah.length > CATATAN_MAX_LEN ||
        (peranMentah !== null && !PERAN_VALID.has(peranMentah))
    ) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const catatan = catatanMentah.length > 0 ? catatanMentah : null;
    const peran = peranMentah as "beacon" | "hunter" | null;
    // A note sent without a role leaves the group's role alone (Module 4's beacon).
    const ubah = "peran" in body ? { catatan, peran } : { catatan };

    const db = getDb();
    await db
        .insert(sesiKelompok)
        .values({ sesiId, kelompokId, catatan, peran })
        .onConflictDoUpdate({
            target: [sesiKelompok.sesiId, sesiKelompok.kelompokId],
            set: ubah,
        });

    await writeAudit(session.nim, "sesi_kelompok_catatan", { sesiId, kelompokId, ...ubah });
    res.status(200).json({ ok: true });
}

/** Reopens an ended session, as long as 150 minutes (the most a session may run) have not passed since it
 *  started, with the full 150. An ended session keeps holding its slot, so this is the way back from a stray
 *  "Akhiri sesi"; the id stays the same, and so do the answers and attendance under it. */
export async function handleLanjutkan(req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const sesiId = Number(jsonBody(req).sesiId);
    if (!Number.isInteger(sesiId) || sesiId <= 0) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }

    const db = getDb();
    const [row] = await db.select().from(sesi).where(eq(sesi.id, sesiId)).limit(1);
    if (!row) {
        res.status(200).json({ ok: false, kode: "sesi_tidak_ada" });
        return;
    }
    if (row.status !== "selesai") {
        res.status(200).json({ ok: false, kode: "tidak_bisa_dilanjutkan" });
        return;
    }
    // The group list belongs to one side of the switch only.
    const tot = await totAktif();
    if (tot !== (row.jenis === "tot")) {
        res.status(200).json({ ok: false, kode: tot ? "mode_tot" : "tot_mati" });
        return;
    }
    const startedAt = row.mulaiPada ?? row.dibuatPada;
    if (Date.now() - startedAt.getTime() >= SESI_CAP_DETIK * 1000) {
        res.status(200).json({ ok: false, kode: "sudah_lewat" });
        return;
    }

    await sesiBerjalanSemua(); // closes sessions already past their length first
    const hasil = await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(${KUNCI_MULAI})`); // one start at a time
        // Parallel sessions (src/lib/session/parallel.ts): it comes back next to the running ones when it can.
        const berjalan = await tx
            .select({
                id: sesi.id,
                jenis: sesi.jenis,
                modul: sesi.modul,
                kelompokDari: sesi.kelompokDari,
                jumlahKelompok: sesi.jumlahKelompok,
            })
            .from(sesi)
            .where(eq(sesi.status, "berjalan"));
        const cara = caraLanjut(row, berjalan);
        if (cara === "bentrok") return null;
        const demotedRows =
            cara === "paralel"
                ? []
                : await tx
                      .update(sesi)
                      .set({
                          status: "selesai",
                          selesaiPada: sql`now()`,
                          durasiDetik: sql`extract(epoch from now() - coalesce(${sesi.mulaiPada}, ${sesi.dibuatPada}))::int`,
                      })
                      .where(eq(sesi.status, "berjalan"))
                      .returning({ id: sesi.id, modul: sesi.modul });
        const habis = Date.now() - startedAt.getTime() >= durasiSesi(row) * 60_000;
        await tx
            .update(sesi)
            .set({
                status: "berjalan",
                selesaiPada: null,
                durasiDetik: null,
                ...(habis ? { durasiMenit: SESI_CAP_MENIT } : {}),
            })
            .where(eq(sesi.id, sesiId));
        // Its groups may have been cleared or switched off while it was ended: back from its own snapshot.
        if (pulihkanRoster(cara, row.kelompokDari)) {
            await salinRosterKeSesi(tx, sesiId, { jenis: "sesi", sesiId, dari: row.kelompokDari }, row.jumlahKelompok, {
                dari: row.kelompokDari,
                lain: cara === "paralel" ? berjalan.map(rentangKelompok) : [],
                lewatiBentrok: true,
            });
        }
        return demotedRows;
    });
    if (hasil === null) {
        res.status(200).json({ ok: false, kode: "kelompok_bentrok" });
        return;
    }

    await catatKejadian(sesiId, "lanjutkan", {}, session.nim);
    await kembalikanPindahan(sesiId, "ulang");
    await writeAudit(session.nim, "sesi_lanjutkan", { sesiId });

    // The hotspot only comes back with Mulai Perburuan; a session
    // this one pushed aside closes its own hunt.
    for (const d of hasil) await tutupPerburuan(d.id, d.modul, session.nim);
    res.status(200).json({ ok: true });
}
