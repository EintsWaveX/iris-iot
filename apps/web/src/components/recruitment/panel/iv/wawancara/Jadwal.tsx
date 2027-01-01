/**
 * Every shift of Wawancara or session of Mengajar with its examiners: a day as a tab, an hour with its PJ, a card per room, a row per CaAs with their own pair.
 * Names are dragged with the mouse, or picked with the plus (keyboard, phone). Whoever is at two CaAs at once is named, not refused.
 */
import { useEffect, useRef, useState, type MouseEventHandler, type ReactNode } from "react";
import {
    DndContext,
    MouseSensor,
    pointerWithin,
    useDraggable,
    useDroppable,
    useSensor,
    useSensors,
    type DragEndEvent,
} from "@dnd-kit/core";
import {
    DownloadSimpleIcon,
    PlusIcon,
    ShuffleIcon,
    SlidersHorizontalIcon,
    WarningIcon,
    XIcon,
} from "@phosphor-icons/react";
import { jamServer } from "../../../../../lib/jam";
import type { Lang } from "../../../../../lib/kelas";
import { isFail, recPost, useRecSettings } from "../../../../../lib/recruitment/client";
import type { AturanDatang, IvCrewResponse } from "../../../../../lib/recruitment/iv-client";
import { bentrok, kurang, muatan, tugas, type JadwalSlot } from "../../../../../lib/recruitment/iv-jadwal";
import { bagiVarian, hurufGanda } from "../../../../../lib/recruitment/mengajar";
import { bukaBagian } from "../../../../../lib/recruitment/panel-tab";
import { useUrlText } from "../../../../../lib/recruitment/url-state";
import { unduhXlsx } from "../../../../../lib/xlsx";
import DragLayer from "../../../../ui/DragLayer";
import Badge from "../../../../ui/Badge";
import StateView from "../../../../ui/StateView";
import { tgl } from "../../../waktu";
import { bilang, hariSingkat, wib } from "../../jadwal/bantu";
import SetelanDialog from "../../SetelanDialog";
import PilihOrang from "../../tes/malam/PilihOrang";
import { bi } from "../ivStrings";
import Datang, { tanda } from "../mengajar/Datang";
import { MG } from "../mengajar/mengajarStrings";
import Pindah from "../mengajar/Pindah";
import Varian from "../mengajar/Varian";
import AturanPenguji from "./AturanPenguji";
import { WV } from "./wawancaraStrings";

type Booth = JadwalSlot["booths"][number];
/** penguji (standing by), pj_luar, pj_dalam, or another job of the Mengajar template */
type Peran = string;
/** Where a list of names belongs: one CaAs, or a role over some rooms (standby is a room's, a PJ an hour's). */
type Tempat = { slot: JadwalSlot; booth: Booth } | { slots: JadwalSlot[]; peran: Peran };
interface Seret {
    nim: string;
    dari: Tempat | null;
}
const daftar = (s: JadwalSlot, p: Peran) =>
    p === "penguji" ? s.penguji : p === "pj_luar" ? s.pjOut : p === "pj_dalam" ? s.pjIn : (s.lain?.[p] ?? []);
/** Who stands by: on the room's list and examining nobody in it. */
const siaga = (s: JadwalSlot) => s.penguji.filter((n) => !s.booths.some((b) => b.pair.includes(n)));
const isiTim = (slots: JadwalSlot[], p: Peran) => [
    ...new Set(slots.flatMap((s) => (p === "penguji" ? siaga(s) : daftar(s, p)))),
];
const kunci = (t: Tempat) => ("booth" in t ? `c${t.slot.id}-${t.booth.id}` : `${t.peran}${t.slots[0].id}`);

/** The words and the jobs of a stage: Mengajar's come from its template. */
function kata(lang: Lang, tpl: IvCrewResponse["template"]) {
    const t = { ...WV[lang].jadwal, ...(tpl.ajar && MG[lang].jadwal) },
        tugas = tpl.ajar?.peran.map((p) => ({ key: p.key, n: p.n, nama: bi(p.label, lang) })) ?? [
            { key: "pj_luar", n: tpl.pjOut, nama: t.judulTim.pj_luar },
            { key: "pj_dalam", n: tpl.pjIn, nama: t.judulTim.pj_dalam },
        ];
    return {
        t,
        tugas,
        namaTim: (p: Peran) => tugas.find((x) => x.key === p)?.nama ?? t.judulTim.penguji,
    };
}

export default function Jadwal({
    lang,
    stage,
    data,
    can,
    hadir = false,
    geser = false,
    hariIni,
    refresh,
    ubah,
}: {
    lang: Lang;
    stage: "wawancara" | "mengajar";
    data: IvCrewResponse;
    can: boolean;
    /** Mengajar: may sign a CaAs in by hand, may move one to another session */ hadir?: boolean;
    geser?: boolean;
    hariIni: string;
    refresh(): void;
    ubah(f: (d: IvCrewResponse) => IvCrewResponse): void;
}) {
    const w = WV[lang],
        { slots, template: tpl } = data,
        { t, tugas: jabatan, namaTim } = kata(lang, tpl),
        m = MG[lang],
        ajar = tpl.ajar;
    const [hariUrl, setHari] = useUrlText("hari");
    const [pilih, setPilih] = useState<Tempat | null>(null);
    const [atur, setAtur] = useState(false);
    const [angkat, setAngkat] = useState("");
    const [fokus, setFokus] = useState("");
    const isi = useRef<HTMLDivElement>(null);
    const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 5 } }));
    const bolehAtur = useRecSettings(true).data?.settings.find((x) => x.key === stage)?.canEdit;
    // Taking a name off takes its button away, and a jump may change the day first: the focus goes to the row's own button.
    useEffect(() => {
        if (!fokus) return;
        const id = setTimeout(() => {
            const el = isi.current?.querySelector<HTMLElement>(`[data-tempat="${fokus}"]`);
            el?.scrollIntoView({ block: "nearest" });
            (el?.querySelector<HTMLElement>("[data-pilih]") ?? el)?.focus();
            setFokus("");
        }, 60);
        return () => clearTimeout(id);
    }, [fokus]);

    const orang = new Map(data.pool.map((p) => [p.nim, p])),
        kode = (n: string) => orang.get(n)?.kode ?? n;
    const belum = (s: JadwalSlot) => s.booths.filter((b) => kurang(b.pair, tpl.per)).length;
    const hariDari = (s: JadwalSlot) => wib(s.startsAt).tanggal;
    const semuaHari = [...new Set(slots.map(hariDari))].sort();
    const hari = semuaHari.includes(hariUrl)
        ? hariUrl
        : (semuaHari.find((h) => h >= hariIni) ?? semuaHari.at(-1) ?? "");
    const hariItu = slots.filter((s) => hariDari(s) === hari);
    const jamItu = [...new Set(hariItu.map((s) => `${s.startsAt}|${s.endsAt}`))].map((k) =>
        hariItu.filter((s) => `${s.startsAt}|${s.endsAt}` === k),
    );
    const jam = (s: JadwalSlot) => w.jam(wib(s.startsAt).jam, wib(s.endsAt).jam);
    const ganda = bentrok(slots),
        beban = muatan(slots);
    const diGanda = (nim: string, b: Booth) =>
        ganda.some((g) => g.nim === nim && g.di.some((x) => x.booth.id === b.id));

    /** Whole pairs in one request; every pair goes with what this screen showed, so a colleague's change is never written over. */
    async function pasangkan(
        edits: { slot: JadwalSlot; booth: Booth; nims: string[] }[],
        teks: string,
    ): Promise<boolean | string> {
        const tulis = (balik: boolean) =>
            edits.map((e) => ({
                slotId: e.slot.id,
                id: e.booth.id,
                nims: balik ? e.booth.pair : e.nims,
                dari: balik ? e.nims : e.booth.pair,
            }));
        const kirim = async (balik = false) => {
            const r = await recPost<{ ok: true }>("iv-pair", { stage, pairs: tulis(balik) });
            refresh();
            return isFail(r) ? (r.kode === "berubah" ? w.berubah : w.gagal) : true;
        };
        ubah((d) => ({
            ...d,
            slots: d.slots.map((s) => ({
                ...s,
                booths: s.booths.map((b) => ({
                    ...b,
                    pair: edits.find((e) => e.slot.id === s.id && e.booth.id === b.id)?.nims ?? b.pair,
                })),
            })),
        }));
        const r = await kirim();
        if (r === true)
            bilang(teks, "ok", () => void kirim(true).then((x) => x === true || bilang(String(x), "danger")));
        return r;
    }
    /** A role, one name at a time on the server: two people at work never undo each other. */
    async function ubahTim(
        ke: JadwalSlot[],
        peran: Peran,
        tambah: string[],
        lepas: string[],
        teks: string,
    ): Promise<boolean> {
        const kirim = async (a: string[], b: string[]) => {
            const r = await recPost<{ ok: true }>("iv-crew-set", {
                stage,
                slotIds: ke.map((s) => s.id),
                role: peran,
                tambah: a,
                lepas: b,
            });
            refresh();
            return !isFail(r);
        };
        const ok = await kirim(tambah, lepas);
        if (ok) bilang(teks, "ok", () => void kirim(lepas, tambah).then((x) => x || bilang(w.gagal, "danger")));
        return ok;
    }
    const kabari = (r: boolean | string) => r === true || bilang(r || w.gagal, "danger");

    function lepasDari(nim: string, dari: Tempat) {
        setFokus(kunci(dari));
        if ("booth" in dari)
            void pasangkan(
                [{ ...dari, nims: dari.booth.pair.filter((n) => n !== nim) }],
                t.dilepas(kode(nim), dari.booth.nama),
            ).then(kabari);
        else void ubahTim(dari.slots, dari.peran, [], [nim], t.dilepas(kode(nim), namaTim(dari.peran))).then(kabari);
    }
    async function jatuh(e: DragEndEvent) {
        setAngkat("");
        const { nim, dari } = (e.active.data.current ?? {}) as Seret,
            ke = e.over?.data.current as Tempat | { pool: true } | undefined;
        if (!nim || !ke || (dari && "slot" in ke === "slot" in dari && !("pool" in ke) && kunci(ke) === kunci(dari)))
            return;
        if ("pool" in ke) return dari ? lepasDari(nim, dari) : undefined;
        if ("booth" in ke) {
            if (ke.booth.pair.includes(nim)) return bilang(t.sudah(kode(nim), ke.booth.nama), "warn");
            const edits = [{ ...ke, nims: [...ke.booth.pair, nim] }];
            if (dari && "booth" in dari) edits.unshift({ ...dari, nims: dari.booth.pair.filter((n) => n !== nim) });
            return void kabari(await pasangkan(edits, t.dipasang(kode(nim), ke.booth.nama)));
        }
        // Onto Siaga: off the CaAs they came from, then on the room's list.
        if (
            dari &&
            "booth" in dari &&
            !kabari(
                await pasangkan(
                    [{ ...dari, nims: dari.booth.pair.filter((n) => n !== nim) }],
                    t.dilepas(kode(nim), dari.booth.nama),
                ),
            )
        )
            return;
        if (
            dari &&
            "slots" in dari &&
            !kabari(await ubahTim(dari.slots, dari.peran, [], [nim], t.dilepas(kode(nim), namaTim(dari.peran))))
        )
            return;
        kabari(await ubahTim(ke.slots, ke.peran, [nim], [], t.timDisimpan(namaTim(ke.peran))));
    }
    function unduh() {
        const kodeKode = (ns: string[]) => ns.map(kode).join(", ");
        if (ajar)
            return void unduhXlsx(
                m.xlsx.nama,
                [...m.xlsx.kolom, ...jabatan.map((x) => x.nama)],
                slots.flatMap((s) =>
                    s.booths.map((b) => [
                        tgl(hariDari(s), lang),
                        jam(s),
                        s.room,
                        b.nama,
                        b.nim,
                        b.kode ?? null,
                        kodeKode(b.pair),
                        b.varian ?? null,
                        tanda(lang, b).teks,
                        ...jabatan.map((x) => kodeKode(daftar(s, x.key))),
                    ]),
                ),
                "Mengajar",
            );
        void unduhXlsx(
            "penguji-wawancara",
            t.kolom,
            slots.flatMap((s) =>
                s.booths.map((b) => [
                    tgl(hariDari(s), lang),
                    jam(s),
                    s.room,
                    b.nama,
                    b.nim,
                    b.kode ?? null,
                    kodeKode(b.pair),
                    kodeKode(siaga(s)),
                    kodeKode(s.pjOut),
                    kodeKode(s.pjIn),
                ]),
            ),
            "Wawancara",
        );
    }

    if (!slots.length)
        return (
            <div className="pan-kosong">
                <StateView
                    kind="empty"
                    title={t.kosong}
                    body={t.kosongIsi}
                    action={
                        <button
                            type="button"
                            className="btn"
                            onClick={() => bukaBagian("plotting", null, { plt: stage })}
                        >
                            {t.kePlotting}
                        </button>
                    }
                />
            </div>
        );
    const nama = (nims: string[], dari: Tempat, di: string, merah?: (n: string) => boolean) =>
        nims.map((n) => (
            <Keping
                key={n}
                nim={n}
                kode={kode(n)}
                nama={orang.get(n)?.nama ?? n}
                dari={dari}
                mati={!can}
                merah={merah?.(n)}
                label={t.lepas(kode(n), di)}
                lepas={() => lepasDari(n, dari)}
            />
        ));
    const tambah = (ke: Tempat, label: string) =>
        can && (
            <button
                type="button"
                className="icon-btn icon-btn--sm"
                data-pilih
                aria-label={label}
                onClick={() => setPilih(ke)}
            >
                <PlusIcon aria-hidden="true" />
            </button>
        );
    const tim = (ke: JadwalSlot[], peran: Peran, di: string, perlu = 0) => {
        const ada = isiTim(ke, peran),
            tempat: Tempat = { slots: ke, peran };
        return (
            <Zona key={peran} tempat={tempat} className="pan-ivtim">
                <span className="lbl">
                    {namaTim(peran)}
                    {ada.length < perlu && <small className="pan-iv__kurang"> {t.kurangPj(perlu - ada.length)}</small>}
                </span>
                <ul>{nama(ada, tempat, `${namaTim(peran)}, ${di}`)}</ul>
                {tambah(tempat, t.pilihTim(namaTim(peran), di))}
            </Zona>
        );
    };
    const hurufDobel = ajar
        ? slots.map((slot) => ({
              slot,
              id: hurufGanda(slot.booths.map((b) => ({ id: b.id, varian: b.varian ?? null }))),
          }))
        : [];
    /** One line per letter that more than one CaAs of a session has. */
    const dobel = hurufDobel.flatMap(({ slot, id }) =>
        [...new Set(slot.booths.filter((b) => id.has(b.id)).map((b) => b.varian!))].map((huruf) => ({
            slot,
            huruf,
            di: slot.booths.filter((b) => b.varian === huruf),
        })),
    );
    // As the server deals them: whoever has no letter, or one that a CaAs before them has.
    const tanpaHuruf = ajar
        ? slots
              .filter((s) => Date.parse(s.endsAt) > jamServer())
              .reduce(
                  (n, s) =>
                      n +
                      bagiVarian(
                          s.booths.map((b) => ({ id: b.id, varian: b.varian ?? null })),
                          ajar.varian,
                          false,
                      ).size,
                  0,
              )
        : 0;
    async function bagikan() {
        const r = await recPost<{ ok: true; n: number }>("mg-varian", { bagi: true });
        refresh();
        bilang(isFail(r) ? w.gagal : m.varian.dibagi(r.n), isFail(r) ? "danger" : "ok");
    }
    const lihat = (tempat: { slot: JadwalSlot; booth: Booth }, nama: string) => (
        <button
            type="button"
            className="linkbtn"
            aria-label={`${t.lihat} ${nama}`}
            onClick={() => {
                setHari(hariDari(tempat.slot));
                setFokus(kunci(tempat));
            }}
        >
            {t.lihat}
        </button>
    );
    const jumlah = slots.reduce((n, s) => n + s.booths.length, 0),
        kurangSemua = slots.reduce((n, s) => n + belum(s), 0);
    const papan = jamItu.map((kamar) => (
        <section key={kamar[0].startsAt + kamar[0].endsAt}>
            <header className="pan-ivjam">
                <h3>{jam(kamar[0])}</h3>
                {jabatan.map(
                    (x) => (can || kamar.some((s) => daftar(s, x.key).length)) && tim(kamar, x.key, jam(kamar[0]), x.n),
                )}
            </header>
            <div className="pan-kolom">
                {kamar.map((s) => (
                    <section key={s.id} className="card pan-kol" aria-label={s.room}>
                        <div className="card__head">
                            <h4>{s.room}</h4>
                            {s.booths.length > s.capacity && (
                                <Badge tone="danger">{t.lebih(s.booths.length, s.capacity)}</Badge>
                            )}
                            {ajar && s.booths.length <= s.capacity && (
                                <span className="small num">{m.isi(s.booths.length, s.capacity)}</span>
                            )}
                        </div>
                        {s.booths.length ? (
                            <ul>
                                {s.booths.map((b) => {
                                    const tempat = { slot: s, booth: b };
                                    const pasangan = (
                                        <>
                                            <ul>{nama(b.pair, tempat, b.nama, (n) => diGanda(n, b))}</ul>
                                            {tambah(tempat, t.pilih(b.nama))}
                                            {kurang(b.pair, tpl.per) > 0 && (
                                                <small className="pan-iv__kurang">
                                                    {b.pair.length ? t.kurang(b.pair.length, tpl.per) : t.belum}
                                                </small>
                                            )}
                                        </>
                                    );
                                    return (
                                        <Zona
                                            key={b.id}
                                            li
                                            tempat={tempat}
                                            className={ajar ? "pan-iv pan-iv--mg" : "pan-iv"}
                                        >
                                            <span>
                                                <b>{b.nama}</b>
                                                <small className="num">
                                                    {[b.kode ?? b.nim, ajar && b.via && b.via !== "self" && m.panitia]
                                                        .filter(Boolean)
                                                        .join(" · ")}
                                                </small>
                                            </span>
                                            {ajar && (
                                                <span className="pan-mgtanda">
                                                    <Datang
                                                        lang={lang}
                                                        c={b}
                                                        mulai={s.startsAt}
                                                        eventId={s.eventId}
                                                        aturan={tpl as AturanDatang}
                                                        boleh={can || hadir}
                                                        hadir={hadir}
                                                        refresh={refresh}
                                                    />
                                                    <Varian
                                                        lang={lang}
                                                        slot={s}
                                                        c={b}
                                                        huruf={ajar.varian}
                                                        ganda={dobel.some((x) => x.slot === s && x.huruf === b.varian)}
                                                        can={can}
                                                        refresh={refresh}
                                                    />
                                                    {geser && (
                                                        <Pindah
                                                            lang={lang}
                                                            slots={slots}
                                                            slot={s}
                                                            c={b}
                                                            refresh={refresh}
                                                        />
                                                    )}
                                                </span>
                                            )}
                                            {ajar ? <div className="pan-mgpasang">{pasangan}</div> : pasangan}
                                        </Zona>
                                    );
                                })}
                            </ul>
                        ) : (
                            <p className="small">{t.tanpaCaas}</p>
                        )}
                        {!ajar && (can || siaga(s).length > 0) && tim([s], "penguji", s.room)}
                    </section>
                ))}
            </div>
        </section>
    ));
    return (
        <div ref={isi} className="pan-ivj">
            <div className="pan-plot__atas">
                <div className="pan-ivhari" role="group" aria-label={t.hari}>
                    {semuaHari.length > 1 ? (
                        semuaHari.map((h) => {
                            const milik = slots.filter((s) => hariDari(s) === h),
                                n = h >= hariIni ? milik.reduce((a, s) => a + belum(s), 0) : 0;
                            return (
                                <button
                                    key={h}
                                    type="button"
                                    className="chipbtn"
                                    aria-pressed={h === hari}
                                    onClick={() => setHari(h)}
                                >
                                    {hariSingkat(milik[0].startsAt, lang)}
                                    {n > 0 && (
                                        <span className="n" title={t.nBelum(n)}>
                                            {n}
                                            <span className="sr"> {t.nBelum(n)}</span>
                                        </span>
                                    )}
                                </button>
                            );
                        })
                    ) : (
                        <h3>{tgl(hari, lang)}</h3>
                    )}
                    <span className="small" role="status">
                        {t.ringkas(jumlah, kurangSemua)}
                    </span>
                </div>
                <span className="acts">
                    {ajar && can && (
                        <button type="button" className="btn" disabled={!tanpaHuruf} onClick={() => void bagikan()}>
                            <ShuffleIcon aria-hidden="true" />
                            {m.varian.bagi}
                            {tanpaHuruf > 0 && <span className="n">{tanpaHuruf}</span>}
                        </button>
                    )}
                    {ajar && geser && slots.some((s) => s.booths.some((b) => b.case?.status === "susulan")) && (
                        <button
                            type="button"
                            className="btn"
                            onClick={() => bukaBagian("plotting", null, { plt: stage, pl: "susulan" })}
                        >
                            {m.aturSusulan}
                        </button>
                    )}
                    <button type="button" className="btn" onClick={unduh}>
                        <DownloadSimpleIcon aria-hidden="true" />
                        {t.xlsx}
                    </button>
                    {!ajar && bolehAtur && (
                        <button type="button" className="btn" onClick={() => setAtur(true)}>
                            <SlidersHorizontalIcon aria-hidden="true" />
                            {w.aturan.title}
                        </button>
                    )}
                </span>
            </div>
            {ganda.length + dobel.length > 0 && (
                <div className="gbanner gbanner--warn">
                    <WarningIcon aria-hidden="true" />
                    <ul className="pan-sisa">
                        {ganda.map(({ nim, di }) => (
                            <li key={nim}>
                                {t.bentrok(
                                    kode(nim),
                                    di
                                        .map((x) => `${x.booth.nama} (${x.slot.room}, ${wib(x.slot.startsAt).jam})`)
                                        .join(", "),
                                )}{" "}
                                {lihat(di[0], kode(nim))}
                            </li>
                        ))}
                        {dobel.map(({ slot, huruf, di }) => (
                            <li key={slot.id + huruf}>
                                {m.varian.ganda(huruf, di.map((b) => b.nama).join(", "), wib(slot.startsAt).jam)}{" "}
                                {lihat({ slot, booth: di[0] }, `${m.varian.nama} ${huruf}`)}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {can ? (
                <DndContext
                    sensors={sensors}
                    collisionDetection={pointerWithin}
                    onDragStart={(e) => setAngkat((e.active.data.current as Seret).nim)}
                    onDragCancel={() => setAngkat("")}
                    onDragEnd={(e) => void jatuh(e)}
                >
                    <div className="pan-papan pan-papan--iv" data-mg={ajar ? "" : undefined}>
                        <Kolam label={t.penguji} hint={t.seret}>
                            {data.pool.map((p) => (
                                <Keping
                                    key={p.nim}
                                    nim={p.nim}
                                    kode={p.kode}
                                    nama={p.nama}
                                    dari={null}
                                    mati={false}
                                    n={beban.get(p.nim)}
                                />
                            ))}
                        </Kolam>
                        <div>{papan}</div>
                    </div>
                    <DragLayer>
                        {angkat ? (
                            <div className="v2">
                                <span className="inline-flex items-center h-11 px-4 rounded-ctl border border-accent bg-elevated text-text font-semibold cursor-grabbing">
                                    {kode(angkat)}
                                </span>
                            </div>
                        ) : null}
                    </DragLayer>
                </DndContext>
            ) : (
                <div className="pan-ivbaca" data-mg={ajar ? "" : undefined}>
                    {papan}
                </div>
            )}
            {pilih && (
                <Pilih
                    lang={lang}
                    data={data}
                    tempat={pilih}
                    jam={jam}
                    onClose={() => setPilih(null)}
                    kirim={async (awal, nims) => {
                        if ("booth" in pilih)
                            return pasangkan(
                                [{ slot: pilih.slot, booth: { ...pilih.booth, pair: awal }, nims }],
                                t.disimpan(pilih.booth.nama),
                            );
                        return ubahTim(
                            pilih.slots,
                            pilih.peran,
                            nims.filter((n) => !awal.includes(n)),
                            awal.filter((n) => !nims.includes(n)),
                            t.timDisimpan(namaTim(pilih.peran)),
                        );
                    }}
                />
            )}
            {atur && <AturanPenguji lang={lang} value={tpl} onClose={() => setAtur(false)} onSaved={refresh} />}
        </div>
    );
}

/** One name: dragged with the mouse, taken off with its x. In the list of everybody it only counts. */
function Keping({
    nim,
    kode,
    nama,
    dari,
    mati,
    merah,
    n,
    label,
    lepas,
}: {
    nim: string;
    kode: string;
    nama: string;
    dari: Tempat | null;
    mati: boolean;
    merah?: boolean;
    n?: number;
    label?: string;
    lepas?(): void;
}) {
    const { setNodeRef, listeners, isDragging } = useDraggable({
        id: `${dari ? kunci(dari) : "pool"}|${nim}`,
        data: { nim, dari } satisfies Seret,
        disabled: mati,
    });
    return (
        <li
            ref={setNodeRef}
            className="pan-ivk"
            title={nama}
            data-nim={nim}
            data-merah={merah || undefined}
            data-mati={mati || undefined}
            data-lift={isDragging || undefined}
            onMouseDown={mati ? undefined : (listeners?.onMouseDown as MouseEventHandler | undefined)}
        >
            <b>{kode}</b>
            <span className="sr">{nama}</span>
            {n !== undefined && <span className="num">{n}</span>}
            {!mati && lepas && (
                <button type="button" aria-label={label} onClick={lepas}>
                    <XIcon aria-hidden="true" />
                </button>
            )}
        </li>
    );
}

function Zona({
    tempat,
    li,
    className,
    children,
}: {
    tempat: Tempat;
    li?: boolean;
    className: string;
    children: ReactNode;
}) {
    const { setNodeRef, isOver } = useDroppable({ id: kunci(tempat), data: tempat }),
        T = li ? "li" : "div";
    return (
        <T ref={setNodeRef as never} className={className} data-tempat={kunci(tempat)} data-over={isOver || undefined}>
            {children}
        </T>
    );
}

function Kolam({ label, hint, children }: { label: string; hint: string; children: ReactNode }) {
    const { setNodeRef, isOver } = useDroppable({ id: "pool", data: { pool: true } });
    return (
        <div ref={setNodeRef} className="card pan-kol" data-kol="pool" data-over={isOver || undefined}>
            <h3>{label}</h3>
            <p className="small">{hint}</p>
            <ul className="pan-ivkolam">{children}</ul>
        </div>
    );
}

/** The list to pick from: standby first, then who is free with the least to do, then who is busy at this hour. */
function Pilih({
    lang,
    data,
    tempat,
    jam,
    kirim,
    onClose,
}: {
    lang: Lang;
    data: IvCrewResponse;
    tempat: Tempat;
    jam(s: JadwalSlot): string;
    kirim(awal: string[], nims: string[]): Promise<boolean | string>;
    onClose(): void;
}) {
    const { t, namaTim } = kata(lang, data.template),
        saat = "booth" in tempat ? tempat.slot : tempat.slots[0],
        id = "booth" in tempat ? tempat.booth.id : undefined;
    const [awal] = useState(() => ("booth" in tempat ? tempat.booth.pair : isiTim(tempat.slots, tempat.peran)));
    const [isi, setIsi] = useState(awal);
    const beban = muatan(data.slots),
        apa = (nim: string) => tugas(data.slots, saat, nim, id);
    const giliran = (nim: string) => {
        const x = apa(nim);
        return x?.apa === "siaga" ? 0 : !x ? 1 : 2;
    };
    const [urut] = useState(() =>
        [...data.pool].sort(
            (a, b) =>
                giliran(a.nim) - giliran(b.nim) ||
                (beban.get(a.nim) ?? 0) - (beban.get(b.nim) ?? 0) ||
                a.kode.localeCompare(b.kode),
        ),
    );
    const ket = (nim: string) => {
        const x = apa(nim),
            n = beban.get(nim);
        return x
            ? x.apa === "uji"
                ? t.menguji(x.nama, x.room)
                : x.apa === "pj"
                  ? t.jadiPj(x.room)
                  : t.jadiSiaga(x.room)
            : n
              ? t.muatan(n)
              : null;
    };
    const judul = "booth" in tempat ? t.judul(tempat.booth.nama) : namaTim(tempat.peran);
    const di = "booth" in tempat || tempat.peran === "penguji" ? `${saat.room} · ` : "";
    return (
        <SetelanDialog
            lang={lang}
            title={judul}
            sub={`${di}${tgl(wib(saat.startsAt).tanggal, lang)}, ${jam(saat)}`}
            kotor={isi.join() !== awal.join()}
            kirim={() => kirim(awal, isi)}
            onClose={onClose}
        >
            <PilihOrang
                lang={lang}
                label={t.penguji}
                hint={t.tekan}
                people={urut}
                value={isi}
                onChange={setIsi}
                ket={ket}
            />
        </SetelanDialog>
    );
}
