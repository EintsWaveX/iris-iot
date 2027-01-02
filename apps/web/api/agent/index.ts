/**
 * POST /api/agent: everything the PC's agent asks. It always calls out; no inbound port on the PC is ever needed.
 *
 * { kode, token }                                     enroll
 * { serverId, agenKunci, cpu, memori, disk, suhu, uptimeSec, jamSelaras, modeJaringan, layanan, telemetri, hasilPerintah,
 *   agenVersi?, infoSistem?, alamatLan?, perburuan?, hotspot?, jamPc?, hasilSeelabs? }   heartbeat
 * { serverId, agenKunci, bundel: sha256 }             fetch the update bundle
 * { serverId, agenKunci, tpDaftar: true }             the TP mirror's list
 * { serverId, agenKunci, tpUnduh: { id, i } }         one TP file, bytes
 * { tipe: "bundel_pasang", kode, token, ringkas? }    one-line install
 * { tipe: "pasang_kabar", kode, token, tahap, ulang?, gagal? }   the install's progress, for the wizard
 * { tipe: "bundel_terbit", aso, iot, sha256, isi, tanda }  with Authorization: Bearer BUNDEL_TERBIT: CI publishes a bundle
 *
 * Enroll exchanges a one-time token for the long-lived agent key the agent presents on every heartbeat afterwards. No
 * session cookie: it runs once, from the PC itself, before the agent has any other credential. An enrollment body always
 * has `token`, a heartbeat never does.
 *
 * A heartbeat is one round trip:
 * - records the PC's health and the kits' telemetry (Module 2's journalctl parse, Module 3's mosquitto_sub read, Module 4's
 *   /telemetri.json);
 * - takes the outcome of the commands run since the last beat and hands back what is queued now, claimed in one statement
 *   (claimPerintahMenunggu) and swept of anything that expired, from any server;
 * - on a day with a Module 4 session, gives today's schedule (`jadwal`, src/lib/session/sessions.ts's jadwalModul4Hari), so
 *   the scoreboard's roster reaches the PC before the hotspot has to go up, and `jaringanHunt` ("iris_iot" or "internet",
 *   src/lib/hunt/network.ts);
 * - carries the site's clock (`waktu`); `jamPc` (the PC's) becomes kondisi.selisihDetik, so a PC with a wrong clock is shown
 *   as such and its Konsol still gets the full time.
 *
 * Optional fields are stored when present and left out otherwise, so an older agent needs no special case. `perburuan` is the
 * Module 4 hunt's /ringkas.json and `hotspot` the SSID and passphrase from the PC's own hostapd file, both for the
 * Perburuan step.
 *
 * The TP mirror: an agent that sends `tpCermin` (its folder, counts and the stamp it last saw) gets `tpCermin.segarkan` when a
 * TP file changed since, then asks for the list and fetches each new file (_lib/tp/mirror.ts). The Updates card: the agent
 * fetches the signed bundle when someone presses Update (_lib/pc/bundle.ts).
 */
// ===== Imports =====

import { Readable } from "node:stream";
import { and, eq } from "drizzle-orm";
import { getDb } from "../../src/lib/db.js";
import { saringHotspot, saringPerburuan } from "../../src/lib/hunt/hunt.js";
import { bacaJaringanHunt } from "../../src/lib/hunt/network-setting.js";
import { ruangSesi, type PesanAliran } from "../../src/lib/live/session-stream.js";
import type { Topik } from "../../src/lib/live/topics.js";
import { adaPerintahBaru, claimPerintahMenunggu, sweepPerintahKedaluwarsa } from "../../src/lib/pc/commands.js";
import {
    batasLuringDetik,
    consumeEnrollToken,
    generateAgentKey,
    INTERVAL_AKTIF_SEC,
    INTERVAL_IDLE_SEC,
    INTERVAL_SIAGA_SEC,
    INTERVAL_TELEMETRI_SEC,
    INTERVAL_TES_TULIS_SEC,
    INTERVAL_UJIAN_SEC,
    MODUL_TELEMETRI_PC,
    pruneOldHeartbeatsOccasionally,
    sha256,
    verifyAgentKey,
} from "../../src/lib/pc/registry.js";
import { bacaKondisi, saringKondisi } from "../../src/lib/pc/server-facts.js";
import { pruneOldTelemetryOccasionally, rekamTelemetri } from "../../src/lib/pc/telemetry.js";
import { hariIniWib } from "../../src/lib/schedule/timetable.js";
import { denyut, perintah, server, tpKiriman } from "../../src/lib/schema.js";
import { pilihUntukNomor } from "../../src/lib/session/parallel.js";
import { jadwalModul4Hari, sesiBerjalanSemua } from "../../src/lib/session/sessions.js";
import { ambilBundel, bundelUntukPasang, terbitkan } from "../_lib/pc/bundle.js";
import { catatKabar } from "../_lib/pc/install.js";
import { konsolSiaga, terimaLaporanKonsol } from "../_lib/pc/pc-console-agent.js";
import { kirimRelay } from "../_lib/pc/streams.js";
import {
    ambilJudge,
    judgeSiaga,
    kapJudgeConfig,
    terimaHasilJudge,
    tesTulisJalan,
    ujianBuka,
} from "../_lib/recruitment/livecode-judge.js";
import { bacaBilaPerlu } from "../_lib/seelabs/readback-queue.js";
import { harianBilaPerlu } from "../_lib/seelabs/robot-duty.js";
import { adaTugasRobot, ambilTugas, terimaHasil } from "../_lib/seelabs/robot-pc.js";
import { jamLabBilaPerlu } from "../_lib/session/lab-clock.js";
import { waitUntil } from "../_lib/shared/after-response.js";
import { siarkan } from "../_lib/shared/broadcast.js";
import { denganGalat } from "../_lib/shared/errors.js";
import { jsonBody, noStore, requireMethod, type ApiRequest, type ApiResponse } from "../_lib/shared/http.js";
import { daftarCermin, saringCermin, simpanStatusCermin, stempelCermin } from "../_lib/tp/mirror.js";
import { aliranR2, ambilIsiTp } from "../_lib/tp/upload.js";
import { isObj } from "../../src/lib/guards.js";

// ===== Types =====

interface HasilPerintahMasuk {
    id: number;
    status: "selesai" | "gagal";
    keluaran?: string;
}

// ===== Constants =====

/** The pace while a Live Coding run waits for the judge */
const INTERVAL_JUDGE_SEC = 2;

// The PC's LAN address as the agent saw it (its default route's source
// address). An IPv4 or IPv6 literal, nothing else.
const ALAMAT_LAN_RE = /^[0-9A-Fa-f:.]{2,45}$/;

// ===== Helpers =====

/** An agent's own key, or the refusal already sent. */
async function agenSah(res: ApiResponse, body: Record<string, unknown>): Promise<boolean> {
    const serverId = Number(body.serverId);
    const agenKunci = typeof body.agenKunci === "string" ? body.agenKunci : "";
    if (!Number.isInteger(serverId) || serverId <= 0 || !agenKunci) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return false;
    }
    if (!(await verifyAgentKey(serverId, agenKunci))) {
        res.status(401).json({ ok: false, kode: "kunci_tidak_sah" });
        return false;
    }
    return true;
}

function numOrNull(value: unknown): number | null {
    return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : null;
}

function isHasilPerintahMasuk(value: unknown): value is HasilPerintahMasuk {
    if (typeof value !== "object" || value === null) return false;
    const v = value as Record<string, unknown>;
    return typeof v.id === "number" && (v.status === "selesai" || v.status === "gagal");
}

// ===== Handlers =====

async function handleDaftar(req: ApiRequest, res: ApiResponse) {
    const body = jsonBody(req);
    const kode = typeof body.kode === "string" ? body.kode.trim().toLowerCase() : "";
    const token = typeof body.token === "string" ? body.token.trim() : "";

    if (!kode || !token) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }

    try {
        const db = getDb();
        const [row] = await db.select({ id: server.id }).from(server).where(eq(server.kode, kode)).limit(1);
        if (!row) {
            res.status(200).json({ ok: false, kode: "tidak_ditemukan" });
            return;
        }

        const consumed = await consumeEnrollToken(row.id, token);
        if (!consumed) {
            res.status(200).json({ ok: false, kode: "token_tidak_sah" });
            return;
        }

        const agenKunci = generateAgentKey();
        await db
            .update(server)
            .set({ agenKunciHash: sha256(agenKunci) })
            .where(eq(server.id, row.id));

        res.status(200).json({ ok: true, serverId: row.id, agenKunci });
        // The wizard's Activate step turns green on this.
        await siarkan(["server"]);
    } catch (err) {
        console.error("[api/agent daftar] unexpected error:", err);
        res.status(200).json({ ok: false, kode: "galat_server" });
    }
}

async function handleDenyut(req: ApiRequest, res: ApiResponse) {
    const body = jsonBody(req);
    const serverId = Number(body.serverId);
    const agenKunci = typeof body.agenKunci === "string" ? body.agenKunci : "";

    if (!Number.isInteger(serverId) || serverId <= 0 || !agenKunci) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }

    const row = await verifyAgentKey(serverId, agenKunci);
    if (!row) {
        res.status(401).json({ ok: false, kode: "kunci_tidak_sah" });
        return;
    }

    try {
        const db = getDb();

        // Live Coding: a finished judge job sent at once, ahead of the next beat. It is no beat: no health row, no commands.
        if (body.cepat === true) {
            await terimaHasilJudge(db, serverId, body.hasilJudge);
            res.status(200).json({ ok: true });
            return;
        }

        // The network rate (in + out) gets a series like CPU and memory.
        const net = bacaKondisi(body.kondisi)?.jaringan;
        const [beat] = await db
            .insert(denyut)
            .values({
                serverId,
                jaringan: net ? Math.round(net.masuk + net.keluar) : null,
                cpu: numOrNull(body.cpu),
                memori: numOrNull(body.memori),
                disk: numOrNull(body.disk),
                suhu: numOrNull(body.suhu),
                uptimeSec: numOrNull(body.uptimeSec),
                jamSelaras: body.jamSelaras === true,
                modeJaringan: typeof body.modeJaringan === "string" ? body.modeJaringan : null,
                layanan: isObj(body.layanan) ? (body.layanan as Record<string, string>) : null,
            })
            .returning();

        // What this beat changed that a page shows, broadcast once it is
        // answered. A beat that changes nothing sends nothing.
        const berubah = new Set<Topik>();

        // The PC's clock against the site's, measured here on every beat.
        const jamPc = typeof body.jamPc === "number" && Number.isFinite(body.jamPc) ? body.jamPc : null;
        const kondisi = saringKondisi({
            ...(isObj(body.kondisi) ? body.kondisi : {}),
            selisihDetik: jamPc === null ? null : Math.round(jamPc - Date.now() / 1000),
        });

        // The readings first, then the beat and the readings go to the
        // Server pages and the session's Live rooms at once, in one request,
        // before the rest of the beat's work (commands, sweeps, state).
        // Several sessions may run (src/lib/session/parallel.ts): each reading belongs to its group's own.
        const berjalan = await sesiBerjalanSemua();
        const sesiUntuk = (nomor: number) => pilihUntukNomor(berjalan, nomor)?.id ?? null;
        const bacaan = await rekamTelemetri(serverId, sesiUntuk, body.telemetri);
        const perGrup = new Map<number, typeof bacaan>();
        for (const r of bacaan) perGrup.set(r.kelompokNomor, [...(perGrup.get(r.kelompokNomor) ?? []), r]);
        const kamar: Record<string, PesanAliran[]> = {
            pc: [
                {
                    j: "denyut",
                    g: null,
                    d: { serverId, denyut: beat, ...(kondisi ? { kondisi, kondisiPada: new Date() } : {}) },
                },
            ],
        };
        for (const [g, rows] of perGrup) {
            const id = sesiUntuk(g);
            if (id !== null) (kamar[ruangSesi(id)] ??= []).push({ j: "tel", g, d: rows });
        }
        const terbitAwal = kirimRelay([], kamar);
        // Silent past the idle cadence's grace: the PC was offline until now.
        const terakhir = row.kondisiPada?.getTime() ?? 0;
        if (Date.now() - terakhir > batasLuringDetik(null, null) * 1000) berubah.add("server");

        const hasilMasuk = Array.isArray(body.hasilPerintah) ? (body.hasilPerintah as unknown[]) : [];
        for (const item of hasilMasuk) {
            if (!isHasilPerintahMasuk(item)) continue;
            // A command finished: the Ready check, a restart, a Konsol step.
            berubah.add("server");
            await db
                .update(perintah)
                .set({
                    status: item.status,
                    selesaiPada: new Date(),
                    keluaran: item.keluaran ?? null,
                })
                .where(and(eq(perintah.id, item.id), eq(perintah.serverId, serverId)));
        }

        // The PC bridge's Konsol reports (joined, ended).
        await terimaLaporanKonsol(serverId, body.konsol);
        if (Array.isArray(body.konsol) && body.konsol.length) berubah.add("server");

        // The TP mirror's report, and whether a TP file changed since its stamp.
        const cermin = saringCermin(body.tpCermin);
        let cerminSegarkan = false;
        if (cermin) {
            if (await simpanStatusCermin(db, serverId, cermin)) berubah.add("tp");
            const stempelPc = (body.tpCermin as { stempel?: unknown }).stempel;
            cerminSegarkan = (await stempelCermin(db)) !== (typeof stempelPc === "string" ? stempelPc : null);
        }

        // The SeeLabs robot's results, then its next jobs (only for
        // the approved robot PC; every other server gets none).
        await terimaHasil(db, serverId, body.hasilSeelabs);
        // Live Coding in C: the judge's answers, then its next jobs. The agent says how
        // many it can run at once (judge.workers) and how many it holds (judge.held).
        await terimaHasilJudge(db, serverId, body.hasilJudge);
        const kapJudge = isObj(body.judge) ? (body.judge as Record<string, unknown>) : {};
        // The exam settings' "workers" can lower what the lab PC offers, never raise it.
        const kapAgen = numOrNull(kapJudge.workers) ?? 2;
        const kapConfig = await kapJudgeConfig(db);
        const bebasJudge = Math.max(
            0,
            (kapConfig === null ? kapAgen : Math.min(kapAgen, kapConfig)) - (numOrNull(kapJudge.held) ?? 0),
        );
        const kerjaJudge = await ambilJudge(db, serverId, bebasJudge);
        const judgeJalan = kerjaJudge.length > 0 || (await judgeSiaga(db));

        // One atomic claim: two beats never get the same command (see claimPerintahMenunggu).
        const pending = await claimPerintahMenunggu(serverId);
        const tugasSeelabs = await ambilTugas(db, serverId);

        await sweepPerintahKedaluwarsa();

        // The agent's own LAN address wins over a hand-typed one; it
        // is the address the PC actually has right now.
        const alamatLan =
            typeof body.alamatLan === "string" && ALAMAT_LAN_RE.test(body.alamatLan) ? body.alamatLan : null;
        // The Module 4 hunt's summary and the PC's hotspot, for the
        // Praktikan's Perburuan step. Only the newest of each is kept.
        const perburuanMasuk = saringPerburuan(body.perburuan);
        const hotspot = saringHotspot(body.hotspot);
        const serverSet = {
            ...(typeof body.agenVersi === "string" ? { agenVersi: body.agenVersi } : {}),
            ...(isObj(body.infoSistem) ? { infoSistem: body.infoSistem, infoSistemPada: new Date() } : {}),
            ...(alamatLan && alamatLan !== row.alamatLan ? { alamatLan } : {}),
            // The newest "PC right now" numbers; only the known keys.
            ...(kondisi ? { kondisi, kondisiPada: new Date() } : {}),
            ...(perburuanMasuk
                ? {
                      perburuan: perburuanMasuk as unknown as Record<string, unknown>,
                      perburuanPada: new Date(),
                  }
                : {}),
            ...(hotspot ? { hotspot } : {}),
        };
        if (Object.keys(serverSet).length) {
            await db.update(server).set(serverSet).where(eq(server.id, serverId));
        }
        if ("alamatLan" in serverSet || (serverSet.agenVersi && serverSet.agenVersi !== row.agenVersi))
            berubah.add("server");
        // The hunt's scoreboard and hotspot, for the Perburuan step: only when
        // they differ from what was kept, so at most one per beat.
        // (The stored copies go through the same filter, so key order matches.)
        if (
            (perburuanMasuk && JSON.stringify(perburuanMasuk) !== JSON.stringify(saringPerburuan(row.perburuan))) ||
            (hotspot && JSON.stringify(hotspot) !== JSON.stringify(saringHotspot(row.hotspot)))
        )
            berubah.add("buru");

        await pruneOldHeartbeatsOccasionally();

        // Fastest applicable pace wins: a command in flight beats the session/idle
        // cadence, so the result comes back (and the next press is claimed) fast.
        // A waiting SeeLabs read keeps the beat at the session pace, never the
        // fast one, which stays for a save or a job someone waits on.
        const robot = await adaTugasRobot(db, serverId);
        const siaga =
            pending.length > 0 ||
            tugasSeelabs.some((t) => t.jenis !== "baca") ||
            (await adaPerintahBaru(serverId)) ||
            (await konsolSiaga(serverId)) ||
            robot === "kerja";
        const intervalDetik = judgeJalan
            ? INTERVAL_JUDGE_SEC
            : siaga
              ? INTERVAL_SIAGA_SEC
              : berjalan.some((x) => MODUL_TELEMETRI_PC.has(x.modul))
                ? INTERVAL_TELEMETRI_SEC
                : berjalan.length > 0 || robot === "baca" || tugasSeelabs.length > 0
                  ? INTERVAL_AKTIF_SEC
                  : // An open exam room keeps the PC close: its first Submit is claimed at once
                    // instead of waiting out the resting beat.
                    (await ujianBuka(db))
                    ? INTERVAL_UJIAN_SEC
                    : // Inside a Tes Tulis slot's own window (before the room opens): the quick beat.
                      // Any other time, a day of other tests included, the resting one.
                      (await tesTulisJalan(db))
                      ? INTERVAL_TES_TULIS_SEC
                      : INTERVAL_IDLE_SEC;

        await pruneOldTelemetryOccasionally();

        // Only computed when today actually has a Module 4 slot (jadwalModul4Hari
        // returns null otherwise) -- an idle day never pays for this extra query,
        // and the field is simply omitted rather than sent as an empty schedule.
        const jadwal = await jadwalModul4Hari(hariIniWib());
        // The network the hunt runs on (iris_iot or internet), told to the PC on the
        // same days as the schedule: it writes it for modul4.service and the Ready
        // check. An older agent ignores the field.
        const jaringanHunt = jadwal ? await bacaJaringanHunt() : null;

        // A command handed out now changes its status on the Server pages too.
        if (pending.length) berubah.add("server");

        res.status(200).json({
            ok: true,
            perintah: pending,
            intervalDetik,
            waktu: Date.now() / 1000,
            ...(jadwal ? { jadwal } : {}),
            ...(jaringanHunt ? { jaringanHunt } : {}),
            ...(tugasSeelabs.length ? { seelabs: tugasSeelabs } : {}),
            ...(kerjaJudge.length ? { judge: kerjaJudge } : {}),
            ...(cermin ? { tpCermin: { segarkan: cerminSegarkan } } : {}),
        });
        // After the answer, kept alive with waitUntil: awaited after the response
        // alone, the instance froze and its calls only timed out at the next beat
        // (every sync from 19:27 "failed" after 60 s).
        waitUntil(
            (async () => {
                // The topics this beat changed, as before (most beats change none).
                await Promise.all([siarkan([...berubah]), terbitAwal]);
                // The lab clock's backup when the relay's minute is
                // late; once a minute at most across both (never throws).
                await jamLabBilaPerlu(db);
                // The robot's daily KLP pull and Input Jaga check.
                await harianBilaPerlu(db);
                // The SeeLabs read-back: each connected account's read
                // when it is due (every minute, around the clock, and nightly).
                await bacaBilaPerlu(db);
            })().catch((err) => console.error("[api/agent denyut] after the beat:", err)),
        );
    } catch (err) {
        console.error("[api/agent denyut] unexpected error:", err);
        res.status(200).json({ ok: false, kode: "galat_server" });
    }
}

async function handler(req: ApiRequest, res: ApiResponse) {
    noStore(res);
    if (!requireMethod(req, res, "POST")) return;

    const body = jsonBody(req);
    if (body.tipe === "bundel_terbit") return handleTerbit(req, res, body);
    // A fresh PC's one-line install (public/pasang-pc.sh) fetches the bundle
    // with its enrol token before it has an agent key.
    if (body.tipe === "bundel_pasang") {
        const r = await bundelUntukPasang(body.kode, body.token, body.ringkas === true);
        res.status(200).json(r);
        return;
    }
    if (body.tipe === "pasang_kabar") {
        const r = await catatKabar(body);
        res.status(200).json(r.ok ? { ok: true } : r);
        if (r.ok) await siarkan(["server"]);
        return;
    }
    if (typeof body.token === "string") return handleDaftar(req, res);
    if (typeof body.bundel === "string") return handleUnduh(res, body);
    if (body.tpDaftar === true) return handleCerminDaftar(res, body);
    if (isObj(body.tpUnduh)) return handleCerminUnduh(res, body);
    return handleDenyut(req, res);
}

/** CI publishes a signed bundle. */
async function handleTerbit(req: ApiRequest, res: ApiResponse, body: Record<string, unknown>) {
    const auth = req.headers.authorization;
    const rahasia = typeof auth === "string" && auth.startsWith("Bearer ") ? auth.slice(7) : "";
    const r = await terbitkan(body, rahasia, process.env.BUNDEL_TERBIT);
    res.status(r.ok ? 200 : r.kode === "rahasia_salah" ? 401 : 400).json(r);
    if (r.ok && r.kode === "baru") await siarkan(["server"]);
}

/** The agent fetches the bundle its `pembaruan.bundel` names. */
async function handleUnduh(res: ApiResponse, body: Record<string, unknown>) {
    const serverId = Number(body.serverId);
    const agenKunci = typeof body.agenKunci === "string" ? body.agenKunci : "";
    if (!Number.isInteger(serverId) || serverId <= 0 || !agenKunci) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    if (!(await verifyAgentKey(serverId, agenKunci))) {
        res.status(401).json({ ok: false, kode: "kunci_tidak_sah" });
        return;
    }
    const r = await ambilBundel(String(body.bundel));
    if (typeof r === "string") res.status(200).json({ ok: false, kode: r });
    else res.status(200).json({ ok: true, ...r });
}

/** The TP mirror's list. */
async function handleCerminDaftar(res: ApiResponse, body: Record<string, unknown>) {
    if (!(await agenSah(res, body))) return;
    res.status(200).json({ ok: true, ...(await daftarCermin(getDb())) });
}

/** One TP file's bytes for the mirror: JSON only when it can't be had. */
async function handleCerminUnduh(res: ApiResponse, body: Record<string, unknown>) {
    if (!(await agenSah(res, body))) return;
    const q = body.tpUnduh as Record<string, unknown>;
    const id = Number(q.id);
    const i = Number(q.i ?? 0);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(i) || i < 0) {
        res.status(200).json({ ok: false, kode: "format_salah" });
        return;
    }
    const db = getDb();
    const [k] = await db.select().from(tpKiriman).where(eq(tpKiriman.id, id)).limit(1);
    const b = k?.berkas[i];
    if (!b) {
        res.status(404).json({ ok: false, kode: "tidak_ada" });
        return;
    }
    const isi = await ambilIsiTp(db, b);
    if (!isi.ok) {
        res.status(isi.status).json({ ok: false, kode: isi.kode });
        return;
    }
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Cache-Control", "no-store");
    const sumber = await aliranR2(isi.kunci);
    if (!sumber?.body) {
        res.status(502).json({ ok: false, kode: "penyimpanan_mati" });
        return;
    }
    const panjang = sumber.headers.get("content-length");
    if (panjang) res.setHeader("Content-Length", panjang);
    res.statusCode = 200;
    await new Promise<void>((ok, gagal) => {
        const src = Readable.fromWeb(sumber.body as import("node:stream/web").ReadableStream);
        src.on("error", gagal);
        res.on("close", () => ok());
        src.pipe(res);
    }).catch(() => res.destroy());
}

// Errors it logs or throws are reported (_lib/shared/errors.ts).
export default denganGalat("agent", handler);
