/** The slot editor: a sheet beside the week. Left how the slot runs, right who teaches it; what a person may change follows `tingkatSlot`. */
import { useEffect, useMemo, useState } from "react";
import { PlusIcon, SwapIcon, TrashIcon } from "@phosphor-icons/react";
import { postJson, tanggalPanjang } from "../../../lib/app";
import { useTahanPergi } from "../../../lib/belum-simpan";
import { akhirSesiMaks, baseSlot, instanWib, TELAT_MAKS } from "../../../lib/hadir-mengajar";
import { hariDariTanggal, type TagPengganti } from "../../../lib/jadwal-parser";
import { KELOMPOK_MAKS, SLOT_MULAI } from "../../../lib/jadwal";
import type { Lang } from "../../../lib/kelas";
import { hariLabel, slotLabel, statusOrangLabel } from "../../../lib/labels";
import { mingguDepan, orangTanggal, tanggalMinggu } from "../../../lib/penugasan-minggu";
import { kolam, saringModul } from "../../../lib/penugasan-modul";
import {
    aturBawaan,
    aturJumlah,
    drafDari,
    gabungDraf,
    kirimanSlot,
    modSah,
    pjSah,
    tingkatSlot,
    type SlotDraf,
} from "../../../lib/slot-draf";
import { jamDariMenit, JENDELA_MAX, JENDELA_MIN } from "../../../lib/sesi-mulai";
import Dialog from "../../v2/Dialog";
import Field from "../../v2/Field";
import Stepper from "../../v2/Stepper";
import { J, pesanJ } from "../strings";
import { HARI, SLOTS, type DataJadwal } from "../types";
import BelumDisimpan from "./BelumDisimpan";
import CariPengganti from "./CariPengganti";
import { JS } from "./jadwalStrings";
import Kode, { namaGrup, warna } from "./Kode";
import type { Slot } from "./Minggu";
import PasanganBaris, { TombolOrang } from "./PasanganBaris";
import PilihAsisten, { type Calon } from "./PilihAsisten";
import { hariIni } from "./tanggal";
import OrderButtons from "../../v2/OrderButtons";

type Pilih = { apa: "pj" } | { apa: "sub" } | { apa: "bawaan" | "modul" | "ganti"; i: number };

export default function SlotSheet({
    lang,
    data,
    semester,
    kini,
    hari: hariAwal,
    slot: slotAwal,
    aku,
    penuh,
    atur,
    onClose,
    onPerModul,
    onUbah,
}: Slot & {
    lang: Lang;
    data: DataJadwal;
    semester: string;
    kini: boolean;
    aku: string;
    penuh: boolean;
    /** Tim: the slot may move (or is being added), and a date is the picked week's. */ atur?: {
        tambah: boolean;
        geser: (hari: number) => number;
    };
    onClose: () => void;
    /** Absent when Per Modul is not theirs to open. */ onPerModul?: () => void;
    onUbah: () => void;
}) {
    const t = J[lang];
    const v = JS[lang].slot;
    /** Where the slot is saved now, and where it is meant to go. */
    const [asal, setAsal] = useState({ hari: hariAwal, slot: slotAwal });
    const [{ hari, slot }, setKe] = useState(asal);
    const barisDi = (h: number, s: number) => data.jadwal.find((r) => r.hari === h && r.slot === s);
    const [id] = useState(() => (atur?.tambah ? undefined : barisDi(hari, slot)?.id));
    const row = data.jadwal.find((r) => r.id === id) ?? barisDi(hari, slot);
    const bebas = (h: number, s: number) =>
        (!atur?.tambah && h === asal.hari && s === asal.slot) || (barisDi(h, s)?.status ?? "kosong") === "kosong";
    const pindah = !atur?.tambah && (hari !== asal.hari || slot !== asal.slot);
    const geser = atur?.geser(hari) ?? 0;
    const m = kini && row ? data.minggu[String(row.id)] : undefined;
    const baru = useMemo(() => drafDari(row, m), [row, m]);
    const [{ awal, draf: d }, setS] = useState({
        awal: baru,
        draf: atur?.tambah ? { ...baru, status: "aktif" as const } : baru,
    });
    // A live update: what I touched stays, the rest follows.
    useEffect(() => setS((s) => ({ awal: baru, draf: gabungDraf(s.awal, s.draf, baru) })), [baru]);
    const ubah = (f: Partial<SlotDraf> | ((d: SlotDraf) => SlotDraf)) =>
        setS((s) => ({ ...s, draf: typeof f === "function" ? f(s.draf) : { ...s.draf, ...f } }));
    const di = <K extends "kind" | "cover" | "mod">(k: K, i: number, x: SlotDraf[K][number]) =>
        ubah((s) => ({ ...s, [k]: s[k].map((y, j) => (j === i ? x : y)) }));

    const tingkat = tingkatSlot(penuh, aku, row, m);
    const edit = tingkat === "semua" || tingkat === "pj";
    const modul = m?.modul ?? null;
    const diajar = modul !== null && (data.diajar?.[String(row?.id)] ?? []).includes(modul);
    const bukaModul = modul !== null && edit && !diajar;
    const kirim = kirimanSlot(awal, d, {
        tingkat,
        kini,
        modul,
        bukaModul,
        m: pindah ? undefined : m,
    });
    const kotor = !!kirim || pindah;
    useTahanPergi(kotor);

    const [pilih, setPilih] = useState<Pilih | null>(null);
    const [cari, setCari] = useState<number | null>(null);
    const [tanya, setTanya] = useState<(() => void) | null>(null);
    const [busy, setBusy] = useState(false);
    /** Leaves at once, or asks first when something is unsaved. */
    const pergi = (ke: () => void) => (kotor ? setTanya(() => ke) : ke());

    const orang = new Map(data.asisten.map((o) => [o.kode.toUpperCase(), o]));
    const nama = (k: string) => orang.get(k)?.nama ?? t.unknownCode;
    const pool = kolam(d.who);
    const kursi = modul !== null ? modSah(d) : d.who;
    const judul = `${hariLabel(hari, lang)} · ${slotLabel(slot)} · ${SLOT_MULAI[slot]}`;
    const tanggal = (!atur && m?.tanggal) || tanggalMinggu(hari, hariIni(), geser);
    const tgl = tanggalPanjang(tanggal, lang);
    const mulai = baseSlot(tanggal, slot);
    const mati = d.status === "kosong";
    const jendela = data.jendela;
    const [wMin, wMax] = edit ? [JENDELA_MIN, JENDELA_MAX] : [jendela.min, jendela.max];
    const pengatur = data.asisten.find((o) => o.nim === row?.jendelaDiaturOleh)?.kode.toUpperCase() ?? aku;
    const urus = edit || !!m?.kursi.some((k) => k.kode === aku || k.tetap === aku);
    /** Pengganti or Sukarela needs a person: without one the server keeps the regular asisten. */
    const kurang =
        d.status !== "kosong" && d.kind.some((k, i) => (k === "pengganti" || k === "sukarela") && !d.cover[i]);
    // Other modules' lists that new people or another group count would send back to the default.
    const dibuang =
        d.n !== awal.n || JSON.stringify(d.who) !== JSON.stringify(awal.who)
            ? saringModul(
                  Object.fromEntries(Object.entries(row?.asistenModul ?? {}).filter(([k]) => k !== String(modul))),
                  d.n,
                  d.who,
              ).dibuang
            : 0;

    async function simpan(): Promise<boolean> {
        if (!kotor || busy) return false;
        if (kurang) {
            window.Toast?.show(v.needOne, "warn");
            return false;
        }
        setBusy(true);
        if (pindah) {
            const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/schedule", {
                semester,
                pindah: { dari: asal, ke: { hari, slot } },
            }).catch((e: { kode?: string }) => ({ ok: false, kode: e.kode }));
            if (!r.ok) {
                setBusy(false);
                window.Toast?.show(pesanJ(t, r.kode), "danger");
                return false;
            }
            setAsal({ hari, slot }); // from here a retry only saves the rest
            onUbah();
            window.Toast?.show(v.moved(judul), "ok");
            if (!kirim) return true;
        }
        if (!kirim) return false;
        const [url, isi] =
            "ubah" in kirim
                ? (["/api/session/schedule", { semester, hari, slot, ...(atur ? { geser } : {}), ...kirim }] as const)
                : (["/api/session/jendela", { hari, slot, menit: kirim.jendela }] as const);
        const r = await postJson<{ ok: boolean; kode?: string; pasanganDibuang?: number }>(url, isi).catch(
            (e: { kode?: string }) => ({ ok: false, kode: e.kode, pasanganDibuang: 0 }),
        );
        setBusy(false);
        if (!r.ok) {
            window.Toast?.show(pesanJ(t, r.kode), "danger");
            if (r.kode === "slot_berubah") onUbah();
            return false;
        }
        if (!pindah)
            window.Toast?.show(atur?.tambah ? v.added(judul) : "ubah" in kirim ? t.saved : t.savedWindow, "ok");
        if (r.pasanganDibuang) window.Toast?.show(t.pm.dropped(r.pasanganDibuang), "warn");
        setS((s) => ({ ...s, awal: d }));
        onUbah();
        return true;
    }

    const tanda = (tag: TagPengganti) => (tag === "fit" ? t.fit : tag === "a24" ? t.a24 : undefined);
    const calon = (k: string, sub?: string): Calon => {
        const o = orang.get(k);
        return {
            kode: k,
            nama: nama(k),
            sub,
            mati: o && o.status !== "aktif" ? t.notPickable(statusOrangLabel(o.status, lang)) : undefined,
        };
    };
    const pegang = (k: string) => kursi.filter((x) => x === k).length;
    const calonSlot = () => pool.map((k) => calon(k, pegang(k) > 1 ? v.holds(pegang(k)) : undefined));
    const semua = [...orang.keys()];

    function pemilih(p: Pilih) {
        const tutup = { lang, onClose: () => setPilih(null) };
        const lalu = (f: (k: string) => void) => (k: string) => {
            f(k);
            setPilih(null);
        };
        if (p.apa === "pj")
            return (
                <PilihAsisten
                    {...tutup}
                    judul={v.pickPj}
                    bagian={[{ judul: v.here, orang: calonSlot() }]}
                    pilih={pjSah(d)}
                    tanpa={t.pjNone}
                    onPilih={lalu((pj) => ubah({ pj }))}
                />
            );
        if (p.apa === "sub")
            return (
                <PilihAsisten
                    {...tutup}
                    judul={t.addSub}
                    bagian={[
                        {
                            judul: v.others,
                            orang: semua
                                .filter((k) => !d.subs.some((s) => s.kode.toUpperCase() === k))
                                .map((k) => calon(k, pool.includes(k) ? v.here : undefined)),
                        },
                    ]}
                    pilih=""
                    onPilih={lalu((kode) => ubah((s) => ({ ...s, subs: [...s.subs, { kode, tag: null }] })))}
                />
            );
        const { i } = p;
        const grup = namaGrup(i + 1, lang);
        if (p.apa === "modul")
            return (
                <PilihAsisten
                    {...tutup}
                    judul={`${v.pickMod(modul!)}, ${grup}`}
                    bagian={[{ judul: v.here, orang: calonSlot() }]}
                    pilih={kursi[i]!}
                    tanpa={v.clear}
                    onPilih={lalu((k) => di("mod", i, k))}
                />
            );
        if (p.apa === "bawaan")
            return (
                <PilihAsisten
                    {...tutup}
                    judul={`${v.pick}, ${grup}`}
                    bagian={[
                        { judul: v.here, orang: calonSlot() },
                        { judul: v.others, orang: semua.filter((k) => !pool.includes(k)).map((k) => calon(k)) },
                    ]}
                    pilih={d.who[i]!}
                    tanpa={v.clear}
                    onPilih={lalu((k) => ubah((s) => aturBawaan(s, i, k)))}
                />
            );
        const daftar = d.subs.map((s) => s.kode.toUpperCase());
        const sibuk = m ? orangTanggal(m.kursi, m.tugas) : new Set<string>();
        const sisa = semua.filter((k) => !daftar.includes(k) && k !== kursi[i]);
        return (
            <PilihAsisten
                {...tutup}
                judul={`${v.pick}, ${grup}`}
                bagian={[
                    {
                        judul: v.list,
                        orang: d.subs
                            .filter((s) => s.kode.toUpperCase() !== kursi[i])
                            .map((s) => calon(s.kode.toUpperCase(), tanda(s.tag))),
                    },
                    { judul: v.free, orang: sisa.filter((k) => !sibuk.has(k)).map((k) => calon(k)) },
                    { judul: v.busy, orang: sisa.filter((k) => sibuk.has(k)).map((k) => calon(k)) },
                ]}
                pilih={d.cover[i]!}
                tanpa={v.clear}
                onPilih={lalu((k) => di("cover", i, k))}
            />
        );
    }

    const geserSub = (i: number, j: number) =>
        ubah((s) => {
            const subs = [...s.subs];
            [subs[i], subs[j]] = [subs[j]!, subs[i]!];
            return { ...s, subs };
        });

    return (
        <>
            <Dialog
                open
                size="side"
                title={atur?.tambah ? v.add : tingkat === "baca" ? v.see : t.editH}
                sub={judul}
                lang={lang}
                onClose={onClose}
                tahan={() => {
                    if (kotor) setTanya(() => onClose);
                    return kotor;
                }}
                actions={
                    <>
                        {kotor && <span className="badge badge--warn dlg__left">{t.notSaved}</span>}
                        <button type="button" className="btn" onClick={() => pergi(onClose)}>
                            {kotor ? t.cancel : t.close}
                        </button>
                        {tingkat !== "baca" && (
                            <button
                                type="button"
                                className="btn btn--primary"
                                disabled={!kotor || busy || !bebas(hari, slot)}
                                aria-busy={busy || undefined}
                                onClick={() => void simpan().then((ok) => ok && atur && onClose())}
                            >
                                {atur?.tambah ? v.add : t.save}
                            </button>
                        )}
                    </>
                }
            >
                <div className="ed">
                    {tingkat !== "semua" && <p className="small ed__all">{v[tingkat]}</p>}
                    {atur && (
                        <div className="ed__all ed__sel">
                            <Field label={v.day}>
                                <select
                                    value={hari}
                                    onChange={(e) => {
                                        const h = Number(e.target.value);
                                        setKe({
                                            hari: h,
                                            slot: bebas(h, slot) ? slot : (SLOTS.find((s) => bebas(h, s)) ?? slot),
                                        });
                                    }}
                                >
                                    {HARI.map((h) => (
                                        <option key={h} value={h} disabled={!SLOTS.some((s) => bebas(h, s))}>
                                            {hariLabel(h, lang)}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <Field label={v.session}>
                                <select value={slot} onChange={(e) => setKe({ hari, slot: Number(e.target.value) })}>
                                    {SLOTS.map((s) => (
                                        <option key={s} value={s} disabled={!bebas(hari, s)}>
                                            {slotLabel(s)} · {SLOT_MULAI[s]}
                                            {bebas(hari, s) ? "" : ` · ${v.taken}`}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <p className="small">{pindah ? v.moveHint : v.forDate(tgl)}</p>
                        </div>
                    )}
                    {!atur && m && (
                        <p className="ed__all ed__date">{t.nextDate(tgl, mingguDepan(m.tanggal, hariIni()))}</p>
                    )}
                    <div className="ed__col">
                        <div className="ed__sec">
                            <span className="lbl">{t.kelas}</span>
                            <div className="seg" role="group" aria-label={t.kelas}>
                                {(["reguler", "internasional"] as const).map((k) => (
                                    <button
                                        key={k}
                                        type="button"
                                        aria-pressed={d.kelas === k}
                                        disabled={!edit}
                                        onClick={() => ubah({ kelas: k })}
                                    >
                                        {t[k]}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="ed__sec">
                            <span className="lbl">{t.status}</span>
                            <div className="seg seg--wrap" role="group" aria-label={t.status}>
                                {(["aktif", "segera", "libur", "kosong"] as const)
                                    .filter((k) => kini || k !== "libur")
                                    .map((k) => (
                                        <button
                                            key={k}
                                            type="button"
                                            aria-pressed={d.status === k}
                                            disabled={!edit}
                                            onClick={() => ubah({ status: k })}
                                        >
                                            {t.statusOpt[k]}
                                        </button>
                                    ))}
                            </div>
                            <p className="small">{t.statusHint[d.status]}</p>
                            {mati && (
                                <div className="seg" role="group" aria-label={t.warna}>
                                    {(["oranye", "merah"] as const).map((k) => (
                                        <button
                                            key={k}
                                            type="button"
                                            aria-pressed={d.warna === k}
                                            disabled={!edit}
                                            onClick={() => ubah({ warna: k })}
                                        >
                                            <i className="ed__sw" data-tone={k} />
                                            {t[k]}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                        {!mati && (
                            <>
                                <div className="ed__sec">
                                    <span className="lbl">{t.pj}</span>
                                    <TombolOrang
                                        kode={pjSah(d)}
                                        nama={nama(pjSah(d))}
                                        kosong={t.pjNone}
                                        label={t.pj}
                                        mati={!edit}
                                        onClick={() => setPilih({ apa: "pj" })}
                                    />
                                    <p className="small">{v.pjHint}</p>
                                </div>
                                <div className="ed__sec">
                                    <span className="lbl">{t.window}</span>
                                    <div className="seg" role="group" aria-label={t.window}>
                                        <button
                                            type="button"
                                            aria-pressed={d.win === null}
                                            disabled={tingkat === "baca"}
                                            onClick={() => ubah({ win: null })}
                                        >
                                            {t.windowDefault(jendela.default)}
                                        </button>
                                        <button
                                            type="button"
                                            aria-pressed={d.win !== null}
                                            disabled={tingkat === "baca"}
                                            onClick={() =>
                                                d.win === null &&
                                                ubah({
                                                    win: Math.min(jendela.max, Math.max(jendela.min, jendela.default)),
                                                })
                                            }
                                        >
                                            {t.windowOwn}
                                        </button>
                                    </div>
                                    {d.win !== null && (
                                        <div className="ed__row">
                                            <span>{v.winMin}</span>
                                            {tingkat === "baca" ? (
                                                <b className="mono">{d.win}</b>
                                            ) : (
                                                <Stepper
                                                    value={d.win}
                                                    min={wMin}
                                                    max={wMax}
                                                    step={5}
                                                    onChange={(win) => ubah({ win })}
                                                    lang={lang}
                                                />
                                            )}
                                        </div>
                                    )}
                                    <p className="small">
                                        {d.win === null
                                            ? t.windowHintDefault
                                            : t.windowHintOwn(pengatur, jendela.min, jendela.max)}
                                    </p>
                                </div>
                                <div className="ed__sec">
                                    <span className="lbl">{t.clock}</span>
                                    <dl className="figs ed__clock">
                                        {[
                                            [t.clockStart, jamDariMenit(mulai)],
                                            [
                                                t.clockLate,
                                                t.clockLateRange(
                                                    jamDariMenit(mulai + 1),
                                                    jamDariMenit(mulai + TELAT_MAKS),
                                                ),
                                            ],
                                            [t.clockMm, t.clockMmFrom(jamDariMenit(mulai + TELAT_MAKS + 1))],
                                            [
                                                t.clockEnd,
                                                jamDariMenit(
                                                    mulai + akhirSesiMaks(tanggal, slot, instanWib(tanggal, mulai)),
                                                ),
                                            ],
                                        ].map(([a, b]) => (
                                            <div key={a}>
                                                <dt>{a}</dt>
                                                <dd className="mono">{b}</dd>
                                            </div>
                                        ))}
                                    </dl>
                                    <p className="small">
                                        {hariDariTanggal(tanggal) === 5 && slot === 3 ? t.clockHintFri : v.clockHint}
                                    </p>
                                </div>
                            </>
                        )}
                    </div>

                    {mati ? (
                        <div className="ed__col">
                            <div className="ed__sec">
                                <span className="lbl">{t.kept}</span>
                                {d.who.some(Boolean) ? (
                                    <span className="flex flex-wrap gap-x-3 gap-y-2">
                                        {d.who.map((k, i) => (
                                            <Kode
                                                key={i}
                                                g={i + 1}
                                                cara={k ? undefined : "none"}
                                                nama={`${namaGrup(i + 1, lang)}:`}
                                            >
                                                {k || JS[lang].empty}
                                            </Kode>
                                        ))}
                                    </span>
                                ) : (
                                    <p>{t.keptNone(d.n)}</p>
                                )}
                                {edit && <p className="small">{t.offHidden}</p>}
                            </div>
                        </div>
                    ) : (
                        <div className="ed__col">
                            <div className="ed__row">
                                <span className="lbl">{t.groups}</span>
                                {edit ? (
                                    <Stepper
                                        value={d.n}
                                        min={1}
                                        max={KELOMPOK_MAKS}
                                        onChange={(n) => ubah((s) => aturJumlah(s, n))}
                                        lang={lang}
                                    />
                                ) : (
                                    <b className="mono">{d.n}</b>
                                )}
                            </div>
                            <div className="ed__sec">
                                <div className="ed__row">
                                    <span className="lbl">{modul !== null ? t.pm.pairModul(modul) : t.pairTitle}</span>
                                    {modul !== null && onPerModul && (
                                        <button
                                            type="button"
                                            className="btn btn--small"
                                            onClick={() => pergi(onPerModul)}
                                        >
                                            <SwapIcon aria-hidden="true" />
                                            {t.pm.editorLink}
                                        </button>
                                    )}
                                </div>
                                <p className="small">
                                    {modul === null
                                        ? `${t.pairHint}.`
                                        : diajar
                                          ? t.pm.modulTaught(modul)
                                          : t.pm.modulNote(modul)}
                                </p>
                                <ol className="pairs">
                                    {d.who.map((_, i) => (
                                        <PasanganBaris
                                            key={i}
                                            lang={lang}
                                            g={i + 1}
                                            klp={data.klp?.[`${hari}-${slot}`]?.[String(i + 1)]}
                                            kode={kursi[i] ?? ""}
                                            pegang={kursi[i] ? pegang(kursi[i]!) : 0}
                                            keluar={d.mod[i] && !kursi[i] ? d.mod[i] : undefined}
                                            nama={nama}
                                            matiOrang={modul !== null ? !bukaModul : !edit}
                                            onOrang={() => setPilih({ apa: modul !== null ? "modul" : "bawaan", i })}
                                            hari={
                                                kini
                                                    ? {
                                                          tanggal: tgl,
                                                          jenis: d.kind[i]!,
                                                          ganti: d.cover[i]!,
                                                          mati: !edit,
                                                          cari:
                                                              d.kind[i] !== "izin" || !urus || geser > 0 || pindah
                                                                  ? "tidak"
                                                                  : kirim ||
                                                                      !m?.izin.some(
                                                                          (x) =>
                                                                              x.kode.toUpperCase() === kursi[i] &&
                                                                              x.status !== "dibatalkan",
                                                                      )
                                                                    ? "simpan"
                                                                    : "ya",
                                                          onJenis: (k) => di("kind", i, k),
                                                          onGanti: () => setPilih({ apa: "ganti", i }),
                                                          onCari: () => setCari(i),
                                                      }
                                                    : undefined
                                            }
                                        />
                                    ))}
                                </ol>
                                {kursi.some((k) => k && pegang(k) > 1) && <p className="small">{t.holdsTip}</p>}
                            </div>
                            {modul !== null && (
                                <div className="ed__sec">
                                    <span className="lbl">{t.pm.defTitle}</span>
                                    <p className="small">{t.pm.defHint}</p>
                                    <ol className="pairs">
                                        {d.who.map((k, i) => (
                                            <li
                                                key={i}
                                                className="pair tablet:grid-cols-[8rem_minmax(0,1fr)] items-center"
                                                style={warna(i + 1)}
                                            >
                                                <span className="grp">
                                                    <i />
                                                    <b>{namaGrup(i + 1, lang)}</b>
                                                </span>
                                                <TombolOrang
                                                    kode={k}
                                                    nama={nama(k)}
                                                    kosong={t.pick}
                                                    label={`${t.pm.defTitle}, ${namaGrup(i + 1, lang)}`}
                                                    mati={!edit}
                                                    onClick={() => setPilih({ apa: "bawaan", i })}
                                                />
                                            </li>
                                        ))}
                                    </ol>
                                </div>
                            )}
                            {dibuang > 0 && <p className="gbanner gbanner--warn">{t.pm.dropWarn(dibuang)}</p>}
                            <div className="ed__sec">
                                <span className="lbl">{t.subsTitle}</span>
                                <p className="small">{d.subs.length ? t.subsHint(d.subs.length) : v.noSubs}</p>
                                <ol className="subs">
                                    {d.subs.map((s, i) => {
                                        const k = s.kode.toUpperCase();
                                        return (
                                            <li key={k} className="subr">
                                                <b className="chip-a">{k}</b>
                                                <span>{nama(k)}</span>
                                                <span className="acts">
                                                    {(["fit", "a24"] as const).map((tag) =>
                                                        edit ? (
                                                            <button
                                                                key={tag}
                                                                type="button"
                                                                className="chipbtn"
                                                                aria-pressed={s.tag === tag}
                                                                onClick={() =>
                                                                    ubah((x) => ({
                                                                        ...x,
                                                                        subs: x.subs.map((y, j) =>
                                                                            j === i
                                                                                ? {
                                                                                      ...y,
                                                                                      tag: y.tag === tag ? null : tag,
                                                                                  }
                                                                                : y,
                                                                        ),
                                                                    }))
                                                                }
                                                            >
                                                                {tanda(tag)}
                                                            </button>
                                                        ) : (
                                                            s.tag === tag && (
                                                                <span key={tag} className="tag">
                                                                    {tanda(tag)}
                                                                </span>
                                                            )
                                                        ),
                                                    )}
                                                    {edit && (
                                                        <>
                                                            <OrderButtons
                                                                lang={lang}
                                                                name={k}
                                                                index={i}
                                                                count={d.subs.length}
                                                                onMove={(step) => geserSub(i, i + step)}
                                                            />
                                                            <button
                                                                type="button"
                                                                className="icon-btn icon-btn--sm"
                                                                aria-label={`${t.removeSub}: ${k}`}
                                                                onClick={() =>
                                                                    ubah((x) => ({
                                                                        ...x,
                                                                        subs: x.subs.filter((_, j) => j !== i),
                                                                    }))
                                                                }
                                                            >
                                                                <TrashIcon aria-hidden="true" />
                                                            </button>
                                                        </>
                                                    )}
                                                </span>
                                            </li>
                                        );
                                    })}
                                </ol>
                                {edit && (
                                    <button
                                        type="button"
                                        className="btn btn--small"
                                        onClick={() => setPilih({ apa: "sub" })}
                                    >
                                        <PlusIcon aria-hidden="true" />
                                        {t.addSub}
                                    </button>
                                )}
                                <p className="small">{t.swapsLogged}</p>
                            </div>
                        </div>
                    )}
                </div>
            </Dialog>
            {pilih && pemilih(pilih)}
            {cari !== null && row && m && (
                <CariPengganti
                    lang={lang}
                    jadwalId={row.id}
                    m={m}
                    nomor={cari + 1}
                    izin={kursi[cari] ?? ""}
                    orang={data.asisten}
                    slot={judul}
                    onClose={() => setCari(null)}
                    onUbah={onUbah}
                />
            )}
            {tanya && (
                <BelumDisimpan
                    lang={lang}
                    body={t.unsavedBody(judul)}
                    busy={busy}
                    onStay={() => setTanya(null)}
                    onDiscard={tanya}
                    onSave={() =>
                        void simpan().then((ok) => {
                            setTanya(null);
                            if (ok) tanya();
                        })
                    }
                />
            )}
        </>
    );
}
