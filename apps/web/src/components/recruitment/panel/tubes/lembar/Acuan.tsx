/** Beside the scores: what to look for in the demo, and the questions to pick from. A tick only helps the examiner remember. */
import { useState } from "react";
import type { TanyaTb } from "../../../../../lib/recruitment/tubes/scores";
import Badge from "../../../../ui/Badge";
import Tabs from "../../../../ui/Tabs";
import { bi } from "../../iv/ivStrings";
import { LM } from "../../iv/lembarStrings";
import { LT } from "./lembarKata";
import type { HalNilai } from "./Nilai";

export default function Acuan({ lang, d, g, isi, tulis, ubah }: HalNilai) {
    const t = LT[lang],
        { bank, ambil } = d.form,
        [bagian, setBagian] = useState("bank-a"),
        demo = [...(g.deskripsi?.usulan ?? []), ...(g.deskripsi?.request ?? [])];
    const isian: Record<string, TanyaTb[]> = {
            "bank-a": bank.a,
            "bank-b": bank.b,
            "bank-c": g.tanya ?? [],
        },
        nama: Record<string, string> = { "bank-a": t.bankA, "bank-b": t.bankB, "bank-c": t.bankC };
    return (
        <aside className="pan-lmacuan" aria-label={t.acuan}>
            <section className="card">
                <h3>{t.cek}</h3>
                <p className="small">{demo.length ? t.cekIsi : t.cekKosong}</p>
                <ul className="pan-lmsoal" data-cek>
                    {[...new Set(demo)].map((x) => (
                        <li key={x}>
                            <label>
                                <input
                                    type="checkbox"
                                    checked={isi.cek.includes(x)}
                                    disabled={!tulis}
                                    onChange={(e) => ubah({ cek: { [x]: e.target.checked } })}
                                />
                                <span>{x}</span>
                            </label>
                        </li>
                    ))}
                </ul>
            </section>
            <section className="card" data-bank>
                <h3>{t.bank}</h3>
                <p className="small">{t.ambil(ambil.a, ambil.b, ambil.c)}</p>
                <Tabs
                    label={t.bank}
                    panels
                    value={bagian}
                    onChange={setBagian}
                    tabs={Object.keys(isian).map((id) => ({ id, label: nama[id]! }))}
                />
                {Object.entries(isian).map(([id, soal]) => (
                    <div key={id} role="tabpanel" id={`p-${id}`} aria-labelledby={`t-${id}`} hidden={id !== bagian}>
                        {soal.length ? (
                            <ul className="pan-lmsoal">
                                {soal.map((q) => (
                                    <li key={q.id}>
                                        <label>
                                            <input
                                                type="checkbox"
                                                checked={isi.tanya.includes(q.id)}
                                                disabled={!tulis}
                                                onChange={(e) => ubah({ tanya: { [q.id]: e.target.checked } })}
                                            />
                                            <span>
                                                {bi(q.text, lang)}
                                                {bi(q.cari, lang) && <small>{t.cari(bi(q.cari, lang))}</small>}
                                            </span>
                                            {q.prio === "wajib" && <Badge tone="accent">{LM[lang].prio.wajib}</Badge>}
                                        </label>
                                    </li>
                                ))}
                            </ul>
                        ) : (
                            <p className="small">{t.bankKosong}</p>
                        )}
                    </div>
                ))}
            </section>
        </aside>
    );
}
