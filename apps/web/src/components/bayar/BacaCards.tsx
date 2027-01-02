/** What the robot found when it read SeeLabs back, for the Admins: days where Rekap BAP and Bayar disagree, and SeeLabs scores without an IRIS session. Flags only, pay never changes from them; folded while there are none. */
import { useState, type ReactNode } from "react";
import { ArrowClockwiseIcon } from "@phosphor-icons/react";
import { postJson, tanggalPanjang } from "../../lib/app";
import type { Lang } from "../../lib/language";
import { PRAKTIKUM_SEELABS } from "../../lib/seelabs/robot";
import { useSiaran } from "../../lib/live/broadcast";
import { BC } from "../console/seelabs/bacaStrings";
import { Paged } from "../ui/Pager";
import Badge from "../ui/Badge";
import type { BayarData } from "./data";
import { B } from "./strings";

const kelasDari = (praktikum: number) => (praktikum === PRAKTIKUM_SEELABS.internasional ? "internasional" : "reguler");

function Temuan<T>({
    id,
    lang,
    judul,
    hint,
    kosong,
    baris,
    kolom,
    children,
}: {
    id: string;
    lang: Lang;
    judul: string;
    hint: string;
    kosong: string;
    baris: T[];
    kolom: string[];
    children: (x: T) => ReactNode;
}) {
    const n = baris.length;
    return (
        <details className="teks11" open={n > 0}>
            <summary>
                {judul} <Badge tone={n ? "warn" : "ok"}>{n}</Badge>
            </summary>
            <p className="small">{n ? hint : `${hint} ${kosong}`}</p>
            {n > 0 && (
                <Paged items={baris} id={id} size={10} lang={lang}>
                    {(hal) => (
                        <div className="tw11">
                            <table className="tbl t11">
                                <thead>
                                    <tr>
                                        {kolom.map((k) => (
                                            <th key={k}>{k}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>{hal.map(children)}</tbody>
                            </table>
                        </div>
                    )}
                </Paged>
            )}
        </details>
    );
}

export default function BacaCards({
    lang,
    data,
    nama,
    muat,
}: {
    lang: Lang;
    data: BayarData;
    nama: (nim: string) => string;
    muat: () => Promise<void>;
}) {
    const b = BC[lang];
    const t = B[lang];
    const [busy, setBusy] = useState(false);
    // The robot's reads land as "seelabs"; Bayar's own topics don't carry them.
    useSiaran(["seelabs"], () => void muat(), !!data.bedaBap);
    if (!data.bedaBap || !data.lepas) return null;
    const bap = [...data.bedaBap].sort((x, y) => y.tanggal.localeCompare(x.tanggal) || x.shift - y.shift);
    const lepas = [...data.lepas].sort((x, y) => x.modul - y.modul || x.nim.localeCompare(y.nim));

    async function periksaSemua() {
        setBusy(true);
        const r = await postJson<{ ok: boolean; tugas?: number[] }>("/api/session/robot", {
            aksi: "periksa",
            semua: true,
        }).catch(() => ({ ok: false, tugas: [] }));
        setBusy(false);
        window.Toast?.show(
            !r.ok ? b.gagal : r.tugas?.length ? b.periksaOk : b.periksaTanpa,
            r.ok && r.tugas?.length ? "ok" : "danger",
        );
    }

    return (
        <section className="card byr-cek" aria-labelledby="byr-ck-h">
            <div className="card__head">
                <h2 id="byr-ck-h">{t.checks}</h2>
                <button
                    type="button"
                    className="btn btn--small"
                    disabled={busy}
                    aria-busy={busy || undefined}
                    onClick={() => void periksaSemua()}
                >
                    <ArrowClockwiseIcon aria-hidden="true" />
                    {b.periksaSemua}
                </button>
            </div>
            <Temuan
                id="bayar-bap"
                lang={lang}
                judul={b.bapH}
                hint={b.bapHint}
                kosong={b.bapKosong}
                baris={bap}
                kolom={[b.kolTanggal, b.kolShift, b.kolAkun, b.kolJenis, b.kolPenilai]}
            >
                {(f) => (
                    <tr key={f.id}>
                        <td className="who">
                            <b>{tanggalPanjang(f.tanggal, lang)}</b>
                            <span className="small">{t[kelasDari(f.praktikum)]}</span>
                        </td>
                        <td className="mono">{f.shift}</td>
                        <td>{nama(f.akunNim)}</td>
                        <td className="status">
                            <Badge tone="warn">{f.jenis === "hanya_iris" ? b.hanyaIris : b.hanyaSeelabs}</Badge>
                        </td>
                        <td>{f.penilai.map(nama).join(", ")}</td>
                    </tr>
                )}
            </Temuan>
            <Temuan
                id="bayar-lepas"
                lang={lang}
                judul={b.lepasH}
                hint={b.lepasHint}
                kosong={b.lepasKosong}
                baris={lepas}
                kolom={[b.kolNim, b.kolModul, b.kolKlp, b.kolAkun, "TP", "TA", b.praktikum, b.jurnal]}
            >
                {(l) => (
                    <tr key={l.id}>
                        <td className="who">
                            <b className="mono">{l.nim}</b>
                            <span className="small">{t[kelasDari(l.praktikum)]}</span>
                        </td>
                        <td className="mono">{l.modul}</td>
                        <td className="mono">{l.klp}</td>
                        <td>{nama(l.akunNim)}</td>
                        <td className="mono">{l.nilai.tp}</td>
                        <td className="mono">{l.nilai.ta}</td>
                        <td className="mono">{l.nilai.praktikum}</td>
                        <td className="mono">{l.nilai.jurnal}</td>
                    </tr>
                )}
            </Temuan>
        </section>
    );
}
