import type { CSSProperties } from "react";
import { KELOMPOK_NAMA, MODUL_NAMA } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { modulLabel } from "../../../lib/labels";
import { H } from "../../home/homeStrings";
import { MK } from "../../home/modulStrings";
import { namaGrup, warna } from "../../schedule/v2/Kode";
import Badge from "../../v2/Badge";

/** GET /api/session/lab: the running session's public counts; `bintang` only for who is signed in. */
export interface Lab {
    modul: number;
    kelas: "reguler" | "internasional";
    mulaiPada: string;
    durasiMenit: number;
    kelompok: number;
    /** Groups stored before this session's own (parallel sessions): taken off, a number counts from 1. */
    dari: number;
    hadir: number;
    anggota: number;
    blank: number;
    pesan: number;
    benar?: number;
    celah?: number;
    bintang?: { nomor: number; terisi: number; benar?: number }[];
}

/** The lab's sky: each group of the running session as a star that brightens with its right blanks; `milik` are the viewer's own groups. A guest gets the counts only. */
export default function Langit({ lang, lab, milik }: { lang: Lang; lab: Lab | null | undefined; milik: number[] }) {
    const t = H[lang];
    if (lab === undefined) return <div className="langit das-skel" aria-busy="true" />;
    if (!lab)
        return (
            <section className="card langit">
                <div className="card__head">
                    <h2>{t.sky}</h2>
                    <Badge tone="muted">{t.quiet}</Badge>
                </div>
                <p>{t.skyQuiet}</p>
            </section>
        );
    const celah = lab.celah ?? 0;
    const benar = lab.benar ?? lab.blank;
    const angka: [string, string][] = [
        [String(lab.kelompok), t.groups],
        [lab.anggota ? `${lab.hadir}/${lab.anggota}` : String(lab.hadir), t.here],
        [celah ? t.blankOf(benar, celah * lab.kelompok) : String(benar), t.blanks],
        [String(lab.pesan), t.pesan(lab.modul)],
    ];
    return (
        <section className="card langit">
            <div className="card__head">
                <div>
                    <h2>{t.sky}</h2>
                    <p className="small">
                        {modulLabel(lab.modul, lang)} · {MODUL_NAMA[lab.modul]}
                    </p>
                </div>
                <Badge tone="ok">{t.running}</Badge>
            </div>
            {lab.bintang ? (
                <ol className="bintang">
                    {lab.bintang.map((g) => {
                        const b = g.benar ?? g.terisi;
                        const p = celah ? Math.min(1, b / celah) : 0;
                        // The answer's own offset: the page's (`tampil`) may not be known yet.
                        const no = g.nomor - lab.dari;
                        return (
                            <li
                                key={g.nomor}
                                data-me={milik.includes(g.nomor) || undefined}
                                style={{ ...warna(no), "--p": p } as CSSProperties}
                            >
                                <i aria-hidden="true" />
                                <b>{namaGrup(no, lang)}</b>
                                <span className="small">
                                    {[KELOMPOK_NAMA[no], milik.includes(g.nomor) && MK[lang].milikmu]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </span>
                                <span className="mono small">{p === 1 ? t.starDone : t.starP(b, celah)}</span>
                            </li>
                        );
                    })}
                </ol>
            ) : (
                <p>{t.skyGuest}</p>
            )}
            <dl className="figs">
                {angka.map(([x, nama]) => (
                    <div key={nama}>
                        <dt>{nama}</dt>
                        <dd>{x}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}
