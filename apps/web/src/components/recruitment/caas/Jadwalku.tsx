/** Jadwalku: one row for every stage with a session, picked or given, and for a makeup offer. The server decides what may be done; the row only says it. */
import { useState, type ReactNode } from "react";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import { jamServer } from "../../../lib/clock";
import type { Lang } from "../../../lib/language";
import { isFail, recPost } from "../../../lib/recruitment/client";
import { tanggalWib } from "../../../lib/recruitment/gates";
import type { MakeupOffer } from "../../../lib/recruitment/interview/makeup-client";
import { perubahanTerkunci, tutupTampil } from "../../../lib/recruitment/slots";
import type { CandidateSlotsStage, StageKey } from "../../../lib/recruitment/types";
import Badge from "../../ui/Badge";
import Confirm from "../../ui/Confirm";
import { MK } from "../makeupStrings";
import { REC } from "../recruitmentStrings";
import { S2 } from "../s2Strings";
import { tgl } from "../waktu";
import { CAAS } from "./caasStrings";
import { DialogPilih, DialogUbah, hariSlot, jamSlot } from "./DialogJadwal";

const wib = (iso: string) => tanggalWib(new Date(iso));
const titik = (iso: string, lang: Lang) => `${tgl(wib(iso).tanggal, lang)} · ${wib(iso).jam}`;

function Baris({
    judul,
    rinci,
    catat,
    children,
}: {
    judul: string;
    rinci: ReactNode;
    catat?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <li>
            <span className="rk-baris__k" aria-hidden="true">
                <CalendarBlankIcon />
            </span>
            <div className="grid gap-0.5 min-w-0">
                <b>{judul}</b>
                <span className="small">{rinci}</span>
                {catat}
            </div>
            {children && <span className="rk-baris__a">{children}</span>}
        </li>
    );
}

function BarisTahap({
    lang,
    data,
    hariIni,
    buka,
    onBerubah,
}: {
    lang: Lang;
    data: CandidateSlotsStage;
    hariIni: string;
    buka(d: "pilih" | "ubah"): void;
    onBerubah(): void;
}) {
    const t = CAAS[lang].jadwal;
    const p = S2[lang].pick;
    const [busy, setBusy] = useState(false);
    const judul = REC[lang].stage[data.stage];
    const slot = (id: number | null | undefined) => data.slots.find((s) => s.id === id);
    const milik = slot(data.mine?.slotId);
    const w = data.window;

    if (!milik) {
        // The server lists a stage without a seat only while it has a Pilih Jadwal.
        if (!w) return null;
        const lewat = jamServer() >= Date.parse(w.closesAt);
        return (
            <Baris
                judul={judul}
                rinci={
                    lewat
                        ? p.closed
                        : t.dibuka(titik(w.opensAt, lang), titik(tutupTampil(w.closesAt).toISOString(), lang))
                }
            >
                {w.open ? (
                    <button type="button" className="btn btn--small btn--primary" onClick={() => buka("pilih")}>
                        {p.btn}
                    </button>
                ) : (
                    !lewat && <Badge tone="muted">{t.belum}</Badge>
                )}
            </Baris>
        );
    }

    async function tarik() {
        setBusy(true);
        const r = await recPost<{ ok: true }>("slot-change", { withdraw: true, stage: data.stage });
        setBusy(false);
        window.Toast?.show(isFail(r) ? p.sentFail : p.withdrawn, isFail(r) ? "danger" : undefined);
        onBerubah();
    }
    const via = data.mine!.via;
    const ubah = data.change;
    const ke = slot(ubah?.toSlot);
    const hari = wib(milik.startsAt).tanggal;
    const usai = data.hadir || hari < hariIni;
    const tutup = perubahanTerkunci(!data.canChange);
    let catat: ReactNode;
    if (ubah?.status === "open")
        catat = (
            <span className="rk-catat" role="status">
                <b>{p.pending}</b>
                <span>{p.pendingLine(ke ? `${ke.room}, ${hariSlot(ke, lang)}` : "?", ubah.reason)}</span>
            </span>
        );
    else if (!usai && ubah?.status === "approved")
        catat = (
            <span className="rk-catat" data-nada="ok" role="status">
                <b>{p.approved}</b>
                <span>{p.approvedBody(`${milik.room}, ${hariSlot(milik, lang)}`)}</span>
            </span>
        );
    else if (!usai && ubah?.status === "declined")
        catat = (
            <span className="rk-catat" data-nada="warn" role="status">
                <b>{p.declined}</b>
                <span>{ubah.note || p.declinedBody}</span>
            </span>
        );
    return (
        <Baris
            judul={judul}
            rinci={
                <>
                    {`${hariSlot(milik, lang)} · ${jamSlot(milik, lang)} · ${milik.room} · ${via === "self" ? t.sendiri : via === "auto" ? t.auto : t.panitia}`}
                    {!usai && data.tata && (
                        <>
                            <br />
                            {t.tata(data.tata)}
                        </>
                    )}
                    {!usai && tutup && data.changeUntil && (
                        <>
                            <br />
                            {p.afterCutoff(tgl(wib(data.changeUntil).tanggal, lang))}
                        </>
                    )}
                </>
            }
            catat={catat}
        >
            <Tanda lang={lang} hadir={!!data.hadir} malamIni={hari === hariIni} />
            {ubah?.status === "open" ? (
                <button type="button" className="btn btn--small" disabled={busy} onClick={tarik}>
                    {p.withdraw}
                </button>
            ) : (
                !usai &&
                !tutup && (
                    <button type="button" className="btn btn--small" onClick={() => buka("ubah")}>
                        {p.ask}
                    </button>
                )
            )}
        </Baris>
    );
}

const Tanda = ({ lang, hadir, malamIni }: { lang: Lang; hadir: boolean; malamIni: boolean }) =>
    hadir ? (
        <Badge tone="ok">{CAAS[lang].jadwal.hadir}</Badge>
    ) : malamIni ? (
        <Badge tone="accent">{CAAS[lang].jadwal.malamIni}</Badge>
    ) : null;

function BarisSusulan({
    lang,
    o,
    hadir,
    hariIni,
    onBerubah,
}: {
    lang: Lang;
    o: MakeupOffer;
    hadir: boolean;
    hariIni: string;
    onBerubah(): void;
}) {
    const mk = MK(lang);
    const t = mk.caas;
    const [tanya, setTanya] = useState(false);
    const [busy, setBusy] = useState(false);
    const tahap = mk.stage[o.stage];
    const batas = o.deadline ? wib(o.deadline) : null;

    async function jawab(ans: "ikut" | "tidak") {
        setBusy(true);
        const r = await recPost<{ ok: true }>("ms-answer", { stage: o.stage, ans });
        setBusy(false);
        setTanya(false);
        if (isFail(r))
            window.Toast?.show(
                r.kode === "lewat_batas" ? t.late : r.kode === "sudah_dijawab" ? t.done : t.fail,
                "danger",
            );
        else window.Toast?.show(t.sent);
        onBerubah();
    }
    const lewat = o.via && t.byPanitia(mk.via[o.via as "line"]);
    const isi =
        o.state === "mundur"
            ? [t.outTitle, o.unanswered ? t.outLate : t.outDeclined, t.outBody]
            : o.seat
              ? [
                    t.seatTitle,
                    `${hariSlot(o.seat, lang)} · ${jamSlot(o.seat, lang)} · ${o.seat.room}`,
                    t.seatBody,
                    lewat,
                ]
              : o.state === "tawar"
                ? [
                      t.offerTitle,
                      o.day && batas
                          ? t.offerBody(
                                tgl(o.day, lang),
                                o.from ?? "",
                                o.to ?? "",
                                `${tgl(batas.tanggal, lang)}, ${batas.jam}`,
                            )
                          : "",
                  ]
                : [t.joinedTitle, t.joinedBody, lewat];
    return (
        <Baris
            judul={t.eyebrow(tahap)}
            rinci={isi[0]}
            catat={
                <span className="rk-catat" data-nada={o.state === "tawar" ? "warn" : undefined}>
                    {isi
                        .slice(1)
                        .filter(Boolean)
                        .map((x) => (
                            <span key={x as string}>{x}</span>
                        ))}
                </span>
            }
        >
            {o.seat && <Tanda lang={lang} hadir={hadir} malamIni={wib(o.seat.startsAt).tanggal === hariIni} />}
            {o.state === "tawar" && (
                <>
                    <button type="button" className="btn btn--small" disabled={busy} onClick={() => setTanya(true)}>
                        {t.decline}
                    </button>
                    <button
                        type="button"
                        className="btn btn--small btn--primary"
                        disabled={busy}
                        onClick={() => jawab("ikut")}
                    >
                        {t.join}
                    </button>
                </>
            )}
            {tanya && (
                <Confirm
                    title={t.askTitle(tahap)}
                    body={t.askBody}
                    no={t.cancel}
                    yes={t.askYes}
                    danger
                    busy={busy}
                    onYes={() => jawab("tidak")}
                    onNo={() => setTanya(false)}
                    lang={lang}
                />
            )}
        </Baris>
    );
}

/** `pilih` opens the choice of that stage at once (the button on Ringkasan). */
export default function Jadwalku({
    lang,
    tahap,
    susulan,
    hariIni,
    pilih,
    onPilih,
    onBerubah,
}: {
    lang: Lang;
    tahap: CandidateSlotsStage[];
    susulan: MakeupOffer[];
    hariIni: string;
    pilih: StageKey | null;
    onPilih(s: StageKey | null): void;
    onBerubah(): void;
}) {
    const t = CAAS[lang].jadwal;
    const [ubah, setUbah] = useState<StageKey | null>(null);
    const dipilih = tahap.find((x) => x.stage === pilih);
    const diubah = tahap.find((x) => x.stage === ubah);
    const kosong = !tahap.length && !susulan.length;
    return (
        <section className="card" aria-labelledby="jw-h">
            <div className="card__head">
                <div>
                    <h2 id="jw-h">{CAAS[lang].tab.jadwal}</h2>
                    {!kosong && <p className="small">{t.isi}</p>}
                </div>
            </div>
            {kosong ? (
                <p className="small">{t.kosong}</p>
            ) : (
                <ul className="rk-baris">
                    {susulan.map((o) => (
                        <BarisSusulan
                            key={`s-${o.stage}`}
                            lang={lang}
                            o={o}
                            hadir={tahap.some((x) => x.stage === o.stage && x.hadir)}
                            hariIni={hariIni}
                            onBerubah={onBerubah}
                        />
                    ))}
                    {/* A makeup seat is told by its own row above. */}
                    {tahap
                        .filter((x) => !susulan.some((o) => o.seat && o.stage === x.stage))
                        .map((x) => (
                            <BarisTahap
                                key={x.stage}
                                lang={lang}
                                data={x}
                                hariIni={hariIni}
                                buka={(d) => (d === "pilih" ? onPilih(x.stage) : setUbah(x.stage))}
                                onBerubah={onBerubah}
                            />
                        ))}
                </ul>
            )}
            {dipilih?.window?.open && !dipilih.mine && (
                <DialogPilih lang={lang} data={dipilih} onClose={() => onPilih(null)} onBerubah={onBerubah} />
            )}
            {diubah?.mine && (
                <DialogUbah lang={lang} data={diubah} onClose={() => setUbah(null)} onBerubah={onBerubah} />
            )}
        </section>
    );
}
