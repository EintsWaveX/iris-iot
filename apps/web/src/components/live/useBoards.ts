/** The boards on this laptop, for a group's Live: each with its port and its upload, their lines kept, and sent on to the group's session.
 *  Whoever uses it owns the ports: they close when it leaves the page. */
import { useCallback, useEffect, useRef, useState } from "react";
import { kirimNaik, useAliran, usePenonton } from "../../lib/live/session-room";
import { getJson, postJson } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/language";
import { BOARDS, type BoardRole } from "../../lib/live/serial-lines";
import { peranPapan } from "../../lib/live/serial-workspace";
import { Modul1Pairer, parseModul1Line } from "../../lib/live/serial-module1";
import type { Reading } from "../../lib/live/telemetry-sim";
import { useSerialBoard, type LogLine } from "./useSerialBoard";
import { useUploadBoard } from "./useUploadBoard";
import { useUploadSettings } from "./useUploadSettings";

/** Who the boards speak for: a praktikan's own group, an asisten acting for theirs, or nobody (practice). */
type Peran = "praktikan" | "wakil" | "latihan";
/** Module 1 only: whether the readings reached the session. */
type Terkirim = { kind: "idle" } | { kind: "sent"; n: number } | { kind: "noSession" } | { kind: "offline" };
export interface Papan {
    slot: number;
    /** What it prints, once known; else what is left over (lib/live/serial-workspace.ts peranPapan). */
    role: BoardRole;
    /** The sketch this row uploads. */
    untuk: BoardRole;
    optional: boolean;
    b: ReturnType<typeof useSerialBoard>;
    up: ReturnType<typeof useUploadBoard>;
}

/** At most this many lines per message to the server. */
const KIRIM_MAKS = 60;
const JEDA = 2000;
/** While the room carries the stream, the reports' copy is stored this often. */
const JEDA_SIMPAN = 10_000;
/** A burst of lines goes up the room as one message after this. */
const NAIK_JEDA = 150;

interface BarisKirim {
    sumber: string;
    teks: string;
    t: number;
}
interface Buru {
    kunciPapan?: string | null;
    hotspot?: { ssid: string; sandi: string } | null;
}
const bacaan = (x: Reading) => ({ tx: x.tx, rx: x.rx, delayMs: x.delayMs, nilai: x.nilai });

/** `peran` null: this viewer has no boards here. `nomor` is the stored group number. `cetak`: what the group's laptop shows each slot to be,
 *  for a slot that is not connected here. */
export function useBoards(p: {
    lang: Lang;
    modul: number;
    nomor: number;
    peran: Peran | null;
    sesiId: number | null;
    cetak?: (BoardRole | null)[];
}) {
    const { lang, modul, nomor, peran, sesiId } = p;
    const slots = BOARDS[modul] ?? BOARDS[1]!;
    const simpan = peran === "praktikan" || peran === "wakil";
    const wakil = peran === "wakil";

    // ---- Upload settings; Module 4 brings the board key and the group's hotspot from the Hunt step (never IRIS_IOT: the hunt runs on phone hotspots)
    const [grupForm, setGrupForm] = useState(nomor);
    const grupBuru = simpan ? nomor : grupForm;
    const buru = usePoll(
        () => getJson<Buru>(`/api/session/perburuan${peran === "praktikan" ? "" : `?kelompok=${grupBuru}`}`),
        60_000,
        modul === 4 && peran !== null,
        ["buru", "sesi"],
        0,
        grupBuru,
    );
    const settings = useUploadSettings(
        simpan ? nomor : null,
        buru.data?.kunciPapan ?? null,
        buru.data?.hotspot ?? null,
    );
    useEffect(() => setGrupForm(settings.values.group), [settings.values.group]);

    // ---- The lines, kept for the page and queued for the session
    const [lines, setLines] = useState<Record<number, LogLine[]>>({});
    const pairer = useRef(new Modul1Pairer(nomor));
    useEffect(() => {
        pairer.current = new Modul1Pairer(nomor);
    }, [nomor]);
    const cermin = useRef<BarisKirim[]>([]);
    const tel = useRef<Reading[]>([]);
    const naik = useRef<{ tel: Reading[]; serial: BarisKirim[] }>({ tel: [], serial: [] });
    const jeda = useRef<number | null>(null);
    const [terkirim, setTerkirim] = useState<Terkirim>({ kind: "idle" });
    const jumlah = useRef(0);

    const kirimNaikRef = useRef(() => {});
    const terima = useCallback(
        (slot: number, line: LogLine) => {
            setLines((m) => ({ ...m, [slot]: [...(m[slot] ?? []), line].slice(-300) }));
            const baris = { sumber: `b${slot}`, teks: line.text.slice(0, 300), t: Math.floor(line.t) };
            cermin.current = [...cermin.current, baris].slice(-200);
            naik.current.serial.push(baris);
            if (modul === 1) {
                const r = pairer.current.push(parseModul1Line(line.text));
                tel.current = [...tel.current, ...r].slice(-200);
                naik.current.tel.push(...r);
            }
            jeda.current ??= window.setTimeout(() => kirimNaikRef.current(), NAIK_JEDA);
        },
        [modul],
    );
    const terima0 = useCallback((l: LogLine) => terima(0, l), [terima]);
    const terima1 = useCallback((l: LogLine) => terima(1, l), [terima]);
    const b0 = useSerialBoard(modul, terima0);
    const b1 = useSerialBoard(modul, terima1);
    const siapa = peranPapan(
        slots.map((s) => s.role),
        [b0, b1].map((b, i) => (b.status !== "open" && p.cetak?.[i]) || b.role),
    );
    const up0 = useUploadBoard(modul, siapa[0]!.untuk, lang, b0, settings.values);
    const up1 = useUploadBoard(modul, (siapa[1] ?? siapa[0]!).untuk, lang, b1, settings.values);
    const papan: Papan[] = siapa.map((x, slot) => ({
        slot,
        ...x,
        optional: !!slots.find((s) => s.role === x.role)?.optional,
        b: slot ? b1 : b0,
        up: slot ? up1 : up0,
    }));
    const buka = papan.some((x) => x.b.status === "open");

    // ---- To the session: up its room while somebody looks, and slower to the API for the reports; the API takes over while the room is down
    const ruang = {
        ruang: "sesi" as const,
        sesiId,
        kelompok: wakil ? nomor : null,
        aktif: simpan && buka && sesiId !== null,
    };
    const live = useAliran(ruang, [], () => {}) === "live";
    const penonton = usePenonton(ruang);
    kirimNaikRef.current = () => {
        jeda.current = null;
        const q = naik.current;
        naik.current = { tel: [], serial: [] };
        if (!live) return;
        if (penonton.asisten > 0) kirimNaik(ruang, "serial", q.serial.slice(-KIRIM_MAKS));
        if (penonton.semua > 0) kirimNaik(ruang, "tel", q.tel.slice(-50).map(bacaan));
    };
    useEffect(() => () => window.clearTimeout(jeda.current ?? undefined), []);

    const badan = { siar: !live, ...(wakil ? { kelompok: nomor } : {}) };
    const badanRef = useRef(badan);
    badanRef.current = badan;
    useEffect(() => {
        if (!simpan || !buka) return;
        let berhenti = false;
        const kirim = async () => {
            const baris = cermin.current.slice(-KIRIM_MAKS);
            if (!baris.length || berhenti) return;
            cermin.current = [];
            try {
                const d = await postJson<{ ok: boolean; kode?: string }>("/api/session/cermin", {
                    baris,
                    ...badanRef.current,
                });
                // No running session: nobody can read the mirror
                if (d.kode === "tidak_ada_sesi") berhenti = true;
            } catch {
                /* the next one sends newer lines */
            }
        };
        const id = window.setInterval(() => void kirim(), live ? JEDA_SIMPAN : JEDA);
        return () => window.clearInterval(id);
    }, [simpan, buka, live]);
    useEffect(() => {
        if (modul !== 1 || !simpan || !buka) return;
        const kirim = async () => {
            const kini = tel.current.slice(0, 50);
            if (!kini.length) return;
            try {
                const d = await postJson<{ ok: boolean; kode?: string }>("/api/session/telemetry", {
                    readings: kini.map(bacaan),
                    ...badanRef.current,
                });
                if (d.ok) {
                    tel.current = tel.current.slice(kini.length);
                    jumlah.current += kini.length;
                    setTerkirim({ kind: "sent", n: jumlah.current });
                } else if (d.kode === "tidak_ada_sesi") {
                    tel.current = [];
                    setTerkirim({ kind: "noSession" });
                } else setTerkirim({ kind: "offline" });
            } catch {
                setTerkirim({ kind: "offline" });
            }
        };
        const id = window.setInterval(() => void kirim(), live ? JEDA_SIMPAN : 1500);
        return () => window.clearInterval(id);
    }, [modul, simpan, buka, live]);

    return { papan, lines, buka, terkirim, settings };
}
export type Boards = ReturnType<typeof useBoards>;
