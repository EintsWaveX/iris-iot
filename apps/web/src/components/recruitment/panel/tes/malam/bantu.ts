/** What the pages of the test nights share. */
import { isFail, recPost, type RecFail } from "../../../../../lib/recruitment/client";
import type { Lang } from "../../../../../lib/language";
import type { RoomRow } from "../../../../../lib/recruitment/exam/room-api";
import { RG } from "../ruang/ruangStrings";
import { TS } from "../tesStrings";

export type Orang = { nim: string; nama: string; kode: string };
type Nada = "ok" | "warn" | "danger" | "muted" | "accent";

/** What a room is doing, in a badge. */
export function keadaan(lang: Lang, view: RoomRow["view"], part: RoomRow["part"]): { teks: string; tone: Nada } {
    const t = TS[lang];
    const jalan = view === "part-running" || view === "livecode-running";
    return {
        teks: jalan && part ? t.berjalan(RG[lang].part[part].l) : t.keadaan[view],
        tone: jalan
            ? "ok"
            : view === "setup" || view === "finished"
              ? "muted"
              : view === "persiapan"
                ? "accent"
                : "warn",
    };
}

type Siap = { ok: true; room: { id: number }; peserta?: { noCandidate: string[]; busy: string[] } };

/** Makes or changes a room, and says which practice participants got no seat. */
export async function aturRuang(lang: Lang, isi: Record<string, unknown>): Promise<Siap | RecFail> {
    const r = await recPost<Siap>("room-setup", isi);
    if (isFail(r)) return r;
    const l = TS[lang].latihan;
    if (r.peserta?.noCandidate.length) window.Toast?.show(l.tanpaAkun(r.peserta.noCandidate.length), "warn");
    if (r.peserta?.busy.length) window.Toast?.show(l.sibuk(r.peserta.busy.length), "warn");
    return r;
}
