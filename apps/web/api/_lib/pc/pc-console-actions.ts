/**
 * POST /api/action { tipe: "konsol_minta" | "konsol_setujui" | "konsol_tolak" | "konsol_batal" | "konsol_tiket" |
 * "konsol_putus" | "konsol_keberatan" | "konsol_gabung" | "konsol_gabung_jawab" | "konsol_gabung_batal" | "konsol_kendali" }
 *
 * Every active Asisten may ask for a console or to join an open one. The Pencipta, the Inti (Admin tier) and DEV do both
 * without an approver (the others of them are told, and can ask or reject); anyone else waits for one of them, or, to join,
 * for the console's owner. Inside the room one person controls at a time, which the relay keeps (konsol_kendali only writes
 * the hand-over to Audit).
 */
// ===== Imports =====

import { and, eq, inArray } from "drizzle-orm";
import { verifyAsistenLogin, writeAudit, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import {
    acakId,
    BATAS_MENIT,
    bolehKonsol,
    bolehSetujui,
    istimewaKonsol,
    tandaTiket,
    targetBuka,
    TIKET_PC_DETIK,
    TIKET_WEB_DETIK,
} from "../../../src/lib/pc/pc-console.js";
import {
    konsolKeberatan,
    konsolPc,
    konsolPeserta,
    konsolTiketNonce,
    perintah,
    server,
} from "../../../src/lib/schema.js";
import { clientIp, jsonBody, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { muatOrang } from "../shared/rights.js";
import {
    BERJALAN,
    bolehJawabGabung,
    konsolEnv,
    nama,
    publik,
    segarkan,
    sesiBerjalan,
    TERBUKA,
    tutupRelay,
    type Row,
} from "./pc-console.js";

// ===== Types =====

type Body = Record<string, unknown>;

// ===== Helpers =====

async function muatRow(id: unknown): Promise<Row | null> {
    const n = Number(id);
    if (!Number.isInteger(n) || n <= 0) return null;
    const [r] = await getDb().select().from(konsolPc).where(eq(konsolPc.id, n)).limit(1);
    return r ? segarkan(r) : null;
}

export function teks(v: unknown, max = 500): string {
    return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/** Step up: the password again, and a real one (not the starting one). */
async function sandiLagi(req: ApiRequest, nim: string, sandi: unknown): Promise<string | null> {
    const cek = await verifyAsistenLogin(nim, String(sandi ?? ""), clientIp(req));
    if (!cek.ok) return cek.kode === "terkunci" ? "terkunci" : "sandi_salah";
    if (cek.perluAturSandi) return "perlu_sandi_asli";
    return null;
}

// ===== Handlers =====

export async function handleKonsolAksi(req: ApiRequest, res: ApiResponse, session: SessionPayload, tipe: string) {
    const body: Body = jsonBody(req);
    const orang = await muatOrang(session.nim);
    if (!orang || !bolehKonsol(orang)) {
        res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "konsol" });
        return;
    }
    const istimewa = istimewaKonsol(orang);
    const db = getDb();

    if (tipe === "konsol_minta") {
        const serverId = Number(body.serverId);
        const target = body.target;
        const alasan = teks(body.alasan);
        if (!Number.isInteger(serverId) || !targetBuka(target) || alasan.length < 5)
            return void res.status(200).json({ ok: false, kode: alasan.length < 5 ? "alasan_kosong" : "format_salah" });
        const [srv] = await db.select({ id: server.id }).from(server).where(eq(server.id, serverId)).limit(1);
        if (!srv) return void res.status(200).json({ ok: false, kode: "server_tidak_ada" });
        const salah = await sandiLagi(req, session.nim, body.sandi);
        if (salah) return void res.status(200).json({ ok: false, kode: salah });
        const open = await Promise.all(
            (
                await db
                    .select()
                    .from(konsolPc)
                    .where(and(eq(konsolPc.serverId, serverId), inArray(konsolPc.status, TERBUKA)))
            ).map(segarkan),
        );
        if (open.some((r) => TERBUKA.includes(r.status)))
            return void res.status(200).json({ ok: false, kode: "sudah_ada" });
        const sesi = await sesiBerjalan();
        const paksa = teks(body.paksa);
        if (sesi && paksa.length < 5) return void res.status(200).json({ ok: false, kode: "ada_sesi", sesi });
        const [row] = await db
            .insert(konsolPc)
            .values({
                serverId,
                nim: session.nim,
                target,
                alasan,
                kanal: acakId(),
                status: istimewa ? "disetujui" : "diminta",
                tanpaPersetujuan: istimewa,
                disetujuiPada: istimewa ? new Date() : null,
                overrideSesiOleh: sesi ? session.nim : null,
                overrideAlasan: sesi ? paksa : null,
            })
            .returning();
        await writeAudit(session.nim, "konsol_minta", {
            id: row.id,
            serverId,
            target,
            alasan,
            tanpaPersetujuan: istimewa,
        });
        if (sesi) await writeAudit(session.nim, "konsol_paksa", { id: row.id, sesi, alasan: paksa });
        const n = await nama([row.nim, row.overrideSesiOleh]);
        return void res.status(200).json({ ok: true, konsol: publik(row, n) });
    }

    if (tipe === "konsol_gabung_jawab") {
        const pid = Number(body.pesertaId);
        const [p] = Number.isInteger(pid)
            ? await db.select().from(konsolPeserta).where(eq(konsolPeserta.id, pid)).limit(1)
            : [];
        if (!p) return void res.status(200).json({ ok: false, kode: "tidak_ditemukan" });
        const r = await muatRow(p.konsolId);
        if (!r || !BERJALAN.includes(r.status)) return void res.status(200).json({ ok: false, kode: "sudah_selesai" });
        if (!bolehJawabGabung(orang, r, p))
            return void res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "konsol" });
        if (p.status !== "diminta") return void res.status(200).json({ ok: false, kode: "sudah_dijawab" });
        const setuju = body.setuju === true;
        await db
            .update(konsolPeserta)
            .set({
                status: setuju ? "disetujui" : "ditolak",
                disetujuiOleh: session.nim,
                dijawabPada: new Date(),
            })
            .where(and(eq(konsolPeserta.id, p.id), eq(konsolPeserta.status, "diminta")));
        await writeAudit(session.nim, setuju ? "konsol_gabung_setujui" : "konsol_gabung_tolak", {
            id: r.id,
            nim: p.nim,
        });
        return void res.status(200).json({ ok: true });
    }

    const r = await muatRow(body.id);
    if (!r) return void res.status(200).json({ ok: false, kode: "tidak_ditemukan" });
    const [sayaPeserta] = await db
        .select()
        .from(konsolPeserta)
        .where(and(eq(konsolPeserta.konsolId, r.id), eq(konsolPeserta.nim, session.nim)))
        .limit(1);
    const pemilik = r.nim === session.nim;
    const diDalam = pemilik || sayaPeserta?.status === "disetujui";

    if (tipe === "konsol_setujui" || tipe === "konsol_tolak") {
        if (!bolehSetujui(orang, r)) return void res.status(403).json({ ok: false, kode: "tanpa_hak", hak: "konsol" });
        if (r.status !== "diminta")
            return void res.status(200).json({ ok: false, kode: "sudah_dijawab", status: r.status });
        const setuju = tipe === "konsol_setujui";
        const catatan = teks(body.catatan);
        const hasil = await db
            .update(konsolPc)
            .set(
                setuju
                    ? { status: "disetujui", disetujuiOleh: session.nim, disetujuiPada: new Date() }
                    : {
                          status: "ditolak",
                          disetujuiOleh: session.nim,
                          selesai: new Date(),
                          alasanSelesai: catatan || "ditolak",
                      },
            )
            .where(and(eq(konsolPc.id, r.id), eq(konsolPc.status, "diminta")))
            .returning();
        if (!hasil.length) return void res.status(200).json({ ok: false, kode: "sudah_dijawab" });
        await writeAudit(session.nim, setuju ? "konsol_setujui" : "konsol_tolak", {
            id: r.id,
            catatan,
        });
        return void res.status(200).json({ ok: true });
    }

    if (tipe === "konsol_batal") {
        if (!pemilik) return void res.status(403).json({ ok: false, kode: "tanpa_hak" });
        if (r.status !== "diminta" && r.status !== "disetujui")
            return void res.status(200).json({ ok: false, kode: "tidak_bisa_dibatalkan" });
        await db
            .update(konsolPc)
            .set({ status: "selesai", selesai: new Date(), alasanSelesai: "dibatalkan" })
            .where(eq(konsolPc.id, r.id));
        await writeAudit(session.nim, "konsol_batal", { id: r.id });
        return void res.status(200).json({ ok: true });
    }

    if (tipe === "konsol_gabung") {
        if (pemilik) return void res.status(200).json({ ok: false, kode: "sudah_di_dalam" });
        if (!BERJALAN.includes(r.status)) return void res.status(200).json({ ok: false, kode: "sudah_selesai" });
        if (sayaPeserta?.status === "disetujui") return void res.status(200).json({ ok: true });
        if (sayaPeserta?.status === "diminta") return void res.status(200).json({ ok: false, kode: "sudah_diminta" });
        const alasan = teks(body.alasan);
        if (!istimewa && alasan.length < 5) return void res.status(200).json({ ok: false, kode: "alasan_kosong" });
        const salah = await sandiLagi(req, session.nim, body.sandi);
        if (salah) return void res.status(200).json({ ok: false, kode: salah });
        const nilai = {
            status: istimewa ? ("disetujui" as const) : ("diminta" as const),
            alasan: alasan || null,
            tanpaPersetujuan: istimewa,
            disetujuiOleh: null,
            dimintaPada: new Date(),
            dijawabPada: istimewa ? new Date() : null,
        };
        await db
            .insert(konsolPeserta)
            .values({ konsolId: r.id, nim: session.nim, ...nilai })
            .onConflictDoUpdate({ target: [konsolPeserta.konsolId, konsolPeserta.nim], set: nilai });
        await writeAudit(session.nim, istimewa ? "konsol_gabung" : "konsol_minta_gabung", {
            id: r.id,
            alasan,
        });
        return void res.status(200).json({ ok: true, masuk: istimewa });
    }

    if (tipe === "konsol_gabung_batal") {
        if (sayaPeserta?.status !== "diminta")
            return void res.status(200).json({ ok: false, kode: "tidak_bisa_dibatalkan" });
        await db.delete(konsolPeserta).where(eq(konsolPeserta.id, sayaPeserta.id));
        return void res.status(200).json({ ok: true });
    }

    if (tipe === "konsol_tiket") {
        if (!diDalam) return void res.status(403).json({ ok: false, kode: "tanpa_hak" });
        if (r.status !== "disetujui" && r.status !== "aktif")
            return void res.status(200).json({ ok: false, kode: "belum_disetujui", status: r.status });
        const env = konsolEnv();
        if (!env) return void res.status(200).json({ ok: false, kode: "relay_belum_diatur" });
        const now = Math.floor(Date.now() / 1000);
        const mulai = r.mulai ?? new Date();
        const end = Math.floor(mulai.getTime() / 1000) + BATAS_MENIT * 60;
        const webNonce = acakId();
        const web = await tandaTiket(
            {
                v: 1,
                p: "web",
                k: r.kanal,
                s: r.serverId,
                u: session.nim,
                nm: orang.kode ? `${orang.nama} (${orang.kode})` : orang.nama,
                pk: pemilik,
                t: r.target as "terminal",
                exp: now + TIKET_WEB_DETIK,
                end,
                n: webNonce,
            },
            env.secret,
        );
        await db.insert(konsolTiketNonce).values({ nonce: webNonce, konsolId: r.id, peran: "web" });
        // The PC joins once, when the owner first opens the console, or again
        // when someone in the room says the PC side is gone (ulangPc).
        let antre = false;
        if ((r.status === "disetujui" && pemilik) || body.ulangPc === true) {
            const pcNonce = acakId();
            const pc = await tandaTiket(
                {
                    v: 1,
                    p: "pc",
                    k: r.kanal,
                    s: r.serverId,
                    u: "",
                    t: r.target as "terminal",
                    exp: now + TIKET_PC_DETIK,
                    end,
                    n: pcNonce,
                },
                env.secret,
            );
            await db.insert(konsolTiketNonce).values({ nonce: pcNonce, konsolId: r.id, peran: "pc" });
            await db.insert(perintah).values({
                serverId: r.serverId,
                aksi: "konsol.buka",
                argumen: { kanal: r.kanal, relay: env.relay, tiket: pc, target: r.target },
                dimintaOleh: session.nim,
            });
            antre = true;
            if (r.status === "disetujui")
                await db.update(konsolPc).set({ status: "aktif", mulai }).where(eq(konsolPc.id, r.id));
            await writeAudit(session.nim, "konsol_buka", { id: r.id, target: r.target });
        }
        return void res.status(200).json({
            ok: true,
            url: `${env.relay}/web/${r.kanal}?tiket=${encodeURIComponent(web)}`,
            target: r.target,
            antre,
            sisaDetik: end - now,
        });
    }

    if (tipe === "konsol_kendali") {
        // The relay moved control; this only writes it down.
        if (!diDalam) return void res.status(403).json({ ok: false, kode: "tanpa_hak" });
        const ke = teks(body.ke, 20);
        if (!/^\d{5,15}$/.test(ke)) return void res.status(200).json({ ok: false, kode: "format_salah" });
        await writeAudit(session.nim, "konsol_kendali", { id: r.id, ke });
        return void res.status(200).json({ ok: true });
    }

    if (tipe === "konsol_putus") {
        const admin = orang.tier === "admin";
        if (!pemilik && !istimewa && !admin) return void res.status(403).json({ ok: false, kode: "tanpa_hak" });
        if (!TERBUKA.includes(r.status)) return void res.status(200).json({ ok: false, kode: "sudah_selesai" });
        const alasan = teks(body.alasan) || (pemilik ? "diakhiri" : "diputus");
        await db
            .update(konsolPc)
            .set({
                status: pemilik ? "selesai" : "diputus",
                selesai: new Date(),
                alasanSelesai: alasan,
                diputusOleh: pemilik ? null : session.nim,
            })
            .where(eq(konsolPc.id, r.id));
        const relay = await tutupRelay(r.kanal);
        await writeAudit(session.nim, pemilik ? "konsol_akhiri" : "konsol_putus", {
            id: r.id,
            alasan,
            relay,
        });
        return void res.status(200).json({ ok: true, relay });
    }

    if (tipe === "konsol_keberatan") {
        if (!istimewa || pemilik) return void res.status(403).json({ ok: false, kode: "tanpa_hak" });
        const jenis = body.jenis;
        if (jenis !== "oke" && jenis !== "tanya" && jenis !== "tolak")
            return void res.status(200).json({ ok: false, kode: "format_salah" });
        const isi = teks(body.teks);
        if (jenis !== "oke" && isi.length < 5) return void res.status(200).json({ ok: false, kode: "alasan_kosong" });
        await db.insert(konsolKeberatan).values({ konsolId: r.id, nim: session.nim, jenis, teks: isi || null });
        await writeAudit(session.nim, `konsol_${jenis}`, { id: r.id, teks: isi });
        if (jenis === "tolak" && TERBUKA.includes(r.status)) {
            await db
                .update(konsolPc)
                .set({
                    status: "diputus",
                    selesai: new Date(),
                    alasanSelesai: isi,
                    diputusOleh: session.nim,
                })
                .where(eq(konsolPc.id, r.id));
            await tutupRelay(r.kanal);
        }
        return void res.status(200).json({ ok: true });
    }

    res.status(200).json({ ok: false, kode: "format_salah" });
}
