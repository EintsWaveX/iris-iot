/** What Laporan's home tabs share: their words and people, the table a tab exports, and small pieces of a row. */
import type { MutableRefObject } from "react";
import { localeOf } from "../../../lib/app";
import type { Lang } from "../../../lib/language";
import { hariIniWib } from "../../../lib/schedule/timetable";
import { jamServer, useLewat } from "../../../lib/clock";
import { geserTanggal } from "../../../lib/reports/reports";
import type { Direktori } from "../../../lib/team/people";
import type { Tx } from "../strings";
import { L } from "./strings";

export interface Ctx {
    t: Tx;
    l: (typeof L)["id"];
    lang: Lang;
    dir: Direktori;
    me: string;
}

/** The open tab's table as it stands on the screen: its columns, rows and order. */
export interface Tabel {
    nama: string;
    judul: string;
    kepala: string[];
    baris: (string | number | null)[][];
}
/** Where the open tab leaves the way to build its table; the page head exports it. */
export type Buat = MutableRefObject<(() => Tabel) | null>;

export const fmt1 = (n: number, lang: Lang) =>
    n.toLocaleString(localeOf(lang), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const pct = (n: number, lang: Lang) => n.toLocaleString(localeOf(lang), { style: "percent" });

/** Today in Bandung by the server's clock; the page turns over at midnight by itself. */
export function useHariIni(): string {
    const hari = hariIniWib(jamServer());
    useLewat(`${geserTanggal(hari, 1)}T00:00:00+07:00`);
    return hari;
}

/** An Asisten's code; the name is its tooltip and what a screen reader says. */
export function Kode({ nim, c }: { nim: string; c: Ctx }) {
    return (
        <span className={`chip-a${nim === c.me ? " chip-a--me" : ""}`} title={c.dir.nama(nim)}>
            <span aria-hidden="true">{c.dir.byNim.get(nim)?.kode ?? "?"}</span>
            <span className="sr">{c.dir.nama(nim)}</span>
        </span>
    );
}

/** Code and full name, the first cell of a table of people. */
export function Orang({ nim, c }: { nim: string; c: Ctx }) {
    return (
        <span className="who11">
            <span className={`chip-a${nim === c.me ? " chip-a--me" : ""}`}>{c.dir.byNim.get(nim)?.kode ?? "?"}</span>
            {c.dir.byNim.get(nim)?.nama ?? nim}
        </span>
    );
}
