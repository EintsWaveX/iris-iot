/**
 * Session streams, the page side: one socket per room per tab,
 * to the relay's session room (`sesi`, while a session runs) or the Server
 * pages' room (`pc`). Each enters with a ticket from GET /api/session/aliran.
 * Messages carry their data (src/lib/live/session-stream.ts), so a view updates from the
 * message itself instead of asking the API again.
 *
 * The socket looks after itself (lib/live/socket.ts). After any reconnect each view catches up once
 * (`sambung`), since messages sent while away are not replayed. While a room is down a view keeps itself
 * current with `useCadangan`, a poll that runs only then.
 */
import { useEffect, useRef, useState } from "react";

import type { JenisAliran, PesanAliran } from "./session-stream";
import { LiveSocket, ticketUrl, type LiveStatus } from "./socket";
import { dengar, useSiaran, type Topik } from "./broadcast";

type RuangAliran = "sesi" | "pc";

/** Others looking at this socket's own group, and how many are Asisten */
interface Penonton {
    semua: number;
    asisten: number;
}

const TANPA_PENONTON: Penonton = { semua: 0, asisten: 0 };

interface OpsiAliran {
    ruang: RuangAliran;
    /** The running session's id (the `sesi` room only) */
    sesiId?: number | null;
    /** An Asisten acting for a group they hold, to send its laptop's lines */
    kelompok?: number | null;
}

interface Langganan {
    jenis: ReadonlySet<string>;
    fn: (m: PesanAliran) => void;
    sambung?: () => void;
}

interface Koneksi {
    opsi: OpsiAliran;
    socket: LiveSocket;
    status: LiveStatus;
    subs: Set<Langganan>;
    lihat: Map<symbol, number | null>;
    lihatTerkirim: number | null | undefined;
    penonton: Penonton;
    pemantau: Set<() => void>;
    /** Closing waits a moment: the next page of a navigation reuses it */
    tutupNanti: ReturnType<typeof setTimeout> | null;
    lepasSesi: (() => void) | null;
}

const koneksi = new Map<string, Koneksi>();

function kunciDari(o: OpsiAliran): string | null {
    if (o.ruang === "pc") return "pc";
    if (!o.sesiId) return null;
    return `sesi:${o.sesiId}:${o.kelompok ?? ""}`;
}

// ---------- One Socket ----------

function kabari(k: Koneksi) {
    for (const f of k.pemantau) f();
}

function kirimLihat(k: Koneksi) {
    // The newest view's group wins (a tab looks at one group at a time).
    const g = [...k.lihat.values()].reverse().find((x) => x !== null) ?? null;
    if (g !== k.lihatTerkirim && k.socket.send({ j: "lihat", g })) k.lihatTerkirim = g;
}

/** Where this room's socket connects, or "mati" when there is no room: then a session change wakes it, not a timer. */
async function alamat(k: Koneksi, attempt: number): Promise<{ url: string } | { rest: "mati" }> {
    const q = new URLSearchParams({ ruang: k.opsi.ruang });
    if (k.opsi.kelompok) q.set("kelompok", String(k.opsi.kelompok));
    // Three connections in a row that never opened: try the old relay's address for a while.
    if (attempt >= 3) q.set("lama", "1");
    const t = await (await fetch(`/api/session/aliran?${q}`)).json();
    // The page may think of another session than the one running: its own "sesi" refetch gives the new id.
    const basi = k.opsi.ruang === "sesi" && t.sesiId !== k.opsi.sesiId;
    if (t.ok && t.url && t.tiket && !basi) {
        k.lepasSesi?.();
        k.lepasSesi = null;
        return { url: ticketUrl(t) };
    }
    if (k.subs.size) k.lepasSesi ??= dengar(["sesi"], k.socket.wake);
    return { rest: "mati" };
}

function terima(k: Koneksi, x: { m?: PesanAliran[]; penonton?: number; asisten?: number }) {
    if (typeof x.penonton === "number") {
        k.penonton = { semua: x.penonton, asisten: x.asisten ?? 0 };
        kabari(k);
    }
    for (const m of x.m ?? []) {
        for (const sub of k.subs) {
            if (!sub.jenis.has(m.j)) continue;
            try {
                sub.fn(m);
            } catch {
                /* one view failing doesn't stop the others */
            }
        }
    }
}

function soket(k: Koneksi): LiveSocket {
    return new LiveSocket({
        pingMs: 20_000,
        pause: (attempt) => Math.min(30_000, 1000 * 2 ** attempt),
        address: (attempt) => alamat(k, attempt),
        onStatus: (status) => {
            k.status = status;
            if (status !== "live") k.penonton = TANPA_PENONTON;
            kabari(k);
        },
        onOpen: (again) => {
            k.lihatTerkirim = undefined;
            kirimLihat(k);
            // Anything sent while this tab wasn't in the room: each view once.
            if (again) for (const sub of k.subs) sub.sambung?.();
        },
        onFrame: (frame) => terima(k, frame as Parameters<typeof terima>[1]),
    });
}

function tutup(kunci: string, k: Koneksi) {
    k.lepasSesi?.();
    k.lepasSesi = null;
    k.socket.stop();
    koneksi.delete(kunci);
}

function ambil(o: OpsiAliran): Koneksi | null {
    const kunci = kunciDari(o);
    if (!kunci) return null;
    let k = koneksi.get(kunci);
    if (!k) {
        k = {
            opsi: { ...o },
            status: "putus",
            subs: new Set(),
            lihat: new Map(),
            lihatTerkirim: undefined,
            penonton: TANPA_PENONTON,
            pemantau: new Set(),
            lepasSesi: null,
            tutupNanti: null,
        } as Omit<Koneksi, "socket"> as Koneksi;
        k.socket = soket(k);
        koneksi.set(kunci, k);
        k.socket.start();
    } else if (k.status === "mati") k.socket.wake(); // a new view asks again
    return k;
}

function lepas(o: OpsiAliran, sub: Langganan) {
    const kunci = kunciDari(o);
    const k = kunci ? koneksi.get(kunci) : undefined;
    if (!kunci || !k) return;
    k.subs.delete(sub);
    if (k.subs.size || k.tutupNanti) return;
    // A navigation unmounts the views a moment before the next page's mount:
    // the socket waits for them instead of closing and opening again.
    k.tutupNanti = setTimeout(() => {
        k.tutupNanti = null;
        if (!k.subs.size) tutup(kunci, k);
    }, TUTUP_TUNDA_MS);
}

const TUTUP_TUNDA_MS = 4000;

// ---------- React ----------

/**
 * Hears `jenis` messages of a room. `sambung` runs after a reconnect (not the
 * first connect), for a view to fetch what it missed. Returns the room's
 * status, so a view can stand in with `useCadangan` while it is down.
 */
export function useAliran(
    opsi: OpsiAliran & { aktif?: boolean },
    jenis: readonly JenisAliran[],
    fn: (m: PesanAliran) => void,
    sambungUlang?: () => void,
): LiveStatus {
    const fnRef = useRef(fn);
    fnRef.current = fn;
    const sambungRef = useRef(sambungUlang);
    sambungRef.current = sambungUlang;
    const [status, setS] = useState<LiveStatus>("putus");
    const kunci = opsi.aktif === false ? null : kunciDari(opsi);
    const jenisKey = jenis.join(",");
    useEffect(() => {
        if (!kunci) {
            setS("mati");
            return;
        }
        const o: OpsiAliran = { ruang: opsi.ruang, sesiId: opsi.sesiId, kelompok: opsi.kelompok };
        const k = ambil(o)!;
        const sub: Langganan = {
            jenis: new Set(jenisKey.split(",")),
            fn: (m) => fnRef.current(m),
            sambung: () => sambungRef.current?.(),
        };
        const ikut = () => setS(k.status);
        k.subs.add(sub);
        if (k.tutupNanti) clearTimeout(k.tutupNanti);
        k.tutupNanti = null;
        k.pemantau.add(ikut);
        ikut();
        return () => {
            k.pemantau.delete(ikut);
            lepas(o, sub);
        };
    }, [kunci, jenisKey]);
    return status;
}

/** Says which group this view looks at, so that group's laptop streams */
export function useLihat(opsi: OpsiAliran & { aktif?: boolean }, g: number | null): void {
    const kunci = opsi.aktif === false ? null : kunciDari(opsi);
    useEffect(() => {
        if (!kunci) return;
        const k = koneksi.get(kunci);
        if (!k) return;
        const id = Symbol("lihat");
        k.lihat.set(id, g);
        kirimLihat(k);
        return () => {
            k.lihat.delete(id);
            kirimLihat(k);
        };
    }, [kunci, g]);
}

/** Who else looks at this socket's own group (laptops send only then) */
export function usePenonton(opsi: OpsiAliran & { aktif?: boolean }): Penonton {
    const kunci = opsi.aktif === false ? null : kunciDari(opsi);
    const [n, setN] = useState<Penonton>(TANPA_PENONTON);
    useEffect(() => {
        if (!kunci) return;
        const k = koneksi.get(kunci);
        if (!k) return;
        const ikut = () => setN(k.status === "live" ? k.penonton : TANPA_PENONTON);
        k.pemantau.add(ikut);
        ikut();
        return () => {
            k.pemantau.delete(ikut);
        };
    }, [kunci]);
    return n;
}

/** Sends a laptop's lines or readings up; false when the room is down */
export function kirimNaik(opsi: OpsiAliran, j: "tel" | "serial", d: unknown[]): boolean {
    const kunci = kunciDari(opsi);
    const k = kunci ? koneksi.get(kunci) : undefined;
    return !!k && d.length > 0 && k.socket.send({ j, d });
}

/**
 * Runs `fn` every `ms` while `aktif` (the room is down and the view still
 * needs its stream), and stops the moment the room is back.
 */
export function useCadangan(fn: () => void, ms: number, aktif: boolean): void {
    const ref = useRef(fn);
    ref.current = fn;
    useEffect(() => {
        if (!aktif) return;
        const id = setInterval(() => {
            if (!document.hidden) ref.current();
        }, ms);
        return () => clearInterval(id);
    }, [ms, aktif]);
}

/**
 * Calls `fn` when a `jenis` message arrives in the room, and, while the room
 * is down (or there is no session room), on the plain `cadangan` topics as
 * before. For views of a Praktikan's own group: the room sends them only
 * their group's blank results and hints, where a topic fires for every
 * group in the lab.
 */
export function useAliranAtauTopik(
    opsi: OpsiAliran & { aktif?: boolean },
    jenis: readonly JenisAliran[],
    cadangan: readonly Topik[],
    /** The room's message, or nothing for a topic or a catch-up */
    fn: (m?: PesanAliran) => void,
    enabled = true,
    /** Only this group's messages (an Asisten's socket hears every group) */
    kelompok: number | null = null,
    /** Only messages this view shows (say, one file's blanks) */
    saring?: (m: PesanAliran) => boolean,
): void {
    const saringRef = useRef(saring);
    saringRef.current = saring;
    const ref = useRef(fn);
    ref.current = fn;
    const status = useAliran(
        { ...opsi, aktif: enabled && opsi.aktif !== false },
        jenis,
        (m) => {
            if (kelompok !== null && m.g !== kelompok) return;
            if (saringRef.current && !saringRef.current(m)) return;
            ref.current(m);
        },
        () => ref.current(),
    );
    useSiaran(cadangan, () => ref.current(), enabled && status !== "live");
}
