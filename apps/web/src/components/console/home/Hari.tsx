/** Today's four slots, one step each: its time, where it stands and who teaches it. Picking one fills the card under it. */
import type { CSSProperties } from "react";
import { jamMenit } from "../../../lib/app";
import { SLOT_MULAI } from "../../../lib/schedule/timetable";
import type { Lang } from "../../../lib/language";
import type { SlotHari } from "../../../lib/console/home";
import { kelasLabel, modulLabel } from "../../../lib/labels";
import type { GantiKursi } from "../../../lib/schedule/week";
import { gantiLabel } from "../../ui/PillGanti";
import { HV } from "./homeV2Strings";

/** Codes, mine marked, a cover dashed; the full name on hover or focus. */
export function Kode({
    codes,
    aku,
    ganti,
    nama,
    lang,
}: {
    codes: string[];
    aku: string;
    ganti: Record<string, GantiKursi>;
    nama: (kode: string) => string;
    lang: Lang;
}) {
    return (
        <span className="inline-flex flex-wrap gap-1">
            {codes.map((k) => (
                <span
                    key={k}
                    className="kcode mono"
                    data-me={k === aku || undefined}
                    data-ganti={ganti[k] ? "" : undefined}
                    data-tip={ganti[k] ? `${nama(k)}, ${gantiLabel(ganti[k], lang)}` : nama(k)}
                >
                    {k}
                </span>
            ))}
        </span>
    );
}

export default function Hari({
    hari,
    sel,
    onPick,
    aku,
    nama,
    lang,
    label,
}: {
    hari: SlotHari[];
    sel: number;
    onPick: (slot: number) => void;
    aku: string;
    nama: (kode: string) => string;
    lang: Lang;
    label: string;
}) {
    const v = HV[lang];
    return (
        <div className="kday" role="group" aria-label={label}>
            {hari.map((s) => {
                const kata =
                    s.state === "later"
                        ? null
                        : s.state === "done" && !s.ran
                          ? v.passed
                          : s.kosong && s.state !== "live"
                            ? null
                            : v.st[s.state];
                return (
                    <button
                        key={s.slot}
                        type="button"
                        className="kslot"
                        data-slot={s.slot}
                        data-state={s.kosong && !s.ran ? "none" : s.state}
                        aria-pressed={sel === s.slot}
                        style={{ "--p": s.maju } as CSSProperties}
                        onClick={() => onPick(s.slot)}
                    >
                        <span className="flex items-center justify-between gap-2 min-h-7">
                            <span className="small">{v.slot(s.slot)}</span>
                            {kata && (
                                <span
                                    className={`badge badge--${s.state === "now" || s.state === "live" ? "ok" : "muted"}`}
                                >
                                    {kata}
                                </span>
                            )}
                        </span>
                        <b className="kslot__t mono">{SLOT_MULAI[s.slot]}</b>
                        <span className="kslot__who">
                            {s.kosong ? (
                                <span className="small">{v.none[s.kosong]}</span>
                            ) : (
                                <Kode codes={s.codes} aku={aku} ganti={s.ganti} nama={nama} lang={lang} />
                            )}
                            {!s.kosong && !s.codes.length && <span className="small">{v.nobody}</span>}
                            {s.kelas === "internasional" && !s.kosong && (
                                <span className="tag">{kelasLabel("internasional", lang)}</span>
                            )}
                        </span>
                        {s.ran && (
                            <span className="small">
                                {s.ran.status === "berjalan"
                                    ? v.liveLine(modulLabel(s.ran.modul, lang))
                                    : v.ranLine(
                                          modulLabel(s.ran.modul, lang),
                                          s.ran.selesaiPada ? jamMenit(s.ran.selesaiPada, lang) : "",
                                      )}
                            </span>
                        )}
                    </button>
                );
            })}
        </div>
    );
}
