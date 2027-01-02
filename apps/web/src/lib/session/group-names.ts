/** Group star names, shared by the client (lib/app.ts re-exports them) and
 *  the server (session/sessions.ts's jadwalModul4Hari, so the hunt shows them too). */

import { tampil } from "./group-number.js";

export const KELOMPOK_NAMA: Record<number, string> = {
    1: "Vela",
    2: "Lyra",
    3: "Cygnus",
    4: "Orion",
    5: "Carina",
    // Up to ten groups a session.
    6: "Draco",
    7: "Pyxis",
    8: "Lepus",
    9: "Corvus",
    10: "Ara",
};

/** A group's display name: the name typed in the roster when it is a real
 *  one, else the group's star name. A roster line with no label saves as
 *  "Kelompok N", which counts as no name. */
export function namaKelompok(nomor: number, nama?: string | null): string {
    // The number people see (src/lib/session/group-number.ts): a parallel session's groups read from 1.
    const t = tampil(nomor);
    const n = (nama ?? "").trim().toLowerCase();
    const bawaan = [`kelompok ${nomor}`, `group ${nomor}`, `kelompok ${t}`, `group ${t}`];
    if (n && !bawaan.includes(n)) return (nama ?? "").trim();
    return KELOMPOK_NAMA[t] ?? `Kelompok ${t}`;
}
