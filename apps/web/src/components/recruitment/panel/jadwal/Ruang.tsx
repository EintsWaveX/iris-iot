/** Plotting's rooms: whether CaAs can pick now, and the rooms of every evening of the stage, its Susulan day included. */
import { useState } from "react";
import { PencilSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { addDays } from "../../../../lib/recruitment/calendar";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import { bukaBagian } from "../../../../lib/recruitment/panel-tab";
import { tutupTampil } from "../../../../lib/recruitment/slots";
import type { RecEvent } from "../../../../lib/recruitment/types";
import { jamServer } from "../../../../lib/jam";
import Badge from "../../../ui/Badge";
import Confirm from "../../../ui/Confirm";
import Field from "../../../ui/Field";
import Stepper from "../../../ui/Stepper";
import { saat, tgl } from "../../waktu";
import SetelanDialog from "../SetelanDialog";
import { bilang, perHari, wib, type Slot, type TabProps } from "./bantu";
import { PL } from "./plotStrings";

type Kirim = { ok: true; endsOn?: string };

export default function Ruang({
    lang,
    stage,
    data,
    refresh,
    events,
    hariIni,
}: TabProps & { events: RecEvent[]; hariIni: string }) {
    const t = PL[lang],
        r = t.ruang;
    const [dlg, setDlg] = useState<{ hari: string; susulan: boolean; slot?: Slot } | null>(null);
    const [hapus, setHapus] = useState<Slot | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const milik = events.filter((e) => e.stage === stage);
    const isiHari = new Map(perHari(data.slots));
    // Every evening once: the stage's days, its Susulan days, and any other day that has a room.
    const susulan = new Set<string>(),
        hari = new Set(isiHari.keys());
    for (const e of milik)
        if (["test", "interview", "teaching", "makeup"].includes(e.kind))
            for (let d = e.startsOn; d <= e.endsOn; d = addDays(d, 1)) {
                hari.add(d);
                if (e.kind === "makeup") susulan.add(d);
            }
    const unit = (stage === "wawancara" ? t.win.bilik : t.win.kursi).toLowerCase();

    async function buang() {
        if (!hapus) return;
        setSibuk(true);
        const x = await recPost<Kirim>("slot-set", { op: "delete", id: hapus.id });
        setSibuk(false);
        if (!isFail(x) || x.kode === "tidak_ditemukan") bilang(r.dihapus);
        else bilang(x.kode === "slot_terisi" ? r.berisi : t.gagal, "danger");
        setHapus(null);
        refresh();
    }
    return (
        <>
            <Jendela lang={lang} stage={stage} data={data} refresh={refresh} />
            <div className="pan-malams">
                {[...hari].sort().map((h) => {
                    const kamar = isiHari.get(h) ?? [];
                    return (
                        <section className="card pan-malam" key={h}>
                            <div className="card__head">
                                <h3>{tgl(h, lang)}</h3>
                                {susulan.has(h) && <Badge tone="warn">{r.susulan}</Badge>}
                                {h < hariIni && <Badge tone="muted">{r.lewat}</Badge>}
                                {kamar.length > 0 && (
                                    <span className="small num">
                                        {kamar.reduce((a, s) => a + s.capacity, 0)} {unit}
                                    </span>
                                )}
                            </div>
                            {kamar.length ? (
                                <ul className="pan-baris">
                                    {kamar.map((s) => (
                                        <li key={s.id}>
                                            <span>
                                                <b>{s.room}</b>
                                                <small>{r.jam(wib(s.startsAt).jam, wib(s.endsAt).jam)}</small>
                                            </span>
                                            <span
                                                className="pan-isi num"
                                                data-penuh={s.taken >= s.capacity || undefined}
                                            >
                                                {s.taken}/{s.capacity}
                                                <i>
                                                    <i
                                                        style={{
                                                            width: `${Math.min(100, (s.taken / s.capacity) * 100)}%`,
                                                        }}
                                                    />
                                                </i>
                                            </span>
                                            <span className="acts">
                                                <button
                                                    type="button"
                                                    className="icon-btn icon-btn--sm"
                                                    aria-label={r.ubah(s.room)}
                                                    onClick={() =>
                                                        setDlg({ hari: h, susulan: susulan.has(h), slot: s })
                                                    }
                                                >
                                                    <PencilSimpleIcon aria-hidden="true" />
                                                </button>
                                                <button
                                                    type="button"
                                                    className="icon-btn icon-btn--sm"
                                                    aria-label={r.hapus(s.room)}
                                                    aria-disabled={s.taken > 0 || undefined}
                                                    onClick={() => (s.taken ? bilang(r.berisi, "warn") : setHapus(s))}
                                                >
                                                    <TrashIcon aria-hidden="true" />
                                                </button>
                                            </span>
                                            {s.seats.length > 0 && (
                                                <details className="pan-lipat">
                                                    <summary>{r.isi}</summary>
                                                    <ol className="m-0 pl-7 grid gap-1">
                                                        {s.seats.map((x) => (
                                                            <li key={x.candidateId}>
                                                                {x.nama}{" "}
                                                                <small className="num">{x.kode ?? x.nim}</small>
                                                            </li>
                                                        ))}
                                                    </ol>
                                                </details>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="small">{susulan.has(h) ? r.kosongSusulan : r.kosong}</p>
                            )}
                            <button
                                type="button"
                                className="btn btn--small"
                                onClick={() => setDlg({ hari: h, susulan: susulan.has(h) })}
                            >
                                <PlusIcon aria-hidden="true" />
                                {r.tambah}
                            </button>
                        </section>
                    );
                })}
            </div>
            {dlg && (
                <RuangDialog
                    lang={lang}
                    stage={stage}
                    data={data}
                    {...dlg}
                    refresh={refresh}
                    onClose={() => setDlg(null)}
                />
            )}
            {hapus && (
                <Confirm
                    lang={lang}
                    danger
                    busy={sibuk}
                    title={r.tanyaHapus(hapus.room)}
                    body={saat(hapus.startsAt, lang)}
                    no={t.batal}
                    yes={r.hapusBtn}
                    onNo={() => setHapus(null)}
                    onYes={() => void buang()}
                />
            )}
        </>
    );
}

/** Pilih Jadwal itself: open or not, until when, and who still has to pick. */
function Jendela({ lang, stage, data, refresh }: TabProps) {
    const t = PL[lang],
        j = t.win,
        w = data.window;
    const [tanya, setTanya] = useState(false);
    const [sibuk, setSibuk] = useState(false);
    if (!w) return null;
    const biasa = data.slots.filter((s) => !s.susulan),
        punya = data.slots.reduce((a, s) => a + s.seats.length, 0),
        semua = punya + data.unplaced.length;
    const mulai = jamServer() >= Date.parse(w.opensAt),
        tutup = mulai && !w.open;
    async function atur(mode: "extend" | "close") {
        setSibuk(true);
        const x = await recPost<Kirim>("slot-set", { op: "window", stage, mode });
        setSibuk(false);
        setTanya(false);
        if (isFail(x)) bilang(x.kode === "jendela_tutup" ? j.lewat : t.gagal, "danger");
        else if (mode === "close") bilang(j.ditutup, "warn");
        else if (x.endsOn) bilang((tutup ? j.dibukaLagi : j.diperpanjang)(tgl(x.endsOn, lang)));
        refresh();
    }
    return (
        <section className="card pan-jendela">
            <div>
                <h3>
                    {j.title}
                    <Badge tone={w.open ? "ok" : tutup ? "muted" : "warn"}>
                        {w.open ? j.buka : tutup ? j.tutup : j.belum}
                    </Badge>
                </h3>
                <p className="small">
                    {j.line(saat(w.opensAt, lang), saat(tutupTampil(w.closesAt).toISOString(), lang))}
                </p>
            </div>
            <dl className="figs">
                <div>
                    <dt>{j.punya}</dt>
                    <dd>
                        {punya}/{semua}
                    </dd>
                </div>
                <div>
                    <dt>{j.belumPilih}</dt>
                    <dd>{data.unplaced.length}</dd>
                </div>
                <div>
                    <dt>{stage === "wawancara" ? j.bilik : j.kursi}</dt>
                    <dd>{biasa.reduce((a, s) => a + s.capacity, 0)}</dd>
                </div>
            </dl>
            <div className="acts">
                <button type="button" className="btn" onClick={() => bukaBagian("kalender")}>
                    {t.kalender}
                </button>
                <button type="button" className="btn" disabled={sibuk} onClick={() => void atur("extend")}>
                    {tutup ? j.bukaLagi : j.perpanjang}
                </button>
                {w.open && (
                    <button
                        type="button"
                        className="btn btn--text-danger"
                        disabled={sibuk}
                        onClick={() => setTanya(true)}
                    >
                        {j.tutupSekarang}
                    </button>
                )}
            </div>
            {tanya && (
                <Confirm
                    lang={lang}
                    danger
                    busy={sibuk}
                    title={j.tanya}
                    body={j.tanyaIsi(data.unplaced.length)}
                    no={t.batal}
                    yes={j.tutupSekarang}
                    onNo={() => setTanya(false)}
                    onYes={() => void atur("close")}
                />
            )}
        </section>
    );
}

function RuangDialog({
    lang,
    stage,
    data,
    hari,
    susulan,
    slot,
    refresh,
    onClose,
}: TabProps & { hari: string; susulan: boolean; slot?: Slot; onClose(): void }) {
    const t = PL[lang],
        r = t.ruang,
        a = data.aturan;
    const [awal] = useState(() =>
        slot
            ? {
                  room: slot.room,
                  mulai: wib(slot.startsAt).jam,
                  selesai: wib(slot.endsAt).jam,
                  kursi: slot.capacity,
              }
            : { room: "", mulai: a.mulai, selesai: a.selesai, kursi: susulan ? a.kursiSusulan : a.kursi },
    );
    const [isi, setIsi] = useState(awal);
    // Somebody may pick this room while the dialog is open.
    const duduk = slot ? (data.slots.find((s) => s.id === slot.id)?.taken ?? 0) : 0;
    async function kirim() {
        if (!isi.room.trim()) return r.butuhNama;
        if (!isi.mulai || isi.selesai <= isi.mulai) return r.jamSalah;
        // Of a room that exists, only what was changed here: the rest may be a colleague's by now.
        const beda = (k: keyof typeof isi) => !slot || isi[k] !== awal[k];
        const x = await recPost<Kirim>("slot-set", {
            ...(slot ? { op: "edit", id: slot.id } : { op: "create", stage }),
            ...(beda("room") && { room: isi.room.trim() }),
            ...(beda("mulai") && { startsAt: `${hari}T${isi.mulai}:00+07:00` }),
            ...(beda("selesai") && { endsAt: `${hari}T${isi.selesai}:00+07:00` }),
            ...(beda("kursi") && { capacity: isi.kursi }),
        });
        refresh();
        if (isFail(x)) return x.kode === "slot_terisi" ? r.dibawah : x.kode === "tidak_ditemukan" ? r.hilang : false;
        bilang(slot ? r.disimpan : r.ditambah);
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={slot ? r.judulUbah(slot.room) : r.judulBaru(tgl(hari, lang))}
            sub={slot && tgl(hari, lang)}
            selalu={!slot}
            kotor={JSON.stringify(isi) !== JSON.stringify(awal)}
            kirim={kirim}
            onClose={onClose}
        >
            <Field label={r.nama}>
                <input
                    value={isi.room}
                    maxLength={24}
                    placeholder="TULT 0604"
                    onChange={(e) => setIsi({ ...isi, room: e.target.value })}
                />
            </Field>
            <div className="grid grid-cols-2 gap-3 items-start">
                <Field label={r.mulai}>
                    <input type="time" value={isi.mulai} onChange={(e) => setIsi({ ...isi, mulai: e.target.value })} />
                </Field>
                <Field label={r.selesai}>
                    <input
                        type="time"
                        value={isi.selesai}
                        onChange={(e) => setIsi({ ...isi, selesai: e.target.value })}
                    />
                </Field>
            </div>
            <div className="pan-grup">
                <span className="lbl">{r.kapasitas}</span>
                <Stepper
                    lang={lang}
                    value={isi.kursi}
                    min={Math.max(1, duduk)}
                    max={200}
                    onChange={(n) => setIsi({ ...isi, kursi: n })}
                />
                {duduk > 0 && isi.kursi <= duduk && <span className="small">{r.lantai(duduk)}</span>}
            </div>
        </SetelanDialog>
    );
}
