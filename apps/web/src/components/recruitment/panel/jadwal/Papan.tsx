/**
 * Plotting's board: who has no room yet beside the rooms of every evening. A name is dragged with the mouse, or moved with its own
 * button (keyboard, phone). A move shows at once and goes back when the server refuses it; a full room asks first.
 */
import { Paged } from "../../../ui/Pager";
import { useEffect, useState, type ReactNode } from "react";
import {
    DndContext,
    MouseSensor,
    pointerWithin,
    useDroppable,
    useSensor,
    useSensors,
    type DragEndEvent,
} from "@dnd-kit/core";
import { ArrowsLeftRightIcon, DownloadSimpleIcon, MagnifyingGlassIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import type { PlotBoardResponse, SlotAutofillResponse } from "../../../../lib/recruitment/types";
import { unduhXlsx } from "../../../../lib/xlsx";
import Seret from "../../../console/prep/Seret";
import Menu, { Baris } from "../../../reports/home/Menu";
import DragLayer from "../../../ui/DragLayer";
import Badge from "../../../ui/Badge";
import Confirm from "../../../ui/Confirm";
import StateView from "../../../ui/StateView";
import { S2 } from "../../s2Strings";
import { tgl } from "../../waktu";
import { bilang, depan, hariSingkat, perHari, wib, type Slot, type TabProps } from "./bantu";
import { PL } from "./plotStrings";

type Orang = Pick<Slot["seats"][number], "candidateId" | "nim" | "kode" | "nama" | "clash"> & {
    via: Slot["seats"][number]["via"] | null;
    dari: number | null;
};

/** The board with one CaAs in another place, before the server has said so. */
function pindahkan(d: PlotBoardResponse, c: Orang, ke: number | null): PlotBoardResponse {
    const slots = d.slots.map((s) => {
        const seats = s.seats.filter((x) => x.candidateId !== c.candidateId);
        if (s.id === ke) seats.push({ ...c, via: c.via ?? "panitia" });
        return { ...s, seats, taken: seats.length };
    });
    const unplaced = d.unplaced.filter((x) => x.candidateId !== c.candidateId);
    return {
        ...d,
        slots,
        unplaced: ke === null ? [...unplaced, c].sort((a, b) => a.nama.localeCompare(b.nama)) : unplaced,
    };
}

export default function Papan({
    lang,
    stage,
    data,
    refresh,
    ubah,
    keRuang,
}: TabProps & { ubah(f: (d: PlotBoardResponse) => PlotBoardResponse): void; keRuang(): void }) {
    const t = PL[lang],
        b = t.papan;
    const [q, setQ] = useState("");
    const [tanya, setTanya] = useState<{ c: Orang; ke: Slot } | null>(null);
    const [angkat, setAngkat] = useState("");
    const [sibuk, setSibuk] = useState(false);
    /** Who was just moved with the button: their row is a new element, and the focus goes with them. */
    const [fokus, setFokus] = useState("");
    const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 5 } }));
    useEffect(() => {
        if (!fokus) return;
        const id = setTimeout(() => {
            document.querySelector<HTMLElement>(`.pan-papan li[data-nim="${fokus}"] button`)?.focus();
            setFokus("");
        }, 60);
        return () => clearTimeout(id);
    }, [fokus]);

    const orang: Orang[] = [
        ...data.unplaced.map((x) => ({ ...x, via: null, dari: null })),
        ...data.slots.flatMap((s) => s.seats.map((x) => ({ ...x, dari: s.id }))),
    ];
    const cari = q.trim().toLowerCase(),
        cocok = (x: Orang) => !cari || `${x.nama} ${x.nim} ${x.kode ?? ""}`.toLowerCase().includes(cari);
    const bentrok = orang.filter((x) => x.clash),
        malam = perHari(data.slots);

    async function pindah(c: Orang, ke: Slot | null, lebih = false) {
        if (c.dari === (ke?.id ?? null)) return;
        if (ke && !lebih && ke.taken >= ke.capacity) return setTanya({ c, ke });
        ubah((d) => pindahkan(d, { ...c, via: "panitia" }, ke?.id ?? null));
        const r = await recPost<{ ok: true }>("slot-set", {
            op: "move",
            stage,
            candidateId: c.candidateId,
            from: c.dari,
            toSlot: ke?.id ?? null,
            over: lebih,
        });
        if (isFail(r)) {
            ubah((d) => pindahkan(d, c, c.dari));
            if (r.kode === "penuh" && ke) setTanya({ c, ke: { ...ke, taken: Math.max(ke.taken, ke.capacity) } });
            else
                bilang(
                    r.kode === "berubah"
                        ? b.didahului(depan(c.nama))
                        : r.kode === "slot_salah"
                          ? b.ruangHilang
                          : t.gagal,
                    "danger",
                );
        } else if (lebih && ke) bilang(b.lebih(depan(c.nama), ke.room), "warn");
        else bilang(ke ? b.dipindah(depan(c.nama), ke.room) : b.dilepas(depan(c.nama)));
        refresh();
    }
    function lepas(e: DragEndEvent) {
        setAngkat("");
        const c = orang.find((x) => x.nim === e.active.id);
        if (!c || !e.over) return;
        if (e.over.id === "pool") return void pindah(c, null);
        const ke = data.slots.find((s) => s.id === e.over?.id);
        if (ke) void pindah(c, ke);
    }
    async function autoIsi() {
        setSibuk(true);
        const r = await recPost<SlotAutofillResponse>("slot-autofill", { stage });
        setSibuk(false);
        if (isFail(r)) return bilang(t.gagal, "danger");
        refresh();
        const { at } = r;
        bilang(
            b.hasil(r.placed, r.left),
            r.left ? "warn" : "ok",
            at
                ? async () => {
                      if (isFail(await recPost("slot-autofill", { stage, undo: at }))) bilang(b.gagalUrung, "danger");
                      refresh();
                  }
                : undefined,
        );
    }
    function unduh() {
        const baris = data.slots.flatMap((s) =>
            s.seats.map((x, i) => [
                s.room,
                tgl(wib(s.startsAt).tanggal, lang),
                `${wib(s.startsAt).jam} - ${wib(s.endsAt).jam}`,
                i + 1,
                x.nama,
                x.nim,
                x.kode,
            ]),
        );
        void unduhXlsx(
            `plotting-${stage}`,
            [...b.kolom],
            [...baris, ...data.unplaced.map((x) => ["", "", "", "", x.nama, x.nim, x.kode])],
            "Plotting",
        );
    }

    const kartu = (x: Orang) => (
        <Seret key={x.nim} nim={x.nim} nama={x.nama} mati={false} className="pan-orang">
            <span className="chip-a" aria-hidden="true">
                {x.nama
                    .split(" ")
                    .slice(0, 2)
                    .map((k) => k[0])
                    .join("")}
            </span>
            <span>
                <b>{x.nama || x.nim}</b>
                <small className="num">{x.kode ?? x.nim}</small>
            </span>
            {x.clash && <Badge tone="danger">{b.bentrok}</Badge>}
            {(x.via === "auto" || x.via === "panitia") && <span className="tag">{b[x.via]}</span>}
            <Menu
                label={b.pindahkan(x.nama || x.nim)}
                align="end"
                lebar
                pemicu={
                    <button type="button" className="icon-btn icon-btn--sm" aria-label={b.pindahkan(x.nama || x.nim)}>
                        <ArrowsLeftRightIcon aria-hidden="true" />
                    </button>
                }
            >
                {(tutup) => {
                    const pilih = (ke: Slot | null) => {
                        tutup();
                        setFokus(x.nim);
                        void pindah(x, ke);
                    };
                    return (
                        <>
                            {data.slots.map((s) => (
                                <Baris
                                    key={s.id}
                                    on={s.id === x.dari}
                                    mati={s.id === x.dari}
                                    sub={`${hariSingkat(s.startsAt, lang)}, ${wib(s.startsAt).jam} · ${s.taken}/${s.capacity}`}
                                    onClick={() => pilih(s)}
                                >
                                    {s.room}
                                </Baris>
                            ))}
                            {x.dari !== null && <Baris onClick={() => pilih(null)}>{b.lepas}</Baris>}
                        </>
                    );
                }}
            </Menu>
        </Seret>
    );
    if (!data.slots.length)
        return (
            <div className="pan-kosong">
                <StateView
                    kind="empty"
                    title={b.kosong}
                    body={b.kosongIsi}
                    action={
                        <button type="button" className="btn btn--primary" onClick={keRuang}>
                            {t.ruang.tambah}
                        </button>
                    }
                />
            </div>
        );
    const pool = orang.filter((x) => x.dari === null);
    return (
        <>
            <div className="fbar11">
                <label className="field field--grow">
                    <MagnifyingGlassIcon aria-hidden="true" />
                    <input
                        type="search"
                        placeholder={b.cari}
                        aria-label={b.cariLabel}
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                    />
                </label>
                <span className="small" role="status">
                    {cari && !orang.some(cocok) ? b.takAda : ""}
                </span>
                <span className="acts pan-kand__acts">
                    <button type="button" className="btn" onClick={unduh}>
                        <DownloadSimpleIcon aria-hidden="true" />
                        {b.xlsx}
                    </button>
                    {pool.length > 0 && (
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={sibuk}
                            aria-busy={sibuk || undefined}
                            onClick={() => void autoIsi()}
                        >
                            {b.autoIsi(pool.length)}
                        </button>
                    )}
                </span>
            </div>
            {bentrok.length > 0 && (
                <div className="gbanner gbanner--warn">
                    <ul className="pan-sisa">
                        {bentrok.map(
                            ({ candidateId, nama, clash: c }) =>
                                c && (
                                    <li key={candidateId}>
                                        {b.duaKursi(
                                            nama,
                                            S2[lang].cut.stageName[c.stage as "wawancara"],
                                            c.room,
                                            wib(c.startsAt).jam,
                                            wib(c.endsAt).jam,
                                        )}
                                    </li>
                                ),
                        )}
                    </ul>
                </div>
            )}
            <DndContext
                sensors={sensors}
                collisionDetection={pointerWithin}
                onDragStart={(e) => setAngkat(String(e.active.data.current?.nama ?? ""))}
                onDragCancel={() => setAngkat("")}
                onDragEnd={lepas}
            >
                <div className="pan-papan">
                    <Kolom id="pool">
                        <div className="card__head">
                            <h3>{b.belum}</h3>
                            <span className="n">{pool.length}</span>
                        </div>
                        {pool.length ? (
                            <Paged items={pool.filter(cocok)} id="plot-pool" size={10} lang={lang}>
                                {(hal) => <ul>{hal.map(kartu)}</ul>}
                            </Paged>
                        ) : (
                            <p className="small">{b.semuaPunya}</p>
                        )}
                    </Kolom>
                    <div>
                        {malam.map(([h, kamar]) => (
                            <section key={h}>
                                <h3>{tgl(h, lang)}</h3>
                                <div className="pan-kolom">
                                    {kamar.map((s) => (
                                        <Kolom key={s.id} id={s.id}>
                                            <div className="card__head">
                                                <div>
                                                    <h4>{s.room}</h4>
                                                    <p className="small">
                                                        {t.ruang.jam(wib(s.startsAt).jam, wib(s.endsAt).jam)}
                                                        {s.susulan && ` · ${t.ruang.susulan}`}
                                                    </p>
                                                </div>
                                                <Badge
                                                    tone={
                                                        s.taken > s.capacity
                                                            ? "danger"
                                                            : s.taken === s.capacity
                                                              ? "ok"
                                                              : "muted"
                                                    }
                                                >
                                                    {s.taken}/{s.capacity}
                                                </Badge>
                                            </div>
                                            {s.seats.length > 0 && (
                                                <ul>
                                                    {s.seats
                                                        .map((x) => ({ ...x, dari: s.id }))
                                                        .filter(cocok)
                                                        .map(kartu)}
                                                </ul>
                                            )}
                                        </Kolom>
                                    ))}
                                </div>
                            </section>
                        ))}
                        <p className="small">
                            {b.seret} {b.tanda}
                        </p>
                    </div>
                </div>
                <DragLayer>
                    {angkat ? (
                        <div className="v2">
                            <span className="inline-flex items-center h-11 px-4 rounded-ctl border border-accent bg-elevated text-text font-semibold cursor-grabbing">
                                {angkat}
                            </span>
                        </div>
                    ) : null}
                </DragLayer>
            </DndContext>
            {tanya && (
                <Tanya
                    lang={lang}
                    {...tanya}
                    onNo={() => setTanya(null)}
                    onYes={() => {
                        setTanya(null);
                        setFokus(tanya.c.nim);
                        void pindah(tanya.c, tanya.ke, true);
                    }}
                />
            )}
        </>
    );
}

function Kolom({ id, children }: { id: number | "pool"; children: ReactNode }) {
    const { setNodeRef, isOver } = useDroppable({ id });
    return (
        <div ref={setNodeRef} className="card pan-kol" data-kol={id} data-over={isOver || undefined}>
            {children}
        </div>
    );
}

function Tanya({ lang, c, ke, onYes, onNo }: { lang: Lang; c: Orang; ke: Slot; onYes(): void; onNo(): void }) {
    const t = PL[lang],
        b = t.papan;
    return (
        <Confirm
            lang={lang}
            title={b.penuhJudul}
            body={b.penuhIsi(ke.room, ke.taken, ke.capacity, depan(c.nama))}
            no={t.batal}
            yes={b.penuhYa}
            onNo={onNo}
            onYes={onYes}
        />
    );
}
