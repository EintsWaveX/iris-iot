/** The week: days by the four slots. This semester's cells show each slot's next date, another semester's its default pairs. */
import { useState } from "react";
import { EyeIcon, CaretRightIcon } from "@phosphor-icons/react";
import { SLOT_MULAI } from "../../lib/schedule/timetable";
import { hariDariTanggal } from "../../lib/schedule/parser";
import type { Lang } from "../../lib/language";
import { hariLabel, slotLabel } from "../../lib/labels";
import { mingguDepan, pasanganSemester, type MingguSlot } from "../../lib/schedule/week";
import { J } from "./strings";
import { HARI, SLOTS, type DataJadwal, type JadwalRow } from "./types";
import { useFokusSlot } from "./fokus";
import { JS } from "./jadwalStrings";
import Keterangan from "./Keterangan";
import { hariIni } from "./tanggal";
import Kode, { namaGrup } from "./Kode";
import Switch from "../ui/Switch";
import { Paged } from "../ui/Pager";

/** Beban Mengajar per Minggu: how many slots each asisten holds in a normal week, and which. */
/** From here on a week is full. */
const PENUH = 3;

function Beban({ lang, data, aku }: { lang: Lang; data: DataJadwal; aku: string }) {
    const t = J[lang];
    const v = JS[lang];
    const [buka, setBuka] = useState<string | null>(null);
    const nama = new Map(data.asisten.map((a) => [a.kode.toUpperCase(), a.nama]));
    const beban = new Map<string, JadwalRow[]>();
    for (const j of data.jadwal) {
        if (j.status === "kosong") continue;
        for (const k of new Set(pasanganSemester(j.asisten, j.jumlahKelompok)))
            if (k) beban.set(k, [...(beban.get(k) ?? []), j]);
    }
    // A code nobody has is a mistake in the schedule: first, never on a later page.
    const list = [...beban].sort(
        (a, b) =>
            Number(nama.has(a[0])) - Number(nama.has(b[0])) || b[1].length - a[1].length || a[0].localeCompare(b[0]),
    );
    return (
        <aside className="card load" aria-labelledby="ld-h">
            <div className="card__head">
                <h2 id="ld-h">{t.loadTitle}</h2>
                <span className="badge badge--muted">{t.loadCount(list.length)}</span>
            </div>
            {data.bergilir && <p className="small">{v.loadFrom}</p>}
            <Paged items={list} id="jadwal-beban" size={10} lang={lang}>
                {(hal) => (
                    <ul className="ldlist">
                        {hal.map(([k, slots]) => (
                            <li key={k}>
                                <button
                                    type="button"
                                    className="ld"
                                    aria-expanded={buka === k}
                                    onClick={() => setBuka(buka === k ? null : k)}
                                >
                                    <b className={k === aku ? "chip-a chip-a--me" : "chip-a"}>{k}</b>
                                    <span className={nama.has(k) ? "truncate" : "truncate text-danger"}>
                                        {nama.get(k) ?? t.unknownCode}
                                    </span>
                                    <span className={slots.length >= PENUH ? "badge badge--warn" : "badge"}>
                                        {t.sessions(slots.length)}
                                    </span>
                                    <CaretRightIcon aria-hidden="true" />
                                </button>
                                {buka === k && (
                                    <p className="ld__slots">
                                        {slots.map((j) => (
                                            <span key={j.id} className="badge badge--muted">
                                                {hariLabel(j.hari, lang)} · {SLOT_MULAI[j.slot]}
                                            </span>
                                        ))}
                                    </p>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </Paged>
        </aside>
    );
}

export interface Slot {
    hari: number;
    slot: number;
}

function Sel({
    lang,
    hari,
    slot,
    row,
    m,
    aku,
    kenal,
    sorot,
    onBuka,
}: Slot & {
    lang: Lang;
    row?: JadwalRow;
    m?: MingguSlot;
    aku: string;
    kenal: Set<string>;
    sorot: boolean;
    onBuka: () => void;
}) {
    const t = J[lang];
    const v = JS[lang];
    const jam = `${slotLabel(slot)} · ${SLOT_MULAI[slot]}`;
    const status = m?.status ?? row?.status ?? "kosong";
    const kursi =
        m?.kursi ??
        (row
            ? pasanganSemester(row.asisten, row.jumlahKelompok).map((k, i) => ({
                  nomor: i + 1,
                  kode: k,
                  jenis: "tetap" as const,
                  tetap: k,
                  izin: false,
              }))
            : []);
    const bantu = (m?.tugas ?? []).filter((x) => x.status === "diterima" && x.kelompokNomor === null);
    const saya = kursi.some((k) => k.kode === aku) || bantu.some((x) => x.kode === aku);
    const mati = !row || status === "kosong";
    const isi = kursi.filter((k) => k.kode || k.tetap).length;
    const kode = (k: string, g: number | undefined, cara?: "izin" | "lepas" | "sub" | "vol", nama?: string) => (
        <Kode key={`${g}-${k}-${cara}`} g={g} cara={cara} nama={nama} saya={sorot && k === aku} asing={!kenal.has(k)}>
            {k}
        </Kode>
    );
    return (
        <button
            type="button"
            className={
                mati
                    ? "c7 min-h-0 border-dashed bg-transparent text-muted desktop:min-h-28 desktop:content-center max-desktop:flex max-desktop:flex-wrap max-desktop:items-center max-desktop:gap-x-3 max-desktop:py-2.5"
                    : "c7"
            }
            data-slot={`${hari}-${slot}`}
            data-mine={(!mati && saya) || undefined}
            onClick={onBuka}
        >
            <span className="sr">
                {hariLabel(hari, lang)} · {jam}{" "}
            </span>
            <span className="c7__t" aria-hidden="true">
                {jam}
            </span>
            {mati ? (
                <span className="c7__none">
                    <i data-tone={row?.warnaKosong ?? "oranye"} />
                    {v.none}
                </span>
            ) : (
                <>
                    {(row.kelas === "internasional" || status !== "aktif") && (
                        <span className="flex flex-wrap gap-1.5">
                            {row.kelas === "internasional" && <span className="badge">{t.inter}</span>}
                            {status === "segera" && <span className="badge badge--warn">{t.soon}</span>}
                            {status === "libur" && (
                                <span className="badge badge--muted">
                                    {v.libur(!!m && mingguDepan(m.tanggal, hariIni()))}
                                </span>
                            )}
                        </span>
                    )}
                    {isi === 0 ? (
                        <span className="small c7__say">{status === "segera" ? v.soonBody : t.noAsisten}</span>
                    ) : (
                        <span className="flex flex-wrap gap-x-3 gap-y-2">
                            {kursi.map((k) => {
                                const nama = `${namaGrup(k.nomor, lang)}:`;
                                const ganti =
                                    k.kode && k.kode !== k.tetap
                                        ? kode(
                                              k.kode,
                                              k.nomor,
                                              k.jenis === "sukarela" ? "vol" : "sub",
                                              k.tetap ? (k.jenis === "sukarela" ? t.asVol : t.asSub) : nama,
                                          )
                                        : null;
                                if (k.tetap && (k.izin || ganti))
                                    return [
                                        kode(
                                            k.tetap,
                                            k.nomor,
                                            k.izin ? "izin" : "lepas",
                                            `${nama} ${k.izin ? t.onLeave : t.handedOver}`,
                                        ),
                                        ganti ?? <Kosong key={`k${k.nomor}`} teks={v.empty} />,
                                    ];
                                return (
                                    ganti ??
                                    (k.kode ? (
                                        kode(k.kode, k.nomor, undefined, nama)
                                    ) : (
                                        <Kosong key={k.nomor} g={k.nomor} teks={v.empty} nama={nama} />
                                    ))
                                );
                            })}
                            {bantu.map((x) => kode(x.kode, undefined, "vol", t.asVol))}
                        </span>
                    )}
                    {status !== "segera" && row.pengganti.length > 0 && (
                        <span className="small c7__say">{t.subsCount(row.pengganti.length)}</span>
                    )}
                </>
            )}
        </button>
    );
}
const Kosong = ({ g, teks, nama }: { g?: number; teks: string; nama?: string }) => (
    <Kode g={g} cara="none" nama={nama}>
        {teks}
    </Kode>
);

export default function Minggu({
    lang,
    data,
    kini,
    aku,
    penuh,
    sorot,
    onSorot,
    fokus,
    onBuka,
}: {
    lang: Lang;
    data: DataJadwal;
    kini: boolean;
    aku: string;
    penuh: boolean;
    sorot: boolean;
    onSorot: (x: boolean) => void;
    fokus: Slot | null;
    onBuka: (x: Slot) => void;
}) {
    const t = J[lang];
    const v = JS[lang];
    const [legenda, setLegenda] = useState(false);
    const kenal = new Set(data.asisten.map((a) => a.kode.toUpperCase()));
    const di = (h: number, s: number) => data.jadwal.find((r) => r.hari === h && r.slot === s);
    const mingguDi = (r?: JadwalRow) => (r ? data.minggu[String(r.id)] : undefined);
    const libur = (h: number) =>
        SLOTS.every((s) => (mingguDi(di(h, s))?.status ?? di(h, s)?.status ?? "kosong") === "kosong");
    const kiniHari = kini ? hariDariTanggal(hariIni()) : -1;
    const sepi = HARI.filter(libur);
    const [buka, setBuka] = useState(!!fokus && libur(fokus.hari));
    const tampil = buka || sepi.length === HARI.length;

    useFokusSlot(fokus, ".c7");

    return (
        <>
            <div className="jbar">
                <Switch checked={sorot} onChange={onSorot}>
                    <span>{t.mine}</span>
                </Switch>
                <p className="small">{penuh ? v.hint : v.hintRo}</p>
                <button type="button" className="btn btn--small" onClick={() => setLegenda(true)}>
                    <EyeIcon aria-hidden="true" />
                    {t.legend}
                </button>
            </div>
            <div className="grid gap-5 items-start wide:grid-cols-[minmax(0,1fr)_360px]">
                <div className="wk" role="group" aria-label={v.weekLabel} data-sorot={sorot || undefined}>
                    <div className="wk__head" aria-hidden="true">
                        <span />
                        {SLOTS.map((s) => (
                            <span key={s}>
                                {slotLabel(s)}
                                <b className="mono">{SLOT_MULAI[s]}</b>
                            </span>
                        ))}
                    </div>
                    {HARI.filter((h) => tampil || !libur(h)).map((h) => (
                        <section
                            key={h}
                            className="wk__row"
                            data-today={h === kiniHari || undefined}
                            aria-label={hariLabel(h, lang)}
                        >
                            <div className="wk__day">
                                <b>{hariLabel(h, lang)}</b>
                                {h === kiniHari && <span className="badge">{t.today}</span>}
                            </div>
                            {SLOTS.map((s) => (
                                <Sel
                                    key={s}
                                    lang={lang}
                                    hari={h}
                                    slot={s}
                                    row={di(h, s)}
                                    m={mingguDi(di(h, s))}
                                    aku={aku}
                                    kenal={kenal}
                                    sorot={sorot}
                                    onBuka={() => onBuka({ hari: h, slot: s })}
                                />
                            ))}
                        </section>
                    ))}
                    {sepi.length > 0 && sepi.length < HARI.length && (
                        <div className="wk__fold">
                            <span>{v.folded(sepi.map((h) => hariLabel(h, lang)))}</span>
                            <button
                                type="button"
                                className="btn btn--small"
                                aria-expanded={tampil}
                                onClick={() => setBuka(!tampil)}
                            >
                                {tampil ? v.fold : v.unfold}
                            </button>
                        </div>
                    )}
                </div>
                <Beban lang={lang} data={data} aku={aku} />
            </div>
            {legenda && <Keterangan lang={lang} onClose={() => setLegenda(false)} />}
        </>
    );
}
