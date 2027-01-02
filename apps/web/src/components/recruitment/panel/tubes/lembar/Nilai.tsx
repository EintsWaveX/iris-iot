/** The scores of a sheet: a card per member, and one for what the whole group gets. A level's meaning stands under its row. */
import { useId, useState, type ReactNode } from "react";
import type { Lang } from "../../../../../lib/language";
import type { Bi } from "../../../../../lib/recruitment/interview/interview";
import type { TubesGiliran, TubesLembarJawab } from "../../../../../lib/recruitment/tubes/api";
import { datar, sistemIot, totalAnggota, type IsiTb, type TambalTb } from "../../../../../lib/recruitment/tubes/scores";
import { bi } from "../../iv/ivStrings";
import { LT } from "./lembarKata";

export const angka = (n: number, lang: Lang) =>
    n.toLocaleString(lang === "id" ? "id-ID" : "en-US", { maximumFractionDigits: 2 });

export interface HalNilai {
    lang: Lang;
    d: TubesLembarJawab;
    g: TubesGiliran;
    isi: IsiTb;
    tulis: boolean;
    /** The names (`kurangTb`) of what a refused send left open */
    kurang: ReadonlySet<string>;
    ubah(t: TambalTb): void;
    kehadiran(a: TubesGiliran["anggota"][number]): ReactNode;
}

function Baris({
    hal,
    kunci,
    label,
    tingkat,
    arti,
    nilai,
    beri,
}: {
    hal: HalNilai;
    kunci: string;
    label: string;
    tingkat: number[];
    arti: Bi[];
    nilai: number | undefined;
    beri(v: number | null): void;
}) {
    const { lang, d, tulis } = hal,
        t = LT[lang],
        id = useId(),
        [lihat, setLihat] = useState<number | null>(null),
        tampil = lihat ?? nilai,
        kosong = nilai === undefined && hal.kurang.has(kunci);
    return (
        <div className="pan-tbnilai" data-nilai={kunci} data-kosong={kosong || undefined}>
            <span className="lbl" id={`${id}l`}>
                {label}
            </span>
            <div>
                <span className="seg" role="group" aria-labelledby={`${id}l`} onMouseLeave={() => setLihat(null)}>
                    {tingkat.map((v) => (
                        <button
                            key={v}
                            type="button"
                            data-v={v}
                            aria-pressed={v === nilai}
                            aria-describedby={`${id}${v}`}
                            disabled={!tulis}
                            onMouseEnter={() => setLihat(v)}
                            onFocus={() => setLihat(v)}
                            onBlur={() => setLihat(null)}
                            // A sheet that counts keeps every level; before that the same press takes it back.
                            onClick={() => (v !== nilai ? beri(v) : !d.sentAt && beri(null))}
                        >
                            {v}
                        </button>
                    ))}
                </span>
                {d.lain.map((x) => {
                    const v = x.isi ? datar(x.isi)[kunci] : undefined,
                        jarak = v === undefined || nilai === undefined ? 0 : Math.abs(v - nilai);
                    return (
                        v !== undefined && (
                            <span
                                key={x.nim}
                                className="small"
                                data-lain
                                data-jauh={jarak > d.form.selisih || undefined}
                            >
                                {[
                                    t.memberi(x.kode, angka(v, lang)),
                                    jarak > d.form.selisih && t.selisih(angka(jarak, lang)),
                                ]
                                    .filter(Boolean)
                                    .join(", ")}
                            </span>
                        )
                    );
                })}
                {kosong && <span className="small pan-tbkosong">{t.kosong}</span>}
            </div>
            <p className="small pan-tbarti">
                {tingkat.map((v, i) => (
                    <span key={v} id={`${id}${v}`} data-arti data-tampil={v === tampil || undefined}>
                        {bi(arti[i]!, lang)}
                    </span>
                ))}
            </p>
        </div>
    );
}

const Total = ({ label, children }: { label: string; children: ReactNode }) => (
    <span className="pan-tbtotal">
        <span className="small">{label}</span>
        {children}
    </span>
);

export function Anggota({ a, ...hal }: HalNilai & { a: TubesGiliran["anggota"][number] }) {
    const { lang, d, isi } = hal,
        t = LT[lang],
        { form } = d,
        id = String(a.candidateId),
        m = isi.m[id] ?? {},
        s = sistemIot(isi.g, form),
        pergi = a.hadir === "izin" || a.hadir === "alpa";
    const total =
        a.hadir && m.k !== undefined && (pergi || m.p !== undefined) && s !== null && isi.b !== null
            ? totalAnggota({ p: m.p ?? 0, k: m.k, hadir: a.hadir }, s, isi.b, form)
            : null;
    return (
        <section className="card" data-anggota={id} aria-labelledby={`lt-${id}`}>
            <div className="pan-tborangnya">
                <h3 id={`lt-${id}`}>{a.nama}</h3>
                {hal.kehadiran(a)}
                <Total label={t.total}>
                    <b data-total>{total === null ? t.belum : angka(total, lang)}</b>
                </Total>
            </div>
            {pergi ? (
                <div className="pan-tbnilai" data-nilai={`p:${id}`}>
                    <span className="lbl">{t.pemahaman}</span>
                    <span className="small">{t.nolHadir}</span>
                </div>
            ) : (
                <Baris
                    hal={hal}
                    kunci={`p:${id}`}
                    label={t.pemahaman}
                    tingkat={form.tingkat}
                    arti={form.rubrik.pemahaman}
                    nilai={m.p}
                    beri={(p) => hal.ubah({ m: { [id]: { p } } })}
                />
            )}
            <Baris
                hal={hal}
                kunci={`k:${id}`}
                label={t.pengerjaan}
                tingkat={form.tingkat}
                arti={form.rubrik.pengerjaan}
                nilai={m.k}
                beri={(k) => hal.ubah({ m: { [id]: { k } } })}
            />
        </section>
    );
}

export function Sistem(hal: HalNilai) {
    const { lang, d, isi } = hal,
        t = LT[lang],
        { form } = d,
        s = sistemIot(isi.g, form);
    return (
        <section className="card" aria-labelledby="lt-sistem">
            <div className="pan-tborangnya">
                <h3 id="lt-sistem">{t.sistem}</h3>
                <span className="small">{t.sistemIsi}</span>
                <Total label={t.sistem}>
                    <b data-sistem>{s === null ? t.belum : angka(s, lang)}</b>
                </Total>
            </div>
            {form.kriteria.map((k) => (
                <Baris
                    key={k.key}
                    hal={hal}
                    kunci={`g:${k.key}`}
                    label={bi(k.label, lang)}
                    tingkat={form.tingkat}
                    arti={k.ciri}
                    nilai={isi.g[k.key]}
                    beri={(v) => hal.ubah({ g: { [k.key]: v } })}
                />
            ))}
            <Baris
                hal={hal}
                kunci="b"
                label={t.bonus}
                tingkat={form.tingkatBonus}
                arti={form.rubrik.bonus}
                nilai={isi.b ?? undefined}
                beri={(b) => hal.ubah({ b })}
            />
        </section>
    );
}
