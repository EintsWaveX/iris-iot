/** Feedback on one ended session: the asisten who helped, then the lab. Anonymous to every asisten. */
import { useState } from "react";
import { getJson, postJson, dict } from "../../lib/app";
import { useTahanPergi } from "../../lib/unsaved";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/language";
import { modulLabel } from "../../lib/labels";
import {
    CHIPS_ASISTEN,
    CHIPS_LAB,
    KOMENTAR_MAX,
    kurangAlasan,
    LABEL_CHIP,
    RATING_BUTUH_ALASAN,
} from "../../lib/session/feedback";
import Confirm from "../ui/Confirm";
import Dialog from "../ui/Dialog";
import { DS } from "./dashStrings";
import { DB } from "./dasborStrings";
import type { Hasil } from "./jenis";

/** The feedback form's texts. */
const FB = dict({
    id: {
        siapa: "Asisten yang membantu kelompokmu",
        butuhAsisten: "Pilih asisten yang membantu kelompokmu.",
        asistenH: "Asisten",
        labH: "Lab",
        faces: ["Buruk", "Kurang", "Cukup", "Baik", "Hebat"] as [string, string, string, string, string],
        rateA: "Nilai asisten",
        rateL: "Nilai lab",
        komentar: "Komentar (boleh kosong)",
        komentarA: "Komentar untuk asisten",
        komentarL: "Komentar tentang lab",
        kirim: "Kirim Umpan Balik",
        pilihLab: "Pilih Penilaian Lab Dulu",
        pilihAsisten: "Pilih Penilaian Asisten Dulu",
        mengirim: "Mengirim…",
        butuh: "Pilih nilai untuk kedua bagian dulu.",
        terima: "Terima kasih. Umpan balikmu sudah terkirim.",
        sudah: "Kamu sudah mengirim umpan balik untuk sesi ini.",
        gagal: "Gagal mengirim. Coba lagi.",
        alasan: "Nilai rendah perlu alasan: pilih salah satu pilihan cepat atau tulis komentar singkat.",
        alasanHint: "Ceritakan apa yang kurang supaya bisa diperbaiki.",
    },
    en: {
        siapa: "The assistant who helped your group",
        butuhAsisten: "Pick the assistant who helped your group.",
        asistenH: "Assistant",
        labH: "Lab",
        faces: ["Poor", "Meh", "Okay", "Good", "Great"] as [string, string, string, string, string],
        rateA: "Rate the assistant",
        rateL: "Rate the lab",
        komentar: "Comment (optional)",
        komentarA: "Comment for the assistant",
        komentarL: "Comment about the lab",
        kirim: "Send Feedback",
        pilihLab: "Pick a Lab Rating First",
        pilihAsisten: "Pick an Assistant Rating First",
        mengirim: "Sending…",
        butuh: "Pick a rating for both sections first.",
        terima: "Thank you. Your feedback has been sent.",
        sudah: "You have already sent feedback for this session.",
        gagal: "Could not send. Try again.",
        alasan: "A low rating needs a reason: pick a quick option or write a short comment.",
        alasanHint: "Say what fell short so it can be fixed.",
    },
});

interface Bagian {
    nilai: number;
    chips: string[];
    komentar: string;
}
const KOSONG: Bagian = { nilai: 0, chips: [], komentar: "" };

export default function UmpanBalik({
    lang,
    sesi,
    onClose,
    onSent,
}: {
    lang: Lang;
    sesi: number;
    onClose: () => void;
    onSent: () => void;
}) {
    const t = DS[lang];
    const f = FB[lang];
    const v = DB[lang];
    const { data: h, errors } = usePoll(
        () => getJson<Hasil>(`/api/session/results?sesiId=${sesi}`),
        60_000,
        true,
        ["sesi"],
        0,
        sesi,
    );
    const [kode, setKode] = useState<string | null>(null);
    const [asisten, setAsisten] = useState(KOSONG);
    const [lab, setLab] = useState(KOSONG);
    const [sibuk, setSibuk] = useState(false);
    const [salah, setSalah] = useState<string | null>(null);
    const [terkirim, setTerkirim] = useState(false);
    const [tanya, setTanya] = useState(false);
    const isi = !terkirim && [asisten, lab].some((b) => b.nilai || b.chips.length || b.komentar.trim());
    useTahanPergi(isi);

    const siapa = kode ?? h?.asisten?.kode ?? "";
    const lain = h?.pilihanOrang ?? (h?.pilihanAsisten ?? []).map((k) => ({ kode: k, nama: k }));
    const orang = [...(h?.asisten ? [h.asisten] : []), ...lain.filter((x) => x.kode !== h?.asisten?.kode)];

    async function kirim() {
        if (!siapa) return setSalah(f.butuhAsisten);
        if ([asisten, lab].some((b) => kurangAlasan(b.nilai, b.chips, b.komentar))) return setSalah(f.alasan);
        setSibuk(true);
        setSalah(null);
        try {
            const d = await postJson<{ ok: boolean; kode?: string }>("/api/session/feedback", {
                sesiId: sesi,
                asistenKode: siapa,
                ratingAsisten: asisten.nilai,
                ratingLab: lab.nilai,
                chipsAsisten: asisten.chips,
                chipsLab: lab.chips,
                komentarAsisten: asisten.komentar,
                komentarLab: lab.komentar,
            });
            if (d.ok || d.kode === "sudah_dikirim") {
                setTerkirim(true);
                onSent();
            } else setSalah(d.kode === "butuh_alasan" ? f.alasan : f.gagal);
        } catch {
            setSalah(f.gagal);
        } finally {
            setSibuk(false);
        }
    }

    // What the dialog says when there is nothing to fill in.
    const kabar = terkirim
        ? t.fbThanks
        : !h
          ? errors
              ? t.gagal
              : v.memuat
          : !h.ok || !h.sesi
            ? t.fbTidakAda
            : h.sesi.status !== "selesai"
              ? t.fbBelum
              : h.sudahUmpanBalik
                ? t.fbSudah
                : null;
    const tombol = sibuk ? f.mengirim : !asisten.nilai ? f.pilihAsisten : !lab.nilai ? f.pilihLab : f.kirim;
    return (
        <Dialog
            open
            onClose={onClose}
            tahan={() => {
                if (isi) setTanya(true);
                return isi;
            }}
            size="wide"
            title={terkirim ? t.fbThanksH : t.fbH}
            sub={kabar || !h?.sesi ? undefined : `${t.fbEyebrow(modulLabel(h.sesi.modul, lang))}. ${t.fbLede}`}
            lang={lang}
            actions={
                kabar ? (
                    <button type="button" className="btn" onClick={onClose}>
                        {v.tutup}
                    </button>
                ) : (
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={sibuk || !asisten.nilai || !lab.nilai}
                        aria-busy={sibuk || undefined}
                        onClick={() => void kirim()}
                    >
                        {tombol}
                    </button>
                )
            }
        >
            {kabar ? (
                <p className="fb-kabar">{kabar}</p>
            ) : (
                <>
                    <fieldset className="fb-siapa">
                        <legend>{f.siapa}</legend>
                        {orang.map((x) => (
                            <label key={x.kode}>
                                <input
                                    type="radio"
                                    name="fb-asisten"
                                    checked={siapa === x.kode}
                                    onChange={() => setKode(x.kode)}
                                />
                                <span>
                                    <b className="mono">{x.kode}</b> <span className="small">{x.nama}</span>
                                </span>
                            </label>
                        ))}
                    </fieldset>
                    <Isian
                        lang={lang}
                        id="asisten"
                        judul={f.asistenH}
                        nama={f.rateA}
                        komentar={f.komentarA}
                        chips={CHIPS_ASISTEN}
                        b={asisten}
                        ubah={setAsisten}
                    />
                    <Isian
                        lang={lang}
                        id="lab"
                        judul={f.labH}
                        nama={f.rateL}
                        komentar={f.komentarL}
                        chips={CHIPS_LAB}
                        b={lab}
                        ubah={setLab}
                    />
                    {salah && (
                        <p className="fb-salah" role="alert">
                            {salah}
                        </p>
                    )}
                </>
            )}
            {tanya && (
                <Confirm
                    title={v.buangH}
                    body={v.buangP}
                    no={v.lanjutIsi}
                    yes={v.buang}
                    danger
                    onYes={onClose}
                    onNo={() => setTanya(false)}
                    lang={lang}
                />
            )}
        </Dialog>
    );
}

function Isian({
    lang,
    id,
    judul,
    nama,
    komentar,
    chips,
    b,
    ubah,
}: {
    lang: Lang;
    id: string;
    judul: string;
    nama: string;
    komentar: string;
    chips: readonly string[];
    b: Bagian;
    ubah: (b: Bagian) => void;
}) {
    const f = FB[lang];
    return (
        <section className="fb-bag">
            <h3>{judul}</h3>
            <fieldset className="fb-muka" data-b={id}>
                <legend className="sr">{nama}</legend>
                {f.faces.map((kata, i) => (
                    <label key={kata}>
                        <input
                            type="radio"
                            name={`fb-${id}`}
                            checked={b.nilai === i + 1}
                            onChange={() => ubah({ ...b, nilai: i + 1 })}
                        />
                        <span>
                            <b className="mono">{i + 1}</b> <span className="small">{kata}</span>
                        </span>
                    </label>
                ))}
            </fieldset>
            <div className="acts">
                {chips.map((k) => {
                    const on = b.chips.includes(k);
                    return (
                        <button
                            key={k}
                            type="button"
                            className="chip"
                            aria-pressed={on}
                            onClick={() => ubah({ ...b, chips: on ? b.chips.filter((x) => x !== k) : [...b.chips, k] })}
                        >
                            {LABEL_CHIP[k]?.[lang] ?? k}
                        </button>
                    );
                })}
            </div>
            <label className="fld">
                <span className="small">
                    {b.nilai > 0 && b.nilai <= RATING_BUTUH_ALASAN ? f.alasanHint : f.komentar}
                </span>
                <textarea
                    rows={2}
                    maxLength={KOMENTAR_MAX}
                    value={b.komentar}
                    aria-label={komentar}
                    onChange={(e) => ubah({ ...b, komentar: e.target.value })}
                />
            </label>
        </section>
    );
}
