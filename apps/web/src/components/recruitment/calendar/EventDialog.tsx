/**
 * One event of the Kalender: its name, what it is, the stage it belongs to, who sees it, its days, hours and place. It keeps what was typed
 * when a save fails, and says so when somebody else changed or deleted the event meanwhile. The caller sends (KalenderTab's `kirim`).
 */
import { useState } from "react";
import { WarningIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../lib/kelas";
import { bisaGeser } from "../../../lib/recruitment/calendar";
import {
    EVENT_KINDS,
    STAGES,
    type EventKind,
    type EventSaveRequest,
    type RecEvent,
    type StageKey,
} from "../../../lib/recruitment/types";
import { cekEvent } from "../../../lib/recruitment/validate";
import BelumDisimpan from "../../schedule/BelumDisimpan";
import Confirm from "../../ui/Confirm";
import Dialog from "../../ui/Dialog";
import Field from "../../ui/Field";
import { judulAcara, tempatAcara } from "../judul";
import { REC } from "../recruitmentStrings";
import { kapanAcara, rentangAcara } from "../waktu";
import type { Kirim } from "../panel/KalenderTab";
import { AC } from "./acaraStrings";

/** Kinds that start out internal: only the Panitia talk about them. */
const INTERNAL: readonly EventKind[] = ["pleno", "cutting", "review"];

const isian = (e: RecEvent | null, hariIni: string) => ({
    title: e?.title ?? "",
    kind: e?.kind ?? ("meeting" as EventKind),
    stage: e?.stage ?? null,
    startsOn: e?.startsOn ?? hariIni,
    endsOn: e?.endsOn ?? hariIni,
    berjam: e ? !!e.dayStart : true,
    dayStart: e?.dayStart ?? "18:30",
    dayEnd: e?.dayEnd ?? "21:00",
    place: e?.place ?? "",
    internal: e?.internal ?? false,
});

export default function EventDialog({
    lang,
    event,
    hariIni,
    kirim,
    onSelesai,
    onClose,
}: {
    lang: Lang;
    event: RecEvent | null;
    hariIni: string;
    kirim: Kirim;
    onSelesai(lama: RecEvent | null, kini: RecEvent | null): void;
    onClose(): void;
}) {
    const t = AC[lang],
        r = REC[lang];
    /** The version this edits; null makes a new event. */
    const [dasar, setDasar] = useState(event);
    const [isi, setIsi] = useState(() => isian(event, hariIni));
    const [salah, setSalah] = useState<string | null>(null);
    const [pesan, setPesan] = useState<{ teks: string; baru?: RecEvent } | null>(null);
    const [tanya, setTanya] = useState<"hapus" | "pergi" | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const ubah = (x: Partial<typeof isi>) => {
        setIsi({ ...isi, ...x });
        setSalah(null);
    };
    const kotor = JSON.stringify(isi) !== JSON.stringify(isian(dasar, hariIni));

    /** When it is now, and its place and readers when those are not what this dialog started from. */
    const beda = (kini: RecEvent) =>
        [
            kapanAcara(kini, lang),
            kini.place !== dasar?.place && (tempatAcara(kini.place, lang) || t.tanpaTempat),
            kini.internal !== dasar?.internal && (kini.internal ? t.jenis.internal : t.jenis.kandidat),
            kini.stage !== dasar?.stage && (kini.stage ? r.stage[kini.stage] : t.lain),
        ]
            .filter(Boolean)
            .join(", ");
    /** Sends, and says in the dialog why it did not go through. */
    async function jalankan(
        aksi: "event-save" | "event-delete",
        body: EventSaveRequest | { id: number; versi?: string },
        baru: RecEvent | null,
    ) {
        setSibuk(true);
        setPesan(null);
        const j = await kirim(aksi, body, dasar, baru);
        setSibuk(false);
        if (!j) return;
        if (j.ok) return onSelesai(dasar, j.event);
        if (j.kode === "berubah" || j.kode === "tidak_ditemukan") {
            const kini = (j.event as RecEvent | undefined) ?? null;
            setDasar(kini);
            return setPesan(kini ? { teks: t.berubah(kini.title, beda(kini)), baru: kini } : { teks: t.terhapus });
        }
        setPesan({
            teks:
                j.kode === "amplop_hak"
                    ? t.amplopHak
                    : j.kode === "amplop_lewat"
                      ? t.amplopLewat(Number(j.amplop))
                      : j.kode === "acara_dipakai"
                        ? t.dipakai(Number(j.hadir), Number(j.ruang))
                        : j.kode === "offline"
                          ? t.putus
                          : j.kode === "tanpa_hak"
                            ? t.tanpaHak
                            : t.gagal,
        });
    }

    async function simpan() {
        setTanya(null);
        const { berjam, dayStart, dayEnd, place, title, ...lain } = isi;
        const body: EventSaveRequest = {
            ...lain,
            ...(dasar && { id: dasar.id, versi: dasar.versi }),
            title: title.trim(),
            dayStart: berjam ? dayStart : null,
            dayEnd: berjam ? dayEnd : null,
            place: place.trim() || null,
            audience: event?.audience ?? "all",
            color: event?.color ?? null,
            // A new event leaves its gates to the server; one made again after a delete keeps its own.
            ...(event && { gates: event.gates }),
        };
        const cek = cekEvent(body);
        if (!cek.ok) return setSalah(cek.field);
        await jalankan("event-save", body, { ...body, id: 0, sort: 0 } as RecEvent);
    }

    const seg = (label: string, pilihan: readonly [string, boolean][], kini: boolean, set: (v: boolean) => void) => (
        <div className="seg" role="group" aria-label={label}>
            {pilihan.map(([nama, v]) => (
                <button key={nama} type="button" aria-pressed={kini === v} onClick={() => set(v)}>
                    {nama}
                </button>
            ))}
        </div>
    );

    return (
        <>
            <Dialog
                open
                onClose={onClose}
                tahan={() => {
                    if (sibuk) return true;
                    if (kotor) setTanya("pergi");
                    return kotor;
                }}
                title={event ? t.ubah : t.tambah}
                sub={event ? rentangAcara(event, lang) : t.langsung}
                lang={lang}
                actions={
                    <>
                        {dasar && (
                            <button
                                type="button"
                                className="btn btn--text-danger dlg__left"
                                disabled={sibuk}
                                onClick={() => setTanya("hapus")}
                            >
                                {t.hapus}
                            </button>
                        )}
                        <button
                            type="button"
                            className="btn"
                            disabled={sibuk}
                            onClick={() => (kotor ? setTanya("pergi") : onClose())}
                        >
                            {t.batal}
                        </button>
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={sibuk}
                            aria-busy={sibuk || undefined}
                            onClick={() => void simpan()}
                        >
                            {t.simpan}
                        </button>
                    </>
                }
            >
                <div className="pan-acara">
                    {pesan && (
                        <div className="gbanner gbanner--warn" role="alert">
                            <WarningIcon aria-hidden="true" />
                            <p>{pesan.teks}</p>
                            {pesan.baru && (
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    onClick={() => {
                                        setIsi(isian(pesan.baru!, hariIni));
                                        setPesan(null);
                                    }}
                                >
                                    {t.pakaiBaru}
                                </button>
                            )}
                        </div>
                    )}
                    <Field label={t.nama} error={salah === "title" ? t.salahNama : undefined}>
                        <input
                            value={isi.title}
                            maxLength={80}
                            placeholder={t.contoh}
                            autoComplete="off"
                            onChange={(e) => ubah({ title: e.target.value })}
                        />
                    </Field>
                    <div className="grid tablet:grid-cols-2 gap-3 items-start">
                        <Field label={t.acara}>
                            <select
                                value={isi.kind}
                                onChange={(e) => {
                                    const kind = e.target.value as EventKind;
                                    ubah({ kind, ...(INTERNAL.includes(kind) && { internal: true }) });
                                }}
                            >
                                {EVENT_KINDS.map((k) => (
                                    <option key={k} value={k}>
                                        {r.kind[k]}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label={t.tahap}>
                            <select
                                value={isi.stage ?? ""}
                                onChange={(e) => ubah({ stage: (e.target.value || null) as StageKey | null })}
                            >
                                <option value="">{t.tanpaTahap}</option>
                                {STAGES.map((s) => (
                                    <option key={s} value={s}>
                                        {r.stage[s]}
                                    </option>
                                ))}
                            </select>
                        </Field>
                    </div>
                    <div className="pan-grup">
                        <span className="lbl">{t.terlihat}</span>
                        {seg(
                            t.terlihat,
                            [
                                [t.untukKandidat, false],
                                [t.jenis.internal, true],
                            ],
                            isi.internal,
                            (internal) => ubah({ internal }),
                        )}
                        <p className="small">{isi.internal ? t.internalLihat : t.kandidatLihat}</p>
                    </div>
                    <div className="grid tablet:grid-cols-2 gap-3 items-start">
                        <Field label={t.dari} error={salah === "startsOn" ? t.salahDari : undefined}>
                            <input
                                type="date"
                                value={isi.startsOn}
                                onChange={(e) =>
                                    ubah({
                                        startsOn: e.target.value,
                                        ...(e.target.value > isi.endsOn && { endsOn: e.target.value }),
                                    })
                                }
                            />
                        </Field>
                        <Field label={t.sampai} error={salah === "endsOn" ? t.salahSampai : undefined}>
                            <input
                                type="date"
                                min={isi.startsOn}
                                value={isi.endsOn}
                                onChange={(e) => ubah({ endsOn: e.target.value })}
                            />
                        </Field>
                    </div>
                    <div className="pan-grup">
                        <span className="lbl">{t.jam}</span>
                        {seg(
                            t.jam,
                            [
                                [t.sepanjang, false],
                                [t.tertentu, true],
                            ],
                            isi.berjam,
                            (berjam) => ubah({ berjam }),
                        )}
                    </div>
                    {isi.berjam && (
                        <div className="grid tablet:grid-cols-2 gap-3 items-start">
                            <Field label={t.mulai} error={salah === "dayStart" ? t.salahJam : undefined}>
                                <input
                                    type="time"
                                    value={isi.dayStart}
                                    onChange={(e) => ubah({ dayStart: e.target.value })}
                                />
                            </Field>
                            <Field label={t.selesai} error={salah === "dayEnd" ? t.salahJam : undefined}>
                                <input
                                    type="time"
                                    value={isi.dayEnd}
                                    onChange={(e) => ubah({ dayEnd: e.target.value })}
                                />
                            </Field>
                        </div>
                    )}
                    <Field label={t.tempat}>
                        <input
                            value={isi.place}
                            maxLength={80}
                            placeholder={t.tempatContoh}
                            autoComplete="off"
                            onChange={(e) => ubah({ place: e.target.value })}
                        />
                    </Field>
                    {bisaGeser(isi.stage) && <p className="small">{t.masihGeser}</p>}
                </div>
            </Dialog>
            {tanya === "hapus" && dasar && (
                <Confirm
                    lang={lang}
                    title={t.hapusJudul}
                    body={t.hapusIsi(judulAcara(dasar, lang), dasar.gates.length > 0)}
                    no={t.batal}
                    yes={t.hapusYa}
                    danger
                    onNo={() => setTanya(null)}
                    onYes={() => {
                        setTanya(null);
                        void jalankan("event-delete", { id: dasar.id, versi: dasar.versi }, null);
                    }}
                />
            )}
            {tanya === "pergi" && (
                <BelumDisimpan
                    lang={lang}
                    body={t.belum(dasar ? judulAcara(dasar, lang) : t.acaraBaru)}
                    busy={sibuk}
                    onStay={() => setTanya(null)}
                    onDiscard={onClose}
                    onSave={() => void simpan()}
                />
            )}
        </>
    );
}
