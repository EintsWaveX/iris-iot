/** One picker for every seat: a search over the sections it is given, and one press takes the person. */
import { useState } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../lib/kelas";
import Dialog from "../../v2/Dialog";
import { JS } from "./jadwalStrings";

export interface Calon {
    kode: string;
    nama: string;
    /** What helps to choose: how many groups they hold, FIT. */
    sub?: string;
    /** Why they can't be chosen. */
    mati?: string;
}

export default function PilihAsisten({
    judul,
    bagian,
    pilih,
    tanpa,
    onPilih,
    onClose,
    lang,
}: {
    judul: string;
    bagian: { judul: string; orang: Calon[] }[];
    pilih: string;
    /** The label of "nobody", where that is a choice. */ tanpa?: string;
    onPilih: (kode: string) => void;
    onClose: () => void;
    lang: Lang;
}) {
    const v = JS[lang].slot;
    const [q, setQ] = useState("");
    const cocok = bagian
        .map((b) => ({
            ...b,
            orang: b.orang.filter((o) => `${o.kode} ${o.nama}`.toLowerCase().includes(q.trim().toLowerCase())),
        }))
        .filter((b) => b.orang.length);
    return (
        <Dialog open onClose={onClose} title={judul} lang={lang}>
            <div className="grid gap-2">
                <label className="field">
                    <MagnifyingGlassIcon aria-hidden="true" />
                    <input
                        type="search"
                        placeholder={v.find}
                        aria-label={v.find}
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                    />
                </label>
                <div className="grid gap-1 overflow-y-auto overscroll-contain p-1 -m-1 max-h-[min(520px,60dvh)]">
                    {tanpa && !q && (
                        <button
                            type="button"
                            className="arow arow--btn"
                            aria-pressed={!pilih}
                            onClick={() => onPilih("")}
                        >
                            <span className="col-span-2">{tanpa}</span>
                        </button>
                    )}
                    {cocok.map((b) => (
                        <div key={b.judul} className="grid gap-2" role="group" aria-label={b.judul}>
                            <p className="apick__sec">{b.judul}</p>
                            {b.orang.map((o) => (
                                <button
                                    key={o.kode}
                                    type="button"
                                    className="arow arow--btn"
                                    aria-pressed={o.kode === pilih}
                                    disabled={!!o.mati}
                                    onClick={() => onPilih(o.kode)}
                                >
                                    <b className="mono">{o.kode}</b>
                                    <span>
                                        <b>{o.nama}</b>
                                        {(o.mati ?? o.sub) && <span className="small">{o.mati ?? o.sub}</span>}
                                    </span>
                                </button>
                            ))}
                        </div>
                    ))}
                    {!cocok.length && <p className="small">{v.noFind}</p>}
                </div>
            </div>
        </Dialog>
    );
}
