/**
 * Penilaian › Nilai TP (mockup 02): pick a module, see where it stands (Overview), then its groups by session for that
 * module's practicum week (Groups). Kelompokku is the groups I hold that week; Semua Kelompok is everyone's, read only for
 * the others.
 */
import { useState } from "react";
import type { Lang } from "../../lib/kelas";
import type { DataKelompok, GrupDinilai } from "./types";
import Groups from "./Groups";
import HistoryDialog from "./HistoryDialog";
import { ModulePicker, Overview } from "./Overview";
import WhoDialog from "./WhoDialog";

export default function TpTab({
    lang,
    modul,
    setModul,
    data,
    onOpen,
    onFlip,
}: {
    lang: Lang;
    modul: number;
    setModul: (m: number) => void;
    data: DataKelompok | null;
    onOpen: (g: GrupDinilai, i: number) => void;
    /** Reads the groups again (the window opened or closed on the clock, or a group was taken). */
    onFlip: () => void;
}) {
    const [kumpul, setKumpul] = useState(false);
    const [jejak, setJejak] = useState(false);
    if (!data) return <span className="skeleton" style={{ height: 420 }} />;

    return (
        <div className="v2">
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
                <div className="gpanel">
                    <ModulePicker lang={lang} data={data} modul={modul} onPick={setModul} />
                    <Overview
                        key={modul}
                        lang={lang}
                        modul={modul}
                        data={data}
                        onWho={() => setKumpul(true)}
                        onHistory={() => setJejak(true)}
                        onFlip={onFlip}
                    />
                </div>
                <Groups key={modul} lang={lang} modul={modul} data={data} onOpen={onOpen} onReload={onFlip} />
            </div>
            {kumpul && <WhoDialog lang={lang} modul={modul} data={data} onClose={() => setKumpul(false)} />}
            {jejak && (
                <HistoryDialog
                    lang={lang}
                    modul={modul}
                    members={[...data.slot.flatMap((s) => s.kelompok.flatMap((g) => g.anggota)), ...data.tanpaKelompok]}
                    onClose={() => setJejak(false)}
                />
            )}
        </div>
    );
}
