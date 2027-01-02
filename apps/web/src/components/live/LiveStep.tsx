/** The module's Live step: the boards on this laptop, then the Serial workspace in the page.
 *  - A praktikan, and an asisten acting for the group they hold: that group's boards, saved to the session.
 *  - An asisten looking at another group: its laptop's mirror, nothing to press.
 *  - An asisten on the module itself: practice on any group, nothing saved, example rows until real ones come. */
import { useMemo, useState, type ComponentProps } from "react";
import { StackIcon } from "@phosphor-icons/react";
import { useMe, useSessionNow } from "../../lib/app";
import { KELOMPOK_DEFAULT } from "../../lib/schedule/timetable";
import type { Lang } from "../../lib/language";
import { kelompokLabel } from "../../lib/labels";
import { tampil } from "../../lib/session/group-number";
import { useProyektor } from "../../lib/session/projector";
import { barisPc, catatan, peranDari } from "../../lib/live/serial-workspace";
import Dialog from "../ui/Dialog";
import BoardsCard, { useSerialAda } from "./BoardsCard";
import { PP } from "./boardStrings";
import { CaptureDialog, useTangkapan } from "./Capture";
import { CV } from "./captureStrings";
import LayerView from "./LayerView";
import { LV } from "./liveStrings";
import SerialWorkspace, { type Sumber } from "./SerialWorkspace";
import { namaPapan } from "./SerialSheet";
import { useBoards } from "./useBoards";
import { useGroupMirror } from "./useGroupMirror";
import { useTelemetry } from "./useTelemetry";
import { WS } from "./wsStrings";

export default function LiveStep({
    lang,
    modul,
    layers,
    wakil,
}: {
    lang: Lang;
    modul: number;
    layers: ComponentProps<typeof LayerView>["layers"];
    wakil?: { nomor: number; own: boolean; sesiId: number };
}) {
    const t = PP[lang];
    const w = WS[lang];
    const me = useMe();
    const pro = useProyektor(me);
    const asisten = me?.role === "asisten";
    const sesi = useSessionNow(!!me).data;
    const dari = sesi?.kelompokDari ?? 0;
    const groups = useMemo(
        () => Array.from({ length: sesi?.jumlahKelompok ?? KELOMPOK_DEFAULT }, (_, i) => dari + i + 1),
        [sesi?.jumlahKelompok, dari],
    );
    const [pilih, setPilih] = useState<number | null>(
        () => Number(new URLSearchParams(location.search).get("kelompok")) || null,
    );

    const milik = wakil?.nomor ?? (asisten ? null : (me?.kelompok ?? null));
    const nomor = milik ?? (pilih && groups.includes(pilih) ? pilih : groups[0]!);
    const peran = wakil ? (wakil.own ? "wakil" : null) : asisten ? "latihan" : milik ? "praktikan" : null;
    const latihan = peran === "latihan";
    const sesiId = wakil?.sesiId ?? sesi?.id ?? null;

    const boards = useBoards({ lang, modul, nomor, peran, sesiId });
    const ada = useSerialAda();
    // Practice with a board of your own plugged in: that board alone, none of a running session's rows
    const sendiri = latihan && boards.buka;
    const { lines: cermin } = useGroupMirror(sesiId, nomor, asisten && !sendiri);
    const tel = useTelemetry(modul, nomor, false, 1000, null, latihan, sesiId, !sendiri);
    const simpan = peran === "praktikan" || peran === "wakil";
    const saved = useTangkapan(modul, simpan, wakil ? { sesiId: wakil.sesiId, nomor } : null);
    const [tangkap, setTangkap] = useState(false);
    const [lapis, setLapis] = useState(false);

    const sumber = useMemo<Sumber[]>(() => {
        const papan = boards.papan.map(({ slot, role, b }): Sumber => {
            const id = slot ? "b1" : "b0";
            const punya = boards.lines[slot] ?? [];
            const jauh = cermin.filter((l) => l.src === id);
            const sendiri = b.status === "open" || !jauh.length;
            return {
                id,
                label: namaPapan(sendiri ? role : peranDari(modul, jauh, role)),
                lines: sendiri ? punya : jauh,
            };
        });
        return modul === 2 || modul === 3
            ? [...papan, { id: "pc", label: w.pc, lines: barisPc(modul, nomor, tel.history) }]
            : papan;
    }, [boards.papan.map((x) => `${x.role}${x.b.status}`).join(), boards.lines, cermin, modul, nomor, tel.history, w]);
    const records = useMemo(
        () =>
            catatan(
                modul,
                tel,
                sumber.filter((s) => s.id !== "pc").flatMap((s) => s.lines),
            ),
        [modul, tel, sumber],
    );
    const simulasi =
        latihan && !tel.live && !!tel.history.length && !sumber.some((s) => s.id !== "pc" && s.lines.length);

    const putus = boards.papan.find((x) => x.b.status === "lost");
    const note = simulasi
        ? t.noteSim
        : boards.buka
          ? putus
              ? t.noteLost(LV[lang].board(putus.role))
              : t.noteOwn
          : peran === null || (asisten && cermin.length)
            ? t.noteView
            : ada === false
              ? t.noteNoBrowser
              : t.noteNone;
    const kosong =
        peran === null
            ? { judul: w.mirrorNone, isi: w.mirrorHow(modul) }
            : ada === false
              ? { judul: t.noBrowserTitle, isi: t.noBrowserHow }
              : boards.buka
                ? {
                      judul: LV[lang].connectedTitle,
                      isi: LV[lang].connectedBody(modul),
                      bantuan: LV[lang].help(modul),
                  }
                : { judul: t.none, isi: t.noneHow };

    return (
        <div className="v2">
            <div className="live">
                {latihan && !pro && (
                    <div className="live__top">
                        <div className="seg seg--wrap" role="group" aria-label={LV[lang].pickGroup}>
                            <span className="self-center pr-2 pl-2.5 t-label text-text max-desktop:hidden">
                                {LV[lang].group}
                            </span>
                            {groups.map((g) => (
                                <button
                                    key={g}
                                    type="button"
                                    aria-pressed={g === nomor}
                                    aria-label={kelompokLabel(g, lang)}
                                    onClick={() => setPilih(g)}
                                >
                                    {tampil(g)}
                                </button>
                            ))}
                        </div>
                        <p className="small">{t.practice}</p>
                    </div>
                )}
                {peran && (
                    <BoardsCard
                        lang={lang}
                        modul={modul}
                        nomor={nomor}
                        boards={boards}
                        groups={latihan ? groups : undefined}
                    />
                )}
                <SerialWorkspace
                    key={nomor}
                    lang={lang}
                    modul={modul}
                    nomor={nomor}
                    sumber={sumber}
                    records={records}
                    note={note}
                    kosong={kosong}
                    simulasi={simulasi ? t.sim : undefined}
                    onTangkap={simpan ? () => setTangkap(true) : undefined}
                    tindakan={
                        <>
                            {simpan && saved.rows !== null && (
                                <span className="small ws__saved">
                                    {CV[lang].savedCount(
                                        Math.max(
                                            ...["paket", "jarak"].map(
                                                (j) => saved.rows!.filter((x) => x.jenis === j).length,
                                            ),
                                        ),
                                    )}
                                </span>
                            )}
                            {asisten && !pro && (
                                <button
                                    type="button"
                                    className="btn"
                                    aria-haspopup="dialog"
                                    onClick={() => setLapis(true)}
                                >
                                    <StackIcon aria-hidden="true" />
                                    {t.layers}
                                </button>
                            )}
                        </>
                    }
                />
                {simpan && (
                    <CaptureDialog
                        lang={lang}
                        modul={modul}
                        group={nomor}
                        records={records}
                        open={tangkap}
                        onOpenChange={setTangkap}
                        onSaved={saved.reload}
                        kelompok={peran === "wakil" ? nomor : undefined}
                    />
                )}
                <Dialog
                    open={lapis}
                    onClose={() => setLapis(false)}
                    title={t.layers}
                    sub={t.layersSub}
                    size="sheet"
                    lang={lang}
                >
                    {lapis && (
                        <LayerView lang={lang} modul={modul} group={nomor} history={tel.history} layers={layers} />
                    )}
                </Dialog>
            </div>
        </div>
    );
}
