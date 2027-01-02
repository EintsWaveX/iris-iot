/**
 * The editor of my own draft: a title, blocks that reorder by their handle (pointer or keyboard) or their menu, and the
 * report's details beside them. It saves as you type; the same draft changed, sent or deleted elsewhere stops the saving
 * and asks (useSimpanan.ts), so no text is lost in either place.
 */
import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
    ArrowDownIcon,
    ArrowUpIcon,
    CopySimpleIcon,
    DotsSixVerticalIcon,
    DotsThreeVerticalIcon,
    DownloadSimpleIcon,
    PlusIcon,
    TrashIcon,
    XIcon,
} from "@phosphor-icons/react";
import { modulLabel } from "../../../lib/labels";
import { nearestRow } from "../../../lib/nearest-row";
import {
    BLOK_MAKS,
    blokValid,
    JENIS_DOKUMEN,
    JUDUL_MAKS,
    type Blok,
    type JenisBlok,
    type JenisDokumen,
} from "../../../lib/reports/reports";
import Badge from "../../ui/Badge";
import Confirm from "../../ui/Confirm";
import { BlokIsi } from "../blocks";
import { jamWib, kirim, labelSesi, type Riwayat } from "../data";
import Menu, { Baris } from "../home/Menu";
import type { Ctx } from "../home/umum";
import { DataPicker, InsertMenu, PilihKonteks } from "../pickers";
import { useSimpanan } from "../useSimpanan";
import { API, buatDraf, idBaru, muatLaporan, type Laporan } from "./daftar";
import { unduhLaporan } from "./pdf";
import { DS } from "./strings";

const SEBUT_MAKS = 20;
const ISI_AWAL: Partial<Record<JenisBlok, unknown>> = {
    p: "",
    h: "",
    callout: "",
    list: [""],
    check: [[false, ""]],
    div: null,
};

export type Isi = Pick<Laporan, "judul" | "jenis" | "blok" | "konteks">;
/** Where a draft's unsaved text waits (useSimpanan.ts). */
export const kunciDraf = (me: string, id: number) => `laporan:${me}:${id}`;
const isiDari = (l: Laporan): Isi => ({
    judul: l.judul,
    jenis: l.jenis,
    blok: l.blok.filter(blokValid),
    konteks: l.konteks,
});
/** The same content, whatever order the database gave its keys back in. */
const cap = (x: Isi) =>
    JSON.stringify({ ...x, judul: x.judul.trim() }, (_, v: unknown) =>
        v && typeof v === "object" && !Array.isArray(v)
            ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
            : v,
    );

export default function Tulis({
    doc,
    riwayat,
    c,
    bersih,
    onMuat,
    onBack,
    onOpen,
}: {
    doc: Laporan;
    riwayat: Riwayat;
    c: Ctx;
    bersih: MutableRefObject<() => boolean>;
    onMuat(): Promise<void>;
    onBack(): void;
    onOpen(id: number): void;
}) {
    const { t, lang, dir, me } = c;
    const s = DS[lang];
    const { id } = doc;
    const n = useSimpanan<Isi, { pada: string; laporan: Laporan | null }>({
        awal: isiDari(doc),
        dasar: doc.diubahPada,
        kirim: async (isi, dasar) => {
            const r = await kirim<{ pada: string }>(API, { aksi: "simpan", id, ...isi, dasar });
            if (r.ok) return { ok: true, pada: r.pada };
            if (!["sudah_diubah", "sudah_dikirim", "tidak_ada"].includes(r.kode ?? ""))
                return { ok: false, kode: r.kode };
            const d = await muatLaporan(id).catch(() => null);
            return d
                ? {
                      ok: false,
                      lain: d.ok ? { pada: d.laporan.diubahPada, laporan: d.laporan } : { pada: "", laporan: null },
                  }
                : { ok: false };
        },
        punyaku: (v, isi) => v.laporan?.status === "draf" && cap(isiDari(v.laporan)) === cap(isi),
        kunci: kunciDraf(me, id),
        tertinggal: s.tertinggal,
    });
    const { judul, jenis, blok, konteks } = n.isi;
    useEffect(() => {
        bersih.current = n.bersih;
        return () => void (bersih.current = () => true);
    }, [bersih, n.bersih]);
    useEffect(() => n.ambil(isiDari(doc), doc.diubahPada), [doc, n.ambil]);

    const [isian, setIsian] = useState<{ at: number; ganti?: boolean; k?: JenisBlok } | null>(null);
    const [tanya, setTanya] = useState<"kirim" | "hapus" | "konteks" | null>(null);
    const [busy, setBusy] = useState(false);
    const [tanpaJudul, setTanpaJudul] = useState(false);
    const judulRef = useRef<HTMLInputElement>(null);
    const daftarRef = useRef<HTMLDivElement>(null);

    const ubah = (x: Partial<Isi>) => n.ubah((y) => ({ ...y, ...x }));
    const ubahBlok = (fn: (b: Blok[]) => Blok[]) => n.ubah((y) => ({ ...y, blok: fn(y.blok) }));
    const ubahKonteks = (x: Laporan["konteks"]) => n.ubah((y) => ({ ...y, konteks: { ...y.konteks, ...x } }));
    const sela = (at: number, ganti?: boolean) =>
        blok.length >= BLOK_MAKS && !ganti ? window.Toast?.show(s.penuh(BLOK_MAKS), "warn") : setIsian({ at, ganti });
    const tambah = (k: JenisBlok, v: unknown = ISI_AWAL[k]) => {
        const { at, ganti } = isian!;
        const baru: Blok = { id: idBaru(), k, v };
        ubahBlok((b) => b.toSpliced(at, ganti ? 1 : 0, baru));
        setIsian(null);
        requestAnimationFrame(() =>
            daftarRef.current
                ?.querySelector<HTMLElement>(`[data-id="${baru.id}"] :is(textarea, input:not([type]))`)
                ?.focus(),
        );
    };
    const hapusBlok = (b: Blok, i: number) => {
        ubahBlok((x) => x.filter((y) => y.id !== b.id));
        // Only the block comes back: what was typed since stays.
        window.Toast?.show(t.blockDeleted, "info", {
            undo: () => ubahBlok((x) => (x.some((y) => y.id === b.id) ? x : x.toSpliced(i, 0, b))),
        });
    };
    const nama = (x: string | number) => t.blk[blok.find((b) => b.id === x)?.k ?? ""]?.[0] ?? "";
    const posisi = (x: string | number) => blok.findIndex((b) => b.id === x) + 1;
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
    );
    const taruh = ({ active, over }: DragEndEvent) => {
        if (over && over.id !== active.id)
            ubahBlok((b) =>
                arrayMove(
                    b,
                    b.findIndex((x) => x.id === active.id),
                    b.findIndex((x) => x.id === over.id),
                ),
            );
    };

    const kirimLaporan = async () => {
        setBusy(true);
        const tersimpan = await n.simpan();
        const r = tersimpan && (await kirim(API, { aksi: "kirim", id, dasar: n.versi() }));
        setBusy(false);
        setTanya(null);
        if (!r) return void window.Toast?.show(s.belumTerkirim, "danger");
        if (r.ok)
            window.Toast?.show(t.sent((konteks.sebut ?? []).map((x) => dir.byNim.get(x)?.kode ?? x).join(", ")), "ok");
        else if (r.kode === "sudah_diubah") window.Toast?.show(s.berubah, "warn");
        else if (r.kode !== "sudah_dikirim") return void window.Toast?.show(s.belumTerkirim, "danger");
        await onMuat();
    };
    const hapusDraf = async () => {
        setBusy(true);
        n.buang();
        const r = await kirim(API, { aksi: "hapus", id });
        setBusy(false);
        setTanya(null);
        if (r.ok || r.kode === "tidak_ada") {
            window.Toast?.show(t.draftDeleted, "ok");
            return onBack();
        }
        window.Toast?.show(s.gagalAksi, "danger");
        n.ubah((x) => x); // still here: what was typed is saved after all
    };
    const salin = async () => {
        setBusy(true);
        const baru = await buatDraf(jenis, { judul, blok, konteks });
        setBusy(false);
        if (!baru) return void window.Toast?.show(s.gagalAksi, "danger");
        n.buang();
        onOpen(baru);
    };

    const sesi = riwayat.rows?.find((r) => r.id === konteks.sesiId);
    const sebut = konteks.sebut ?? [];
    const orang = [...dir.byNim.values()]
        .filter((o) => o.nim !== me && !sebut.includes(o.nim))
        .sort((a, b) => a.nama.localeCompare(b.nama));
    const lain = n.lain?.laporan;
    const simpanan = n.lain
        ? s.belum
        : n.st === "menyimpan"
          ? t.saving
          : n.st === "gagal"
            ? n.kode === "format_salah"
                ? s.terlaluBesar
                : t.saveFail
            : t.draftSaved(jamWib(n.pada!));

    return (
        <div className="ed11">
            <div className="ed11__main">
                {n.lain && (
                    <div className="gbanner gbanner--warn beda11d" role="alert">
                        <span>
                            {!lain ? s.hilang : lain.status === "draf" ? s.beda(jamWib(lain.diubahPada)) : s.sudahKirim}
                        </span>
                        <span className="acts">
                            <button
                                type="button"
                                className="btn btn--primary"
                                disabled={busy}
                                onClick={() => void salin()}
                            >
                                {s.salinan}
                            </button>
                            {!lain ? (
                                <button
                                    type="button"
                                    className="btn"
                                    onClick={() => {
                                        n.buang();
                                        onBack();
                                    }}
                                >
                                    {s.keDaftar}
                                </button>
                            ) : lain.status === "draf" ? (
                                <>
                                    <button
                                        type="button"
                                        className="btn"
                                        onClick={() => n.timpa(n.isi, lain.diubahPada)}
                                    >
                                        {s.punyaku}
                                    </button>
                                    <button
                                        type="button"
                                        className="btn"
                                        onClick={() => n.ambil(isiDari(lain), lain.diubahPada, true)}
                                    >
                                        {s.tersimpan}
                                    </button>
                                </>
                            ) : (
                                <button
                                    type="button"
                                    className="btn"
                                    onClick={() => {
                                        n.buang();
                                        void onMuat();
                                    }}
                                >
                                    {s.lihatKirim}
                                </button>
                            )}
                        </span>
                    </div>
                )}
                <input
                    ref={judulRef}
                    className="ed11__title"
                    value={judul}
                    placeholder={t.titlePh}
                    aria-label={t.docTitle}
                    aria-invalid={(tanpaJudul && !judul.trim()) || undefined}
                    maxLength={JUDUL_MAKS}
                    onChange={(e) => ubah({ judul: e.target.value })}
                />
                <div className="ed11__ctx small">
                    <Menu label={t.jenis} value={t.types[jenis]}>
                        {(tutup) =>
                            JENIS_DOKUMEN.map((k: JenisDokumen) => (
                                <Baris
                                    key={k}
                                    on={k === jenis}
                                    onClick={() => {
                                        tutup();
                                        ubah({ jenis: k });
                                    }}
                                >
                                    {t.types[k]}
                                </Baris>
                            ))
                        }
                    </Menu>
                    {konteks.sesiId ? (
                        <span className="ctx11">
                            {sesi
                                ? `${labelSesi(sesi, lang)} · ${modulLabel(sesi.modul, lang)}`
                                : `${s.sesi} ${konteks.sesiId}`}
                            <button
                                type="button"
                                className="icon-btn icon-btn--sm"
                                aria-label={t.ctxRemove}
                                onClick={() => ubahKonteks({ sesiId: undefined })}
                            >
                                <XIcon aria-hidden="true" />
                            </button>
                        </span>
                    ) : (
                        <button type="button" className="btn btn--small" onClick={() => setTanya("konteks")}>
                            <PlusIcon aria-hidden="true" />
                            {s.tambahKonteks}
                        </button>
                    )}
                </div>
                <DndContext
                    sensors={sensors}
                    collisionDetection={nearestRow}
                    onDragEnd={taruh}
                    accessibility={{
                        screenReaderInstructions: { draggable: t.srHint },
                        announcements: {
                            onDragStart: ({ active }) => t.srLift(nama(active.id)),
                            onDragOver: ({ active, over }) =>
                                over ? t.srOver(nama(active.id), posisi(over.id)) : undefined,
                            onDragEnd: ({ active, over }) =>
                                over ? t.srDrop(nama(active.id), posisi(over.id)) : undefined,
                            onDragCancel: ({ active }) => t.srCancel(nama(active.id)),
                        },
                    }}
                >
                    <SortableContext items={blok.map((b) => b.id)} strategy={verticalListSortingStrategy}>
                        <div className="grid grid-cols-[minmax(0,1fr)] gap-2" ref={daftarRef}>
                            {blok.map((b, i) => (
                                <Balok
                                    key={b.id}
                                    b={b}
                                    c={c}
                                    upd={(v) => ubahBlok((x) => x.map((y) => (y.id === b.id ? { ...y, v } : y)))}
                                    onSlash={() => sela(i, true)}
                                    aksi={[
                                        [PlusIcon, t.addBelow, () => sela(i + 1)],
                                        i > 0 && [ArrowUpIcon, t.up, () => ubahBlok((x) => arrayMove(x, i, i - 1))],
                                        i < blok.length - 1 && [
                                            ArrowDownIcon,
                                            t.down,
                                            () => ubahBlok((x) => arrayMove(x, i, i + 1)),
                                        ],
                                        blok.length < BLOK_MAKS && [
                                            CopySimpleIcon,
                                            t.dup,
                                            () => ubahBlok((x) => x.toSpliced(i + 1, 0, { ...b, id: idBaru() })),
                                        ],
                                        [TrashIcon, t.delBlock, () => hapusBlok(b, i)],
                                    ]}
                                />
                            ))}
                        </div>
                    </SortableContext>
                </DndContext>
                <button type="button" className="btn addblk11" onClick={() => sela(blok.length)}>
                    <PlusIcon aria-hidden="true" />
                    {t.addBlock}
                </button>
            </div>

            <aside className="ed11__side card" aria-label={t.details}>
                <dl className="kv11">
                    <div>
                        <dt>{t.sideStatus}</dt>
                        <dd className="simpan11 small" data-st={n.st} role="status">
                            {simpanan}
                            {n.st === "gagal" && (
                                <button type="button" className="btn btn--small" onClick={() => void n.simpan()}>
                                    {s.retry}
                                </button>
                            )}
                        </dd>
                    </div>
                    <div>
                        <dt>{t.whoReads}</dt>
                        <dd>
                            <Badge tone="muted">{t.onlyYouBadge}</Badge>
                            <span className="small muted">{t.whoReadsHint}</span>
                        </dd>
                    </div>
                    <div>
                        <dt>{t.mention}</dt>
                        <dd>
                            {sebut.length > 0 && (
                                <span className="chips11">
                                    {sebut.map((x) => (
                                        <span key={x} className="ctx11 ctx11--a">
                                            <span title={dir.nama(x)}>{dir.byNim.get(x)?.kode ?? x}</span>
                                            <button
                                                type="button"
                                                className="icon-btn icon-btn--sm"
                                                aria-label={`${t.ctxRemove}: ${dir.nama(x)}`}
                                                onClick={() => ubahKonteks({ sebut: sebut.filter((y) => y !== x) })}
                                            >
                                                <XIcon aria-hidden="true" />
                                            </button>
                                        </span>
                                    ))}
                                </span>
                            )}
                            {sebut.length < SEBUT_MAKS && (
                                <Menu label={t.addMention} icon={<PlusIcon aria-hidden="true" />} lebar>
                                    {(tutup) =>
                                        orang.map((o) => (
                                            <Baris
                                                key={o.nim}
                                                sub={o.kode ?? undefined}
                                                onClick={() => {
                                                    tutup();
                                                    ubahKonteks({ sebut: [...sebut, o.nim] });
                                                }}
                                            >
                                                {o.nama}
                                            </Baris>
                                        ))
                                    }
                                </Menu>
                            )}
                            <span className="small muted">{s.mentionHint}</span>
                        </dd>
                    </div>
                </dl>
                {tanpaJudul && !judul.trim() && (
                    <p className="fld__error" role="alert">
                        {t.needTitle}
                    </p>
                )}
                <div className="ed11__acts">
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!!n.lain}
                        onClick={() => {
                            setTanpaJudul(!judul.trim());
                            if (judul.trim()) setTanya("kirim");
                            else judulRef.current?.focus();
                        }}
                    >
                        {t.send}
                    </button>
                    <button
                        type="button"
                        className="btn"
                        disabled={!!n.lain}
                        onClick={() => void n.simpan().then((ok) => ok && window.Toast?.show(t.draftSavedToast, "ok"))}
                    >
                        {t.saveDraft}
                    </button>
                    <button
                        type="button"
                        className="btn"
                        onClick={() => void unduhLaporan({ ...doc, ...n.isi }, [], sesi, c)}
                    >
                        <DownloadSimpleIcon aria-hidden="true" />
                        {t.exportPdf}
                    </button>
                    <button type="button" className="btn btn--text-danger" onClick={() => setTanya("hapus")}>
                        {t.delDraft}
                    </button>
                </div>
            </aside>

            {isian && !isian.k && (
                <InsertMenu
                    c={c}
                    onClose={() => setIsian(null)}
                    onPick={(k) => (k in ISI_AWAL ? tambah(k) : setIsian({ ...isian, k }))}
                />
            )}
            {isian?.k && (
                <DataPicker
                    kind={isian.k}
                    sesiAwal={konteks.sesiId}
                    laporanId={id}
                    riwayat={riwayat}
                    c={c}
                    onClose={() => setIsian(null)}
                    onInsert={(v) => tambah(isian.k!, v)}
                />
            )}
            {tanya === "konteks" && (
                <PilihKonteks
                    riwayat={riwayat}
                    c={c}
                    onClose={() => setTanya(null)}
                    onPick={(sesiId) => {
                        setTanya(null);
                        ubahKonteks({ sesiId });
                    }}
                />
            )}
            {tanya === "kirim" && (
                <Confirm
                    title={t.sendAsk}
                    body={t.sendBody}
                    no={t.cancel}
                    yes={t.send}
                    busy={busy}
                    lang={lang}
                    onNo={() => setTanya(null)}
                    onYes={() => void kirimLaporan()}
                />
            )}
            {tanya === "hapus" && (
                <Confirm
                    title={t.delDraftAsk}
                    body={t.delDraftBody}
                    no={t.cancel}
                    yes={t.delDraft}
                    danger
                    busy={busy}
                    lang={lang}
                    onNo={() => setTanya(null)}
                    onYes={() => void hapusDraf()}
                />
            )}
        </div>
    );
}

type Aksi = [typeof PlusIcon, string, () => void] | false;

/** One block with its handle on the left and its menu on the right. */
function Balok({
    b,
    c,
    upd,
    onSlash,
    aksi,
}: {
    b: Blok;
    c: Ctx;
    upd(v: unknown): void;
    onSlash(): void;
    aksi: Aksi[];
}) {
    const { t } = c;
    const nama = t.blk[b.k]![0];
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
        id: b.id,
    });
    return (
        <div
            ref={setNodeRef}
            className="blk11"
            data-k={b.k}
            data-id={b.id}
            data-angkat={isDragging || undefined}
            style={{ transform: CSS.Translate.toString(transform), transition }}
        >
            <button
                type="button"
                ref={setActivatorNodeRef}
                className="icon-btn icon-btn--sm blk11__grip"
                title={t.drag}
                {...attributes}
                {...listeners}
                aria-label={`${t.drag}: ${nama}`}
            >
                <DotsSixVerticalIcon aria-hidden="true" />
            </button>
            <div className="min-w-0 py-1">
                <BlokIsi b={b} upd={upd} onSlash={onSlash} c={c} />
            </div>
            <Menu
                label={`${t.blockMenu} ${nama}`}
                icon={<DotsThreeVerticalIcon aria-hidden="true" />}
                kecil
                align="end"
            >
                {(tutup) =>
                    aksi.map(
                        (a) =>
                            a && (
                                <button
                                    key={a[1]}
                                    type="button"
                                    className="menu11__i"
                                    onClick={() => {
                                        tutup();
                                        a[2]();
                                    }}
                                >
                                    {(([Ic]) => <Ic aria-hidden="true" />)(a)}
                                    <span>{a[1]}</span>
                                </button>
                            ),
                    )
                }
            </Menu>
        </div>
    );
}
