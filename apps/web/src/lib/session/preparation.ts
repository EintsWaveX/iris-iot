/** Persiapan's rules (page 06): which roster opens, who may change it, and every move inside it. All of them return new groups. */
import { href } from "../app";
import type { Kelas, Lang } from "../language";
import { mengajarDi, type MingguSlot } from "../schedule/week";

export const PREP_TABS = ["roster", "akses", "brief", "kode", "slides", "skema", "server"] as const;
export type PrepTab = (typeof PREP_TABS)[number];

/** The address of Persiapan, opened on a roster, or on a tab and its module. */
export function prepHref(lang: Lang, pilih?: string | null, tab?: PrepTab, modul?: number): string {
    const q = pilih ? `?pilih=${encodeURIComponent(pilih)}` : modul ? `?modul=${modul}` : "";
    return `${href(lang, "/preparation")}${q}${tab && tab !== "roster" ? `#${tab}` : ""}`;
}

export interface Anggota {
    nim: string;
    nama: string;
}
export interface Grup {
    nomor: number;
    aktif: boolean;
    klp: string | null;
    members: Anggota[];
}
type Bebas = Anggota & { kelas: Kelas };

const orang = ({ nim, nama }: Anggota): Anggota => ({ nim, nama });
const tambah = (grup: Grup[], nomor: number, x: Anggota[]) =>
    grup.map((g) => (g.nomor === nomor ? { ...g, members: [...g.members, ...x.map(orang)] } : g));
const lepas = (grup: Grup[], nim: string) =>
    grup.map((g) =>
        g.members.some((m) => m.nim === nim) ? { ...g, members: g.members.filter((m) => m.nim !== nim) } : g,
    );

/** Moves someone to group `ke` (0 = out, back to the list). A full group sends its last one back to where they came from. */
export function pindah(grup: Grup[], nim: string, ke: number, per: number): { grup: Grup[]; tukar: Anggota | null } {
    const dari = grup.find((g) => g.members.some((m) => m.nim === nim));
    const tuju = grup.find((g) => g.nomor === ke);
    if (!dari || dari === tuju || (ke !== 0 && !tuju?.aktif)) return { grup, tukar: null };
    const x = dari.members.find((m) => m.nim === nim)!;
    const tukar = tuju && tuju.members.length >= per ? tuju.members.at(-1)! : null;
    let hasil = lepas(grup, nim);
    if (tukar) hasil = tambah(lepas(hasil, tukar.nim), dari.nomor, [tukar]);
    return { grup: tuju ? tambah(hasil, ke, [x]) : hasil, tukar };
}

/** Puts someone from anywhere into group `ke` at place `di` (the end without it), as a drag does: the group may grow past its size. */
export function taruh(grup: Grup[], x: Anggota, ke: number, di?: string): Grup[] {
    if (di === x.nim || !grup.find((g) => g.nomor === ke)?.aktif) return grup;
    return lepas(grup, x.nim).map((g) => {
        if (g.nomor !== ke) return g;
        const i = g.members.findIndex((m) => m.nim === di);
        return {
            ...g,
            members: i < 0 ? [...g.members, orang(x)] : [...g.members.slice(0, i), orang(x), ...g.members.slice(i)],
        };
    });
}

/** Puts someone from the list into the first running group with room; null when there is none. */
export function masuk(grup: Grup[], x: Anggota, per: number): { grup: Grup[]; nomor: number } | null {
    const g = grup.find((y) => y.aktif && y.members.length < per);
    return g ? { grup: tambah(grup, g.nomor, [x]), nomor: g.nomor } : null;
}

export const kursiKosong = (grup: Grup[], per: number) =>
    grup.reduce((a, g) => a + (g.aktif ? Math.max(0, per - g.members.length) : 0), 0);

/** Fills the empty seats group by group: the slot's own class first, then by name. */
export function isi(grup: Grup[], bebas: Bebas[], per: number, kelas: Kelas | null): Grup[] {
    const sisa = [...bebas].sort(
        (a, b) => Number(b.kelas === kelas) - Number(a.kelas === kelas) || a.nama.localeCompare(b.nama),
    );
    return grup.map((g) =>
        g.aktif
            ? {
                  ...g,
                  members: [...g.members, ...sisa.splice(0, Math.max(0, per - g.members.length)).map(orang)],
              }
            : g,
    );
}

/** Deals the free ones at random, each to a running group with the fewest people: the slot's own class first. */
export function acak(
    grup: Grup[],
    bebas: Bebas[],
    per: number,
    kelas: Kelas | null,
    rnd: () => number = Math.random,
): Grup[] {
    const urut = bebas
        .map((x) => ({ x, r: rnd() }))
        .sort((a, b) => Number(b.x.kelas === kelas) - Number(a.x.kelas === kelas) || a.r - b.r);
    const hasil = grup.map((g) => ({ ...g, members: [...g.members] }));
    for (const { x } of urut) {
        const buka = hasil.filter((g) => g.aktif && g.members.length < per);
        const sedikit = Math.min(...buka.map((g) => g.members.length));
        const pilihan = buka.filter((g) => g.members.length === sedikit);
        if (!pilihan.length) break;
        pilihan[Math.floor(rnd() * pilihan.length)]!.members.push(orang(x));
    }
    return hasil;
}

/** `n` groups: new ones are empty and run, and the people of removed ones go back to the list. */
export function jumlah(grup: Grup[], n: number): { grup: Grup[]; keluar: Anggota[] } {
    const baru = Array.from({ length: Math.max(0, n - grup.length) }, (_, i): Grup => ({
        nomor: grup.length + i + 1,
        aktif: true,
        klp: null,
        members: [],
    }));
    return { grup: [...grup.slice(0, n), ...baru], keluar: grup.slice(n).flatMap((g) => g.members) };
}

/** How many changes `b` holds against the saved `a`: people elsewhere, groups in another order, switched, with another KLP, added or removed. */
export function beda(a: Grup[], b: Grup[]): number {
    const di = (x: Grup[]) => new Map(x.flatMap((g) => g.members.map((m) => [m.nim, g.nomor] as const)));
    const [da, db] = [di(a), di(b)];
    let n = Math.abs(a.length - b.length);
    for (const nim of new Set([...da.keys(), ...db.keys()])) if (da.get(nim) !== db.get(nim)) n++;
    for (const g of a) {
        const h = b.find((x) => x.nomor === g.nomor);
        if (!h) continue;
        const tetap = (x: Grup) =>
            x.members
                .map((m) => m.nim)
                .filter((nim) => da.get(nim) === db.get(nim))
                .join();
        n += Number(tetap(g) !== tetap(h)) + Number(g.aktif !== h.aktif) + Number((g.klp ?? "") !== (h.klp ?? ""));
    }
    return n;
}

interface Slotnya {
    id: number;
    hari: number;
    slot: number;
    asisten: string[];
}

/** The roster to open first: the running slot, the makeup's draft while one runs, my next slot this week, my first one, else the clock's. */
export function pilihAwal(p: {
    sesi: { hari: number; slot: number | null } | null;
    jadwal: Slotnya[];
    minggu: Record<string, MingguSlot>;
    draf: { id: number }[];
    kode: string;
    /** The slot the clock is in: "3-1". */
    kini: string;
}): string {
    if (p.sesi?.slot) return `${p.sesi.hari}-${p.sesi.slot}`;
    if (p.sesi && p.draf[0]) return `d${p.draf[0].id}`;
    const urut = (x: { hari: number; slot: number }) => x.hari * 10 + x.slot;
    const [hari, slot] = p.kini.split("-").map(Number);
    const punyaku = p.jadwal
        .filter((j) => mengajarDi(j, p.minggu[String(j.id)], p.kode))
        .sort((a, b) => urut(a) - urut(b));
    const j = punyaku.find((x) => urut(x) >= urut({ hari: hari!, slot: slot! })) ?? punyaku[0];
    return j ? `${j.hari}-${j.slot}` : p.kini;
}

/** May this person save the roster? The server's rule (api/_lib/session/preparation.ts); otherwise which reason to say. */
export function hakRoster(p: {
    jenis: "slot" | "susulan";
    hak: { jadwal?: unknown; pair?: unknown } | undefined;
    row: { asisten: string[]; pengganti?: { kode: string }[] } | undefined;
    minggu: MingguSlot | undefined;
    kode: string;
}): "ok" | "slot" | "draf" {
    if (p.jenis === "susulan") return p.hak?.pair === true ? "ok" : "draf";
    if (p.hak?.jadwal === true) return "ok";
    const kode = p.kode.trim().toUpperCase();
    if (!kode || !p.row) return "slot";
    return mengajarDi(p.row, p.minggu, kode) || (p.row.pengganti ?? []).some((x) => x.kode.toUpperCase() === kode)
        ? "ok"
        : "slot";
}
