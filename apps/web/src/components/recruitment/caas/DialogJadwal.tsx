/** Picking a session and asking for another (mockup 13, d-pilih and d-ubah). Seats are counts only, live; the server decides who was first. */
import { useId, useState } from "react";
import { jamServer } from "../../../lib/jam";
import type { Lang } from "../../../lib/kelas";
import { isFail, recPost } from "../../../lib/recruitment/client";
import { tanggalWib } from "../../../lib/recruitment/gates";
import { seatsLeft, slotTerkunci } from "../../../lib/recruitment/slots";
import type { CandidateSlotsStage, SlotSeat } from "../../../lib/recruitment/types";
import Dialog from "../../ui/Dialog";
import { REC } from "../recruitmentStrings";
import { S2 } from "../s2Strings";
import { tgl } from "../waktu";
import { CAAS } from "./caasStrings";

const wib = (iso: string) => tanggalWib(new Date(iso));
export const jamSlot = (s: { startsAt: string; endsAt: string }, lang: Lang) =>
    S2[lang].pick.hours(wib(s.startsAt).jam, wib(s.endsAt).jam);
export const hariSlot = (s: { startsAt: string }, lang: Lang) => tgl(wib(s.startsAt).tanggal, lang);
const sisa = (s: SlotSeat) => seatsLeft(s, s.taken);

function Kursi({
    lang,
    slots,
    pilih,
    milik,
    onPilih,
}: {
    lang: Lang;
    slots: SlotSeat[];
    pilih: number | null;
    milik?: number;
    onPilih(id: number): void;
}) {
    const t = CAAS[lang].jadwal;
    const id = useId();
    const hari = [...new Set(slots.map((s) => wib(s.startsAt).tanggal))].sort();
    return (
        <div className="rk-kursi">
            {hari.map((d) => (
                <section key={d} aria-labelledby={`${id}-${d}`}>
                    <h3 className="lbl" id={`${id}-${d}`}>
                        {tgl(d, lang)}
                    </h3>
                    <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(9rem,1fr))]">
                        {slots
                            .filter((s) => wib(s.startsAt).tanggal === d)
                            .map((s) => (
                                <button
                                    key={s.id}
                                    type="button"
                                    className="rk-kursi__s"
                                    aria-pressed={pilih === s.id}
                                    disabled={slotTerkunci(!sisa(s), milik === s.id)}
                                    onClick={() => onPilih(s.id)}
                                >
                                    <b>{s.room}</b>
                                    <span className="small">{jamSlot(s, lang)}</span>
                                    <span className="small">
                                        {milik === s.id
                                            ? S2[lang].pick.yours
                                            : sisa(s)
                                              ? t.kursi(sisa(s))
                                              : S2[lang].pick.full}
                                    </span>
                                </button>
                            ))}
                    </div>
                </section>
            ))}
        </div>
    );
}

type Isi = { lang: Lang; data: CandidateSlotsStage; onClose(): void; onBerubah(): void };

export function DialogPilih({ lang, data, onClose, onBerubah }: Isi) {
    const t = CAAS[lang].jadwal;
    const p = S2[lang].pick;
    const [id, setId] = useState<number | null>(null);
    const [galat, setGalat] = useState("");
    const [busy, setBusy] = useState(false);
    const s = data.slots.find((x) => x.id === id);
    // Its last seat went while they were still deciding: the live count says it before the button does.
    const habis = s && slotTerkunci(!sisa(s), false) && !busy ? t.habis(s.room) : "";

    async function ambil() {
        if (!s) return;
        setBusy(true);
        const r = await recPost<{ ok: true }>("slot-pick", { slotId: s.id });
        setBusy(false);
        onBerubah();
        if (!isFail(r)) {
            window.Toast?.show(t.milikmu(`${s.room}, ${hariSlot(s, lang)}`), "ok");
            return onClose();
        }
        if (r.kode === "sudah_pilih") return onClose();
        setId(null);
        setGalat(r.kode === "penuh" ? t.habis(s.room) : r.kode === "jendela_tutup" ? p.closed : p.pickFail);
    }
    return (
        <Dialog
            open
            onClose={onClose}
            size="wide"
            title={t.judulPilih(REC[lang].stage[data.stage])}
            sub={t.pilihSub}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onClose}>
                        {t.batal}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!s || !!habis || busy}
                        aria-busy={busy || undefined}
                        onClick={ambil}
                    >
                        {t.ambil}
                    </button>
                </>
            }
        >
            <Kursi
                lang={lang}
                slots={data.slots}
                pilih={id}
                onPilih={(x) => {
                    setId(x);
                    setGalat("");
                }}
            />
            {(habis || galat) && (
                <p className="fld__error" role="alert">
                    {habis || galat}
                </p>
            )}
        </Dialog>
    );
}

export function DialogUbah({ lang, data, onClose, onBerubah }: Isi) {
    const t = CAAS[lang].jadwal;
    const p = S2[lang].pick;
    const [ke, setKe] = useState<number | null>(null);
    const [alasan, setAlasan] = useState("");
    const [galat, setGalat] = useState("");
    const [busy, setBusy] = useState(false);
    const milik = data.slots.find((s) => s.id === data.mine?.slotId);

    async function kirim() {
        if (ke === null) return setGalat(t.kurangTujuan);
        if (alasan.trim().length < data.alasanMin) return setGalat(t.kurangAlasan(data.alasanMin));
        setBusy(true);
        const r = await recPost<{ ok: true }>("slot-change", { toSlot: ke, reason: alasan.trim() });
        setBusy(false);
        onBerubah();
        if (isFail(r)) return setGalat(r.kode === "penuh" ? p.penuh : p.sentFail);
        window.Toast?.show(t.terkirim, "ok");
        onClose();
    }
    return (
        <Dialog
            open
            onClose={onClose}
            size="wide"
            title={p.changeTitle}
            sub={milik && t.ubahSub(`${milik.room}, ${hariSlot(milik, lang)}`)}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onClose}>
                        {t.batal}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={busy}
                        aria-busy={busy || undefined}
                        onClick={kirim}
                    >
                        {t.kirim}
                    </button>
                </>
            }
        >
            <Kursi
                lang={lang}
                slots={data.slots.filter((s) => s === milik || Date.parse(s.startsAt) > jamServer())}
                pilih={ke}
                milik={milik?.id}
                onPilih={(x) => {
                    setKe(x);
                    setGalat("");
                }}
            />
            <div className="fld">
                <label htmlFor="rk-alasan">{t.alasan}</label>
                <span className="acts">
                    {p.reasons.map((r) => (
                        <button
                            key={r}
                            type="button"
                            className="chipbtn"
                            aria-pressed={alasan === r}
                            onClick={() => setAlasan(r)}
                        >
                            {r}
                        </button>
                    ))}
                </span>
                <textarea
                    id="rk-alasan"
                    rows={3}
                    maxLength={200}
                    value={alasan}
                    placeholder={t.alasanPh}
                    aria-describedby="rk-alasan-k"
                    onChange={(e) => setAlasan(e.target.value)}
                />
                <span className="small" id="rk-alasan-k">
                    {t.alasanIsi}
                </span>
            </div>
            {galat && (
                <p className="fld__error" role="alert">
                    {galat}
                </p>
            )}
        </Dialog>
    );
}
