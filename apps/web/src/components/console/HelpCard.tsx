/**
 * Help between assistants on the Konsol home, from GET /api/session/penugasan: requests to me, offers I may confirm,
 * and today's slots with an excused Asisten or an open group, where Saya Bantu sends a Sukarela offer.
 */
import { useState } from "react";
import { HandHeartIcon, HandWavingIcon } from "@phosphor-icons/react";
import Dialog from "../ui/Dialog";
import { dict, getJson, postJson, tanggalPanjang } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import { SESI_CAP_MENIT, SLOT_MULAI } from "../../lib/schedule/timetable";
import { menitWib } from "../../lib/clock";
import { hariLabel, kelasLabel, kelompokLabel, slotLabel } from "../../lib/labels";
import type { Kelas, Lang } from "../../lib/language";
import type { TugasInfo } from "../../lib/schedule/week";
import { menitDariJam } from "../../lib/session/start-rules";
import { kunciBantu } from "../../lib/ignored";
import Baris from "./home/Baris";

const B = dict({
    id: {
        needLine: (slot: number) => `Slot ${slot} hari ini butuh bantuan`,
        mineLine: (slot: number) => `Tawaranmu untuk slot ${slot}`,
        izin: (who: string) => `${who} izin, belum ada pengganti.`,
        short: (n: number) => (n === 1 ? "1 kelompok belum punya asisten." : `${n} kelompok belum punya asisten.`),
        help: "Saya Bantu",
        pending: "Menunggu konfirmasi dari asisten slot atau Pengelola",
        accepted: (shift: number) =>
            `Kamu ikut mengajar sebagai Sukarela. Centang Shift ${shift} di SeeLabs Input Jaga.`,
        declined: (who: string) => `${who} menolak tawaranmu.`,
        withdraw: "Batalkan",
        withdrawn: "Tawaran dibatalkan.",
        askTitle: "Bantu Slot Ini?",
        askBullets: (shift: number) => [
            "Asisten slot ini atau Pengelola mengonfirmasi dulu.",
            "Setelah dikonfirmasi, kamu bisa dipasangkan ke kelompok dan menilai.",
            "Bayarannya sama: satu kelompok yang kamu nilai satu satuan.",
            `Di SeeLabs, centang Shift ${shift} di Input Jaga atau minta token, supaya kelompoknya muncul.`,
        ],
        send: "Kirim Tawaran",
        sent: "Tawaran terkirim ke asisten slot dan Pengelola.",
        cancel: "Batal",
        reqLine: (who: string, g: string) => `${who} memintamu menggantikan di ${g}`,
        offerLine: (who: string) => `${who} menawarkan bantuan`,
        accept: "Terima",
        decline: "Tolak",
        acceptedToast: "Diterima. Jadwal hari ini ikut berubah.",
        declinedToast: "Ditolak.",
        fail: "Tidak bisa sekarang. Coba lagi.",
    },
    en: {
        needLine: (slot: number) => `Slot ${slot} needs help today`,
        mineLine: (slot: number) => `Your offer for slot ${slot}`,
        izin: (who: string) => `${who} is excused, no cover yet.`,
        short: (n: number) => (n === 1 ? "1 group has no assistant." : `${n} groups have no assistant.`),
        help: "I'll Help",
        pending: "Waiting for the slot's assistant or a Manager to confirm",
        accepted: (shift: number) => `You're teaching as a Volunteer. Tick Shift ${shift} in SeeLabs Input Jaga.`,
        declined: (who: string) => `${who} declined your offer.`,
        withdraw: "Withdraw",
        withdrawn: "Offer withdrawn.",
        askTitle: "Help in This Slot?",
        askBullets: (shift: number) => [
            "The slot's assistant or a Manager confirms first.",
            "Once confirmed, you can be paired with a group and score it.",
            "Same pay: each group you score is one unit.",
            `In SeeLabs, tick Shift ${shift} in Input Jaga or ask for a token, so the groups show up.`,
        ],
        send: "Send the Offer",
        sent: "Offer sent to the slot's assistants and the Managers.",
        cancel: "Cancel",
        reqLine: (who: string, g: string) => `${who} asks you to cover ${g}`,
        offerLine: (who: string) => `${who} offers to help`,
        accept: "Accept",
        decline: "Decline",
        acceptedToast: "Accepted. Today's schedule follows.",
        declinedToast: "Declined.",
        fail: "Not possible right now. Try again.",
    },
});

interface SlotBantu {
    jadwalId: number;
    hari: number;
    slot: number;
    kelas: Kelas;
    tanggal: string;
    kosong: number[];
    izin: { kode: string; nim: string; status: string }[];
    saya: "diminta" | "diterima" | "ditolak" | null;
    oleh: string | null;
}
type Konteks = { jadwalId: number; hari: number; slot: number; tanggal: string };
interface Penugasan {
    hariIni: string;
    bantu: SlotBantu[];
    permintaan: (TugasInfo & Konteks)[];
    tawaran: (TugasInfo & Konteks)[];
    milikku: (TugasInfo & Konteks)[];
}

/** The offers and requests, polled once for the whole Konsol home. */
export function useBantuan() {
    return usePoll(
        () =>
            getJson<{ ok: boolean } & Penugasan>("/api/session/penugasan").then((d) =>
                // A slot that is over calls for no one new; an offer already made can still be answered, so it is recorded.
                d.ok
                    ? {
                          ...d,
                          bantu: d.bantu.filter(
                              (r) => r.saya !== null || menitWib() < menitDariJam(SLOT_MULAI[r.slot]!) + SESI_CAP_MENIT,
                          ),
                      }
                    : null,
            ),
        60_000,
        true,
        ["jadwal", "tim"],
    );
}

export function jumlahBantuan(d: Penugasan | null | undefined): number {
    return d ? d.bantu.length + d.permintaan.length + d.tawaran.length : 0;
}
const kunciSlot = (r: SlotBantu) => kunciBantu(r.jadwalId, r.tanggal, r.saya);
/** Every row's key, as drawn. A request or an offer cannot be put aside: a colleague waits for Terima or Tolak. */
export const kunciBantuan = (d: Penugasan | null | undefined) => ({
    wajib: [...(d?.permintaan ?? []).map((x) => `minta:${x.id}`), ...(d?.tawaran ?? []).map((x) => `tawar:${x.id}`)],
    bebas: (d?.bantu ?? []).map(kunciSlot),
});

/** The help as rows of "Menunggumu": requests to me, offers to confirm, then slots short of an Asisten. */
export default function HelpRows({
    lang,
    nama,
    poll,
    onChanged,
}: {
    lang: Lang;
    /** "Full Name (CODE)" for a NIM. */
    nama: (nim: string | null) => string;
    poll: ReturnType<typeof useBantuan>;
    onChanged: () => void;
}) {
    const t = B[lang];
    const [ask, setAsk] = useState<SlotBantu | null>(null);
    const [busy, setBusy] = useState(false);
    const d = poll.data;
    if (!d || jumlahBantuan(d) === 0) return null;
    const when = (x: Konteks) => `${tanggalPanjang(x.tanggal, lang)} · ${slotLabel(x.slot)} · ${SLOT_MULAI[x.slot]}`;

    async function kirim(body: Record<string, unknown>, ok?: string) {
        setBusy(true);
        try {
            const r = await postJson<{ ok: boolean }>("/api/session/penugasan", body);
            if (!r.ok) throw new Error();
            if (ok) window.Toast?.show(ok, "ok");
            poll.refresh();
            onChanged();
            return true;
        } catch {
            window.Toast?.show(t.fail, "danger");
            return false;
        } finally {
            setBusy(false);
        }
    }

    const answer = (aksi: "jawab" | "konfirmasi", id: number) => (
        <>
            <button
                type="button"
                className="btn btn--small btn--primary"
                disabled={busy}
                onClick={() => void kirim({ aksi, id, terima: true }, t.acceptedToast)}
            >
                {t.accept}
            </button>
            <button
                type="button"
                className="btn btn--small"
                disabled={busy}
                onClick={() => void kirim({ aksi, id, terima: false }, t.declinedToast)}
            >
                {t.decline}
            </button>
        </>
    );

    return (
        <>
            {d.permintaan.map((x) => (
                <Baris
                    key={`p${x.id}`}
                    kunci={`minta:${x.id}`}
                    wajib
                    Icon={HandWavingIcon}
                    judul={t.reqLine(nama(x.dimintaOleh), kelompokLabel(x.kelompokNomor ?? 1, lang))}
                    sub={when(x)}
                >
                    {answer("jawab", x.id)}
                </Baris>
            ))}
            {d.tawaran.map((x) => (
                <Baris
                    key={`t${x.id}`}
                    kunci={`tawar:${x.id}`}
                    wajib
                    Icon={HandWavingIcon}
                    judul={t.offerLine(nama(x.nim))}
                    sub={when(x)}
                >
                    {answer("konfirmasi", x.id)}
                </Baris>
            ))}
            {d.bantu.map((r) => {
                const mine = d.milikku.find((m) => m.jadwalId === r.jadwalId);
                const isi =
                    r.saya === "diminta"
                        ? t.pending
                        : r.saya === "diterima"
                          ? t.accepted(r.slot)
                          : r.saya === "ditolak"
                            ? t.declined(nama(r.oleh))
                            : r.izin.length
                              ? t.izin(r.izin.map((x) => nama(x.nim)).join(", "))
                              : t.short(r.kosong.length);
                return (
                    <Baris
                        key={`b${r.jadwalId}`}
                        kunci={kunciSlot(r)}
                        Icon={HandHeartIcon}
                        info
                        judul={r.saya ? t.mineLine(r.slot) : t.needLine(r.slot)}
                        sub={`${SLOT_MULAI[r.slot]} · ${kelasLabel(r.kelas, lang)}. ${isi}`}
                    >
                        {r.saya === "diminta" && mine ? (
                            <button
                                type="button"
                                className="btn btn--small"
                                disabled={busy}
                                onClick={() => void kirim({ aksi: "batal", id: mine.id }, t.withdrawn)}
                            >
                                {t.withdraw}
                            </button>
                        ) : r.saya === null ? (
                            <button type="button" className="btn btn--small" onClick={() => setAsk(r)}>
                                {t.help}
                            </button>
                        ) : null}
                    </Baris>
                );
            })}
            <Dialog
                open={!!ask}
                onClose={() => setAsk(null)}
                title={t.askTitle}
                sub={
                    ask ? `${hariLabel(ask.hari, lang)} · ${slotLabel(ask.slot)} · ${SLOT_MULAI[ask.slot]}` : undefined
                }
                lang={lang}
                actions={
                    <>
                        <button type="button" className="btn" onClick={() => setAsk(null)}>
                            {t.cancel}
                        </button>
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={busy}
                            onClick={async () => {
                                if (ask && (await kirim({ aksi: "bantu", jadwalId: ask.jadwalId }, t.sent)))
                                    setAsk(null);
                            }}
                        >
                            {t.send}
                        </button>
                    </>
                }
            >
                {ask && (
                    <ul className="m-0 pl-5 list-disc grid gap-2">
                        {t.askBullets(ask.slot).map((x) => (
                            <li key={x}>{x}</li>
                        ))}
                    </ul>
                )}
            </Dialog>
        </>
    );
}
