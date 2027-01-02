/** What the parts of the console share: the guard of every Master button, the write behind it, and how times are written. */
import { useMemo, useState } from "react";
import { isFail, recPost } from "../../../../../lib/recruitment/client";
import type { PartKey } from "../../../../../lib/recruitment/exam/types";
import { tanggalWib } from "../../../../../lib/recruitment/gates";
import type { Lang } from "../../../../../lib/language";
import { act, roomView, type Action, type ActCtx } from "../../../../../lib/recruitment/exam/room";
import type { Tile } from "../../../../../lib/recruitment/exam/incidents";
import type { ConsoleSeat, ConsoleView } from "../../../../../lib/recruitment/exam/room-api";
import type { LiveStatus } from "../../../../../lib/live/socket";
import type { Hadir } from "../../../../../lib/recruitment/exam/room-client";
import { RG } from "../ruang/ruangStrings";
import { KO } from "./konsolStrings";

export const MENIT = 60_000;
export const pukul = (ms: number) => tanggalWib(new Date(ms)).jam;
/** 14:56, or 1:04:56 from an hour on. A time left rounds up, so 00:00 means over. */
export const lama = (ms: number, sisa = false) => {
    const s = Math.max(0, sisa ? Math.ceil(ms / 1000) : Math.round(ms / 1000)),
        p = (n: number) => String(n).padStart(2, "0"),
        j = Math.floor(s / 3600);
    return `${j ? `${j}:` : ""}${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
};
export const depan = (nama: string) => nama.split(" ")[0] ?? nama;
export const kabar = (teks: string, nada: "ok" | "warn" | "danger" = "ok") => window.Toast?.show(teks, nada);

type Aksi = { act: Action["act"] } & Record<string, unknown>;
export interface Kontrol {
    /** null: it works now. Otherwise the refusal's code, from the same act() the server runs. */
    bisa(a: Aksi): string | null;
    /** The part Start would begin, or the one after the running part */
    next: PartKey | null;
    /** The running or ended part is the evening's last */
    akhir: boolean;
}

export function useKontrol(v: ConsoleView, now: number): Kontrol {
    return useMemo(() => {
        const ctx: ActCtx = {
            now,
            nim: v.me.nim,
            canBeMaster: () => v.me.canBeMaster,
            masterStale: v.master?.stale ?? false,
            isToday: v.room.isToday,
            rehearsal: v.room.rehearsal,
            seatsIn: v.seats.flatMap((s) => (s.checkedIn && s.seatId !== null ? [s.seatId] : [])),
            poolOk: (p) => v.pool[p]?.ok ?? p === "livecode",
            config: v.config,
        };
        const { order } = v.config,
            { cur } = v.state,
            { view } = roomView(v.state, now);
        return {
            bisa(a) {
                const r = act(v.state, { ...a, seq: v.state.seq } as Action, ctx);
                return r.ok ? null : r.kode;
            },
            next:
                view === "persiapan" || view === "setup"
                    ? order[0]!
                    : view === "livecode-spin"
                      ? "livecode"
                      : cur
                        ? (order[order.indexOf(cur) + 1] ?? null)
                        : null,
            akhir: cur !== null && cur === order[order.length - 1],
        };
    }, [v, now]);
}

/** A write on the room: the answer, or null after saying why it was refused. */
export async function kirim<T extends { ok: true } = { ok: true }>(
    lang: Lang,
    aksi: string,
    isi: Record<string, unknown>,
    sukses?: string,
): Promise<T | null> {
    const t = RG[lang].con;
    const r = await recPost<T>(aksi, isi);
    if (isFail(r)) {
        kabar(KO[lang].tolak[r.kode] ?? t.guard[r.kode] ?? t.fail, "danger");
        return null;
    }
    if (sukses) kabar(sukses);
    return r;
}
/** A Master action, with the version of the room it was decided on. */
export const kirimAksi = (lang: Lang, v: ConsoleView, isi: Aksi, sukses?: string) =>
    kirim(lang, "room-act", { id: v.room.id, seq: v.state.seq, ...isi }, sukses);

/** One write at a time: a second press while the first is on its way does nothing. */
export function useSatu() {
    const [sibuk, setSibuk] = useState(false);
    return {
        sibuk,
        async satu(f: () => Promise<void>) {
            if (sibuk) return;
            setSibuk(true);
            await f();
            setSibuk(false);
        },
    };
}

/** The seat's page is connected; null when the relay does not say. */
export const terhubung = (hadir: Hadir | null, live: LiveStatus, s: ConsoleSeat) =>
    hadir === null || live !== "live" || s.seatId === null ? null : hadir.kursi.includes(s.seatId);
export const keTile = (v: ConsoleView, s: ConsoleSeat, connected: boolean | null): Tile => ({
    checkedIn: s.checkedIn,
    connected,
    count: s.count,
    open: s.outSince !== null,
    pending: s.pending.length > 0,
    held: s.heldAt !== null,
    handed: v.state.cur !== null && s.done[v.state.cur] !== undefined,
    level: Math.max(0, ...Object.values(s.violations).map((x) => x?.level ?? 0)),
});
