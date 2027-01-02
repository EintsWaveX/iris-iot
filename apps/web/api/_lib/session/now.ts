/**
 * What the pages poll about the running session.
 *
 * GET now      an Asisten or a Praktikan: module, timing and broadcast only, never the roster
 * GET current  an Asisten: the running session and its roster
 * GET waspada  an Asisten: what needs attention right now
 */
// ===== Imports =====

import { and, desc, eq, gte, ne, sql } from "drizzle-orm";
import { hostKuis } from "../../../server/kuis-host.js";
import { kodeMasukSesi, type SessionPayload } from "../../../src/lib/auth.js";
import { getDb } from "../../../src/lib/db.js";
import { semesterDariTanggal } from "../../../src/lib/schedule/parser.js";
import { durasiSesi } from "../../../src/lib/schedule/timetable.js";
import { anggota, audit, kelompok, percobaanMasuk, sesiKelompok } from "../../../src/lib/schema.js";
import { dalamSaring, saringNomor } from "../../../src/lib/session/parallel.js";
import { currentSesi, resolvePraktikan, sesiBerjalanSemua, sesiModul4 } from "../../../src/lib/session/sessions.js";
import { LAYANAN_MODUL } from "../../../src/lib/session/start-check.js";
import { totAktif } from "../../../src/lib/session/tot-setting.js";
import { praktikanHanyaLihat } from "../../../src/lib/session/tot.js";
import { bacaPerburuanSesi } from "../hunt/hunt-switch.js";
import { klpGrup, klpPerNim } from "../seelabs/export.js";
import { AMBANG_GALAT } from "../shared/errors.js";
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { currentSession } from "../shared/session.js";
import { asistenMengajar } from "./attendance.js";
import { bisaJawab, panggilanTerbuka } from "./call-dev.js";
import { hakKendaliSesi } from "./control-rights.js";
import { faktaPc } from "./start-check.js";
import { ONLINE_MS } from "../../../src/lib/team/presence.js";
import { siarkan } from "../shared/broadcast.js";

/**
 * Stamps an Asisten as active (lib/team/presence.ts): one conditional UPDATE,
 * so at most one write every 45 s per person however often they poll. When
 * they were offline before, every open Team page hears it ("online").
 */

export async function tandaiAktif(nim: string): Promise<void> {
    try {
        const hasil = await getDb().execute(sql`
      UPDATE asisten a SET terakhir_aktif = now()
      FROM (SELECT terakhir_aktif AS lama FROM asisten WHERE nim = ${nim}) s
      WHERE a.nim = ${nim}
        AND (a.terakhir_aktif IS NULL OR a.terakhir_aktif < now() - interval '45 seconds')
      RETURNING s.lama
    `);
        const list = hasil.rows as { lama: string | Date | null }[];
        if (!list.length) return;
        const lama = list[0].lama ? new Date(list[0].lama).getTime() : 0;
        if (Date.now() - lama >= ONLINE_MS) await siarkan(["online"]);
    } catch {
        /* presence is best effort; the poll itself must not fail over it */
    }
}

// ===== Helpers =====

async function rentangSesi(s: {
    kelompokDari: number;
    jumlahKelompok: number;
}): Promise<{ dari: number; sampai: number } | null> {
    return saringNomor(s, (await sesiBerjalanSemua()).length);
}

// ===== Handlers =====

/** The session banner. Never the roster: a route a Praktikan can reach must not return another student's NIM. */
export async function handleNow(req: ApiRequest, res: ApiResponse) {
    // Every signed-in page polls this while in view: an Asisten's presence.
    const saya = currentSession(req);
    if (saya?.role === "asisten") await tandaiAktif(saya.nim);
    // The quiz page plays Module 4's session (server/kuis-db.ts), whichever the Konsol has open.
    const running = hostKuis(req.headers.host) ? await sesiModul4() : await currentSesi();
    if (!running) {
        res.status(200).json({ ok: true, sesi: null });
        return;
    }
    const who = currentSession(req);
    // A Praktikan an Asisten moved to another group mid-session is told so on
    // whatever page they are (their cookie names the group they left).
    let dipindahKe: number | null = null;
    if (who?.role === "praktikan" && who.kelompokId && who.sesiId === running.id) {
        const [r] = await getDb()
            .select({ kelompokId: anggota.kelompokId, nomor: kelompok.nomor })
            .from(anggota)
            .leftJoin(kelompok, eq(kelompok.id, anggota.kelompokId))
            .where(eq(anggota.nim, who.nim))
            .limit(1);
        if (r && r.kelompokId !== who.kelompokId) dipindahKe = r.nomor;
    }
    // A Praktikan not signed in to this session learns only
    // whether it is theirs to join (on its roster), never anything about it
    // otherwise; one who chose to look around isn't nudged to join.
    // While Mode TOT is on a real Praktikan can't join: never offered.
    const bisaIkut =
        who?.role === "praktikan" && who.sesiId !== running.id
            ? !praktikanHanyaLihat(who.nim, await totAktif()) && (await resolvePraktikan(who.nim)) !== null
            : undefined;
    res.status(200).json({
        ok: true,
        sesi: {
            // Names the session's stream room.
            id: running.id,
            modul: running.modul,
            tanggal: running.tanggal,
            mulai: running.mulai,
            mulaiPada: running.mulaiPada,
            slot: running.slot,
            butuhAp: running.butuhAp,
            pengumuman: running.pengumuman,
            pengumumanPada: running.pengumumanPada,
            kelas: running.kelas,
            durasiMenit: durasiSesi(running),
            jumlahKelompok: running.jumlahKelompok,
            // Where its groups start: pages show them from 1 (src/lib/session/group-number.ts).
            kelompokDari: running.kelompokDari,
            jenis: running.jenis,
            // A praktikan whose cookie belongs to an earlier session has to sign
            // in again to be counted in this one (the mini-bar asks them to).
            milikSaya: who?.role === "praktikan" ? who.sesiId === running.id : null,
            dipindahKe: who?.role === "praktikan" ? dipindahKe : undefined,
            bisaIkut,
            lihatSaja: who?.role === "praktikan" && who.sesiId !== running.id ? !!who.lihat : undefined,
            // An Asisten teaching it gets the "Sesimu berjalan" bar on every page.
            mengajar: who?.role === "asisten" ? await asistenMengajar(running, who.nim) : null,
            // The sign-in code, for the projector and the Asisten's bars. Never
            // to a Praktikan or a visitor.
            kodeMasuk: who?.role === "asisten" ? kodeMasukSesi(running) : undefined,
        },
    });
}

/**
 * GET /api/session/waspada -- asisten-only. What the alert on
 * every Asisten page watches (shell/LabAlert.tsx): server errors in the
 * last AMBANG_GALAT.menit minutes (api/_lib/shared/errors.ts saves them), and,
 * while a session that needs the PC runs, whether the PC went silent.
 * Also the running session's failed sign-ins of the last 10
 * minutes, for the Konsol's Ada Masalah? ("A student can't sign in").
 */
export async function handleWaspada(_req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const db = getDb();
    // Panggil DEV: open calls, for the DEVs and for the caller.
    const [panggil, dev] = await Promise.all([panggilanTerbuka(), bisaJawab(session.nim)]);
    const sejak = new Date(Date.now() - AMBANG_GALAT.menit * 60_000);
    const [[n], [terakhir], running] = await Promise.all([
        db
            .select({ n: sql<number>`count(*)::int` })
            .from(audit)
            .where(and(eq(audit.aksi, "galat_server"), gte(audit.pada, sejak))),
        db
            .select({ id: audit.id, pada: audit.pada, detail: audit.detail })
            .from(audit)
            .where(eq(audit.aksi, "galat_server"))
            .orderBy(desc(audit.id))
            .limit(1),
        currentSesi(),
    ]);
    let pc: {
        luring: boolean;
        umurDetik: number | null;
        luringPada: string | null;
        serverId: number | null;
    } | null = null;
    if (running && running.modul in LAYANAN_MODUL) {
        const f = await faktaPc();
        pc = {
            luring: !f || f.umurDetik === null || f.umurDetik > f.batasLuringDetik,
            umurDetik: f?.umurDetik ?? null,
            // When the PC counts as silent unless it beats again, for the page's
            // own timer.
            luringPada:
                f && f.umurDetik !== null
                    ? new Date(Date.now() + (f.batasLuringDetik - f.umurDetik) * 1000).toISOString()
                    : null,
            // The banner opens this PC, not the server list .
            serverId: f?.id ?? null,
        };
    }
    const gagalMasuk = running
        ? await db
              .select({ nim: percobaanMasuk.nim, jenis: percobaanMasuk.jenis, pada: percobaanMasuk.pada })
              .from(percobaanMasuk)
              .where(
                  and(
                      eq(percobaanMasuk.sesiId, running.id),
                      eq(percobaanMasuk.berhasil, false),
                      ne(percobaanMasuk.jenis, "asisten"),
                      gte(percobaanMasuk.pada, new Date(Date.now() - 10 * 60_000)),
                  ),
              )
              .orderBy(desc(percobaanMasuk.pada))
              .limit(20)
        : [];
    let pesan = "";
    try {
        pesan = String((JSON.parse(terakhir?.detail ?? "{}") as { pesan?: unknown }).pesan ?? "");
    } catch {
        /* an old row with a plain detail */
    }
    res.status(200).json({
        ok: true,
        galat: {
            jumlah: n?.n ?? 0,
            menit: AMBANG_GALAT.menit,
            ambang: AMBANG_GALAT.jumlah,
            terakhir: terakhir
                ? { id: terakhir.id, pada: terakhir.pada.toISOString(), pesan: pesan.slice(0, 200) }
                : null,
        },
        pc,
        sesi: running ? { id: running.id, modul: running.modul } : null,
        gagalMasuk: gagalMasuk.map((x) => ({ nim: x.nim, jenis: x.jenis, pada: x.pada.toISOString() })),
        panggilan: {
            bisaJawab: dev,
            untukku: dev ? panggil.filter((c) => c.oleh.nim !== session.nim && !c.datang) : [],
            milikku: panggil.find((c) => c.oleh.nim === session.nim) ?? null,
        },
    });
}

export async function handleCurrent(_req: ApiRequest, res: ApiResponse, session: SessionPayload) {
    const db = getDb();
    // Independent reads, so one round trip instead of four in a row: this
    // call gates the whole console, and a cold start already costs enough.
    const [running, groups, members] = await Promise.all([
        currentSesi(),
        // A group left out of the last roster save is archived (aktif false):
        // it keeps its history but is no longer part of the roster.
        db.select().from(kelompok).where(eq(kelompok.aktif, true)),
        db.select({ kelompokId: anggota.kelompokId, nim: anggota.nim, nama: anggota.nama }).from(anggota),
    ]);
    const overrides = running ? await db.select().from(sesiKelompok).where(eq(sesiKelompok.sesiId, running.id)) : [];
    const overrideByKelompokId = new Map(overrides.map((o) => [o.kelompokId, o]));
    // Parallel sessions: only this session's groups (no filter for a lone session).
    const rentang = running ? await rentangSesi(running) : null;
    // The KLP badge: each group's members' own SeeLabs KLPs (Spec 3, src/lib/session/parallel.ts).
    const klpNim = running
        ? await klpPerNim(
              db,
              semesterDariTanggal(running.tanggal),
              members.map((m) => m.nim),
          )
        : new Map<string, string>();

    const roster = groups
        .filter((g) => dalamSaring(g.nomor, rentang))
        .sort((a, b) => a.nomor - b.nomor)
        .map((g) => ({
            id: g.id,
            nomor: g.nomor,
            nama: g.nama,
            aktif: g.aktif,
            sesiAktif: overrideByKelompokId.get(g.id)?.aktif ?? true,
            anggota: members.filter((m) => m.kelompokId === g.id).map((m) => ({ nim: m.nim, nama: m.nama })),
            klp: klpGrup(
                members.filter((m) => m.kelompokId === g.id).map((m) => m.nim),
                klpNim,
            ),
        }));

    // Asisten-only route: the sign-in code rides along for the session bar,
    // and whether this Asisten may run it (end, extend, announce).
    const kendali = running ? (await hakKendaliSesi(session.nim, running.id)) === "ok" : false;
    res.status(200).json({
        ok: true,
        sesi: running
            ? {
                  ...running,
                  kodeMasuk: kodeMasukSesi(running),
                  kendali,
                  // The session bar's Mulai/Selesai Perburuan
                  perburuan: running.modul === 4 ? await bacaPerburuanSesi(running.id) : null,
              }
            : null,
        roster,
        // Every running session, newest first, for the Konsol's switcher (src/lib/session/parallel.ts).
        berjalan: (await sesiBerjalanSemua()).map((x) => ({
            id: x.id,
            modul: x.modul,
            mulai: x.mulai,
            jenis: x.jenis,
            jumlahKelompok: x.jumlahKelompok,
            kelompokDari: x.kelompokDari,
        })),
    });
}
