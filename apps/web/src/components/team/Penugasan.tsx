/** Tim, Penugasan Slot: who teaches on the dates of one week. The semester's own pairs are set in Jadwal; here a week gets its leave, substitutes, volunteers and holidays. */
import { useRef, useState, type RefObject } from "react";
import { PlusIcon } from "@phosphor-icons/react";
import { getJson, postJson, tanggalPanjang } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import { SLOT_MULAI } from "../../lib/jadwal";
import { semesterDariTanggal } from "../../lib/jadwal-parser";
import { modulLabel, slotLabel } from "../../lib/labels";
import type { TugasInfo } from "../../lib/penugasan-minggu";
import Menu, { Baris } from "../reports/home/Menu";
import { J, pesanJ } from "../schedule/strings";
import { HARI, SLOTS, type DataJadwal } from "../schedule/types";
import type { Jaga } from "../schedule/v2/fokus";
import type { Slot } from "../schedule/v2/Minggu";
import { JS } from "../schedule/v2/jadwalStrings";
import SlotSheet from "../schedule/v2/SlotSheet";
import { hariIni, rentang } from "../schedule/v2/tanggal";
import Badge from "../v2/Badge";
import Beberapa from "../v2/Beberapa";
import StateView from "../v2/StateView";
import type { Ctx } from "./data";
import { geserPapan, mingguModul } from "./papan";
import PapanSlot from "./PapanSlot";
import { PS } from "./papanStrings";

type Kapan = { jadwalId: number; hari: number; slot: number; tanggal: string };
interface Minta {
    tawaran: (TugasInfo & Kapan)[];
    izin: (Kapan & { id: number; nim: string; status: string; penggantiNim: string | null })[];
}

export default function Penugasan({
    c,
    aku,
    jaga,
    pergi,
}: {
    c: Ctx;
    aku: string;
    jaga: RefObject<Jaga | null>;
    pergi: (ke: () => void) => void;
}) {
    const { lang, w, t } = c;
    const p = PS[lang];
    const semester = semesterDariTanggal(hariIni());
    const edit = c.data.saya?.hak.jadwal === true;
    /** The picked week's Monday, "" for each slot's next meeting; null until something is picked. */
    const [mau, setMau] = useState<string | null>(null);
    /** The week it opened on, kept while the page is open: a live update never turns it under unsaved edits. */
    const awal = useRef<string | null>(null);
    const [buka, setBuka] = useState<(Slot & { tambah: boolean }) | null>(null);
    const [busy, setBusy] = useState(0);

    const papan = usePoll(
        async () => {
            const ambil = (minggu: string) =>
                getJson<{ ok: boolean } & DataJadwal>(
                    `/api/session/schedule?semester=${semester}&${minggu ? `senin=${minggu}` : "geser=0"}`,
                ).then((d) => (d.ok ? d : Promise.reject(new Error("jadwal"))));
            const senin = mau ?? awal.current;
            const [d, minta] = await Promise.all([
                ambil(senin ?? ""),
                getJson<{ ok: boolean } & Minta>("/api/session/penugasan"),
            ]);
            if (senin !== null) return { d, minta, senin };
            awal.current = mingguModul(d, hariIni()).awal ?? "";
            return { d: awal.current ? await ambil(awal.current) : d, minta, senin: awal.current };
        },
        120_000,
        true,
        ["jadwal", "tim"],
        0,
        mau ?? "",
    );

    if (!papan.data)
        return papan.errors > 0 ? (
            <StateView
                kind="error"
                title={J[lang].loadFail}
                action={
                    <button type="button" className="btn" onClick={papan.refresh}>
                        {t.retry}
                    </button>
                }
            />
        ) : (
            <div className="h-96 rounded-card bg-surface-1 motion-safe:animate-pulse" aria-busy="true" />
        );
    const { d, minta, senin } = papan.data;
    const { modul, awal: depan } = mingguModul(d, hariIni());
    const pilih = modul.find((x) => x.w && x.w.senin === senin);
    const label = (x: (typeof modul)[number]) =>
        `${modulLabel(x.m, lang)} · ${x.w ? rentang(lang, x.w.senin, x.w.sabtu) : p.weekNone}`;
    const kapan = (x: Kapan) => `${tanggalPanjang(x.tanggal, lang)} · ${slotLabel(x.slot)} · ${SLOT_MULAI[x.slot]}`;

    async function jawab(id: number, terima: boolean) {
        setBusy(id);
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/penugasan", {
            aksi: "konfirmasi",
            id,
            terima,
        }).catch((e: { kode?: string }) => ({ ok: false, kode: e.kode }));
        setBusy(0);
        window.Toast?.show(r.ok ? (terima ? p.accepted : p.declined) : pesanJ(J[lang], r.kode), r.ok ? "ok" : "danger");
        papan.refresh();
    }
    const permintaan = [
        ...minta.tawaran.map((x) => (
            <li key={`t${x.id}`}>
                <span>
                    <b>{w.who(x.nim)}</b>
                    <span className="small">
                        {p.offer} · {kapan(x)}
                    </span>
                </span>
                <span className="acts">
                    <button
                        type="button"
                        className="btn btn--small"
                        disabled={busy === x.id}
                        onClick={() => void jawab(x.id, false)}
                    >
                        {p.decline}
                    </button>
                    <button
                        type="button"
                        className="btn btn--small btn--primary"
                        disabled={busy === x.id}
                        onClick={() => void jawab(x.id, true)}
                    >
                        {p.accept}
                    </button>
                </span>
            </li>
        )),
        ...minta.izin.map((x) => (
            <li key={`i${x.id}`}>
                <span>
                    <b>{w.who(x.nim)}</b>
                    <span className="small">
                        {p.izin} · {kapan(x)}
                    </span>
                </span>
                <Badge tone={x.penggantiNim ? "ok" : "warn"}>
                    {x.penggantiNim ? p.covered(w.who(x.penggantiNim)) : x.status === "dicari" ? p.looking : p.open}
                </Badge>
            </li>
        )),
    ];
    const bebas = HARI.flatMap((hari) => SLOTS.map((slot) => ({ hari, slot }))).find(
        (x) => (d.jadwal.find((j) => j.hari === x.hari && j.slot === x.slot)?.status ?? "kosong") === "kosong",
    );

    return (
        <div className="papan">
            {!edit && <p className="small papan__ro">{p.ro}</p>}
            {permintaan.length > 0 && (
                <section className="card papan__minta">
                    <div className="card__head">
                        <h2>{p.reqTitle}</h2>
                        <span className="badge badge--warn">{permintaan.length}</span>
                    </div>
                    <Beberapa id="tim-permintaan" className="papan__req" lang={lang}>
                        {permintaan}
                    </Beberapa>
                </section>
            )}
            <div className="papan__bar">
                <Menu label={p.week} value={pilih ? label(pilih) : p.weekNext} lebar>
                    {(tutup) => {
                        const ke = (x: string) => {
                            tutup();
                            if (x !== senin) pergi(() => setMau(x));
                        };
                        return (
                            <>
                                {(!depan || !senin) && (
                                    <Baris on={!pilih} onClick={() => ke("")}>
                                        {p.weekNext}
                                    </Baris>
                                )}
                                {modul.map((x) => (
                                    <Baris key={x.m} on={x === pilih} mati={!x.w} onClick={() => ke(x.w!.senin)}>
                                        {label(x)}
                                    </Baris>
                                ))}
                            </>
                        );
                    }}
                </Menu>
                {edit && bebas && (
                    <button
                        type="button"
                        className="btn papan__add"
                        onClick={() => pergi(() => setBuka({ ...bebas, tambah: true }))}
                    >
                        <PlusIcon aria-hidden="true" />
                        {JS[lang].slot.add}
                    </button>
                )}
            </div>
            <PapanSlot
                key={senin}
                c={c}
                data={d}
                semester={semester}
                senin={senin || null}
                aku={aku}
                edit={edit}
                jaga={jaga}
                onBuka={(s) => pergi(() => setBuka({ ...s, tambah: false }))}
                onUbah={papan.refresh}
            />
            {!permintaan.length && edit && <p className="small">{p.reqNone}</p>}
            {buka && (
                <SlotSheet
                    key={`${buka.hari}-${buka.slot}-${buka.tambah}`}
                    hari={buka.hari}
                    slot={buka.slot}
                    lang={lang}
                    data={d}
                    semester={semester}
                    kini
                    aku={aku}
                    penuh
                    atur={{ tambah: buka.tambah, geser: (h) => geserPapan(h, senin || null, hariIni()) ?? 0 }}
                    onClose={() => setBuka(null)}
                    onUbah={papan.refresh}
                />
            )}
        </div>
    );
}
