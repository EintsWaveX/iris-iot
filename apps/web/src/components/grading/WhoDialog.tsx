/**
 * Siapa Sudah dan Belum (mockup 02): who has nothing in for the module, with their session and why (no file, marked as
 * none, or an extension still running); the ones in are counted, their names are on the group cards. From the groups
 * data the page already polls. Only Praktikan registered in IRIS, without the excepted.
 */
import { useState } from "react";
import type { Lang } from "../../lib/kelas";
import { hariJam } from "../tp/shared";
import { TPS } from "../tp/tpStrings";
import Badge from "../ui/Badge";
import Dialog from "../ui/Dialog";
import { whoLists } from "./derive";
import { PEN } from "./penilaianStrings";
import type { DataKelompok } from "./types";

export default function WhoDialog({
    lang,
    modul,
    data,
    onClose,
}: {
    lang: Lang;
    modul: number;
    data: DataKelompok;
    onClose: () => void;
}) {
    const p = PEN[lang];
    const t = TPS[lang];
    const [inView, setInView] = useState(false);
    const w = whoLists(data);
    return (
        <Dialog
            open
            onClose={onClose}
            title={p.whoTitle(modul)}
            size="wide"
            lang={lang}
            actions={
                <button type="button" className="btn btn--primary" onClick={onClose}>
                    {t.tutup}
                </button>
            }
        >
            <p className="small">{p.whoDesc}</p>
            <div className="seg" role="group" aria-label={p.show}>
                <button type="button" aria-pressed={!inView} onClick={() => setInView(false)}>
                    {p.notYet}
                    <span className="n" data-tone={w.belum.length ? "warn" : undefined}>
                        {w.belum.length}
                    </span>
                </button>
                <button type="button" aria-pressed={inView} onClick={() => setInView(true)}>
                    {p.inTab}
                    <span className="n">{w.sudah}</span>
                </button>
            </div>
            <ul className="rows sp">
                {inView ? (
                    <li className="small">{p.inLine(w.sudah)}</li>
                ) : !w.belum.length ? (
                    <li className="small">{p.allIn}</li>
                ) : (
                    w.belum.map(({ a, hari, slot }) => (
                        <li key={a.nim}>
                            <span>
                                <b>{a.nama}</b>
                                <span className="mono small">
                                    {[
                                        a.nim,
                                        hari != null && slot != null
                                            ? t.sesiPilihan(t.hari[hari] ?? "", slot)
                                            : t.tanpaKelompokH,
                                    ]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </span>
                            </span>
                            {a.panjangSampai && Date.parse(a.panjangSampai) > Date.now() ? (
                                // a running extension first: they may still hand in, even if marked before it was given
                                <Badge tone="warn">{p.extendedUntil(hariJam(a.panjangSampai, lang))}</Badge>
                            ) : a.status === "kosong" ? (
                                <Badge tone="danger">{p.marked}</Badge>
                            ) : (
                                <Badge tone="muted">{t.fBelum}</Badge>
                            )}
                        </li>
                    ))
                )}
            </ul>
        </Dialog>
    );
}
