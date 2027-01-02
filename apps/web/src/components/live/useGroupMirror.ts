/** The lines of a group's boards as their laptop mirrors them: the session's room brings them as they land, the API keeps the newest and
 *  takes over while the room is down. For an Asisten only. */
import { useCallback, useEffect, useRef, useState } from "react";
import { useAliran, useCadangan } from "../../lib/live/session-room";
import { getJson } from "../../lib/app";
import { urutTiba } from "../../lib/live/serial-workspace";
import type { LogLine } from "./useSerialBoard";

interface BarisCermin {
    id?: number;
    sumber: string;
    teks: string;
    t: number;
}
interface MirrorLine extends LogLine {
    /** Which board of the laptop: "b0" or "b1". */
    src: string;
}

const TICK = 2000;
/** A copy fetched within this time of the one before holds only what just arrived. */
const SEGAR_MS = 10_000;
/** Ids for lines that came through the room (the API's are positive). */
let idCermin = -1;
/** A group's mirror when the view moved to another group, kept per page. */
const KEPT = new Map<string, { lines: MirrorLine[]; last: number; seen: Set<string> }>();

export function useGroupMirror(
    sesiId: number | null,
    nomor: number,
    aktif: boolean,
): { lines: MirrorLine[]; live: boolean } {
    const kunci = `${sesiId}.${nomor}`;
    const [mirror, setMirror] = useState<{ k: string; lines: MirrorLine[] }>({ k: "", lines: [] });
    const last = useRef(0);
    const seen = useRef(new Set<string>());
    const ditarik = useRef(0);
    const kini = useRef(kunci);
    kini.current = kunci;

    /** Lines from the room or the API's copy, each once. */
    const tambah = useCallback((k: string, rows: BarisCermin[], lama = false) => {
        if (k !== kini.current) return;
        const add: MirrorLine[] = [];
        for (const x of rows) {
            const u = `${x.sumber}|${x.t}|${x.teks}`;
            if (seen.current.has(u)) continue;
            seen.current.add(u);
            add.push({
                id: x.id ?? idCermin--,
                src: x.sumber,
                text: x.teks,
                t: x.t,
                n: urutTiba(),
                ...(lama ? { lama } : {}),
            });
        }
        if (seen.current.size > 1200) seen.current = new Set([...seen.current].slice(-600));
        if (add.length) setMirror((m) => ({ k, lines: [...(m.k === k ? m.lines : []), ...add].slice(-300) }));
    }, []);

    /** What the API kept: on open, after a reconnect, and while the room is down. */
    const tarik = useCallback(async () => {
        try {
            const d = await getJson<{ ok: boolean; baris?: BarisCermin[] }>(
                `/api/session/cermin?kelompok=${nomor}&sesudah=${last.current}`,
            );
            if (!d.ok || kunci !== kini.current) return;
            const lama = Date.now() - ditarik.current > SEGAR_MS;
            ditarik.current = Date.now();
            if (!d.baris?.length) return;
            last.current = d.baris[d.baris.length - 1]!.id ?? last.current;
            tambah(kunci, d.baris, lama);
        } catch {
            /* the room or the next stand-in call brings them */
        }
    }, [kunci, nomor, tambah]);

    const ref = useRef(mirror);
    ref.current = mirror;
    useEffect(() => {
        if (!aktif) return;
        const kept = KEPT.get(kunci);
        ditarik.current = 0;
        last.current = kept?.last ?? 0;
        seen.current = kept?.seen ?? new Set();
        setMirror({ k: kunci, lines: kept?.lines ?? [] });
        void tarik();
        return () => {
            KEPT.set(kunci, {
                lines: ref.current.k === kunci ? ref.current.lines.map((l) => ({ ...l, lama: true })) : [],
                last: last.current,
                seen: seen.current,
            });
        };
    }, [aktif, kunci]);

    const status = useAliran(
        { ruang: "sesi", sesiId, aktif: aktif && sesiId !== null },
        ["serial"],
        (m) => {
            if (Array.isArray(m.d) && m.g === nomor) tambah(kunci, m.d as BarisCermin[]);
        },
        () => void tarik(),
    );
    useCadangan(() => void tarik(), TICK, aktif && status !== "live");
    return { lines: mirror.k === kunci ? mirror.lines : [], live: status === "live" };
}
