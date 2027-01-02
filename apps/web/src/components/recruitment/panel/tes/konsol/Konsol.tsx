/**
 * The console of one test evening (phase 3i): the clock with the Master's buttons, the seats, and beside them the chosen
 * seat's sheet or the activity. Time is the server's; the page asks again when the relay says something changed.
 */
import { useRef, useState } from "react";
import { useTahanPergi } from "../../../../../lib/unsaved";
import { useMinWidth } from "../../../../../lib/hooks";
import type { Lang } from "../../../../../lib/language";
import { roomView } from "../../../../../lib/recruitment/exam/room";
import type { ConsoleNote, ConsoleView, RoomLogLine } from "../../../../../lib/recruitment/exam/room-api";
import type { LiveStatus } from "../../../../../lib/live/socket";
import type { Hadir, Kemajuan } from "../../../../../lib/recruitment/exam/room-client";
import { useSimpan } from "../../caas/useSimpan";
import Aktivitas from "./Aktivitas";
import Jam from "./Jam";
import Kursi from "./Kursi";
import Lembar, { type Tab } from "./Lembar";
import { KabarMaster } from "./Master";
import Panggilan from "./Panggilan";
import Usai from "./Usai";
import { kirim, terhubung } from "./bantu";

interface KonsolProps {
    lang: Lang;
    v: ConsoleView;
    now: number;
    hadir: Hadir | null;
    live: LiveStatus;
    kemajuan: Kemajuan;
    log: RoomLogLine[];
    refresh(): void;
    onNilai?(): void;
    /** The seat to open with, from a call answered on another part of the page. */
    awal?: number | null;
}

/** Notes typed and not saved, per room and seat: they outlive the console, which goes when another part of the page opens. */
const belum = new Map<string, string>();

export default function Konsol({
    lang,
    v,
    now,
    hadir,
    live,
    kemajuan,
    log,
    refresh,
    onNilai,
    awal = null,
}: KonsolProps) {
    const selesai = roomView(v.state, now).view === "finished",
        lebar = useMinWidth(1440, true);
    const [pilih, setPilih] = useState(awal);
    const [tab, setTab] = useState<Tab>("kursi");
    const s = v.seats.find((x) => x.candidateId === pilih);
    // A save answers with the notes as they are now; they hold until the room is loaded again.
    const kini = useRef(v);
    kini.current = v;
    const [baru, setBaru] = useState<{ v: ConsoleView; notes: ConsoleNote[] } | null>(null);
    const notes = baru?.v === v ? baru.notes : v.notes,
        milik = `${v.room.id}:${pilih}`;
    const tersimpan = notes.find((n) => n.candidateId === pilih && n.mine)?.text ?? "";
    const simpanan = useSimpan({
        kunci: pilih,
        awal: tersimpan,
        draf: belum.get(milik),
        async kirim(text) {
            const r = await kirim<{ ok: true; notes: ConsoleNote[] }>(lang, "room-note", {
                id: v.room.id,
                candidateId: pilih,
                text,
            });
            if (!r) return false;
            if (belum.get(milik) === text) belum.delete(milik);
            setBaru({ v: kini.current, notes: r.notes });
            refresh();
            return true;
        },
    });
    const catatan = {
        ...simpanan,
        set(teks: string) {
            if (teks === tersimpan) belum.delete(milik);
            else belum.set(milik, teks);
            simpanan.set(teks);
        },
    };
    useTahanPergi(catatan.kotor);
    // The seat on the screen first keeps its note; when that fails it stays, with what was written.
    const buka = async (id: number) => {
        if (id !== pilih && (await catatan.simpan())) setPilih(id);
    };
    const tutup = () => {
        // The button that had the focus goes with the sheet: back to the seat it was about.
        document.querySelector<HTMLElement>('.pan-krs[aria-pressed="true"]')?.focus({ preventScroll: true });
        setPilih(null);
    };
    const lembar = s && (
        <Lembar
            lang={lang}
            v={{ ...v, notes }}
            now={now}
            s={s}
            online={selesai ? null : terhubung(hadir, live, s)}
            laci={!lebar}
            refresh={refresh}
            onClose={tutup}
            tab={tab}
            onTab={setTab}
            catatan={catatan}
        />
    );
    return (
        <div className="pan-konsol">
            <div className="grid gap-5 content-start min-w-0">
                {selesai ? (
                    <Usai lang={lang} v={v} log={log} now={now} onNilai={onNilai} />
                ) : (
                    <div className="grid gap-3 min-w-0 desktop:sticky desktop:top-20 desktop:z-10">
                        <KabarMaster lang={lang} v={v} refresh={refresh} />
                        <Panggilan
                            lang={lang}
                            v={v}
                            log={log}
                            now={now}
                            refresh={refresh}
                            onPilih={(id) => void buka(id)}
                        />
                        <Jam lang={lang} v={v} now={now} refresh={refresh} />
                    </div>
                )}
                <Kursi
                    lang={lang}
                    v={v}
                    now={now}
                    hadir={hadir}
                    live={live}
                    kemajuan={kemajuan}
                    pilih={pilih}
                    onPilih={(id) => void buka(id)}
                />
            </div>
            <div className="card pan-konsol__sisi">
                {lebar && lembar}
                {/* Hidden, not gone: what was read stays read. */}
                <div hidden={lebar && !!s}>
                    <Aktivitas lang={lang} v={v} log={log} now={now} />
                </div>
            </div>
            {!lebar && lembar}
        </div>
    );
}
