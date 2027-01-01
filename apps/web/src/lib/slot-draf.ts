/** The slot editor's rules without its screen: what it edits, who may edit it, and what a save sends. */
import type { TagPengganti } from "./jadwal-parser";
import { KELOMPOK_DEFAULT } from "./jadwal";
import type { Kelas } from "./kelas";
import { orangTanggal, pasanganSemester, sidikMinggu, type MingguSlot } from "./penugasan-minggu";
import { kolam } from "./penugasan-modul";

export type StatusDraf = "aktif" | "segera" | "libur" | "kosong";
export type JenisKursi = "tetap" | "pengganti" | "sukarela" | "izin";
/** "semua" the jadwal right, "pj" this slot's PJ, "jendela" its own asisten (the start window alone), "baca" everyone else. */
type Tingkat = "semua" | "pj" | "jendela" | "baca";

export interface BarisSlot {
    kelas: Kelas;
    status: "aktif" | "segera" | "kosong";
    warnaKosong: "oranye" | "merah" | null;
    asisten: string[];
    asistenModul?: Partial<Record<string, string[]>>;
    pengganti: { kode: string; tag: TagPengganti }[];
    jumlahKelompok: number;
    jendelaMulaiMenit: number | null;
    pj: string | null;
}

export interface SlotDraf {
    kelas: Kelas;
    status: StatusDraf;
    warna: "oranye" | "merah";
    n: number;
    /** Per group: the semester's asisten, the date's kind, who covers, and (pairs per module on) that date's module list. */
    who: string[];
    kind: JenisKursi[];
    cover: string[];
    mod: string[];
    subs: { kode: string; tag: TagPengganti }[];
    win: number | null;
    pj: string;
}

export function drafDari(row: BarisSlot | undefined, m: MingguSlot | undefined): SlotDraf {
    const n = row?.jumlahKelompok ?? KELOMPOK_DEFAULT;
    const who = pasanganSemester(row?.asisten ?? [], n).map((k) => k ?? "");
    const kursi = who.map((_, i) => m?.kursi[i]);
    return {
        kelas: row?.kelas ?? "reguler",
        status: m?.status ?? row?.status ?? "kosong",
        warna: row?.warnaKosong ?? "oranye",
        n,
        who,
        kind: kursi.map((k) => (!k ? "tetap" : k.izin ? "izin" : k.jenis)),
        cover: kursi.map((k) => (k && (k.izin || k.jenis !== "tetap") ? (k.kode ?? "") : "")),
        mod:
            m?.modul != null
                ? isiSampai(
                      (row?.asistenModul?.[String(m.modul)] ?? who).map((k) => k ?? ""),
                      n,
                      "",
                  )
                : [],
        subs: row?.pengganti ?? [],
        win: row?.jendelaMulaiMenit ?? null,
        pj: (row?.pj ?? "").toUpperCase(),
    };
}

const isiSampai = <T>(a: T[], n: number, kosong: T) => Array.from({ length: n }, (_, i) => a[i] ?? kosong);

export const aturJumlah = (d: SlotDraf, n: number): SlotDraf => ({
    ...d,
    n,
    who: isiSampai(d.who, n, ""),
    kind: isiSampai(d.kind, n, "tetap"),
    cover: isiSampai(d.cover, n, ""),
    mod: d.mod.length ? isiSampai(d.mod, n, "") : d.mod,
});

const ganti = <T>(a: T[], i: number, x: T) => a.map((y, j) => (j === i ? x : y));

/** The group's default asisten; the date's module follows where it had the default. */
export const aturBawaan = (d: SlotDraf, i: number, kode: string): SlotDraf => ({
    ...d,
    who: ganti(d.who, i, kode),
    mod: d.mod[i] === d.who[i] ? ganti(d.mod, i, kode) : d.mod,
});

const sama = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Someone else saved this slot while it is being edited: untouched parts follow the server, touched ones stay. */
export function gabungDraf(awal: SlotDraf, draf: SlotDraf, baru: SlotDraf): SlotDraf {
    const punya = <K extends keyof SlotDraf>(k: K) => (sama(awal[k], draf[k]) ? baru[k] : draf[k]);
    const n = punya("n");
    const [a, d, b] = [awal, draf, baru].map((x) => aturJumlah(x, n));
    const per = <T>(f: (x: SlotDraf) => T[]) => f(b).map((x, i) => (sama(f(a)[i], f(d)[i]) ? x : f(d)[i]));
    const kursi = per((x) => x.kind.map((kind, i) => ({ kind, cover: x.cover[i] })));
    return {
        kelas: punya("kelas"),
        status: punya("status"),
        warna: punya("warna"),
        n,
        who: per((x) => x.who),
        kind: kursi.map((x) => x.kind),
        cover: kursi.map((x) => x.cover),
        mod: per((x) => x.mod),
        subs: punya("subs"),
        win: punya("win"),
        pj: punya("pj"),
    };
}

/** Codes per group, saved by somebody else while I arrange them: the seats I touched stay mine, nobody shifts when the group count changes. */
export const gabungDaftar = (awal: string[], draf: string[], baru: string[]): string[] =>
    baru.map((x, i) => (i < draf.length && draf[i] !== awal[i] ? draf[i]! : x));

export type DaftarModul = Record<number, string[] | null>;
/** The same for every module of a slot; null follows the slot's default pairs. Somebody who left the slot opens up their seat. */
export function gabungModul(
    awal: DaftarModul,
    draf: DaftarModul,
    baru: DaftarModul,
    bawaan: { lama: string[]; kini: string[] },
    pool: readonly string[],
): DaftarModul {
    return Object.fromEntries(
        Object.keys(baru).map((k) => {
            const m = Number(k);
            const d = draf[m] ?? null;
            if (sama(d, awal[m] ?? null)) return [m, baru[m]!];
            return [
                m,
                d &&
                    gabungDaftar(awal[m] ?? bawaan.lama, d, baru[m] ?? bawaan.kini).map((x) =>
                        pool.includes(x) ? x : "",
                    ),
            ];
        }),
    );
}

export function tingkatSlot(
    penuh: boolean,
    aku: string,
    row: BarisSlot | undefined,
    m: MingguSlot | undefined,
): Tingkat {
    if (penuh) return "semua";
    if (!aku || !row) return "baca";
    if (row.pj?.toUpperCase() === aku) return "pj";
    const disini =
        !!m && (orangTanggal(m.kursi, m.tugas).has(aku) || row.pengganti.some((x) => x.kode.toUpperCase() === aku));
    return disini ? "jendela" : "baca";
}

/** The PJ is one of the slot's own people; one who left them is none, as the server does. */
export const pjSah = (d: SlotDraf) => (kolam(d.who).includes(d.pj) ? d.pj : "");
/** The module's list without codes that left the slot: their group opens up. */
export const modSah = (d: SlotDraf) => d.mod.map((k) => (kolam(d.who).includes(k) ? k : ""));

/** What a save posts, only the parts that changed; null when there is nothing to save. */
export function kirimanSlot(
    awal: SlotDraf,
    draf: SlotDraf,
    o: { tingkat: Tingkat; kini: boolean; modul: number | null; bukaModul: boolean; m?: MingguSlot },
): { ubah: Record<string, unknown> } | { jendela: number | null } | null {
    if (o.tingkat === "baca") return null;
    if (o.tingkat === "jendela") return draf.win === awal.win ? null : { jendela: draf.win };
    const beda = (...k: (keyof SlotDraf)[]) => k.some((x) => !sama(awal[x], draf[x]));
    const ubah: Record<string, unknown> = {};
    if (beda("kelas")) ubah.kelas = draf.kelas;
    if (beda("status") || (draf.status === "kosong" && beda("warna"))) {
        ubah.status = draf.status;
        if (draf.status === "kosong") ubah.warnaKosong = draf.warna;
    }
    if (beda("n")) ubah.jumlahKelompok = draf.n;
    if (beda("who")) ubah.asisten = draf.who;
    if (beda("subs")) ubah.pengganti = draf.subs;
    if (beda("win")) ubah.jendela = draf.win;
    if (pjSah(draf) !== pjSah(awal)) ubah.pj = pjSah(draf) || null;
    const modul = o.bukaModul && o.modul !== null && !sama(modSah(draf), modSah(awal));
    if (modul) ubah.modulDaftar = { modul: o.modul, list: modSah(draf) };
    if (o.kini && draf.status !== "kosong" && (modul || beda("n", "who", "kind", "cover")))
        ubah.minggu = {
            kursi: draf.kind.map((jenis, i) => ({
                nomor: i + 1,
                jenis,
                kode: jenis === "tetap" ? "" : draf.cover[i],
            })),
            ...(o.m ? { sidik: sidikMinggu(o.m) } : {}),
        };
    return Object.keys(ubah).length ? { ubah } : null;
}
