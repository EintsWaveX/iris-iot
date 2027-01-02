/** The Konsol's full-screen Serial Monitor: a group's boards as their laptop mirrors them, beside the PC Server's rows. */
import { useMemo, useRef, useState } from "react";
import { useDetik } from "../../lib/app";
import { hariWib, selisihJam } from "../../lib/clock";
import type { Lang } from "../../lib/language";
import { barisPc, catatan, diam, gabung, peranDari, sejak } from "../../lib/live/serial-workspace";
import { useModal } from "../ui/Dialog";
import { BoardRows, useSerialAda } from "./BoardsCard";
import { PP } from "./boardStrings";
import { CaptureDialog } from "./Capture";
import SerialWorkspace, { type Sumber } from "./SerialWorkspace";
import { useBoards } from "./useBoards";
import { useGroupMirror } from "./useGroupMirror";
import type { Telemetry } from "./useTelemetry";
import { WS } from "./wsStrings";

/** "publisher" as its chip says it. */
export const namaPapan = (role: string) => (role === "esp32" ? "ESP32" : role[0]!.toUpperCase() + role.slice(1));

export default function SerialSheet(p: {
    lang: Lang;
    modul: number;
    sesiId: number;
    nomor: number;
    mine: boolean;
    tel: Telemetry;
    onTersimpan: () => void;
    onTutup: () => void;
}) {
    const { lang, modul, nomor, tel } = p;
    const t = WS[lang];
    const ref = useRef<HTMLDialogElement>(null);
    useModal(ref, true, p.onTutup);
    const { lines } = useGroupMirror(p.sesiId, nomor, true);
    const cetak = useMemo(
        () =>
            ["b0", "b1"].map((id) =>
                peranDari(
                    modul,
                    lines.filter((l) => l.src === id),
                    null,
                ),
            ),
        [modul, lines],
    );
    const boards = useBoards({
        lang,
        modul,
        nomor,
        peran: p.mine ? "wakil" : null,
        sesiId: p.sesiId,
        cetak,
    });
    const ada = useSerialAda();
    const hari = hariWib(useDetik() + selisihJam());
    const [tangkap, setTangkap] = useState(false);

    // A board on this laptop shows its own lines; otherwise what the group's laptop mirrors
    const papan = useMemo<Sumber[]>(
        () =>
            boards.papan.map(({ slot, role, b }) => {
                const id = slot ? "b1" : "b0";
                const jauh = lines.filter((l) => l.src === id);
                const punya = boards.lines[slot] ?? [];
                const buka = b.status === "open";
                return { id, label: namaPapan(role), lines: buka || !jauh.length ? punya : jauh };
            }),
        [lines, boards.lines, boards.papan.map((x) => `${x.role}${x.b.status}`).join()],
    );
    const sumber = useMemo<Sumber[]>(
        () =>
            modul === 2 || modul === 3
                ? [...papan, { id: "pc", label: t.pc, lines: barisPc(modul, nomor, tel.history) }]
                : papan,
        [papan, modul, nomor, tel.history, t],
    );
    const records = useMemo(
        () =>
            catatan(
                modul,
                tel,
                papan.flatMap((s) => s.lines),
            ),
        [modul, tel, papan],
    );
    const jauh = (slot: number) => {
        const akhir = gabung([papan[slot]!]).at(-1);
        return {
            tone: !akhir ? undefined : diam(0, sejak(akhir.t, hari)) ? "warn" : "ok",
            teks: akhir ? t.boardLast(akhir.jam) : t.boardNone,
            hubung: PP[lang].mine,
        };
    };

    return (
        <dialog ref={ref} className="ws-dlg" aria-labelledby="ws-judul">
            <SerialWorkspace
                lang={lang}
                modul={modul}
                nomor={nomor}
                sumber={sumber}
                records={records}
                note={boards.buka ? PP[lang].noteOwn : t.mirror}
                kosong={{ judul: t.mirrorNone, isi: t.mirrorHow(modul) }}
                titleId="ws-judul"
                onTutup={() => ref.current?.close()}
                onTangkap={p.mine ? () => setTangkap(true) : undefined}
                papan={
                    <section className="ws__pane" aria-label={t.boards}>
                        <h3 className="ws__h">{t.boards}</h3>
                        {p.mine && ada ? (
                            <>
                                <BoardRows lang={lang} modul={modul} nomor={nomor} boards={boards} jauh={jauh} />
                                <p className="small">{PP[lang].mineHow}</p>
                            </>
                        ) : (
                            <ul className="ws__boards">
                                {papan.map((b, i) => (
                                    <li key={b.id} className="ws__board" data-tone={jauh(i).tone}>
                                        <span className="dot" />
                                        <span>
                                            <b>{b.label}</b>
                                            <span className="small">{jauh(i).teks}</span>
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {!p.mine && <p className="small">{t.look}</p>}
                    </section>
                }
            />
            {p.mine && (
                <CaptureDialog
                    lang={lang}
                    modul={modul}
                    group={nomor}
                    records={records}
                    open={tangkap}
                    onOpenChange={setTangkap}
                    onSaved={p.onTersimpan}
                    kelompok={nomor}
                />
            )}
        </dialog>
    );
}
