/** What the Konsol works out from a session's data: its desks, what waits for an Asisten, how it ended, its history. */
import { emptyLeft } from "../../lib/scores/entry";
import { roomOf } from "../../lib/console/room";
import { depan, riwayatDari, tugasDari } from "../../lib/console/tasks";
import type { Lang } from "../../lib/language";
import { batasNilai } from "../../lib/reports/missing-scores";
import type { Desk } from "./Room";
import { cellOf, type Kolom, type Matriks } from "./RunBoard";
import type { SeelabsData } from "./seelabs/data";
import type { AsistenRef, GroupRow, NilaiData, SesiRunning, SesiSelesai } from "./types";
import type { HadirSlotState } from "./useHadirSlot";

// ===== Types =====

/** Everything read about the session in view; null = not here yet. */
export interface SessionData {
    groups: GroupRow[];
    /** Who holds each group: group id to NIM */
    pemilik: Record<number, string>;
    asisten: Map<string, AsistenRef>;
    nilai: NilaiData | null;
    /** Every group against every blank */
    mtx: Matriks | null;
    kolom: Kolom[];
    seelabs: SeelabsData | null;
    hadir: HadirSlotState["data"];
    /** My NIM */
    saya: string;
    ended: boolean;
}

// ===== Functions =====

/** The desk of each group, as the room draws it. */
export function desksOf({
    groups,
    pemilik,
    asisten,
    nilai,
    mtx,
    kolom,
    seelabs,
    hadir,
    saya,
    ended,
}: SessionData): Desk[] {
    const belumDatang = new Set(
        (hadir?.hadir?.baris ?? [])
            .filter((b) => b.diharapkan && !b.hadirPada && ["mangkir", "lewat"].includes(b.status))
            .map((b) => b.nim),
    );
    return groups.map((g) => {
        const owner = pemilik[g.id] ?? null;
        const n = nilai?.kelompok.find((k) => k.id === g.id);
        const total = n ? n.anggota.length * nilai!.komponen.length : 0;
        const kode = owner ? (asisten.get(owner)?.kode?.toUpperCase() ?? null) : null;
        return {
            g,
            kode,
            facts: {
                aktif: g.sesiAktif,
                cells: mtx
                    ? kolom.map((k) => {
                          const c = mtx.sel[g.id]?.[k.soal];
                          return { label: k.label, state: cellOf(c), tries: c ? c.salah || c.percobaan : 0 };
                      })
                    : null,
                benar: g.benar,
                total: g.total,
                members: g.anggota,
                data: g.telemetri
                    ? {
                          count: g.telemetri.count,
                          delayMs: g.telemetri.delayMedianMs,
                          terakhir: g.telemetri.terakhir,
                          silence: g.telemetri.silence,
                      }
                    : null,
                owner: owner && (kode ?? owner),
                mine: owner !== null && owner === saya,
                ownerAbsent: owner !== null && belumDatang.has(owner),
                scores: n
                    ? {
                          terisi: total - emptyLeft(n, nilai!.komponen),
                          total,
                          terkirim: nilai!.terkirim[g.nomor]?.pada ?? null,
                      }
                    : null,
                butuhAkun: seelabs?.kelompok.find((k) => k.nomor === g.nomor)?.status === "butuh_akun",
                berakhir: ended,
            },
        };
    });
}

/** What waits for an Asisten in a running session. */
export function todosOf(
    { mtx, kolom, hadir }: SessionData,
    desks: Desk[],
    saat: { menit: number; meKode: string; umumkan: boolean },
    lang: Lang,
) {
    const salahDi = (id: number) =>
        kolom.flatMap((k) => {
            const c = mtx?.sel[id]?.[k.soal];
            return c && cellOf(c) === "w" ? [{ soal: k.soal, label: k.label, isi: c.isi }] : [];
        });
    return tugasDari(
        {
            desks: desks.map((d) => ({
                id: d.g.id,
                nomor: d.g.nomor,
                mine: d.facts.mine,
                aktif: d.facts.aktif,
                owner: d.facts.owner,
                ownerAbsent: d.facts.ownerAbsent,
                butuhAkun: d.facts.butuhAkun,
                members: d.g.anggota,
                wrong: salahDi(d.g.id),
            })),
            tawaran: (hadir?.mengajar ?? []).filter((m) => m.jenis === "sukarela" && m.status === "diminta"),
            halfIn: roomOf(desks.map((d) => d.facts)).halfIn,
            ...saat,
        },
        lang,
    );
}

/** What an ended session still needs: attendance, scores and SeeLabs. Null while the scores are on their way. */
export function endedFacts(
    { groups, pemilik, asisten, nilai, seelabs, saya }: SessionData,
    akhir: SesiSelesai,
    now: number,
) {
    if (!nilai) return null;
    const aktif = groups.filter((g) => g.sesiAktif);
    const orang = aktif.flatMap((g) =>
        g.anggota.map((m) => ({
            ...m,
            g,
            absen: !!nilai.kelompok.find((k) => k.id === g.id)?.anggota.find((x) => x.nim === m.nim)?.absen,
        })),
    );
    return {
        tot: akhir.jenis === "tot",
        hadir: orang.filter((m) => m.hadir).length,
        absen: orang.filter((m) => !m.hadir && m.absen).map((m) => depan(m.nama)),
        belumTercatat: orang
            .filter((m) => !m.hadir && !m.absen)
            .map((m) => ({
                nama: depan(m.nama),
                g: m.g.id,
                nomor: m.g.nomor,
                bisa: [undefined, saya].includes(pemilik[m.g.id]),
            })),
        groups: aktif
            .filter((g) => g.anggotaTotal > 0)
            .map((g) => {
                const k = seelabs?.kelompok.find((x) => x.nomor === g.nomor);
                const milik = pemilik[g.id];
                return {
                    id: g.id,
                    nomor: g.nomor,
                    milik: !milik ? ("kosong" as const) : milik === saya ? ("saya" as const) : ("lain" as const),
                    terkirim: !!nilai.terkirim[g.nomor],
                    seelabs: k ? (k.manual ? ("terkirim" as const) : k.status) : null,
                    pinjam: k?.pinjam && k.akun ? (asisten.get(k.akun)?.kode ?? k.akun).toUpperCase() : null,
                };
            }),
        tanggal: akhir.tanggal,
        lewat: now > batasNilai(akhir.tanggal).getTime(),
        alat: !!akhir.kit,
    };
}

/** The session's history up to `now`, one row per thing that happened. */
export function historyOf({ groups, mtx, kolom, hadir }: SessionData, sesi: SesiRunning, now: number, lang: Lang) {
    return riwayatDari(
        {
            mulai: sesi.mulaiPada,
            pengumuman:
                sesi.pengumuman && sesi.pengumumanPada ? { teks: sesi.pengumuman, pada: sesi.pengumumanPada } : null,
            groups: groups
                .filter((g) => g.sesiAktif)
                .map((g) => ({
                    nomor: g.nomor,
                    id: g.id,
                    total: g.total,
                    cells: kolom.flatMap((k) => {
                        const c = mtx?.sel[g.id]?.[k.soal];
                        if (!c) return [];
                        return [
                            { soal: k.soal, label: k.label, benar: c.benar, isi: c.isi, salah: c.salah, pada: c.pada },
                        ];
                    }),
                    members: hadir?.kelompok.find((x) => x.id === g.id)?.anggota ?? [],
                    data: g.telemetri
                        ? {
                              pertama: g.telemetri.pertama ?? null,
                              terakhir: g.telemetri.terakhir,
                              silence: g.telemetri.silence,
                          }
                        : null,
                })),
            now,
        },
        lang,
    );
}

/** The groups with answers or scores still missing; one nobody sits in has nothing to finish. */
export const unfinishedOf = ({ groups, nilai }: SessionData) =>
    groups.flatMap((g) => {
        const a = nilai?.kelompok.find((k) => k.id === g.id)?.anggota ?? [];
        const x = {
            nomor: g.nomor,
            benar: g.benar,
            total: g.total,
            lengkap: a.filter((m) => m.lengkap).length,
            anggota: a.length,
        };
        return x.anggota > 0 && (x.benar < x.total || x.lengkap < x.anggota) ? [x] : [];
    });
