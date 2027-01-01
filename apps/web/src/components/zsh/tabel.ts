/** The grid's edits and the SQL tab's two questions, apart from the screen. */
export type Baris = Record<string, string | null>;
export interface Kolom {
    nama: string;
    tipe: string;
    wajib: boolean;
    bawaan: string | null;
    kunci: boolean;
}
export interface Ubahan {
    jenis: "ubah" | "tambah" | "hapus";
    tabel: string;
    kunci: Baris;
    lama: Baris;
    baru: Baris;
}
/** What was typed into one row; `hapus` marks it for deletion. */
export interface Suntingan {
    isi: Record<string, string>;
    hapus?: boolean;
}

/** An empty cell is NULL where the column allows it: the grid has no other way to say NULL. */
export const nilaiSel = (k: Kolom, teks: string): string | null => (teks === "" && !k.wajib ? null : teks);

const ambil = (b: Baris, kolom: string[]): Baris => Object.fromEntries(kolom.map((k) => [k, b[k] ?? null]));

/** Everything typed, as the changes the server reviews; cells put back to what they were are no change. */
export function susunUbahan(
    tabel: string,
    kolom: Kolom[],
    baris: Baris[],
    sunting: ReadonlyMap<number, Suntingan>,
    baruan: Record<string, string>[],
): Ubahan[] {
    const kunci = kolom.filter((k) => k.kunci).map((k) => k.nama);
    const daftar: Ubahan[] = [];
    for (const [i, s] of sunting) {
        const asli = baris[i];
        if (!asli) continue;
        if (s.hapus) {
            daftar.push({ jenis: "hapus", tabel, kunci: ambil(asli, kunci), lama: asli, baru: {} });
            continue;
        }
        const beda = kolom.filter((k) => k.nama in s.isi && s.isi[k.nama] !== (asli[k.nama] ?? "")).map((k) => k.nama);
        if (!beda.length) continue;
        const baru = Object.fromEntries(
            kolom.filter((k) => beda.includes(k.nama)).map((k) => [k.nama, nilaiSel(k, s.isi[k.nama]!)]),
        );
        daftar.push({ jenis: "ubah", tabel, kunci: ambil(asli, kunci), lama: ambil(asli, beda), baru });
    }
    // A column left empty in a new row gets its default.
    for (const b of baruan)
        daftar.push({
            jenis: "tambah",
            tabel,
            kunci: {},
            lama: {},
            baru: Object.fromEntries(Object.entries(b).filter(([, v]) => v !== "")),
        });
    return daftar;
}

/** Whether a statement goes the way of changes (reviewed, held). The server decides again: this only picks the way. */
export const sqlMenulis = (q: string): boolean => {
    const isi = q.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, " ").trim();
    return (
        /^(insert|update|delete|merge)\b/i.test(isi) ||
        (/^with\b/i.test(isi) && /\b(insert\s+into|update\s+\S+\s+set|delete\s+from|merge\s+into)\b/i.test(isi))
    );
};
