/** What a pasted sheet does to a semester that already has a schedule. Pure: the handler in penugasan-api.ts writes it. */
import type { SlotJadwal } from "./jadwal-parser.js";
import { KELOMPOK_MAKS } from "./jadwal.js";
import { saringModul, type AsistenModul } from "./penugasan-modul.js";

export interface BarisLama {
    id: number;
    hari: number;
    slot: number;
    kelas: SlotJadwal["kelas"];
    status: "aktif" | "segera" | "kosong";
    asisten: string[];
    asistenModul: AsistenModul;
    pengganti: SlotJadwal["pengganti"];
    jumlahKelompok: number;
    pj: string | null;
}
type Isi = Pick<BarisLama, "kelas" | "status" | "asisten" | "asistenModul" | "pengganti" | "pj">;

export interface RencanaImpor {
    ubah: { id: number; set: Isi }[];
    tambah: (SlotJadwal & { jumlahKelompok: number })[];
    /** Left the sheet: "Tidak Ada Praktikum" from now on. The row stays, because izin, covers and attendance of past dates hang on it. */
    tutup: number[];
    /** Module lists that no longer fit their slot. */
    pasanganDibuang: number;
    /** Penanggung Jawab codes that are not in their slot any more. */
    pjLepas: string[];
    /** Slots with more asisten than groups: who comes after the last group holds none. */
    lebih: { hari: number; slot: number; asisten: number; kelompok: number }[];
}

/** jsonb gives its keys back in its own order. */
const sama = (a: unknown, b: unknown): boolean => JSON.stringify(a, urutKunci) === JSON.stringify(b, urutKunci);
const urutKunci = (_: string, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
        ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
        : v;

/** A slot in the sheet keeps its row, so its izin, covers, attendance, roster and window stay; only what the sheet says changes.
 *  `denganPengganti`: the substitute block was pasted too. Without it the substitutes stay as they are. */
export function rencanaImpor(
    lama: readonly BarisLama[],
    baru: readonly SlotJadwal[],
    denganPengganti = true,
): RencanaImpor {
    const kunci = (x: { hari: number; slot: number }) => `${x.hari}-${x.slot}`;
    const ada = new Map(lama.map((x) => [kunci(x), x]));
    const diSheet = new Set(baru.map(kunci));
    const r: RencanaImpor = {
        ubah: [],
        tambah: baru
            .filter((x) => !ada.has(kunci(x)))
            .map((x) => ({
                ...x,
                jumlahKelompok: Math.min(KELOMPOK_MAKS, Math.max(5, x.asisten.length)),
            })),
        // "Tidak Ada Praktikum" is only a colour in the sheet, and colours do not paste: such a slot stays.
        tutup: lama.filter((x) => x.status !== "kosong" && !diSheet.has(kunci(x))).map((x) => x.id),
        pasanganDibuang: 0,
        pjLepas: [],
        lebih: [],
    };
    const lebih = (x: SlotJadwal, kelompok: number) =>
        x.asisten.length > kelompok &&
        r.lebih.push({ hari: x.hari, slot: x.slot, asisten: x.asisten.length, kelompok });
    for (const x of r.tambah) lebih(x, x.jumlahKelompok);
    for (const x of baru) {
        const l = ada.get(kunci(x));
        if (!l) continue;
        lebih(x, l.jumlahKelompok);
        const { tetap, dibuang } = saringModul(l.asistenModul, l.jumlahKelompok, x.asisten);
        r.pasanganDibuang += dibuang;
        const pj = l.pj && x.asisten.includes(l.pj) ? l.pj : null;
        if (l.pj && !pj) r.pjLepas.push(l.pj);
        const tag = new Map(l.pengganti.map((p) => [p.kode, p.tag]));
        const set: Isi = {
            kelas: x.kelas,
            status: x.status,
            asisten: x.asisten,
            asistenModul: tetap,
            pengganti: denganPengganti
                ? x.pengganti.map((p) => ({ kode: p.kode, tag: p.tag ?? tag.get(p.kode) ?? null }))
                : l.pengganti,
            pj,
        };
        if ((Object.keys(set) as (keyof Isi)[]).some((k) => !sama(set[k], l[k]))) r.ubah.push({ id: l.id, set });
    }
    return r;
}
