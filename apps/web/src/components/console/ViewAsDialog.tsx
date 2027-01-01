/**
 * Buka POV Praktikan (mockup 04 d-pov; v1's Lihat Sebagai Praktikan and Proyektor in one): pick a group and open the
 * Praktikan page in a new tab. A group I hold opens in Projector mode (?proyektor=N: ports, captures and answers work,
 * logged under my name); another group opens view only (?lihat=N).
 */
import { useState } from "react";
import Dialog from "../v2/Dialog";
import { href } from "../../lib/app";
import { kelompokLabel } from "../../lib/labels";
import type { Lang } from "../../lib/kelas";
import type { Strings } from "./strings";
import type { GroupRow } from "./types";
import { BAND } from "./bandStrings";

export default function ViewAsDialog({
    t,
    lang,
    modul,
    groups,
    pemilik,
    meNim,
    initial,
    onClose,
}: {
    t: Strings;
    lang: Lang;
    modul: number;
    groups: GroupRow[];
    pemilik: Record<string, string>;
    meNim: string;
    initial: number;
    onClose: () => void;
}) {
    const b = BAND[lang];
    const mine = (g: GroupRow) => pemilik[g.id] === meNim;
    const list = [...groups.filter(mine), ...groups.filter((g) => !mine(g))];
    const [id, setId] = useState(() => (groups.some((g) => g.id === initial) ? initial : list[0]?.id));
    const g = list.find((x) => x.id === id);
    const url = !g
        ? href(lang, `/modules/${modul}`)
        : mine(g)
          ? href(lang, `/dashboard?proyektor=${g.nomor}`)
          : href(lang, `/modules/${modul}?lihat=${g.nomor}`);
    const firstOther = list.find((x) => !mine(x));
    return (
        <Dialog
            open
            onClose={onClose}
            title={b.povTitle}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn" onClick={onClose}>
                        {b.batal}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => {
                            window.open(url, "_blank", "noopener");
                            onClose();
                        }}
                    >
                        {g ? b.povOpen : t.viewAsModule}
                    </button>
                </>
            }
        >
            <p>{b.povHelp}</p>
            {list.length === 0 ? (
                <p className="note note--warn">{t.viewAsEmpty}</p>
            ) : (
                <fieldset className="pick">
                    <legend>{b.povLegend}</legend>
                    {list.map((x, i) => (
                        <label key={x.id}>
                            <input type="radio" name="pov" checked={x.id === id} onChange={() => setId(x.id)} />
                            <span>
                                <b>{kelompokLabel(x.nomor, lang)}</b>{" "}
                                <span className="small">
                                    {mine(x)
                                        ? i === 0
                                            ? b.povMine
                                            : b.povMineShort
                                        : x === firstOther
                                          ? b.povView
                                          : b.povViewShort}
                                </span>
                            </span>
                        </label>
                    ))}
                </fieldset>
            )}
        </Dialog>
    );
}
