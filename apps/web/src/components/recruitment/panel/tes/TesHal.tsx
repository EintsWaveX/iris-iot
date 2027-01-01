/** Tes Tulis in the panel (phase 3i): the nights, or the room named in the address (?ruang=7&b=persiapan), so Back and a shared link both work. */
import { useEffect, useState } from "react";
import type { Lang } from "../../../../lib/kelas";
import { bukaBagian, PANEL_TAB_EVENT } from "../../../../lib/recruitment/panel-tab";
import { useRecRooms } from "../../../../lib/recruitment/room-client";
import type { RecEvent } from "../../../../lib/recruitment/types";
import LoadView from "../../../ui/LoadView";
import Malam from "./malam/Malam";
import RuangHal from "./malam/RuangHal";
import { TS } from "./tesStrings";

const baca = () => {
    const q = new URLSearchParams(location.search),
        n = Number(q.get("ruang"));
    return { id: Number.isInteger(n) && n > 0 ? n : null, b: q.get("b") };
};

/** The room and its part in the address. The state is null on purpose: Astro's router then leaves Back to us. */
export function useRuang(): [
    { id: number | null; b: string | null },
    (id: number | null, b?: string, ganti?: boolean) => void,
] {
    const [kini, setKini] = useState(baca);
    useEffect(() => {
        const on = () => setKini(baca());
        window.addEventListener(PANEL_TAB_EVENT, on);
        window.addEventListener("popstate", on);
        return () => {
            window.removeEventListener(PANEL_TAB_EVENT, on);
            window.removeEventListener("popstate", on);
        };
    }, []);
    const buka = (id: number | null, b?: string, ganti = false) => {
        const u = new URL(location.href);
        if (id === null) u.searchParams.delete("ruang");
        else u.searchParams.set("ruang", String(id));
        if (b) u.searchParams.set("b", b);
        else u.searchParams.delete("b");
        if (u.href !== location.href) history[ganti ? "replaceState" : "pushState"](null, "", u);
        window.dispatchEvent(new Event(PANEL_TAB_EVENT));
    };
    return [kini, buka];
}

export default function TesHal({
    lang,
    events,
    hariIni,
    nilai,
}: {
    lang: Lang;
    events: RecEvent[];
    hariIni: string;
    /** They may read the scores */ nilai: boolean;
}) {
    const t = TS[lang];
    const rooms = useRecRooms(true);
    const [{ id, b }, buka] = useRuang();
    const d = rooms.data;
    if (d && id !== null)
        return (
            <RuangHal
                key={id}
                lang={lang}
                id={id}
                b={b}
                people={d.people ?? []}
                bagian={(x, ganti) => buka(id, x, ganti)}
                onNilai={
                    nilai
                        ? () =>
                              bukaBagian("tes", "nilai", {
                                  nr: String(id),
                                  ruang: null,
                                  b: null,
                                  lihat: null,
                                  nq: null,
                              })
                        : undefined
                }
                kembali={() => {
                    rooms.refresh();
                    buka(null);
                }}
            />
        );
    return (
        <div className="v2">
            <div className="pan-uji">
                {d ? (
                    <Malam
                        lang={lang}
                        data={d}
                        events={events}
                        hariIni={hariIni}
                        buka={(n) => buka(n)}
                        refresh={rooms.refresh}
                    />
                ) : (
                    <LoadView lang={lang} poll={rooms} loading={t.memuat} failed={t.gagalMuat} body={t.gagalMuatIsi} />
                )}
            </div>
        </div>
    );
}
