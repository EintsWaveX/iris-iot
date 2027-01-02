/** Laporan, tab Kejadian: the logs of the filtered sessions, newest session first. */
import { useEffect, useMemo, useState } from "react";
import { PlusIcon } from "@phosphor-icons/react";
import { href } from "../../../lib/app";
import { modulLabel } from "../../../lib/labels";
import { kejadianAsisten, type Kejadian as BarisKejadian, type SesiLaporan } from "../../../lib/reports/reports";
import Pager, { useMuatHabis, usePager } from "../../ui/Pager";
import StateView from "../../ui/StateView";
import { jamWib, kalimatKejadian, labelSesi } from "../data";
import { AddIncident, IncidentList, useKejadian } from "../Incidents";
import type { Buat, Ctx } from "./umum";

/** Sessions read at a time; the route takes at most 500. */
const LANGKAH = 60;
const MAKS = 500;

export default function Kejadian({
    rows,
    c,
    buat,
    onOpen,
}: {
    rows: SesiLaporan[];
    c: Ctx;
    buat: Buat;
    onOpen(id: number): void;
}) {
    const { t, l, lang, dir } = c;
    const [src, setSrc] = useState<"all" | "sys" | "as">("all");
    const [tambah, setTambah] = useState(false);
    const [batas, setBatas] = useState(LANGKAH);
    const sesi = useMemo(() => rows.slice(0, batas), [rows, batas]);
    const { rows: kej, fail, load } = useKejadian(sesi.map((s) => s.id));
    const isi = useMemo(() => {
        const per = new Map<number, BarisKejadian[]>();
        for (const k of kej ?? [])
            if (src === "all" || kejadianAsisten(k) === (src === "as"))
                per.set(k.sesiId, [...(per.get(k.sesiId) ?? []), k]);
        return sesi.flatMap((s) => (per.has(s.id) ? [{ s, kejadian: per.get(s.id)! }] : []));
    }, [kej, src, sesi]);
    const sisa = !!kej && rows.length > batas && batas < MAKS;
    const pg = usePager(isi, { id: "laporan-kejadian", size: 5, reset: [src, rows.length] });
    useMuatHabis(pg, sisa, () => setBatas(Math.min(MAKS, batas + LANGKAH)));
    const judul = (s: SesiLaporan) => `${labelSesi(s, lang)} · ${modulLabel(s.modul, lang)}`;

    useEffect(() => {
        buat.current = () => ({
            nama: "kejadian",
            judul: l.tabs.kej,
            kepala: [l.pickSession, t.jam, t.srcLabel, l.what, l.who],
            baris: isi.flatMap(({ s, kejadian }) =>
                kejadian.map((k) => {
                    const { tag, teks } = kalimatKejadian(k, lang, (n) => dir.nama(n), s.kelompokDari);
                    return [
                        judul(s),
                        jamWib(k.pada),
                        t.tag[tag],
                        teks,
                        kejadianAsisten(k)
                            ? dir.nama((k.detail as { diubahOleh?: string }).diubahOleh ?? k.aktorNim)
                            : "",
                    ];
                }),
            ),
        });
    });

    return (
        <>
            <div className="tbar11">
                <div className="seg" role="group" aria-label={t.srcLabel}>
                    {(["all", "sys", "as"] as const).map((v) => (
                        <button key={v} type="button" aria-pressed={src === v} onClick={() => setSrc(v)}>
                            {t.src[v]}
                        </button>
                    ))}
                </div>
                <button type="button" className="btn" disabled={!rows.length} onClick={() => setTambah(true)}>
                    <PlusIcon aria-hidden="true" />
                    {t.addInc}
                </button>
            </div>
            {!kej ? (
                <StateView
                    kind={fail ? "error" : "loading"}
                    title={fail ? l.loadFail : l.loading}
                    action={
                        fail ? (
                            <button type="button" className="btn" onClick={() => void load()}>
                                {t.retry}
                            </button>
                        ) : undefined
                    }
                />
            ) : !isi.length ? (
                <StateView kind="empty" title={t.noIncidentsAll} />
            ) : (
                pg.rows.map(({ s, kejadian }) => (
                    <section key={s.id} className="card kej11" aria-labelledby={`kj11-${s.id}`}>
                        <div className="card__head">
                            <h2 id={`kj11-${s.id}`}>
                                <a
                                    href={href(lang, `/reports?sesi=${s.id}`)}
                                    onClick={(e) => {
                                        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                                        e.preventDefault();
                                        onOpen(s.id);
                                    }}
                                >
                                    {judul(s)}
                                </a>
                            </h2>
                        </div>
                        <IncidentList rows={kejadian} dari={s.kelompokDari} c={c} onChanged={() => void load()} />
                    </section>
                ))
            )}
            <Pager pg={pg} lagi={sisa} lang={lang} />
            {tambah && <AddIncident sesi={rows} c={c} onClose={() => setTambah(false)} onAdded={() => void load()} />}
        </>
    );
}
