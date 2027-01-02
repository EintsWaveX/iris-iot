import { simpanTeks } from "./save-file";

/** Saves rows the page already has as a CSV file. */
export function unduhCsv(nama: string, header: string[], baris: (string | number)[][]) {
    const escape = (v: string | number) => {
        let s = String(v);
        // A spreadsheet runs a cell that starts like this, whoever typed it. A plain number stays one.
        if (/^([=@\t\r]|[+-].*\D)/.test(s) && !/^[+-]?\d+([.,]\d+)?$/.test(s)) s = `'${s}`;
        return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const teks = [header, ...baris].map((row) => row.map(escape).join(",")).join("\n");
    // Excel guesses the encoding without the byte order mark and breaks names with accents.
    simpanTeks(nama, "\ufeff" + teks, "text/csv");
}
