/** The nights of Tes Tulis: tonight first, then every evening with its rooms, and the practice rooms apart. */
import { Paged } from "../../../../ui/Pager";
import { useState } from "react";
import { PlusIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import { addDays } from "../../../../../lib/recruitment/calendar";
import { isFail } from "../../../../../lib/recruitment/client";
import { tanggalWib } from "../../../../../lib/recruitment/gates";
import { bukaBagian } from "../../../../../lib/recruitment/panel-tab";
import type { PendingSlot, RoomRow, RoomsResponse } from "../../../../../lib/recruitment/exam/room-api";
import type { RecEvent } from "../../../../../lib/recruitment/types";
import Badge from "../../../../ui/Badge";
import StateView from "../../../../ui/StateView";
import { tgl } from "../../../waktu";
import SetelanDialog from "../../SetelanDialog";
import { TS } from "../tesStrings";
import PilihOrang from "./PilihOrang";
import { aturRuang, keadaan } from "./bantu";

const wib = (iso: string) => tanggalWib(new Date(iso));
const mulai = (x: RoomRow | PendingSlot) => ("view" in x ? (x.slot?.startsAt ?? "") : x.startsAt);

export default function Malam({
    lang,
    data,
    events,
    hariIni,
    buka,
    refresh,
}: {
    lang: Lang;
    data: RoomsResponse;
    events: RecEvent[];
    hariIni: string;
    buka(id: number): void;
    refresh(): void;
}) {
    const t = TS[lang],
        m = t.malam;
    const [sibuk, setSibuk] = useState(false);
    const [baru, setBaru] = useState(false);
    const hari = new Map<string, { rooms: RoomRow[]; pending: PendingSlot[] }>(),
        susulan = new Set<string>();
    const di = (d: string) => hari.get(d) ?? hari.set(d, { rooms: [], pending: [] }).get(d)!;
    // Who only watches sees the evenings they have a room in; who sets rooms up sees what is still to do.
    if (data.canSetup)
        for (const e of events)
            if (e.stage === "tes_tulis" && ["test", "makeup"].includes(e.kind))
                for (let d = e.startsOn; d <= e.endsOn; d = addDays(d, 1)) {
                    di(d);
                    if (e.kind === "makeup") susulan.add(d);
                }
    for (const r of data.rooms) if (r.slot) di(wib(r.slot.startsAt).tanggal).rooms.push(r);
    for (const s of data.pending) di(wib(s.startsAt).tanggal).pending.push(s);
    const latihan = data.rooms.filter((r) => r.rehearsal);
    // Tonight, and a room still running after midnight; then what comes; then what is over.
    const giliran = (d: string) =>
        d === hariIni || di(d).rooms.some((r) => !["setup", "finished"].includes(r.view)) ? 0 : d > hariIni ? 1 : 2;
    const urut = [...hari.keys()].sort((a, b) => giliran(a) - giliran(b) || a.localeCompare(b));

    async function siapkan(slots: PendingSlot[]) {
        setSibuk(true);
        let id = 0,
            n = 0;
        for (const s of slots) {
            const r = await aturRuang(lang, { slotId: s.id });
            if (isFail(r)) {
                window.Toast?.show(t.atur.bad[r.kode] ?? t.gagal, "danger");
                break;
            }
            id = r.room.id;
            n++;
        }
        setSibuk(false);
        refresh();
        if (slots.length === 1 && n) buka(id);
        else if (n) window.Toast?.show(m.disiapkan(n), "ok");
    }
    const kamar = (r: RoomRow) => {
        const k = keadaan(lang, r.view, r.part);
        const baris = [
            r.slot && t.jam(wib(r.slot.startsAt).jam, wib(r.slot.endsAt).jam),
            r.view === "setup" ? m.terdaftar(r.seats) : m.masuk(r.checkedIn, r.seats),
            r.master && m.master(r.master.kode),
        ];
        return (
            <li key={r.id}>
                <span>
                    <b>{r.title}</b> <Badge tone={k.tone}>{k.teks}</Badge>
                    <small>{baris.filter(Boolean).join(" · ")}</small>
                    {r.pengawas.length > 0 && (
                        <small>
                            {t.atur.pengawas}: {r.pengawas.map((p) => p.kode).join(", ")}
                        </small>
                    )}
                </span>
                <button
                    type="button"
                    className={`btn btn--small${r.view !== "setup" && r.view !== "finished" ? " btn--primary" : ""}`}
                    aria-label={`${m.buka} ${r.title}`}
                    onClick={() => buka(r.id)}
                >
                    {m.buka}
                </button>
            </li>
        );
    };
    if (!data.canSetup && !data.rooms.length)
        return <StateView kind="empty" title={m.kosongPengawas} body={m.kosongPengawasIsi} />;
    return (
        <>
            {!hari.size && data.canSetup && (
                <StateView
                    kind="empty"
                    title={m.kosongSemua}
                    body={m.kosongSemuaIsi}
                    action={
                        <button type="button" className="btn" onClick={() => bukaBagian("plotting")}>
                            {m.plotting}
                        </button>
                    }
                />
            )}
            <div className="pan-malams">
                {urut.map((h) => {
                    const x = di(h);
                    return (
                        <section className="card pan-malam" key={h} data-kini={giliran(h) === 0 || undefined}>
                            <div className="card__head">
                                <h3>{tgl(h, lang)}</h3>
                                {h === hariIni && <Badge tone="accent">{m.kini}</Badge>}
                                {susulan.has(h) && <Badge tone="warn">{m.susulan}</Badge>}
                                {giliran(h) === 2 && <Badge tone="muted">{m.lewat}</Badge>}
                            </div>
                            {x.rooms.length + x.pending.length ? (
                                <ul className="pan-baris">
                                    {[...x.rooms, ...x.pending]
                                        .sort((a, b) => mulai(a).localeCompare(mulai(b)))
                                        .map((s) =>
                                            "view" in s ? (
                                                kamar(s)
                                            ) : (
                                                <li key={`s${s.id}`}>
                                                    <span>
                                                        <b>{s.room}</b> <Badge tone="warn">{t.keadaan.slot}</Badge>
                                                        <small>
                                                            {t.jam(wib(s.startsAt).jam, wib(s.endsAt).jam)} ·{" "}
                                                            {m.terdaftar(s.seats)}
                                                        </small>
                                                    </span>
                                                    <button
                                                        type="button"
                                                        className="btn btn--small"
                                                        disabled={sibuk}
                                                        aria-label={`${m.siapkan} ${s.room}`}
                                                        onClick={() => void siapkan([s])}
                                                    >
                                                        {m.siapkan}
                                                    </button>
                                                </li>
                                            ),
                                        )}
                                </ul>
                            ) : (
                                <p className="small">{m.kosong}</p>
                            )}
                            {x.pending.length > 1 && (
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    disabled={sibuk}
                                    onClick={() => void siapkan(x.pending)}
                                >
                                    {m.siapkanSemua(x.pending.length)}
                                </button>
                            )}
                        </section>
                    );
                })}
                {(data.canSetup || latihan.length > 0) && (
                    <section className="card pan-malam">
                        <div className="card__head">
                            <h3>{t.latihan.judul}</h3>
                        </div>
                        <p className="small">{t.latihan.isi}</p>
                        {latihan.length > 0 && (
                            <Paged items={latihan} id="latihan" size={5} lang={lang}>
                                {(hal) => <ul className="pan-baris">{hal.map(kamar)}</ul>}
                            </Paged>
                        )}
                        {data.canSetup && (
                            <button type="button" className="btn btn--small" onClick={() => setBaru(true)}>
                                <PlusIcon aria-hidden="true" />
                                {t.latihan.buat}
                            </button>
                        )}
                    </section>
                )}
            </div>
            {baru && (
                <LatihanBaru
                    lang={lang}
                    data={data}
                    nama={t.latihan.nama(latihan.length + 1)}
                    jadi={(id) => {
                        refresh();
                        buka(id);
                    }}
                    onClose={() => setBaru(false)}
                />
            )}
        </>
    );
}

function LatihanBaru({
    lang,
    data,
    nama,
    jadi,
    onClose,
}: {
    lang: Lang;
    data: RoomsResponse;
    nama: string;
    jadi(id: number): void;
    onClose(): void;
}) {
    const t = TS[lang];
    const [ikut, setIkut] = useState<string[]>([]);
    async function kirim() {
        const r = await aturRuang(lang, { rehearsal: true, title: nama, peserta: ikut });
        if (isFail(r)) return t.atur.bad[r.kode] ?? t.gagal;
        jadi(r.room.id);
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={t.latihan.buat}
            sub={t.latihan.sub}
            simpan={t.latihan.simpan}
            selalu
            kotor={ikut.length > 0}
            kirim={kirim}
            onClose={onClose}
        >
            <PilihOrang
                lang={lang}
                label={t.atur.peserta}
                hint={t.latihan.isi}
                people={data.people ?? []}
                value={ikut}
                onChange={setIkut}
            />
        </SetelanDialog>
    );
}
