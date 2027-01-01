/** Bandingkan Semua Kelompok (mockup 04 d-bandingkan): one bar per group for one measure, and the same rows as CSV. */
import { useState, type CSSProperties } from "react";
import { DownloadSimpleIcon } from "@phosphor-icons/react";
import { jamMenit, localeOf } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { berhenti } from "../../../lib/konsol-room";
import { kelompokLabel } from "../../../lib/labels";
import { unduhCsv } from "../../../lib/csv";
import { tampil } from "../../../lib/nomor-tampil";
import Dialog from "../../ui/Dialog";
import { SIDE } from "../sideStrings";
import type { GroupRow } from "../types";

const UKUR = {
    delay: { v: (g: GroupRow) => g.telemetri?.delayRataMs ?? null, unit: " ms" },
    hilang: { v: (g: GroupRow) => g.telemetri?.hilangPct ?? null, unit: "%" },
    blank: { v: (g: GroupRow) => g.benar, unit: "" },
};
type Ukur = keyof typeof UKUR;

export default function Bandingkan({
    lang,
    modul,
    groups,
    now,
    onClose,
}: {
    lang: Lang;
    modul: number;
    groups: GroupRow[];
    now: number;
    onClose: () => void;
}) {
    const t = SIDE[lang];
    const [k, setK] = useState<Ukur>("delay");
    const rows = groups.filter((g) => g.sesiAktif).map((g) => ({ g, v: UKUR[k].v(g) }));
    const max = k === "blank" ? (rows[0]?.g.total ?? 1) : Math.max(1, ...rows.map((r) => r.v ?? 0));
    const fmt = new Intl.NumberFormat(localeOf(lang), { maximumFractionDigits: 1 });
    const teks = (g: GroupRow, v: number | null) =>
        v === null
            ? t.noValue
            : k === "blank"
              ? `${v}/${g.total}`
              : `${fmt.format(v)}${UKUR[k].unit}${berhenti(g.telemetri?.terakhir, now) ? ` · ${t.haltedAt(jamMenit(g.telemetri!.terakhir!))}` : ""}`;

    const csv = () =>
        unduhCsv(
            `kelompok-${k}-modul${modul}.csv`,
            [kelompokKolom[lang], t.cmp[k]],
            rows.map((r) => [kelompokLabel(r.g.nomor, lang), r.v ?? ""]),
        );
    return (
        <Dialog
            open
            onClose={onClose}
            title={t.cmpTitle}
            sub={t.cmpSub}
            size="wide"
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn btn--small" onClick={csv}>
                        <DownloadSimpleIcon aria-hidden="true" />
                        {t.csv}
                    </button>
                    <button type="button" className="btn" onClick={onClose}>
                        {t.close}
                    </button>
                </>
            }
        >
            <div className="seg" role="group" aria-label={t.cmpAria}>
                {(Object.keys(UKUR) as Ukur[]).map((x) => (
                    <button key={x} type="button" aria-pressed={k === x} onClick={() => setK(x)}>
                        {t.cmp[x]}
                    </button>
                ))}
            </div>
            <ul className="bars">
                {rows.map(({ g, v }) => (
                    <li key={g.id} style={{ "--g": `var(--group-${tampil(g.nomor)})` } as CSSProperties}>
                        <span className="grp">
                            <i />
                            <b>{kelompokLabel(g.nomor, lang)}</b>
                        </span>
                        <span className="bars__t">
                            <i style={{ width: `${Math.round((100 * (v ?? 0)) / max)}%` }} />
                        </span>
                        <span className="mono">{teks(g, v)}</span>
                    </li>
                ))}
            </ul>
        </Dialog>
    );
}

const kelompokKolom: Record<Lang, string> = { id: "Kelompok", en: "Group" };
