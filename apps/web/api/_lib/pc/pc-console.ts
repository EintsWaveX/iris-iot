/**
 * Konsol PC: the open console, who is in it, and who waits. Rules and tickets live in src/lib/pc/pc-console.ts.
 *
 * GET /api/server/:id?aksi=konsol  any Asisten: the open console with who is in it, their own request and their place in it;
 * the Pencipta, the Inti and DEV also get the requests waiting for them and the recent history.
 *
 * Nothing here talks to the PC directly: opening queues the agent command `konsol.buka` (delivered on the next heartbeat),
 * and cutting off asks the relay to close the room, which ends the bridge on the PC.
 */
// ===== Imports =====

import { createHmac } from "node:crypto";
import { and, desc, eq, gte, inArray, ne } from "drizzle-orm";
import { getDb } from "../../../src/lib/db.js";
import {
    bolehKonsol,
    istimewaKonsol,
    sisaDetikKonsol,
    statusEfektif,
    type KonsolStatus,
} from "../../../src/lib/pc/pc-console.js";
import { bacaKondisi } from "../../../src/lib/pc/server-facts.js";
import { asisten, konsolKeberatan, konsolPc, konsolPeserta, server } from "../../../src/lib/schema.js";
import { currentSesi } from "../../../src/lib/session/sessions.js";
import type { ApiResponse } from "../shared/http.js";
import { muatOrang, type OrangHak } from "../shared/rights.js";

// ===== Types =====

export type Row = typeof konsolPc.$inferSelect;

type Peserta = typeof konsolPeserta.$inferSelect;

// ===== Constants =====

export const TERBUKA: KonsolStatus[] = ["diminta", "disetujui", "aktif"];

export const BERJALAN: KonsolStatus[] = ["disetujui", "aktif"];

// ===== Helpers =====

/** The relay's address and the shared secret, or null when not set up. */
export function konsolEnv(): { relay: string; secret: string } | null {
    const relay = process.env.KONSOL_RELAY_URL?.trim();
    const secret = process.env.KONSOL_RELAY_SECRET?.trim();
    if (!relay || !secret || secret.length < 32 || !/^wss?:\/\//.test(relay)) return null;
    return { relay: relay.replace(/\/+$/, ""), secret };
}

/**
 * What the session and exam rooms need: the shared secret that signs their tickets, and the relay's address
 * when one is set (the old way in, kept as a fallback while the rooms live in this server). Null without a secret.
 */
export function ruangEnv(): { relay: string | null; secret: string } | null {
    const secret = process.env.KONSOL_RELAY_SECRET?.trim();
    if (!secret || secret.length < 32) return null;
    const relay = process.env.KONSOL_RELAY_URL?.trim();
    return {
        relay: relay && /^wss?:\/\//.test(relay) ? relay.replace(/\/+$/, "") : null,
        secret,
    };
}

/** Brings a row's status up to date (expiry, the 60 minute cap). */
export async function segarkan(r: Row): Promise<Row> {
    const s = statusEfektif(r);
    if (s === r.status) return r;
    const set = {
        status: s,
        selesai: r.selesai ?? new Date(),
        alasanSelesai: r.alasanSelesai ?? (s === "selesai" ? "batas_waktu" : "kedaluwarsa"),
    };
    await getDb().update(konsolPc).set(set).where(eq(konsolPc.id, r.id));
    if (s === "selesai") await tutupRelay(r.kanal);
    return { ...r, ...set };
}

/** Asks the relay to close a room (cut off, reject, the cap). */
export async function tutupRelay(kanal: string): Promise<boolean> {
    const env = konsolEnv();
    if (!env) return false;
    const ts = Math.floor(Date.now() / 1000);
    const tanda = createHmac("sha256", env.secret).update(`tutup|${kanal}|${ts}`).digest("hex");
    try {
        const r = await fetch(`${env.relay.replace(/^ws/, "http")}/tutup/${kanal}`, {
            method: "POST",
            headers: { "x-konsol-ts": String(ts), "x-konsol-tanda": tanda },
            signal: AbortSignal.timeout(5000),
        });
        return r.ok;
    } catch {
        return false;
    }
}

export async function nama(nims: (string | null | undefined)[]): Promise<Map<string, string>> {
    const list = [...new Set(nims.filter((n): n is string => !!n))];
    if (!list.length) return new Map();
    const rows = await getDb()
        .select({ nim: asisten.nim, nama: asisten.nama, kode: asisten.kode })
        .from(asisten)
        .where(inArray(asisten.nim, list));
    return new Map(rows.map((r) => [r.nim, r.kode ? `${r.nama} (${r.kode})` : r.nama]));
}

export function publik(r: Row, n: Map<string, string>) {
    return {
        id: r.id,
        target: r.target,
        alasan: r.alasan,
        status: r.status,
        oleh: r.nim,
        olehNama: n.get(r.nim) ?? r.nim,
        disetujuiOleh: r.disetujuiOleh ? (n.get(r.disetujuiOleh) ?? r.disetujuiOleh) : null,
        tanpaPersetujuan: r.tanpaPersetujuan,
        paksa: r.overrideSesiOleh ? { oleh: n.get(r.overrideSesiOleh) ?? "", alasan: r.overrideAlasan } : null,
        dimintaPada: r.dimintaPada,
        mulai: r.mulai,
        selesai: r.selesai,
        alasanSelesai: r.alasanSelesai,
        diputusOleh: r.diputusOleh ? (n.get(r.diputusOleh) ?? r.diputusOleh) : null,
        transkripBytes: r.transkripBytes,
        sisaDetik: r.status === "aktif" || r.status === "disetujui" ? sisaDetikKonsol(r) : null,
    };
}

function publikPeserta(p: Peserta, n: Map<string, string>) {
    return {
        id: p.id,
        konsolId: p.konsolId,
        nim: p.nim,
        nama: n.get(p.nim) ?? p.nim,
        status: p.status,
        alasan: p.alasan,
        tanpaPersetujuan: p.tanpaPersetujuan,
        disetujuiOleh: p.disetujuiOleh ? (n.get(p.disetujuiOleh) ?? p.disetujuiOleh) : null,
        dimintaPada: p.dimintaPada,
    };
}

export async function sesiBerjalan() {
    const s = await currentSesi();
    return s ? { modul: s.modul, slot: s.slot, tanggal: s.tanggal, mulai: s.mulai } : null;
}

async function pesertaDari(konsolIds: number[]): Promise<Peserta[]> {
    if (!konsolIds.length) return [];
    return getDb()
        .select()
        .from(konsolPeserta)
        .where(inArray(konsolPeserta.konsolId, konsolIds))
        .orderBy(konsolPeserta.dimintaPada);
}

/** May answer a join request to console `r`: its owner, or the Pencipta,
 *  the Inti and DEV (never the asker). */
export function bolehJawabGabung(o: OrangHak, r: Row, p: Peserta): boolean {
    if (p.nim === o.nim) return false;
    return r.nim === o.nim || istimewaKonsol(o);
}

/** Who can answer a request: the Pencipta, the Inti and DEV, still active. */
async function pemeriksa(nim: string) {
    const rows = await getDb()
        .select({
            nim: asisten.nim,
            nama: asisten.nama,
            kode: asisten.kode,
            badges: asisten.badges,
            tier: asisten.tier,
        })
        .from(asisten)
        .where(eq(asisten.status, "aktif"));
    return rows
        .filter((d) => d.nim !== nim && istimewaKonsol(d))
        .map((d) => ({ kode: d.kode, nama: d.kode ? `${d.nama} (${d.kode})` : d.nama }));
}

/** For the nav dot: what waits for this person on any PC. The Pencipta,
 *  the Inti and DEV: requests to answer, and consoles one of them opened
 *  that they haven't looked at. Anyone: requests to join a console they
 *  own (or, for those three, any console). */
export async function konsolMenunggu(nim: string): Promise<number> {
    const orang = await muatOrang(nim);
    if (!orang) return 0;
    const istimewa = istimewaKonsol(orang);
    const db = getDb();
    const since = new Date(Date.now() - 60 * 60_000);
    const rows = await db
        .select()
        .from(konsolPc)
        .where(and(inArray(konsolPc.status, TERBUKA), gte(konsolPc.dimintaPada, since)));
    let n = 0;
    if (istimewa) {
        const terbuka = rows.filter((r) => {
            if (r.nim === nim) return false;
            const s = statusEfektif(r);
            return s === "diminta" || (r.tanpaPersetujuan && (s === "aktif" || s === "disetujui"));
        });
        if (terbuka.length) {
            const sudah = await db
                .select({ konsolId: konsolKeberatan.konsolId })
                .from(konsolKeberatan)
                .where(
                    and(
                        eq(konsolKeberatan.nim, nim),
                        inArray(
                            konsolKeberatan.konsolId,
                            terbuka.map((r) => r.id),
                        ),
                    ),
                );
            n += terbuka.filter((r) => r.status === "diminta" || !sudah.some((k) => k.konsolId === r.id)).length;
        }
    }
    const berjalan = rows.filter((r) => BERJALAN.includes(statusEfektif(r)));
    if (berjalan.length) {
        const minta = await db
            .select()
            .from(konsolPeserta)
            .where(
                and(
                    eq(konsolPeserta.status, "diminta"),
                    ne(konsolPeserta.nim, nim),
                    inArray(
                        konsolPeserta.konsolId,
                        berjalan.map((r) => r.id),
                    ),
                ),
            );
        n += minta.filter((p) => {
            const r = berjalan.find((x) => x.id === p.konsolId)!;
            return bolehJawabGabung(orang, r, p);
        }).length;
    }
    return n;
}

// ===== Handlers =====

export async function handleKonsolGet(res: ApiResponse, serverId: number, nim: string) {
    const db = getDb();
    const orang = await muatOrang(nim);
    const istimewa = orang ? istimewaKonsol(orang) : false;
    const boleh = orang ? bolehKonsol(orang) : false;
    const rows = await Promise.all(
        (
            await db.select().from(konsolPc).where(eq(konsolPc.serverId, serverId)).orderBy(desc(konsolPc.id)).limit(20)
        ).map(segarkan),
    );
    const aktifRow = rows.find((r) => BERJALAN.includes(r.status)) ?? null;
    const peserta = await pesertaDari(rows.filter((r) => TERBUKA.includes(r.status)).map((r) => r.id));
    const n = await nama([
        ...rows.flatMap((r) => [r.nim, r.disetujuiOleh, r.overrideSesiOleh, r.diputusOleh]),
        ...peserta.flatMap((p) => [p.nim, p.disetujuiOleh]),
    ]);
    const diAktif = aktifRow ? peserta.filter((p) => p.konsolId === aktifRow.id) : [];
    const sayaDiAktif = diAktif.find((p) => p.nim === nim) ?? null;
    const aktif = aktifRow
        ? {
              ...publik(aktifRow, n),
              peserta: diAktif.filter((p) => p.status === "disetujui").map((p) => publikPeserta(p, n)),
          }
        : null;
    // Whether the PC said it can show its own screen; null when
    // an older agent never said.
    const [srv] = await db.select({ kondisi: server.kondisi }).from(server).where(eq(server.id, serverId)).limit(1);
    const base = {
        ok: true,
        siap: konsolEnv() !== null,
        layar: bacaKondisi(srv?.kondisi)?.layar ?? null,
        // Old name, still read by the page: "joins and opens without asking".
        dev: istimewa,
        istimewa,
        boleh,
        aktif,
        // My place in the open console.
        saya: !aktifRow
            ? null
            : aktifRow.nim === nim
              ? { peran: "pemilik" as const }
              : sayaDiAktif
                ? {
                      peran:
                          sayaDiAktif.status === "disetujui"
                              ? ("peserta" as const)
                              : sayaDiAktif.status === "diminta"
                                ? ("diminta" as const)
                                : ("ditolak" as const),
                      pesertaId: sayaDiAktif.id,
                  }
                : { peran: null },
    };
    const mine = rows.find((r) => r.nim === nim && (TERBUKA.includes(r.status) || r === rows[0])) ?? null;
    // Join requests I can answer, on any open console of this PC.
    const gabung = orang
        ? peserta
              .filter((p) => p.status === "diminta")
              .filter((p) => {
                  const r = rows.find((x) => x.id === p.konsolId);
                  return r && BERJALAN.includes(r.status) && bolehJawabGabung(orang, r, p);
              })
              .map((p) => {
                  const r = rows.find((x) => x.id === p.konsolId)!;
                  return { ...publikPeserta(p, n), target: r.target, pemilikNama: n.get(r.nim) ?? r.nim };
              })
        : [];
    if (!istimewa) {
        res.status(200).json({
            ...base,
            sesi: await sesiBerjalan(),
            pemeriksa: await pemeriksa(nim),
            milikku: mine ? publik(mine, n) : null,
            untukku: [],
            gabungUntukku: gabung,
            riwayat: rows
                .filter((r) => r.nim === nim && !TERBUKA.includes(r.status))
                .slice(0, 8)
                .map((r) => publik(r, n)),
        });
        return;
    }
    const ids = rows.map((r) => r.id);
    const keb = ids.length ? await db.select().from(konsolKeberatan).where(inArray(konsolKeberatan.konsolId, ids)) : [];
    const kn = await nama(keb.map((k) => k.nim));
    res.status(200).json({
        ...base,
        sesi: await sesiBerjalan(),
        pemeriksa: await pemeriksa(nim),
        milikku: mine ? publik(mine, n) : null,
        // Waiting for me: someone else's request, or a console one of us opened
        // without an approver that I haven't answered yet.
        untukku: rows
            .filter(
                (r) =>
                    r.nim !== nim &&
                    (r.status === "diminta" ||
                        (r.tanpaPersetujuan &&
                            BERJALAN.includes(r.status) &&
                            !keb.some((k) => k.konsolId === r.id && k.nim === nim))),
            )
            .map((r) => publik(r, n)),
        gabungUntukku: gabung,
        keberatan: keb.map((k) => ({
            konsolId: k.konsolId,
            jenis: k.jenis,
            teks: k.teks,
            olehNama: kn.get(k.nim) ?? k.nim,
            pada: k.dibuatPada,
        })),
        riwayat: rows
            .filter((r) => !TERBUKA.includes(r.status))
            .slice(0, 8)
            .map((r) => publik(r, n)),
    });
}
