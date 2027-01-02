/** One slot on one date as the Tim board edits it: each group's seat, and who helps without a group. */
import {
    GESER_MAKS,
    geserDari,
    pasanganSemester,
    sidikMinggu,
    type MingguSlot,
    type StatusSlot,
} from "../../lib/schedule/week";
import { daftarModul } from "../../lib/schedule/per-module";
import { tambahHari } from "../../lib/tp/tp";
import type { DataJadwal, JadwalRow } from "../schedule/types";

export interface Ganti {
    kode: string;
    jenis: "pengganti" | "sukarela";
}
export interface Kursi {
    /** The semester's asisten for the group (the module's, while pairs rotate). */
    tetap: string | null;
    izin: boolean;
    ganti: Ganti | null;
}
export interface Papan {
    status: StatusSlot;
    kursi: Kursi[];
    /** Sorted by code, so taking someone out and putting them back is no change. */
    bantu: Ganti[];
}

const sama = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const urut = (b: Ganti[]) => [...b].sort((x, y) => x.kode.localeCompare(y.kode));

export function dariMinggu(j: JadwalRow, m: MingguSlot | undefined): Papan {
    return {
        status: m?.status ?? j.status,
        kursi: m?.kursi.length
            ? m.kursi.map((k) => ({
                  tetap: k.tetap,
                  izin: k.izin,
                  ganti: k.kode && k.jenis !== "tetap" && k.kode !== k.tetap ? { kode: k.kode, jenis: k.jenis } : null,
              }))
            : pasanganSemester(j.asisten, j.jumlahKelompok).map((tetap) => ({
                  tetap,
                  izin: false,
                  ganti: null,
              })),
        bantu: urut(
            (m?.tugas ?? [])
                .filter((t) => t.status === "diterima" && t.kelompokNomor == null)
                .map((t) => ({
                    kode: t.kode.toUpperCase(),
                    jenis: t.jenis === "sukarela" ? "sukarela" : "pengganti",
                })),
        ),
    };
}

/** Takes a cover or a helper out of the slot; the regular asisten stay. */
export const keluarkan = (s: Papan, kode: string): Papan => ({
    ...s,
    kursi: s.kursi.map((k) => (k.ganti?.kode === kode ? { ...k, ganti: null } : k)),
    bantu: s.bantu.filter((b) => b.kode !== kode),
});

/** Puts someone on a group (its index), or beside the groups as a helper (null). A cover holds one group per slot, so they leave the other. */
export function taruh(
    s: Papan,
    kode: string,
    ke: number | null,
    jenis: Ganti["jenis"] = "pengganti",
): Papan | "sudah" | "izin" {
    if (s.kursi.some((k) => k.tetap === kode && k.izin)) return "izin";
    const tanpa = keluarkan(s, kode);
    if (ke === null) {
        if (s.bantu.some((b) => b.kode === kode) || s.kursi.some((k) => k.tetap === kode && !k.ganti)) return "sudah";
        return { ...tanpa, bantu: urut([...tanpa.bantu, { kode, jenis }]) };
    }
    const k = s.kursi[ke]!;
    if (k.ganti?.kode === kode || (k.tetap === kode && !k.ganti)) return "sudah";
    return {
        ...tanpa,
        kursi: tanpa.kursi.map((x, i) => (i === ke ? { ...x, ganti: x.tetap === kode ? null : { kode, jenis } } : x)),
    };
}

/** Leave is a person's, for the whole slot: it opens every group they hold there. */
export const izinkan = (s: Papan, kode: string, izin: boolean): Papan => ({
    ...s,
    kursi: s.kursi.map((k) => (k.tetap === kode ? { ...k, izin } : k)),
});

/** Pengganti becomes Sukarela, and back. */
export function jenisLain(s: Papan, kode: string): Papan {
    const lain = <T extends Ganti | null>(g: T): T =>
        g?.kode === kode ? { ...g, jenis: g.jenis === "pengganti" ? "sukarela" : "pengganti" } : g;
    return {
        ...s,
        kursi: s.kursi.map((k) => ({ ...k, ganti: lain(k.ganti) })),
        bantu: s.bantu.map(lain),
    };
}

interface KirimanMinggu {
    status?: StatusSlot;
    warnaKosong?: "oranye" | "merah";
    minggu?: {
        kursi: { nomor: number; jenis: string; kode: string; ganti?: Ganti["jenis"] }[];
        bantu: Ganti[];
        sidik?: string;
    };
}
/** What a save posts, only the parts that changed; null when there is nothing to save. */
export function kirimanMinggu(j: JadwalRow, awal: Papan, kini: Papan, m?: MingguSlot): KirimanMinggu | null {
    const ubah: KirimanMinggu = {};
    if (kini.status !== awal.status) {
        ubah.status = kini.status;
        if (kini.status === "kosong") ubah.warnaKosong = j.warnaKosong ?? "oranye";
    }
    if (kini.status !== "kosong" && !sama([kini.kursi, kini.bantu], [awal.kursi, awal.bantu]))
        ubah.minggu = {
            kursi: kini.kursi.map(({ tetap, izin, ganti }, i) => {
                const nomor = i + 1;
                if (tetap && izin)
                    return {
                        nomor,
                        jenis: "izin",
                        kode: ganti?.kode ?? "",
                        ...(ganti ? { ganti: ganti.jenis } : {}),
                    };
                return ganti ? { nomor, jenis: ganti.jenis, kode: ganti.kode } : { nomor, jenis: "tetap", kode: "" };
            }),
            bantu: kini.bantu,
            ...(m ? { sidik: sidikMinggu(m) } : {}),
        };
    return Object.keys(ubah).length ? ubah : null;
}

/** A colleague saved this slot while I arrange it: what I touched stays, the rest follows them. */
export function gabungPapan(awal: Papan, draf: Papan, baru: Papan): Papan {
    const milikku = new Set<string>();
    const kursi = baru.kursi.map((b, i): Kursi => {
        const [a, d] = [awal.kursi[i], draf.kursi[i]];
        if (!a || !d) return b;
        const ganti = sama(a.ganti, d.ganti) ? b.ganti : d.ganti;
        if (ganti && ganti === d.ganti) milikku.add(ganti.kode);
        return {
            tetap: b.tetap,
            izin: a.izin !== d.izin && b.tetap === d.tetap ? d.izin : b.izin,
            ganti,
        };
    });
    const punya = (s: Papan, kode: string) => s.bantu.find((b) => b.kode === kode);
    const kode = new Set([...draf.bantu, ...baru.bantu].map((b) => b.kode));
    const bantu = [...kode].flatMap((k) =>
        sama(punya(awal, k), punya(draf, k)) ? (punya(baru, k) ?? []) : (punya(draf, k) ?? []),
    );
    for (const b of draf.bantu) if (!sama(punya(awal, b.kode), b)) milikku.add(b.kode);
    return {
        status: draf.status === awal.status ? baru.status : draf.status,
        // Placed by both of us: they sit where I put them.
        kursi: kursi.map((k, i) =>
            k.ganti && milikku.has(k.ganti.kode) && draf.kursi[i]?.ganti?.kode !== k.ganti.kode
                ? { ...k, ganti: null }
                : k,
        ),
        bantu: urut(
            bantu.filter(
                (b) => !kursi.some((k, i) => k.ganti?.kode === b.kode && draf.kursi[i]?.ganti?.kode === b.kode),
            ),
        ),
    };
}

/** Weeks past the slot's next meeting for the week of `senin` (null: the next meeting itself); null when that day is gone, or further than the server plans. */
export function geserPapan(hari: number, senin: string | null, hariIni: string): number | null {
    const g = senin ? geserDari(hari, hariIni, tambahHari(senin, hari - 1)) : 0;
    return g !== null && g <= GESER_MAKS ? g : null;
}

/** The week picker: one entry per module, and the Monday it opens on (null: each slot's next meeting, only while no module week is ahead). */
export function mingguModul(d: DataJadwal, hariIni: string) {
    const modul = daftarModul(d.jumlahModul).map((m) => ({
        m,
        w: d.modulMinggu?.[String(m)] ?? null,
    }));
    return { modul, awal: modul.find((x) => x.w && x.w.sabtu >= hariIni)?.w?.senin ?? null };
}
