/**
 * The panel's Kalender (mockup 14-panel): the month or the agenda, what comes next, and for whoever may change it the dialog and the drag.
 * Every change is one request. A stage that has begun is asked about first (the server answers `perlu_konfirmasi`, with the sealed envelopes
 * that move along), an older version than the server's is refused with `berubah`, and a change can be taken back with Urungkan.
 */
import { useEffect, useState } from "react";
import { CaretLeftIcon, CaretRightIcon, PencilSimpleIcon, PlusIcon } from "@phosphor-icons/react";
import { localeOf } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { bisaGeser } from "../../../lib/recruitment/calendar";
import { isFail, recPost, type RecFail } from "../../../lib/recruitment/client";
import { STAGES, type EventResponse, type EventSaveRequest, type RecEvent } from "../../../lib/recruitment/types";
import { geserBulan } from "../../../lib/tp-kalender";
import Confirm from "../../v2/Confirm";
import { AC } from "../calendar/acaraStrings";
import Bulan, { warnaAcara } from "../calendar/Bulan";
import EventDialog from "../calendar/EventDialog";
import { judulAcara, tempatAcara } from "../judul";
import { REC } from "../recruitmentStrings";
import { jamAcara, kapanAcara, rentangAcara, tgl } from "../waktu";
import { Paged } from "../../ui/Pager";

type Aksi = "event-save" | "event-move" | "event-delete";
/** Sends a change; null when the person backed out of it. */
export type Kirim = (
    aksi: Aksi,
    body: object,
    lama: RecEvent | null,
    baru: RecEvent | null,
) => Promise<EventResponse | RecFail | null>;

/** What makes the event again: everything but what the server gives it. */
const badan = ({ id: _i, versi: _v, sort: _s, ...isi }: RecEvent): EventSaveRequest => isi;

function Daftar({
    lang,
    events,
    hariIni,
    onUbah,
}: {
    lang: Lang;
    events: readonly RecEvent[];
    hariIni: string;
    onUbah?: (e: RecEvent) => void;
}) {
    const t = AC[lang],
        waktu = (iso: string, o: Intl.DateTimeFormatOptions) =>
            new Date(`${iso}T00:00:00Z`).toLocaleDateString(localeOf(lang), { ...o, timeZone: "UTC" });
    return (
        <Paged items={events} id="rec-agenda" size={10} lang={lang}>
            {(hal) => (
                <ol className="rk-agenda">
                    {hal.map((e) => (
                        <li key={e.id} data-k={warnaAcara(e)} data-lewat={e.endsOn < hariIni ? "" : undefined}>
                            <span className="rk-agenda__d">
                                <b>{Number(e.startsOn.slice(8))}</b>
                                <span>{waktu(e.startsOn, { month: "short" })}</span>
                            </span>
                            <span>
                                <b>{judulAcara(e, lang)}</b>
                                <span className="small">
                                    {[
                                        e.endsOn !== e.startsOn
                                            ? REC[lang].time.until(tgl(e.endsOn, lang))
                                            : waktu(e.startsOn, { weekday: "long" }),
                                        e.dayStart && jamAcara(e, lang),
                                        tempatAcara(e.place, lang),
                                        e.internal && t.internal,
                                        bisaGeser(e.stage) && t.geser,
                                    ]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </span>
                            </span>
                            {onUbah && (
                                <button
                                    type="button"
                                    className="icon-btn icon-btn--sm"
                                    aria-label={t.ubahIni(judulAcara(e, lang))}
                                    onClick={() => onUbah(e)}
                                >
                                    <PencilSimpleIcon aria-hidden="true" />
                                </button>
                            )}
                        </li>
                    ))}
                </ol>
            )}
        </Paged>
    );
}

export default function KalenderTab({
    lang,
    events,
    hariIni,
    canEdit,
    refresh,
}: {
    lang: Lang;
    events: RecEvent[];
    hariIni: string;
    canEdit: boolean;
    refresh: () => void;
}) {
    const t = AC[lang];
    const [bulan, setBulan] = useState(hariIni.slice(0, 7));
    const [agenda, setAgenda] = useState(false);
    const [hari, setHari] = useState<string | null>(null);
    const [edit, setEdit] = useState<RecEvent | "baru" | null>(null);
    const [tanya, setTanya] = useState<{
        lama: RecEvent | null;
        baru: RecEvent | null;
        amplop: number;
        jawab(ya: boolean): void;
    } | null>(null);
    // A dropped bar stays where it was dropped until the calendar comes back with it.
    const [jatuh, setJatuh] = useState<RecEvent | null>(null);
    const [sibuk, setSibuk] = useState(false);
    useEffect(
        () => setJatuh((j) => (j && events.some((e) => e.id === j.id && (e.versi ?? "") < (j.versi ?? "")) ? j : null)),
        [events],
    );
    const tampil = events.map((e) => (e.id === jatuh?.id ? jatuh : e));
    const urut = [...tampil].sort((a, b) =>
        a.startsOn === b.startsOn ? a.sort - b.sort : a.startsOn < b.startsOn ? -1 : 1,
    );

    const kirim: Kirim = async (aksi, body, lama, baru) => {
        const r = await recPost<EventResponse>(aksi, body);
        if (!isFail(r) || r.kode !== "perlu_konfirmasi") return r;
        const ya = await new Promise<boolean>((jawab) =>
            setTanya({ lama, baru, amplop: Number(r.amplop ?? 0), jawab }),
        );
        setTanya(null);
        return ya ? recPost<EventResponse>(aksi, { ...body, confirm: true }) : null;
    };
    /** Outside the dialog a refusal is a toast; `telat` is its text for a change somebody made meanwhile. */
    const tolak = (r: RecFail, e: RecEvent, telat = t.berubahSeret) => {
        const kini = r.event as RecEvent | null | undefined,
            didahului = r.kode === "berubah" || r.kode === "tidak_ditemukan";
        const teks = didahului
            ? kini
                ? telat(judulAcara(kini, lang), kapanAcara(kini, lang))
                : t.terhapusSeret
            : r.kode === "amplop_hak"
              ? t.amplopHak
              : r.kode === "amplop_lewat"
                ? t.amplopLewat(Number(r.amplop))
                : r.kode === "acara_dipakai"
                  ? t.dipakai(Number(r.hadir), Number(r.ruang))
                  : r.kode === "offline"
                    ? t.putus
                    : r.kode === "tanpa_hak"
                      ? t.tanpaHak
                      : t.gagal;
        window.Toast?.show(teks, didahului || r.kode === "amplop_lewat" ? "warn" : "danger");
        if (e.id) refresh();
    };
    /** It went through: say so, with the way back. `lama` null means a new event, `kini` null a deleted one. */
    function selesai(pesan: string, lama: RecEvent | null, kini: RecEvent | null) {
        refresh();
        const urungkan = async () => {
            const r = await recPost<EventResponse>("event-save", {
                ...badan(lama!),
                ...(kini ? { id: kini.id, versi: kini.versi } : { dulu: { id: lama!.id, sort: lama!.sort } }),
                confirm: true,
            });
            if (isFail(r)) return tolak(r, lama!, t.batalTelat);
            refresh();
            window.Toast?.show(t.dibatalkan, "ok");
        };
        window.Toast?.show(pesan, "ok", lama ? { undo: () => void urungkan() } : undefined);
    }
    async function pindah(e: RecEvent, startsOn: string, endsOn: string) {
        const baru = { ...e, startsOn, endsOn };
        setJatuh(baru);
        setSibuk(true);
        const r = await kirim("event-move", { id: e.id, versi: e.versi, startsOn, endsOn }, e, baru);
        setSibuk(false);
        // The answer carries the new version, so the next drag need not wait for the calendar.
        setJatuh(r?.ok ? r.event : null);
        if (r?.ok)
            return selesai(
                (e.internal ? t.pindahInternal : t.pindah)(judulAcara(e, lang), rentangAcara(baru, lang)),
                e,
                r.event,
            );
        if (r) tolak(r, e);
    }

    const buka = canEdit ? (e: RecEvent) => void (sibuk || setEdit(e)) : undefined;
    const nanti = urut
        .filter((e) => (hari ? e.startsOn <= hari && hari <= e.endsOn : e.endsOn >= hariIni))
        .slice(0, hari ? undefined : 6);
    const kelompok = [...STAGES, null]
        .map((s) => [s, urut.filter((e) => e.stage === s)] as const)
        .filter(([, isi]) => isi.length);
    const sekarang = hariIni.slice(0, 7);

    return (
        <div className="v2">
            <div className="pan-kal" data-agenda={agenda ? "" : undefined}>
                <section className="card" aria-labelledby="pan-kal-h">
                    <div className="card__head">
                        <div>
                            <h2 id="pan-kal-h" aria-live="polite">
                                {agenda
                                    ? t.agenda
                                    : new Date(`${bulan}-01T00:00:00Z`).toLocaleDateString(localeOf(lang), {
                                          month: "long",
                                          year: "numeric",
                                          timeZone: "UTC",
                                      })}
                            </h2>
                            {canEdit ? (
                                !agenda && <p className="small max-tablet:hidden">{t.bantu}</p>
                            ) : (
                                <p className="small">{t.baca}</p>
                            )}
                        </div>
                        <span className="acts">
                            {!agenda && bulan !== sekarang && (
                                <button type="button" className="btn btn--ghost" onClick={() => setBulan(sekarang)}>
                                    {t.bulanIni}
                                </button>
                            )}
                            {!agenda && (
                                <>
                                    <button
                                        type="button"
                                        className="icon-btn"
                                        aria-label={t.sebelum}
                                        onClick={() => setBulan(geserBulan(bulan, -1))}
                                    >
                                        <CaretLeftIcon aria-hidden="true" />
                                    </button>
                                    <button
                                        type="button"
                                        className="icon-btn"
                                        aria-label={t.sesudah}
                                        onClick={() => setBulan(geserBulan(bulan, 1))}
                                    >
                                        <CaretRightIcon aria-hidden="true" />
                                    </button>
                                </>
                            )}
                            <span className="seg" role="group" aria-label={t.tampilan}>
                                <button type="button" aria-pressed={!agenda} onClick={() => setAgenda(false)}>
                                    {t.bulan}
                                </button>
                                <button type="button" aria-pressed={agenda} onClick={() => setAgenda(true)}>
                                    {t.agenda}
                                </button>
                            </span>
                            {canEdit && (
                                <button type="button" className="btn btn--primary" onClick={() => setEdit("baru")}>
                                    <PlusIcon aria-hidden="true" />
                                    {t.tambah}
                                </button>
                            )}
                        </span>
                    </div>
                    {agenda ? (
                        <div className="pan-agenda">
                            {kelompok.map(([s, isi]) => (
                                <section key={s ?? "lain"}>
                                    <h3>{s ? REC[lang].stage[s] : t.lain}</h3>
                                    <Daftar lang={lang} events={isi} hariIni={hariIni} onUbah={buka} />
                                </section>
                            ))}
                            {!kelompok.length && <p className="small">{t.kosong}</p>}
                        </div>
                    ) : (
                        <Bulan
                            lang={lang}
                            events={tampil}
                            bulan={bulan}
                            hariIni={hariIni}
                            pilih={hari}
                            onPilih={setHari}
                            bisa={canEdit}
                            sibuk={sibuk}
                            onBuka={(e) => buka?.(e)}
                            onGeser={(e, a, b) => void pindah(e, a, b)}
                        />
                    )}
                </section>
                {!agenda && (
                    <section className="card pan-daftar" aria-labelledby="pan-nanti-h">
                        <div className="card__head">
                            <h2 id="pan-nanti-h" aria-live="polite">
                                {hari ? tgl(hari, lang) : t.berikutnya}
                            </h2>
                            {hari && (
                                <button type="button" className="btn btn--small" onClick={() => setHari(null)}>
                                    {t.lihatBerikutnya}
                                </button>
                            )}
                        </div>
                        {nanti.length ? (
                            <Daftar lang={lang} events={nanti} hariIni={hariIni} onUbah={buka} />
                        ) : (
                            <p className="small">{hari ? t.kosongHari : t.kosong}</p>
                        )}
                    </section>
                )}
            </div>
            {edit && (
                <EventDialog
                    key={edit === "baru" ? 0 : edit.id}
                    lang={lang}
                    event={edit === "baru" ? null : edit}
                    hariIni={hariIni}
                    kirim={kirim}
                    onClose={() => {
                        setEdit(null);
                        // Whatever refused it, the calendar behind may be older than the server's.
                        refresh();
                    }}
                    onSelesai={(lama, kini) => {
                        setEdit(null);
                        selesai(
                            kini ? t.tersimpan(judulAcara(kini, lang)) : t.dihapus(judulAcara(lama!, lang)),
                            lama,
                            kini,
                        );
                    }}
                />
            )}
            {tanya && (
                <Confirm
                    lang={lang}
                    title={t.sudahMulai}
                    body={[
                        t.mulaiIsi(
                            (tanya.lama ?? tanya.baru)?.stage
                                ? REC[lang].stage[(tanya.lama ?? tanya.baru)!.stage!]
                                : t.tahapIni,
                            judulAcara((tanya.lama ?? tanya.baru)!, lang),
                        ),
                        tanya.lama &&
                            tanya.baru &&
                            kapanAcara(tanya.lama, lang) !== kapanAcara(tanya.baru, lang) &&
                            t.dariKe(kapanAcara(tanya.lama, lang), kapanAcara(tanya.baru, lang)),
                        tanya.amplop > 0 && t.amplop(tanya.amplop),
                    ]
                        .filter(Boolean)
                        .join(" ")}
                    no={t.batal}
                    yes={tanya.baru ? t.tetap : t.tetapHapus}
                    danger={!tanya.baru}
                    onNo={() => tanya.jawab(false)}
                    onYes={() => tanya.jawab(true)}
                />
            )}
        </div>
    );
}
