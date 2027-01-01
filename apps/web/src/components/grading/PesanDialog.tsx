/**
 * A message to one Praktikan about their TP (2026-10-21, the LMS's Kirim Pesan, inside IRIS now): only they see it, on
 * their Dasbor TP card and in the module's TP step, titled with the sender's code. The grader opens it for whoever grades
 * that TP, the TP right and Admins; the earlier messages to them sit below, and a sender takes back their own.
 * POST /api/tp/kabar { sasaran: "satu" }. Mockup 02's dialog, plus v1's show-until time and earlier messages.
 */
import { useEffect, useState } from "react";
import { getJson, postJson } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/kelas";
import { bagiWib, isoWib } from "../../lib/tp";
import { ISI_MAKS } from "../../lib/tp-kabar";
import Dialog from "../ui/Dialog";
import { waktuPanjang } from "../tp/shared";
import { KS } from "./kabarStrings";
import type { KabarDiKelola } from "./KabarTab";
import { PEN } from "./penilaianStrings";
import { Paged } from "../ui/Pager";

const threeDays = () => {
    const w = bagiWib(new Date(Date.now() + 3 * 86_400_000).toISOString());
    return `${w.tanggal}T${w.jam}`;
};

export default function PesanDialog({
    open,
    onOpenChange,
    lang,
    modul,
    nim,
    nama,
}: {
    open: boolean;
    onOpenChange: (o: boolean) => void;
    lang: Lang;
    modul: number;
    nim: string;
    nama: string;
}) {
    const t = KS[lang];
    const p = PEN[lang];
    const [isi, setIsi] = useState("");
    const [sampai, setSampai] = useState(threeDays);
    const [sibuk, setSibuk] = useState(false);
    // Live: another Asisten's message or take-back shows at once.
    const poll = usePoll(
        () =>
            getJson<{ ok: boolean; boleh: boolean; kabar: KabarDiKelola[] }>("/api/tp/kabar").then((d) =>
                d.ok ? d : null,
            ),
        300_000,
        open,
        ["tp"],
    );
    const boleh = poll.data?.boleh ?? false;
    const lama = (poll.data?.kabar ?? []).filter((k) => k.sasaran === "satu" && k.nim === nim);
    useEffect(() => {
        if (!open) return;
        setIsi("");
        setSampai(threeDays());
    }, [open, nim]);
    const until = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(sampai) ? isoWib(sampai.slice(0, 10), sampai.slice(11)) : null;

    const kirim = async () => {
        setSibuk(true);
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/tp/kabar", {
            modul,
            sasaran: "satu",
            nim,
            isi: { id: isi, en: "" },
            sampai: until,
        }).catch(() => ({ ok: false, kode: "" }));
        setSibuk(false);
        window.Toast?.show(r.ok ? t.pesanOk : (t.galat[r.kode ?? ""] ?? t.gagal), r.ok ? "ok" : "warn");
        if (r.ok) onOpenChange(false);
    };
    const tarik = async (id: number) => {
        const r = await postJson<{ ok: boolean }>("/api/tp/kabar-hapus", { id }).catch(() => ({
            ok: false,
        }));
        window.Toast?.show(r.ok ? t.pesanTarikOk : t.gagal, r.ok ? "ok" : "warn");
        if (r.ok) poll.refresh();
    };

    return (
        <div className="v2">
            <Dialog
                open={open}
                onClose={() => onOpenChange(false)}
                title={t.pesanH(nama)}
                lang={lang}
                actions={
                    <>
                        <button type="button" className="btn" onClick={() => onOpenChange(false)}>
                            {t.batal}
                        </button>
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={sibuk || !isi.trim() || !until}
                            onClick={() => void kirim()}
                        >
                            {t.pesanKirim}
                        </button>
                    </>
                }
            >
                <p className="small">{t.pesanDesc(modul)}</p>
                <label className="fld">
                    <span>{t.pesanIsi}</span>
                    <textarea
                        rows={3}
                        maxLength={ISI_MAKS}
                        placeholder={p.messagePh}
                        value={isi}
                        onChange={(e) => setIsi(e.target.value)}
                    />
                    <span className="small">{t.pesanIsiHint}</span>
                </label>
                <label className="fld">
                    <span>{t.sampai}</span>
                    <input type="datetime-local" value={sampai} onChange={(e) => setSampai(e.target.value)} />
                </label>
                {lama.length > 0 && (
                    <div className="fld">
                        <span>{t.pesanLama}</span>
                        <Paged items={lama} id="tp-pesan" size={5} lang={lang}>
                            {(hal) => (
                                <ul className="rows">
                                    {hal.map((k) => {
                                        const tampil = !k.sampai || Date.parse(k.sampai) > Date.now();
                                        return (
                                            <li key={k.id}>
                                                <span>
                                                    <span>{k.isi.id}</span>
                                                    <br />
                                                    <span className="small">
                                                        {[
                                                            tampil
                                                                ? k.sampai
                                                                    ? t.tampilSampai(waktuPanjang(k.sampai, lang))
                                                                    : t.tampilTerus
                                                                : t.selesai,
                                                            t.oleh(k.oleh, waktuPanjang(k.pada, lang)),
                                                        ].join(" · ")}
                                                    </span>
                                                </span>
                                                {tampil && (boleh || k.milikku) && (
                                                    <button
                                                        type="button"
                                                        className="btn btn--small"
                                                        onClick={() => void tarik(k.id)}
                                                    >
                                                        {t.pesanTarik}
                                                    </button>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </Paged>
                    </div>
                )}
            </Dialog>
        </div>
    );
}
