/** The module's Ringkasan step (page 08b): the asisten's own text from modul_brief over the handbook's, in the page language, what they will do, and the module's facts. It is written in Persiapan (page 06). */
import { useEffect, useState } from "react";
import { ProjectorScreenChartIcon } from "@phosphor-icons/react";
import { getJson, useMe } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { useDirektori } from "../../lib/team/people";
import { prepHref } from "../../lib/session/preparation";
import { useTampil } from "../../lib/session/projector";
import { useSiaran } from "../../lib/live/broadcast";
import { kapan } from "../console/prep/kapan";
import SlidesDialog, { useSlides } from "../shell/SlidesDialog";
import Badge from "../ui/Badge";
import { M } from "./moduleStrings";

interface BriefRow {
    modul: number;
    bahasa: string;
    isi: { ringkasan: string; langkah: string[] };
    diubahOleh: string;
    diubahOlehNama: string | null;
    diubahPada: string;
}

interface Props {
    lang: Lang;
    modul: number;
    ringkasan: string[];
    permainan?: string[];
    fakta: string[];
    toolchain: { label: string; alat: string }[];
    canEdit: boolean;
}

const paragraphs = (s: string) =>
    s
        .split(/\n\s*\n/)
        .map((x) => x.trim())
        .filter(Boolean);

export default function BriefStep({ lang, modul, ringkasan, permainan, fakta, toolchain, canEdit }: Props) {
    const t = M[lang];
    const dir = useDirektori(canEdit);
    const [rows, setRows] = useState<BriefRow[] | null>(null);
    // Projector mode: the Asisten-only footer stays off the screen.
    const me = useTampil(useMe());
    const slides = useSlides(modul, !!me);
    const [slidesOpen, setSlidesOpen] = useState(false);

    // Uncached (`segar`) for an editor and after a live update: the edge
    // copy would show the text from before the save.
    const load = (segar = canEdit) =>
        getJson<{ ok: boolean; brief: BriefRow[] }>(segar ? "/api/session/brief?segar=1" : "/api/session/brief")
            .then((d) => setRows(d.ok ? d.brief.filter((r) => r.modul === modul) : []))
            .catch(() => setRows([]));
    useEffect(() => void load(), [modul, canEdit]);
    useSiaran(["brief"], () => void load(true));

    if (!rows)
        return (
            <div className="modtunggu modtunggu--satu" aria-busy="true">
                <span />
            </div>
        );
    const row = rows.find((r) => r.bahasa === lang) ?? undefined;
    const sum = row?.isi.ringkasan ? paragraphs(row.isi.ringkasan) : ringkasan;
    const langkah = row?.isi.langkah ?? [];
    const asisten = me?.role === "asisten";

    return (
        <div className="grid grid-cols-2 gap-5 max-desktop:grid-cols-1 modbrief">
            <section className="card">
                <div className="card__head">
                    <h2>{t.summary}</h2>
                    {/* Only once the module's practicum is done, so a
              guest and a Praktikan who hasn't attended it get nothing. */}
                    {slides.list.length > 0 && (
                        <button type="button" className="btn btn--small" onClick={() => setSlidesOpen(true)}>
                            <ProjectorScreenChartIcon aria-hidden="true" />
                            {t.viewSlides}
                        </button>
                    )}
                </div>
                {sum.map((p, i) => (
                    <p key={p} className={i ? undefined : "modlede"}>
                        {p}
                    </p>
                ))}
                {/* Where this text comes from: the handbook, or an asisten. */}
                {asisten && (
                    <div className="endrow">
                        <p className="small">
                            {row
                                ? t.lastBy(row.diubahOlehNama ?? dir.nama(row.diubahOleh), kapan(row.diubahPada, lang))
                                : t.fromHandbook}
                        </p>
                        {canEdit && (
                            <a className="btn btn--small" href={prepHref(lang, null, "brief", modul)}>
                                {t.editBrief}
                            </a>
                        )}
                    </div>
                )}
            </section>
            <section className="card">
                {langkah.length > 0 && (
                    <>
                        <div className="card__head">
                            <h2>{t.whatYouDo}</h2>
                        </div>
                        <ol className="modtodo">
                            {langkah.map((x) => (
                                <li key={x}>{x}</li>
                            ))}
                        </ol>
                    </>
                )}
                <div className="modfakta">
                    {langkah.length ? <span className="lbl">{t.atAGlance}</span> : <h2>{t.atAGlance}</h2>}
                    <p>
                        {[...fakta, ...new Set(toolchain.map((x) => x.alat))].map((f) => (
                            <Badge key={f} tone="muted">
                                {f}
                            </Badge>
                        ))}
                    </p>
                </div>
            </section>
            {permainan && permainan.length > 0 && (
                <section className="card col-span-full">
                    <div className="card__head">
                        <h2>{t.game}</h2>
                    </div>
                    {permainan.map((p) => (
                        <p key={p}>{p}</p>
                    ))}
                </section>
            )}
            <SlidesDialog open={slidesOpen} onOpenChange={setSlidesOpen} list={slides.list} modul={modul} lang={lang} />
        </div>
    );
}
