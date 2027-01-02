/** Where each table stands in the database diagram: a line goes from the table that points (left) to the one it points to (right). */
import type { Tabel } from "./PohonTabel";

interface Kotak {
    id: string;
    nama: string;
    x: number;
    y: number;
    w: number;
    h: number;
    /** The columns worth a line of their own: keys and links. */
    kolom: Tabel["kolom"];
    /** How many columns are not named. */
    sisa: number;
}
export interface Diagram {
    kotak: Kotak[];
    garis: { dari: string; ke: string; d: string }[];
    w: number;
    h: number;
}

const LEBAR = 240;
const KEPALA = 32;
const BARIS = 20;
const SELA = { x: 80, y: 12 };

const tinggi = (baris: number) => KEPALA + (baris ? baris * BARIS + 8 : 0);
const rujukan = (t: Tabel) => [...new Set(t.kolom.flatMap((k) => (k.ke && k.ke !== t.nama ? [k.ke] : [])))];
const buat = (t: Tabel, id = t.nama, kolom: Tabel["kolom"] = [], sisa = 0): Kotak => ({
    id,
    nama: t.nama,
    x: 0,
    y: 0,
    w: LEBAR,
    h: tinggi(kolom.length + (sisa ? 1 : 0)),
    kolom,
    sisa,
});

/** Columns of boxes side by side, each centred on the same height. */
function jajar(lajur: Kotak[][]): { w: number; h: number } {
    const setinggi = (l: Kotak[]) => l.reduce((n, k) => n + k.h + SELA.y, -SELA.y);
    const h = Math.max(0, ...lajur.map(setinggi));
    lajur.forEach((l, i) => {
        let y = (h - setinggi(l)) / 2;
        for (const k of l) {
            k.x = i * (LEBAR + SELA.x);
            k.y = y;
            y += k.h + SELA.y;
        }
    });
    return { w: Math.max(0, lajur.length * (LEBAR + SELA.x) - SELA.x), h };
}
function garis(a: Kotak, b: Kotak, kolom = -1): Diagram["garis"][number] {
    const [x1, x2] = [a.x + a.w, b.x];
    const y1 = a.y + (kolom < 0 ? KEPALA / 2 : KEPALA + (kolom + 0.5) * BARIS);
    const y2 = b.y + KEPALA / 2;
    return { dari: a.id, ke: b.id, d: `M${x1} ${y1}C${x1 + SELA.x / 2} ${y1} ${x2 - SELA.x / 2} ${y2} ${x2} ${y2}` };
}

/** One table with its keys and links, and its neighbours. One that points both ways stands on both sides. */
export function sekitar(tabel: Tabel[], pusat: string): Diagram {
    const t = tabel.find((x) => x.nama === pusat);
    if (!t) return { kotak: [], garis: [], w: 0, h: 0 };
    const kolom = t.kolom.filter((k) => k.kunci || k.ke);
    const tengah = buat(t, pusat, kolom, t.kolom.length - kolom.length);
    const kiri = tabel
        .filter((x) => rujukan(x).includes(pusat))
        .map((x) => {
            const k = x.kolom.filter((c) => c.ke === pusat);
            return buat(x, `kiri ${x.nama}`, k);
        });
    const kanan = rujukan(t).flatMap((n) => tabel.filter((x) => x.nama === n).map((x) => buat(x, `kanan ${n}`)));
    const ukuran = jajar([kiri, [tengah], kanan].filter((l) => l.length));
    return {
        kotak: [...kiri, tengah, ...kanan],
        garis: [
            ...kiri.map((k) => garis(k, tengah, 0)),
            ...kolom.flatMap((c, i) => kanan.filter((k) => k.nama === c.ke).map((k) => garis(tengah, k, i))),
        ],
        ...ukuran,
    };
}

/** Every table: as far to the left as its longest chain of links is long; the ones tied to nothing in rows below. */
export function semua(tabel: Tabel[]): Diagram {
    const ada = new Map(tabel.map((t) => [t.nama, t]));
    const ke = new Map(tabel.map((t) => [t.nama, rujukan(t).filter((n) => ada.has(n))]));
    const terikat = new Set([...ke].flatMap(([n, k]) => (k.length ? [n, ...k] : [])));
    const dalam = new Map<string, number>();
    const ukur = (n: string, jalur: string[]): number => {
        if (jalur.includes(n)) return 0; // two tables that point to each other
        if (!dalam.has(n)) dalam.set(n, Math.max(0, ...ke.get(n)!.map((k) => 1 + ukur(k, [...jalur, n]))));
        return dalam.get(n)!;
    };
    const lajur: Kotak[][] = [];
    for (const n of terikat) (lajur[ukur(n, [])] ??= []).push(buat(ada.get(n)!));
    const baris = Array.from(lajur, (l) => l ?? []).reverse();

    // Each box moves to the middle of what it is tied to, a few times over: fewer lines cross.
    const tetangga = new Map([...terikat].map((n) => [n, [...ke.get(n)!]]));
    for (const [n, k] of ke) for (const x of k) tetangga.get(x)!.push(n);
    for (let i = 0; i < 6; i++) {
        jajar(baris);
        const tinggi = new Map(baris.flat().map((k) => [k.nama, k.y]));
        const tengah = (k: Kotak) => {
            const s = tetangga.get(k.nama)!;
            return s.reduce((n, x) => n + tinggi.get(x)!, 0) / s.length;
        };
        for (const l of baris) l.sort((a, b) => tengah(a) - tengah(b));
    }
    const { w, h } = jajar(baris);
    const kotak = baris.flat();
    const dari = new Map(kotak.map((k) => [k.nama, k]));
    const garisnya = kotak.flatMap((a) => ke.get(a.nama)!.map((n) => garis(a, dari.get(n)!)));

    const sendiri = tabel.filter((t) => !terikat.has(t.nama)).map((t) => buat(t));
    const perBaris = Math.max(4, baris.length);
    const atas = h ? h + 4 * SELA.y : 0;
    sendiri.forEach((k, i) => {
        k.x = (i % perBaris) * (LEBAR + SELA.x);
        k.y = atas + Math.floor(i / perBaris) * (KEPALA + SELA.y);
    });
    const semuanya = [...kotak, ...sendiri];
    return {
        kotak: semuanya,
        garis: garisnya,
        w: Math.max(w, ...sendiri.map((k) => k.x + k.w)),
        h: Math.max(h, ...sendiri.map((k) => k.y + k.h)),
    };
}
