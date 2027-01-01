/** Per Modul: which asisten holds which group in each module. A code is changed where it stands; the draft holds only the slots I touched. */
import { useState, type RefObject } from "react";
import { ArrowCounterClockwiseIcon, ArrowsClockwiseIcon, ShuffleIcon } from "@phosphor-icons/react";
import { postJson } from "../../../lib/app";
import { useTahanPergi } from "../../../lib/belum-simpan";
import { SLOT_MULAI } from "../../../lib/jadwal";
import type { Lang } from "../../../lib/kelas";
import { hariLabel, klpLabel, modulLabel, slotLabel, statusOrangLabel } from "../../../lib/labels";
import { pasanganSemester } from "../../../lib/penugasan-minggu";
import { acakModul, daftarModul, kolam, MODUL_BAWAAN, MODUL_MAKS, putar, ulang } from "../../../lib/penugasan-modul";
import { gabungModul, type DaftarModul as Daftar } from "../../../lib/slot-draf";
import Stepper from "../../v2/Stepper";
import { J, pesanJ } from "../strings";
import type { DataJadwal, JadwalRow } from "../types";
import { useDraf } from "./draf";
import { useFokusSlot, useJaga, type Jaga } from "./fokus";
import { JS } from "./jadwalStrings";
import { namaGrup, warna } from "./Kode";
import type { Slot } from "./Minggu";
import PilihAsisten from "./PilihAsisten";
import { rentang } from "./tanggal";
import { Paged } from "../../ui/Pager";
import Switch from "../../v2/Switch";
import SaveBar from "../../v2/SaveBar";

type Cara = "acak" | "putar" | "bawaan";

export default function PerModul({
    lang,
    semester,
    data,
    aku,
    penuh,
    fokus,
    jaga,
    onJadwal,
    onUbah,
}: {
    lang: Lang;
    semester: string;
    data: DataJadwal;
    aku: string;
    penuh: boolean;
    fokus: Slot | null;
    jaga: RefObject<Jaga | null>;
    onJadwal: (x: Slot) => void;
    onUbah: () => void;
}) {
    const t = J[lang];
    const p = t.pm;
    const v = JS[lang];
    const [pilih, setPilih] = useState<{ j: JadwalRow; m: number; g: number } | null>(null);
    const [ran, setRan] = useState(false);
    const [busy, setBusy] = useState(false);
    useFokusSlot(fokus, ".pmrow");

    const jumlah = data.jumlahModul ?? MODUL_BAWAAN;
    const moduls = daftarModul(jumlah);
    const rows = data.jadwal.filter((j) => j.status !== "kosong").sort((a, b) => a.hari - b.hari || a.slot - b.slot);
    const boleh = (j: JadwalRow) => penuh || (!!aku && j.pj?.toUpperCase() === aku);
    const diajar = (j: JadwalRow) => data.diajar?.[String(j.id)] ?? [];
    const tersimpan = (j: JadwalRow): Daftar =>
        Object.fromEntries(moduls.map((m) => [m, j.asistenModul?.[String(m)] ?? null]));
    const bawaan = (j: JadwalRow) => pasanganSemester(j.asisten, j.jumlahKelompok).map((k) => k ?? "");
    const {
        draf,
        berubah,
        ubah: setDraf,
        buang,
    } = useDraf<Daftar>(rows, tersimpan, (lama, d, baru) =>
        gabungModul(
            tersimpan(lama),
            d,
            tersimpan(baru),
            { lama: bawaan(lama), kini: bawaan(baru) },
            kolam(baru.asisten),
        ),
    );
    const daftar = (j: JadwalRow, d = draf) => d[j.id] ?? tersimpan(j);
    const isi = (j: JadwalRow, m: number, d = draf) => daftar(j, d)[m] ?? bawaan(j);
    const semuaModul = (j: JadwalRow, d = draf) =>
        Object.fromEntries(moduls.map((m) => [m, isi(j, m, d)])) as Record<number, string[]>;
    const kotor = berubah.length > 0;
    useTahanPergi(kotor);

    /** A slot after Acak, Putar or Bawaan; the modules it already taught stay. */
    function atur(j: JadwalRow, cara: Cara, d: typeof draf): Daftar {
        const tetap = Object.fromEntries(diajar(j).map((m) => [m, isi(j, m, d)]));
        const baru: Daftar =
            cara === "acak"
                ? acakModul(j.asisten, j.jumlahKelompok, Math.random, tetap, moduls)
                : cara === "putar"
                  ? putar(j.asisten, j.jumlahKelompok, moduls)
                  : {};
        return Object.fromEntries(moduls.map((m) => [m, m in tetap ? daftar(j, d)[m]! : (baru[m] ?? null)]));
    }
    const terapkan = (js: JadwalRow[], cara: Cara) =>
        setDraf((d) => ({
            ...d,
            ...Object.fromEntries(
                js.filter((j) => boleh(j) && kolam(j.asisten).length).map((j) => [j.id, atur(j, cara, d)]),
            ),
        }));

    async function kirim(body: object, pesan: (r: { disimpan?: number }) => string): Promise<boolean> {
        setBusy(true);
        const r = await postJson<{ ok: boolean; kode?: string; disimpan?: number }>("/api/session/schedule", {
            semester,
            ...body,
        }).catch((e: { kode?: string }) => ({ ok: false, kode: e.kode, disimpan: 0 }));
        setBusy(false);
        window.Toast?.show(r.ok ? pesan(r) : pesanJ(t, r.kode), r.ok ? "ok" : "danger");
        if (r.ok) onUbah();
        return r.ok;
    }
    const simpan = () =>
        kirim({ pasanganModul: berubah.map((j) => ({ hari: j.hari, slot: j.slot, modul: draf[j.id] })) }, (r) =>
            p.saved(r.disimpan ?? berubah.length),
        );
    useJaga(jaga, kotor ? { body: p.leaveBody, simpan } : null);

    const judul = (j: JadwalRow) => `${hariLabel(j.hari, lang)} · ${slotLabel(j.slot)} · ${SLOT_MULAI[j.slot]}`;
    const sebelum = (j: JadwalRow, m: number, g: number) =>
        new Set(moduls.filter((x) => x < m).map((x) => isi(j, x)[g]));

    return (
        <>
            <div className="card pmtop">
                <div className="pmtop__sw">
                    <Switch
                        checked={!!data.bergilir}
                        disabled={!penuh || busy}
                        onChange={(on) => void kirim({ bergilir: on }, () => (on ? p.onToast : p.offToast))}
                    >
                        <span>{p.switchL}</span>
                    </Switch>
                    <p className="small">{data.bergilir ? p.onHint : p.offHint}</p>
                </div>
                <div className="pmweeks">
                    <span className="lbl">{p.weeks}</span>
                    <ol>
                        {moduls.map((m) => {
                            const w = data.modulMinggu?.[String(m)];
                            return (
                                <li key={m}>
                                    <span className="mbadge" data-m={m}>
                                        {modulLabel(m, lang)}
                                    </span>
                                    <span className="small">{w ? rentang(lang, w.senin, w.sabtu) : p.weekNone}</span>
                                </li>
                            );
                        })}
                    </ol>
                    <p className="small">{p.weekHint}</p>
                </div>
                <div className="pmtop__n">
                    <span className="lbl">{p.count}</span>
                    {penuh ? (
                        <Stepper
                            value={jumlah}
                            min={1}
                            max={MODUL_MAKS}
                            lang={lang}
                            onChange={(n) =>
                                kotor
                                    ? window.Toast?.show(p.countLock, "warn")
                                    : !busy && void kirim({ jumlahModul: n }, () => p.countSaved(n))
                            }
                        />
                    ) : (
                        <b className="mono">{jumlah}</b>
                    )}
                </div>
            </div>

            {rows.length === 0 ? (
                <p className="small">{p.noSlots}</p>
            ) : (
                <>
                    <div className="pmbar">
                        <p className="small">{penuh ? v.pm.tools : `${v.pm.ro} ${v.pm.tools}`}</p>
                        <span className="acts">
                            <button type="button" className="btn" onClick={() => terapkan(rows, "putar")}>
                                <ArrowsClockwiseIcon aria-hidden="true" />
                                {p.putarAll}
                            </button>
                            <button type="button" className="btn" onClick={() => terapkan(rows, "acak")}>
                                <ShuffleIcon aria-hidden="true" />
                                {p.acakAll}
                            </button>
                        </span>
                    </div>
                    {rows.some((j) => diajar(j).length > 0) && (
                        <Switch checked={ran} onChange={setRan} className="pmran">
                            <span>{v.pm.showRan}</span>
                        </Switch>
                    )}
                    <Paged items={rows} id="jadwal-permodul" size={10} lang={lang}>
                        {(hal) => (
                            <div
                                className="pmlist"
                                data-ran-all={ran || undefined}
                                style={{ "--n": moduls.length } as React.CSSProperties}
                            >
                                {hal.map((j) => {
                                    const lagi = ulang(semuaModul(j), kolam(j.asisten));
                                    const ubah = boleh(j);
                                    const klp = data.klp?.[`${j.hari}-${j.slot}`] ?? {};
                                    return (
                                        <section
                                            key={j.id}
                                            className="pmrow"
                                            data-slot={`${j.hari}-${j.slot}`}
                                            tabIndex={-1}
                                            aria-label={judul(j)}
                                        >
                                            <header>
                                                <b>{judul(j)}</b>
                                                <span className="small">
                                                    {[
                                                        j.pj && v.pm.pj(j.pj.toUpperCase()),
                                                        j.kelas === "internasional" && t.inter,
                                                        moduls.some((m) => daftar(j)[m]) ? p.custom : p.asDefault,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(" · ")}
                                                </span>
                                                <span className="acts">
                                                    <button
                                                        type="button"
                                                        className="btn btn--small"
                                                        onClick={() => onJadwal({ hari: j.hari, slot: j.slot })}
                                                    >
                                                        {p.lihatJadwal}
                                                    </button>
                                                    {ubah &&
                                                        (
                                                            [
                                                                ["putar", p.putar, ArrowsClockwiseIcon],
                                                                ["acak", p.acak, ShuffleIcon],
                                                                ["bawaan", p.bawaan, ArrowCounterClockwiseIcon],
                                                            ] as const
                                                        ).map(([cara, nama, Ikon]) => (
                                                            <button
                                                                key={cara}
                                                                type="button"
                                                                className="icon-btn icon-btn--sm"
                                                                title={nama}
                                                                aria-label={`${nama}: ${judul(j)}`}
                                                                onClick={() => terapkan([j], cara)}
                                                            >
                                                                <Ikon aria-hidden="true" />
                                                            </button>
                                                        ))}
                                                </span>
                                            </header>
                                            {moduls.map((m) => {
                                                const sudah = diajar(j).includes(m);
                                                const n = sudah ? 0 : (lagi[m] ?? []).filter(Boolean).length;
                                                return (
                                                    <div key={m} className="pmc" data-ran={sudah || undefined}>
                                                        <span className="t-label text-muted">
                                                            {modulLabel(m, lang)}
                                                        </span>
                                                        {sudah && (
                                                            <span className="badge badge--muted">{p.taught}</span>
                                                        )}
                                                        {n > 0 && (
                                                            <span className="badge badge--warn">{v.pm.again(n)}</span>
                                                        )}
                                                        <ul>
                                                            {isi(j, m).map((k, g) => (
                                                                <li key={g} style={warna(g + 1)}>
                                                                    <span className="ac">
                                                                        <i />
                                                                        {g + 1}
                                                                    </span>
                                                                    {ubah && !sudah ? (
                                                                        <button
                                                                            type="button"
                                                                            className={`pmk${lagi[m]?.[g] ? " pmk--again" : ""}${k === aku ? " bg-accent-soft text-accent-bright" : ""}`}
                                                                            aria-label={`${modulLabel(m, lang)}, ${namaGrup(g + 1, lang)}: ${k || p.open0}${lagi[m]?.[g] ? `, ${p.repeat}` : ""}`}
                                                                            onClick={() => setPilih({ j, m, g })}
                                                                        >
                                                                            {k || p.open0}
                                                                        </button>
                                                                    ) : (
                                                                        <span
                                                                            className={`pmk${k === aku ? " bg-accent-soft text-accent-bright" : ""}`}
                                                                        >
                                                                            {k || p.open0}
                                                                        </span>
                                                                    )}
                                                                    {klp[String(g + 1)] && (
                                                                        <span className="small">
                                                                            {klpLabel(klp[String(g + 1)])}
                                                                        </span>
                                                                    )}
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    </div>
                                                );
                                            })}
                                        </section>
                                    );
                                })}
                            </div>
                        )}
                    </Paged>
                </>
            )}

            {kotor && (
                <SaveBar busy={busy} discard={t.discard} onDiscard={buang} save={t.save} onSave={() => void simpan()}>
                    <b>{p.changes(berubah.length)}</b> <span className="small">{v.pm.unsaved}</span>
                </SaveBar>
            )}
            {pilih && (
                <PilihAsisten
                    lang={lang}
                    judul={`${v.slot.pickMod(pilih.m)}, ${namaGrup(pilih.g + 1, lang)}`}
                    bagian={[
                        {
                            judul: p.defTitle,
                            orang: kolam(pilih.j.asisten).map((kode) => {
                                const o = data.asisten.find((x) => x.kode.toUpperCase() === kode);
                                return {
                                    kode,
                                    nama: o?.nama ?? t.unknownCode,
                                    sub: sebelum(pilih.j, pilih.m, pilih.g).has(kode) ? p.repeat : undefined,
                                    mati:
                                        o && o.status !== "aktif"
                                            ? t.notPickable(statusOrangLabel(o.status, lang))
                                            : undefined,
                                };
                            }),
                        },
                    ]}
                    pilih={isi(pilih.j, pilih.m)[pilih.g] ?? ""}
                    tanpa={v.slot.clear}
                    onClose={() => setPilih(null)}
                    onPilih={(k) => {
                        const { j, m, g } = pilih;
                        setDraf((d) => ({
                            ...d,
                            [j.id]: { ...daftar(j, d), [m]: isi(j, m, d).map((x, i) => (i === g ? k : x)) },
                        }));
                        setPilih(null);
                    }}
                />
            )}
        </>
    );
}
