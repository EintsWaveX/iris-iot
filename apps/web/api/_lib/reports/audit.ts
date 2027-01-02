/**
 * GET /api/session/audit?jenis=&aktor=&dari=&sampai=&sebelum=: the audit log, newest first, 100 lines a page (sebelum = the
 * last id seen). The audit right only (Admins). jenis is a Reports › Audit tab (src/lib/reports/audit-types.ts). Each page
 * carries the sessions, groups, slots and servers its lines point at, so the browser can write them as sentences.
 */
// ===== Imports =====

import { and, desc, eq, gte, inArray, like, lt, lte, not, sql } from "drizzle-orm";
import { getDb } from "../../../src/lib/db.js";
import { AKSI_PER_JENIS, isJenisAudit } from "../../../src/lib/reports/audit-types.js";
import { audit, jadwal, kelompok, server, sesi } from "../../../src/lib/schema.js";
import { posInt, type ApiRequest, type ApiResponse } from "../shared/http.js";
import { uraiKunci } from "../team/teaching-attendance.js";
import { DATE_RE } from "../../../src/lib/guards.js";

// ===== Constants =====

const AUDIT_HALAMAN = 100;

// ===== Handlers =====

export async function handleAuditLaporan(req: ApiRequest, res: ApiResponse) {
    const q = req.query;
    const jenis = typeof q.jenis === "string" && q.jenis !== "all" ? q.jenis : null;
    const aktor = typeof q.aktor === "string" && q.aktor ? q.aktor : null;
    const dari = typeof q.dari === "string" ? q.dari : null;
    const sampai = typeof q.sampai === "string" ? q.sampai : null;
    const sebelum = q.sebelum != null ? posInt(q.sebelum) : null;
    if (
        (jenis && !isJenisAudit(jenis)) ||
        (dari && !DATE_RE.test(dari)) ||
        (sampai && !DATE_RE.test(sampai)) ||
        (q.sebelum != null && !sebelum)
    ) {
        res.status(400).json({ ok: false, kode: "format_salah" });
        return;
    }
    const hakLike = like(audit.detail, '%"hakOverride"%');
    const kondisi = [
        jenis ? inArray(audit.aksi, [...AKSI_PER_JENIS[jenis as keyof typeof AKSI_PER_JENIS]]) : undefined,
        jenis === "hak" ? hakLike : undefined,
        jenis === "tim"
            ? sql`not (${audit.aksi} = 'tim_ubah' and coalesce(${audit.detail}, '') like '%"hakOverride"%')`
            : undefined,
        aktor ? eq(audit.aktorNim, aktor) : undefined,
        dari ? gte(audit.pada, new Date(`${dari}T00:00:00+07:00`)) : undefined,
        sampai ? lte(audit.pada, new Date(`${sampai}T23:59:59.999+07:00`)) : undefined,
        sebelum ? lt(audit.id, sebelum) : undefined,
        // Sign-ins are not actions on the practicum.
        not(eq(audit.aksi, "masuk_asisten")),
    ].filter((x): x is NonNullable<typeof x> => !!x);
    const db = getDb();
    const rows = await db
        .select()
        .from(audit)
        .where(and(...kondisi))
        .orderBy(desc(audit.id))
        .limit(AUDIT_HALAMAN + 1);
    const lagi = rows.length > AUDIT_HALAMAN;
    const page = rows.slice(0, AUDIT_HALAMAN);

    const ids = {
        sesi: new Set<number>(),
        kelompok: new Set<number>(),
        jadwal: new Set<number>(),
        server: new Set<number>(),
    };
    for (const r of page) {
        let d: Record<string, unknown> = {};
        try {
            d = JSON.parse(r.detail ?? "{}") ?? {};
        } catch {
            continue;
        }
        const n = (v: unknown) => (Number.isInteger(v) && (v as number) > 0 ? (v as number) : null);
        const sId = n(d.sesiId);
        if (sId) ids.sesi.add(sId);
        const kId = n(d.kelompokId);
        if (kId) ids.kelompok.add(kId);
        const jId = n(d.jadwalId);
        if (jId) ids.jadwal.add(jId);
        // Attendance lines name their slot by key.
        const kunci = uraiKunci(d.kunci);
        if (kunci?.jenis === "j") ids.jadwal.add(kunci.jadwalId);
        else if (kunci?.jenis === "s") ids.sesi.add(kunci.sesiId);
        const srv = n(d.serverId) ?? (r.aksi.startsWith("server_") ? n(d.id) : null);
        if (srv) ids.server.add(srv);
    }
    const [sesiRows, kelRows, jadRows, srvRows] = await Promise.all([
        ids.sesi.size
            ? db
                  .select({
                      id: sesi.id,
                      tanggal: sesi.tanggal,
                      slot: sesi.slot,
                      modul: sesi.modul,
                      kelompokDari: sesi.kelompokDari,
                  })
                  .from(sesi)
                  .where(inArray(sesi.id, [...ids.sesi]))
            : [],
        ids.kelompok.size
            ? db
                  .select({ id: kelompok.id, nomor: kelompok.nomor })
                  .from(kelompok)
                  .where(inArray(kelompok.id, [...ids.kelompok]))
            : [],
        ids.jadwal.size
            ? db
                  .select({ id: jadwal.id, hari: jadwal.hari, slot: jadwal.slot })
                  .from(jadwal)
                  .where(inArray(jadwal.id, [...ids.jadwal]))
            : [],
        ids.server.size
            ? db
                  .select({ id: server.id, nama: server.nama, kode: server.kode })
                  .from(server)
                  .where(inArray(server.id, [...ids.server]))
            : [],
    ]);
    res.status(200).json({
        ok: true,
        audit: page,
        lagi,
        konteks: { sesi: sesiRows, kelompok: kelRows, jadwal: jadRows, server: srvRows },
    });
}
