/** The board of one week: pick a person and press a group, drag, or open a seat's menu. Only this week's dates change; a day already gone is shown, not edited. */
import { useState, type RefObject } from "react";
import {
    ArrowCounterClockwiseIcon,
    CaretDownIcon,
    PencilSimpleIcon,
    PlusIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import { postJson } from "../../lib/app";
import { useTahanPergi } from "../../lib/belum-simpan";
import { SLOT_MULAI } from "../../lib/jadwal";
import { hariLabel, klpLabel, slotLabel, statusOrangLabel } from "../../lib/labels";
import type { MingguSlot, StatusSlot } from "../../lib/penugasan-minggu";
import Menu, { Baris } from "../reports/home/Menu";
import { J, pesanJ } from "../schedule/strings";
import type { DataJadwal, JadwalRow } from "../schedule/types";
import { useDraf } from "../schedule/v2/draf";
import { useJaga, type Jaga } from "../schedule/v2/fokus";
import { JS } from "../schedule/v2/jadwalStrings";
import { namaGrup, warna } from "../schedule/v2/Kode";
import type { Slot } from "../schedule/v2/Minggu";
import { hariIni, hariTanggal } from "../schedule/v2/tanggal";
import Badge from "../v2/Badge";
import SaveBar from "../v2/SaveBar";
import type { Ctx } from "./data";
import {
    dariMinggu,
    gabungPapan,
    geserPapan,
    izinkan,
    jenisLain,
    keluarkan,
    kirimanMinggu,
    taruh,
    type Ganti,
    type Papan,
} from "./papan";
import { PS } from "./papanStrings";

/** One slot on the shown week's date. */
interface Kotak {
    id: number;
    j: JadwalRow;
    m: MingguSlot | undefined;
}
interface Pegang {
    kode: string;
    /** Taken from a slot: placing it moves it. */
    dari?: number;
    jenis?: Ganti["jenis"];
}
const STATUS: StatusSlot[] = ["aktif", "segera", "libur", "kosong"];
const TONE = { aktif: "ok", segera: "accent", libur: "warn", kosong: "muted" } as const;

export default function PapanSlot({
    c,
    data,
    semester,
    senin,
    aku,
    edit,
    jaga,
    onBuka,
    onUbah,
}: {
    c: Ctx;
    data: DataJadwal;
    semester: string;
    senin: string | null;
    aku: string;
    edit: boolean;
    jaga: RefObject<Jaga | null>;
    onBuka: (s: Slot) => void;
    onUbah: () => void;
}) {
    const { lang, w } = c;
    const p = PS[lang];
    const t = J[lang];
    const rows: Kotak[] = data.jadwal
        .filter((j) => j.status !== "kosong")
        .sort((a, b) => a.hari - b.hari || a.slot - b.slot)
        .map((j) => ({ id: j.id, j, m: data.minggu[String(j.id)] }));
    const tersimpan = (x: Kotak) => dariMinggu(x.j, x.m);
    // "Next meeting" moves on to another date at midnight: edits made for the old one do not follow it.
    const { draf, isi, berubah, ubah, urungkan, buang } = useDraf<Papan, Kotak>(rows, tersimpan, (lama, d, baru) =>
        lama.m?.tanggal === baru.m?.tanggal ? gabungPapan(tersimpan(lama), d, tersimpan(baru)) : tersimpan(baru),
    );
    const [pegang, setPegang] = useState<Pegang | null>(null);
    const [atas, setAtas] = useState("");
    /** What the last press did: said in the save bar, or in the list while nothing changed. */
    const [kabar, setKabar] = useState("");
    const [busy, setBusy] = useState(false);
    useTahanPergi(berubah.length > 0);

    const judul = (j: Slot) => `${hariLabel(j.hari, lang)} · ${slotLabel(j.slot)}`;
    const nama = (kode: string) => data.asisten.find((a) => a.kode.toUpperCase() === kode)?.nama ?? kode;
    const jumlah = (k: string) =>
        rows.filter(
            (x) =>
                isi(x).bantu.some((b) => b.kode === k) ||
                isi(x).kursi.some((s) => (s.ganti ? s.ganti.kode === k : s.tetap === k && !s.izin)),
        ).length;
    const set = (x: Kotak, s: Papan, pesan = "") => {
        ubah((d) => ({ ...d, [x.id]: s }));
        setKabar(pesan);
    };

    /** Puts the held person on a group, or beside them (null). True when there was somebody to place. */
    function tempat(x: Kotak, ke: number | null, h = pegang): boolean {
        if (!h) {
            if (ke === null || !(isi(x).kursi[ke]!.tetap || isi(x).kursi[ke]!.ganti)) setKabar(p.first);
            return ke === null;
        }
        if (h.dari !== undefined) setPegang(null); // someone from the list stays picked, for several slots
        const s = taruh(isi(x), h.kode, ke, h.jenis);
        if (typeof s === "string") {
            setKabar(s === "izin" ? p.away(h.kode) : p.already(h.kode));
            return true;
        }
        const asal = h.dari !== undefined && h.dari !== x.id ? rows.find((r) => r.id === h.dari) : undefined;
        ubah((d) => ({
            ...d,
            ...(asal ? { [asal.id]: keluarkan(isi(asal), h.kode) } : {}),
            [x.id]: s,
        }));
        setKabar(p.placed(h.kode, ke === null ? judul(x.j) : `${judul(x.j)}, ${namaGrup(ke + 1, lang)}`));
        return true;
    }

    async function simpan(): Promise<boolean> {
        setBusy(true);
        let ok = 0;
        let ditolak = "";
        // One refused slot does not hold the others back.
        for (const x of berubah) {
            const geser = geserPapan(x.j.hari, senin, hariIni());
            const kirim = kirimanMinggu(x.j, tersimpan(x), draf[x.id]!, x.m);
            const r =
                geser === null
                    ? { ok: false, pesan: `${p.past}.` }
                    : await postJson<{ ok: boolean; kode?: string }>("/api/session/schedule", {
                          semester,
                          hari: x.j.hari,
                          slot: x.j.slot,
                          geser,
                          ubah: kirim,
                      }).then(
                          (r) => ({ ok: r.ok, pesan: pesanJ(t, r.kode) }),
                          (e: { kode?: string }) => ({ ok: false, pesan: pesanJ(t, e.kode) }),
                      );
            if (r.ok) ok++;
            else ditolak ||= `${judul(x.j)}: ${r.pesan}`;
        }
        setBusy(false);
        setKabar("");
        window.Toast?.show(
            ditolak ? `${JS[lang].imp.half(ok, berubah.length - ok)} ${ditolak}` : t.imp.savedAll(ok),
            ditolak ? "danger" : "ok",
        );
        onUbah(); // also after a refusal: a colleague's change shows, mine stays on top
        return !ditolak;
    }
    const lepas = () => {
        buang();
        setPegang(null);
        setKabar("");
    };
    useJaga(jaga, berubah.length ? { body: p.leave, simpan, buang: lepas } : null);

    /** What a person's button does when it is dragged. */
    const seret = (h: Pegang) => ({
        draggable: true,
        onDragStart: (e: React.DragEvent) => {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", h.kode);
            setPegang(h);
        },
        onDragEnd: () => {
            setPegang(null);
            setAtas("");
        },
    });
    /** And what a place does under it. */
    const tujuan = (id: string, jatuh: () => void) => ({
        "data-over": atas === id || undefined,
        onDragOver: (e: React.DragEvent) => {
            if (!pegang) return;
            e.preventDefault();
            e.stopPropagation();
            if (atas !== id) setAtas(id);
        },
        onDragLeave: () => setAtas(""),
        onDrop: (e: React.DragEvent) => {
            e.preventDefault();
            e.stopPropagation();
            jatuh();
        },
    });

    if (!rows.length) return <p className="small">{p.noSlots}</p>;

    const kotak = (x: Kotak) => {
        const { j, m } = x;
        const s = isi(x);
        const semula = draf[x.id] && tersimpan(x);
        const geser = geserPapan(j.hari, senin, hariIni());
        const bisa = edit && geser !== null;
        const perlu =
            s.status === "aktif" || s.status === "segera"
                ? s.kursi.flatMap((k, g) => (k.izin && !k.ganti ? [g + 1] : []))
                : [];

        /** The menu lines about a cover or a helper. */
        const lines = (g: Ganti, tutup: () => void) => (
            <>
                <Baris onClick={() => (tutup(), set(x, jenisLain(s, g.kode)))}>
                    {g.jenis === "pengganti" ? p.toVol : p.toSub}
                </Baris>
                <Baris onClick={() => (tutup(), setPegang({ kode: g.kode, dari: x.id, jenis: g.jenis }))}>
                    {p.move}
                </Baris>
                <Baris onClick={() => (tutup(), set(x, keluarkan(s, g.kode), p.removed(g.kode)))}>{p.out}</Baris>
            </>
        );
        return (
            <section
                key={x.id}
                className="atur__s"
                data-slot={`${j.hari}-${j.slot}`}
                data-tanggal={m?.tanggal}
                data-st={s.status}
                aria-label={judul(j)}
                {...(bisa ? tujuan(`${x.id}`, () => tempat(x, null)) : {})}
            >
                <div className="papan__when">
                    <span>
                        <b>{m ? hariTanggal(lang, m.tanggal) : hariLabel(j.hari, lang)}</b>
                        <span className="small">
                            {slotLabel(j.slot)} · {SLOT_MULAI[j.slot]}
                            {geser === null && ` · ${m && m.tanggal < hariIni() ? p.past : p.far}`}
                        </span>
                    </span>
                    {bisa ? (
                        <Menu
                            label={p.statusOf(judul(j))}
                            align="end"
                            pemicu={
                                <button
                                    type="button"
                                    className="chipbtn papan__st"
                                    aria-label={`${p.statusOf(judul(j))}: ${t.statusOpt[s.status]}`}
                                >
                                    {t.statusOpt[s.status]}
                                    <CaretDownIcon aria-hidden="true" />
                                </button>
                            }
                        >
                            {(tutup) =>
                                STATUS.map((k) => {
                                    // Back to the slot's own status is that date's only; another one is the semester's.
                                    const batal = s.status === "libur" && k === j.status;
                                    return (
                                        <Baris
                                            key={k}
                                            on={s.status === k}
                                            sub={p.scope(batal || k === "libur")}
                                            onClick={() => (tutup(), k !== s.status && set(x, { ...s, status: k }))}
                                        >
                                            {batal ? p.offHoliday : t.statusOpt[k]}
                                        </Baris>
                                    );
                                })
                            }
                        </Menu>
                    ) : (
                        <Badge tone={TONE[s.status]}>{t.statusOpt[s.status]}</Badge>
                    )}
                    {bisa && (
                        <button
                            type="button"
                            className="icon-btn icon-btn--sm papan__edit"
                            aria-label={p.edit(judul(j))}
                            title={t.editH}
                            onClick={() => onBuka({ hari: j.hari, slot: j.slot })}
                        >
                            <PencilSimpleIcon aria-hidden="true" />
                        </button>
                    )}
                </div>
                {perlu.length > 0 && (
                    <p className="papan__butuh">
                        <WarningIcon aria-hidden="true" />
                        {p.need(perlu.join(", "))}
                    </p>
                )}
                <ol>
                    {s.kursi.map((k, g) => {
                        const klp = klpLabel(data.klp?.[`${j.hari}-${j.slot}`]?.[String(g + 1)]);
                        const kode = k.ganti?.kode ?? k.tetap;
                        const dalam = (
                            <>
                                {k.izin && !k.ganti ? <s>{k.tetap}</s> : <span>{kode ?? p.empty}</span>}
                                {kode && <span className="small font-body truncate">{nama(kode)}</span>}
                                {k.ganti && k.tetap && (
                                    <span className="small font-body whitespace-nowrap">{p.for(k.tetap)}</span>
                                )}
                                {k.ganti ? (
                                    <Badge tone={k.ganti.jenis === "pengganti" ? "accent" : "ok"}>
                                        {p.kinds[k.ganti.jenis]}
                                    </Badge>
                                ) : (
                                    k.izin && <Badge tone="danger">{p.izin}</Badge>
                                )}
                            </>
                        );
                        const label = `${namaGrup(g + 1, lang)}: ${[kode ? `${nama(kode)} (${kode})` : p.empty, k.ganti ? p.kinds[k.ganti.jenis] : k.izin && p.izin, k.ganti && k.tetap && p.for(k.tetap)].filter(Boolean).join(", ")}`;
                        return (
                            <li key={g} data-g={g + 1} style={warna(g + 1)}>
                                <span className="ac" title={klp || undefined}>
                                    <i />
                                    {g + 1}
                                </span>
                                {bisa ? (
                                    <Menu
                                        label={label}
                                        tahan={() => tempat(x, g) || !kode}
                                        pemicu={
                                            <button
                                                type="button"
                                                className="kursi"
                                                aria-label={label}
                                                data-changed={
                                                    (semula && JSON.stringify(k) !== JSON.stringify(semula.kursi[g])) ||
                                                    undefined
                                                }
                                                {...(k.ganti
                                                    ? seret({ kode: k.ganti.kode, dari: x.id, jenis: k.ganti.jenis })
                                                    : {})}
                                                {...tujuan(`${x.id}:${g}`, () => tempat(x, g))}
                                            >
                                                {dalam}
                                            </button>
                                        }
                                    >
                                        {(tutup) => (
                                            <>
                                                {k.ganti && lines(k.ganti, tutup)}
                                                {k.tetap && (
                                                    <Baris
                                                        onClick={() => (tutup(), set(x, izinkan(s, k.tetap!, !k.izin)))}
                                                    >
                                                        {k.ganti
                                                            ? k.izin
                                                                ? p.offLeaveOf(k.tetap)
                                                                : p.onLeaveOf(k.tetap)
                                                            : k.izin
                                                              ? p.offLeave
                                                              : p.onLeave}
                                                    </Baris>
                                                )}
                                            </>
                                        )}
                                    </Menu>
                                ) : (
                                    <span className="kursi">{dalam}</span>
                                )}
                            </li>
                        );
                    })}
                </ol>
                {(bisa || s.bantu.length > 0) && (
                    <div className="papan__bantu">
                        {s.bantu.length > 0 && <span className="small">{p.helpers}</span>}
                        {s.bantu.map((b) => {
                            const dalam = (
                                <>
                                    <span>{b.kode}</span>
                                    <Badge tone={b.jenis === "pengganti" ? "accent" : "ok"}>{p.kinds[b.jenis]}</Badge>
                                </>
                            );
                            const label = `${p.helpers}: ${nama(b.kode)} (${b.kode}), ${p.kinds[b.jenis]}`;
                            return bisa ? (
                                <Menu
                                    key={b.kode}
                                    label={label}
                                    tahan={() => !!pegang && tempat(x, null)}
                                    pemicu={
                                        <button
                                            type="button"
                                            className="kursi"
                                            aria-label={label}
                                            data-changed={
                                                (semula &&
                                                    !semula.bantu.some(
                                                        (y) => y.kode === b.kode && y.jenis === b.jenis,
                                                    )) ||
                                                undefined
                                            }
                                            {...seret({ kode: b.kode, dari: x.id, jenis: b.jenis })}
                                        >
                                            {dalam}
                                        </button>
                                    }
                                >
                                    {(tutup) => lines(b, tutup)}
                                </Menu>
                            ) : (
                                <span key={b.kode} className="kursi" title={nama(b.kode)}>
                                    {dalam}
                                </span>
                            );
                        })}
                        {bisa && (
                            <button type="button" className="papan__plus" onClick={() => tempat(x, null)}>
                                <PlusIcon aria-hidden="true" />
                                {p.helper}
                            </button>
                        )}
                    </div>
                )}
            </section>
        );
    };

    return (
        <div className={edit ? "atur" : undefined}>
            {edit && (
                <aside
                    className="card atur__pool"
                    {...tujuan("pool", () => {
                        const asal = rows.find((r) => r.id === pegang?.dari);
                        if (asal) set(asal, keluarkan(isi(asal), pegang!.kode), p.removed(pegang!.kode));
                    })}
                >
                    <div className="card__head">
                        <h2>{t.imp.poolTitle}</h2>
                    </div>
                    <p className="small" aria-live="polite">
                        {pegang ? p.holding(pegang.kode) : (!berubah.length && kabar) || p.pool}
                    </p>
                    <ul>
                        {data.asisten.map((a) => {
                            const k = a.kode.toUpperCase();
                            const mati = a.status !== "aktif";
                            const n = jumlah(k);
                            const ini = pegang?.kode === k && pegang.dari === undefined;
                            return (
                                <li key={a.nim}>
                                    <button
                                        type="button"
                                        className="atur__o"
                                        aria-pressed={ini}
                                        disabled={mati}
                                        title={w.who(a.nim)}
                                        onClick={() => setPegang(ini ? null : { kode: k })}
                                        {...(mati ? {} : seret({ kode: k }))}
                                    >
                                        <b className={k === aku ? "chip-a chip-a--me" : "chip-a"}>{k}</b>
                                        <span>{a.nama}</span>
                                        <span className={!mati && n >= 3 ? "small atur__banyak" : "small"}>
                                            {mati ? statusOrangLabel(a.status, lang) : JS[lang].imp.slots(n)}
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </aside>
            )}
            <div className="grid gap-3 tablet:grid-cols-2 wide:grid-cols-3">{rows.map(kotak)}</div>
            {berubah.length > 0 && (
                <SaveBar
                    busy={busy}
                    acts={
                        <button
                            type="button"
                            className="btn"
                            disabled={busy}
                            onClick={() => {
                                urungkan();
                                setPegang(null);
                                setKabar("");
                            }}
                        >
                            <ArrowCounterClockwiseIcon aria-hidden="true" />
                            {t.imp.undo}
                        </button>
                    }
                    discard={t.discard}
                    onDiscard={lepas}
                    save={t.save}
                    onSave={() => void simpan()}
                >
                    <b>{t.pm.changes(berubah.length)}</b> <span className="small">{kabar || p.unsaved}</span>
                </SaveBar>
            )}
        </div>
    );
}
