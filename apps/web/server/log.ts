/** The last lines this process wrote to its log, for ZSH's Log tab. They are printed as before. */
import { format } from "node:util";

export interface BarisLog {
    pada: number;
    tingkat: "info" | "warn" | "error";
    isi: string;
}
const MAKS = 300;
const baris: BarisLog[] = [];

export const catatanLog = (): BarisLog[] => baris;

export function pasangLog(): void {
    for (const [nama, tingkat] of [
        ["log", "info"],
        ["info", "info"],
        ["warn", "warn"],
        ["error", "error"],
    ] as const) {
        const asli = console[nama].bind(console);
        console[nama] = (...isi: unknown[]) => {
            asli(...isi);
            // An Error as its message: a stack is for the journal. The values of a failed query may be secrets.
            const teks = format(...isi.map((x) => (x instanceof Error ? x.message : x)));
            baris.push({
                pada: Date.now(),
                // The linter allows only warn and error, so what is mere information says so itself.
                tingkat: teks.startsWith("[INFO]") ? "info" : tingkat,
                isi: teks.replace(/\s*\bparams:[\s\S]*/, " params: …").slice(0, 1000),
            });
            if (baris.length > MAKS) baris.shift();
        };
    }
}
