/** Reading praktikan from pasted text or a spreadsheet, and why a row can't be added. */
import type { Kelas } from "../language";

export interface Baris {
    sheet?: string;
    /** The row's number where it was read. */
    i: number;
    nim: string;
    nama: string;
    kelas: Kelas;
}
type Salah = "errNim" | "errTaken" | "errName" | "errDup";

const kelasDari = (x: string): Kelas => (/inter/i.test(x) ? "internasional" : "reguler");

/** What is wrong with a NIM while it is typed. */
export const salahNim = (nim: string, ada: Set<string>) =>
    !nim
        ? null
        : !/^\d+$/.test(nim)
          ? "nimErrDigits"
          : nim.length !== 10 && nim.length !== 12
            ? "nimErrLen"
            : ada.has(nim)
              ? "nimErrTaken"
              : null;

export function cekBaris(rows: Baris[], ada: Set<string>): (Baris & { err: Salah | null })[] {
    const sudah = new Set<string>();
    return rows.map((r) => {
        const err = !/^\d{10}(\d{2})?$/.test(r.nim)
            ? "errNim"
            : ada.has(r.nim)
              ? "errTaken"
              : !r.nama.trim()
                ? "errName"
                : sudah.has(r.nim)
                  ? "errDup"
                  : null;
        sudah.add(r.nim);
        return { ...r, err };
    });
}

/** One praktikan a line: NIM, name, class; split by a tab, comma or semicolon. */
export const bacaTempel = (teks: string): Baris[] =>
    teks
        .split("\n")
        .filter((x) => x.trim())
        .map((ln, i) => {
            const [nim = "", nama = "", kelas = ""] = ln.split(/\t|,|;/).map((x) => x.trim());
            return { i: i + 1, nim, nama, kelas: kelasDari(kelas) };
        });

/** Finds the NIM, name and class columns by their headers in the first six rows; null without NIM and name. */
export function bacaSheet(sheet: string, data: unknown[][]): Baris[] | null {
    const teks = (v: unknown) => (v == null ? "" : String(v).trim());
    const cari = (row: unknown[], re: RegExp) => row.findIndex((v) => re.test(teks(v)));
    const head = data.slice(0, 6).findIndex((row) => cari(row, /\bnim\b/i) >= 0 && cari(row, /\b(nama|name)\b/i) >= 0);
    if (head < 0) return null;
    const [cNim, cNama, cKelas] = [/\bnim\b/i, /\b(nama|name)\b/i, /\b(kelas|class)\b/i].map((re) =>
        cari(data[head]!, re),
    ) as [number, number, number];
    return data.slice(head + 1).flatMap((row, r) => {
        const v = row[cNim];
        const nim = typeof v === "number" ? String(Math.trunc(v)) : teks(v).replace(/\s+/g, "");
        const nama = teks(row[cNama]).replace(/\s+/g, " ");
        return nim || nama
            ? [
                  {
                      sheet,
                      i: head + r + 2,
                      nim,
                      nama,
                      kelas: kelasDari((cKelas >= 0 && teks(row[cKelas])) || sheet),
                  },
              ]
            : [];
    });
}
