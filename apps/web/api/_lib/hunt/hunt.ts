/**
 * GET /api/session/perburuan: one group's view
 * of the Module 4 hunt for the module page's Perburuan step. A Praktikan
 * reads their own group; an Asisten reads the group they view as
 * (?kelompok=, Lihat Sebagai Praktikan).
 *
 * The hunt itself runs on the PC's scoreboard at hunt.irisiotlab.com
 * (phones stay on their own mobile data, and each group's own
 * phone makes the hotspot for its Beacon and Hunter), so this only reports:
 * the state of the round, the link phones open (with today's join code, only
 * while the hunt is open), the hotspot name and password the group sets on
 * its phone, who in the group has joined, and the result.
 */
import { and, desc, eq, gte, isNotNull, sql } from "drizzle-orm";
import type { ApiRequest, ApiResponse } from "../shared/http.js";
import { getDb } from "../../../src/lib/db.js";
import { anggota as anggotaT, kelompok, server } from "../../../src/lib/schema.js";
import { currentSesi } from "../../../src/lib/session/sessions.js";
import type { SessionPayload } from "../../../src/lib/auth.js";
import { bacaPerburuanSesi } from "./hunt-switch.js";
import { bacaJaringanHunt } from "../../../src/lib/hunt/network-setting.js";
import {
    hotspotKelompok,
    keadaanPerburuan,
    penghargaanKelompok,
    perburuanBerjalan,
    saringHotspot,
    saringPerburuan,
    tautanPerburuan,
    wifiIrisIot,
    type Ringkas,
} from "../../../src/lib/hunt/hunt.js";

/** The PC running the hunt is the one that reported a summary lately; there
 *  is only ever one hunt at a time. `hotspot` is the Wi-Fi the PC reported
 *  making (IRIS_IOT network), when it did. */
async function bacaPcHunt(): Promise<{
    ringkas: Ringkas | null;
    hotspot: { ssid: string; sandi: string | null } | null;
}> {
    const [srv] = await getDb()
        .select({ perburuan: server.perburuan, hotspot: server.hotspot })
        .from(server)
        .where(and(isNotNull(server.perburuanPada), gte(server.perburuanPada, sql`now() - interval '2 minutes'`)))
        .orderBy(desc(server.perburuanPada))
        .limit(1);
    return {
        ringkas: srv ? saringPerburuan(srv.perburuan) : null,
        hotspot: srv ? saringHotspot(srv.hotspot) : null,
    };
}

/** The Asisten token for the scoreboard's Mission Control, while the PC reports its hunt. Only
 *  api/_lib/hunt/scoreboard-token.ts calls this, for a signed-in Asisten; handlePerburuan below never
 *  includes it, whoever asks. */
export async function tokenAsisten(): Promise<string | null> {
    return (await bacaPcHunt()).ringkas?.token ?? null;
}

/** One group's board key (HUNT_KEY in the sketches), or null while the hunt
 *  isn't open: the keys are tied to the hunt's session, which exists only
 *  after the Asisten's Mulai Perburuan, so before it there is nothing to
 *  hand out. Used by the Perburuan step and to fill the sketch download. */
export async function kunciPapanKelompok(sesiId: number, nomor: number): Promise<string | null> {
    return (await kunciPapanSemua(sesiId))[String(nomor)] ?? null;
}

/** Every group's board key the PC lists (groups 1 to 10), or none while the hunt isn't open. A shared
 *  Beacon (api/_lib/hunt/beacon-extra.ts) needs the keys of all the groups it serves. */
export async function kunciPapanSemua(sesiId: number): Promise<Record<string, string>> {
    const { ringkas } = await bacaPcHunt();
    const perburuan = await bacaPerburuanSesi(sesiId);
    const terbuka = perburuanBerjalan(perburuan) && ringkas?.sesi != null;
    return terbuka ? (ringkas?.kunci ?? {}) : {};
}

export async function handlePerburuan(req: ApiRequest, res: ApiResponse, who: SessionPayload) {
    res.setHeader("Cache-Control", "no-store");
    const running = await currentSesi();
    const nomor = who.kelompokNomor;
    if (!running || running.modul !== 4 || !nomor) {
        res.status(200).json({ ok: true, aktif: false });
        return;
    }

    const db = getDb();
    const { ringkas, hotspot: hotspotPc } = await bacaPcHunt();
    const jaringan = await bacaJaringanHunt();
    // The step opens only with the Asisten's Mulai Perburuan
    const perburuan = await bacaPerburuanSesi(running.id);
    // Every member scans the same screen and types their own NIM on the phone
    // (ruled 22:49). The link carries today's join code, but only while the
    // Asisten's hunt is open: before Mulai and after Selesai nobody needs it,
    // and a code that is never shown cannot leak.
    // The code and the keys are tied to the hunt's session, so they are only
    // shown once that session exists: before it, the hunt would hand out a
    // value that changes a moment later.
    const terbuka = perburuanBerjalan(perburuan) && ringkas?.sesi != null;
    const url = tautanPerburuan(terbuka ? (ringkas?.kode ?? null) : null, jaringan);
    // A group is only ever given its own board key
    const kunciPapan = terbuka ? (ringkas?.kunci[String(nomor)] ?? null) : null;

    // The same roster the PC got (session/sessions.ts's jadwalModul4Hari): the group's
    // members, so names and the hunt's NIMs line up.
    const nama = await db
        .select({ nim: anggotaT.nim, nama: anggotaT.nama })
        .from(anggotaT)
        .innerJoin(kelompok, eq(kelompok.id, anggotaT.kelompokId))
        .where(eq(kelompok.nomor, nomor));
    const g = ringkas?.grup.find((x) => x.grup === nomor) ?? null;
    const namaDari = new Map(nama.map((r) => [r.nim, r.nama]));
    // The web's roster names everyone; the hunt adds role and presence.
    const dariHunt = new Map((g?.anggota ?? []).map((a) => [a.nim, a]));
    const anggota = [
        ...nama.map((r) => ({
            nama: r.nama,
            aku: r.nim === who.nim,
            peran: dariHunt.get(r.nim)?.peran ?? null,
            hadir: dariHunt.get(r.nim)?.hadir ?? false,
        })),
        ...(g?.anggota ?? [])
            .filter((a) => !namaDari.has(a.nim))
            .map((a) => ({ nama: a.nim, aku: a.nim === who.nim, peran: a.peran, hadir: a.hadir })),
    ];

    res.status(200).json({
        ok: true,
        aktif: true,
        keadaan: keadaanPerburuan(ringkas, nomor, perburuan),
        pcTerhubung: !!ringkas,
        // The hunt's own roster doesn't hold this NIM (a late roster change):
        // the step says to ask the Asisten instead of showing a link that fails.
        terdaftar: who.role !== "praktikan" || !g || g.anggota.some((a) => a.nim === who.nim),
        url,
        jaringan,
        // internet: the group's phone makes this hotspot; iris_iot: the PC makes
        // the Wi-Fi (shown as a QR), so there is no per-group hotspot.
        hotspot: jaringan === "internet" ? hotspotKelompok(nomor) : null,
        wifi: jaringan === "iris_iot" ? wifiIrisIot(hotspotPc) : null,
        kunciPapan,
        // Which round of keys the PC is on, when it last turned, and whether this
        // group's boards are still sending an old one
        kunciEpoch: terbuka ? (ringkas?.kunciEpoch ?? 0) : 0,
        kunciDiputar: terbuka ? (ringkas?.kunciDiputar ?? null) : null,
        kunciLama: terbuka && (ringkas?.kunciSalah ?? []).includes(nomor),
        berjalan: ringkas?.berjalan ?? 0,
        jumlahKelompok: ringkas?.grup.length ?? 0,
        kelompok: {
            nomor,
            status: g?.status ?? null,
            heat: g?.heat ?? null,
            rank: g?.rank ?? null,
            durasi: g?.durasi ?? null,
            klaimKe: g?.klaimKe ?? null,
            anggota,
        },
        penghargaan: penghargaanKelompok(ringkas?.penghargaan ?? null, nomor),
        peristiwa: (ringkas?.peristiwa ?? []).filter((e) => e.grup === nomor),
    });
}
