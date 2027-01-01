/** Beban Mengajar per Minggu: how many slots each asisten holds in a normal week, and which. */
import { useState } from "react";
import { CaretRightIcon } from "@phosphor-icons/react";
import { SLOT_MULAI } from "../../../lib/jadwal";
import type { Lang } from "../../../lib/kelas";
import { hariLabel } from "../../../lib/labels";
import { pasanganSemester } from "../../../lib/penugasan-minggu";
import { J } from "../strings";
import type { DataJadwal, JadwalRow } from "../types";
import { JS } from "./jadwalStrings";
import { Paged } from "../../ui/Pager";

/** From here on a week is full. */
const PENUH = 3;

export default function Beban({ lang, data, aku }: { lang: Lang; data: DataJadwal; aku: string }) {
    const t = J[lang];
    const v = JS[lang];
    const [buka, setBuka] = useState<string | null>(null);
    const nama = new Map(data.asisten.map((a) => [a.kode.toUpperCase(), a.nama]));
    const beban = new Map<string, JadwalRow[]>();
    for (const j of data.jadwal) {
        if (j.status === "kosong") continue;
        for (const k of new Set(pasanganSemester(j.asisten, j.jumlahKelompok)))
            if (k) beban.set(k, [...(beban.get(k) ?? []), j]);
    }
    // A code nobody has is a mistake in the schedule: first, never on a later page.
    const list = [...beban].sort(
        (a, b) =>
            Number(nama.has(a[0])) - Number(nama.has(b[0])) || b[1].length - a[1].length || a[0].localeCompare(b[0]),
    );
    return (
        <aside className="card load" aria-labelledby="ld-h">
            <div className="card__head">
                <h2 id="ld-h">{t.loadTitle}</h2>
                <span className="badge badge--muted">{t.loadCount(list.length)}</span>
            </div>
            {data.bergilir && <p className="small">{v.loadFrom}</p>}
            <Paged items={list} id="jadwal-beban" size={10} lang={lang}>
                {(hal) => (
                    <ul className="ldlist">
                        {hal.map(([k, slots]) => (
                            <li key={k}>
                                <button
                                    type="button"
                                    className="ld"
                                    aria-expanded={buka === k}
                                    onClick={() => setBuka(buka === k ? null : k)}
                                >
                                    <b className={k === aku ? "chip-a chip-a--me" : "chip-a"}>{k}</b>
                                    <span className={nama.has(k) ? "truncate" : "truncate text-danger"}>
                                        {nama.get(k) ?? t.unknownCode}
                                    </span>
                                    <span className={slots.length >= PENUH ? "badge badge--warn" : "badge"}>
                                        {t.sessions(slots.length)}
                                    </span>
                                    <CaretRightIcon aria-hidden="true" />
                                </button>
                                {buka === k && (
                                    <p className="ld__slots">
                                        {slots.map((j) => (
                                            <span key={j.id} className="badge badge--muted">
                                                {hariLabel(j.hari, lang)} · {SLOT_MULAI[j.slot]}
                                            </span>
                                        ))}
                                    </p>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </Paged>
        </aside>
    );
}
