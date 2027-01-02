/** The arrival of one CaAs, as a badge that opens its dialog: here, late, excused or not come, with what follows from the rules of Aturan. */
import { useState } from "react";
import { jamServer } from "../../../../../lib/clock";
import type { Lang } from "../../../../../lib/language";
import { isFail, recPost, type RecFail } from "../../../../../lib/recruitment/client";
import type { AturanDatang, IvKasus } from "../../../../../lib/recruitment/interview/client";
import Badge from "../../../../ui/Badge";
import Field from "../../../../ui/Field";
import Stepper from "../../../../ui/Stepper";
import { bilang, wib } from "../../jadwal/bantu";
import SetelanDialog from "../../SetelanDialog";
import { bi } from "../ivStrings";
import { MG } from "./mengajarStrings";

interface Tiba {
    id: number;
    nama: string;
    here?: string | null;
    case?: IvKasus | null;
}
/** A record counts before a scan: who came, but past the tolerance, is out. */
export function tanda(
    lang: Lang,
    c: Pick<Tiba, "here" | "case">,
): { teks: string; tone: "ok" | "warn" | "danger" | "muted" } {
    const t = MG[lang].datang;
    if (c.case?.status === "gugur") return { teks: t.gugur, tone: "danger" };
    if (c.case?.status === "susulan") return { teks: c.case.kind === "absen" ? t.izin : t.susulan, tone: "warn" };
    if (c.case?.kind === "telat") return { teks: t.telat(c.case.minutes ?? 0), tone: "warn" };
    return c.here ? { teks: t.hadir(wib(c.here).jam), tone: "ok" } : { teks: t.belum, tone: "muted" };
}

interface Isi {
    lang: Lang;
    c: Tiba;
    mulai: string;
    eventId: number | null | undefined;
    aturan: AturanDatang;
    /** May sign a CaAs in by hand */
    hadir: boolean;
    refresh(): void;
}
export default function Datang({ boleh, ...p }: Isi & { boleh: boolean }) {
    const [buka, setBuka] = useState(false),
        x = tanda(p.lang, p.c);
    if (!boleh) return <Badge tone={x.tone}>{x.teks}</Badge>;
    return (
        <>
            <button
                type="button"
                className="pan-mgdatang"
                aria-label={MG[p.lang].datang.ubah(p.c.nama, x.teks)}
                onClick={() => setBuka(true)}
            >
                <Badge tone={x.tone}>{x.teks}</Badge>
            </button>
            {buka && <Catat {...p} onClose={() => setBuka(false)} />}
        </>
    );
}

const PILIHAN = ["hadir", "telat", "izin", "absen"] as const;
type Pilihan = (typeof PILIHAN)[number];

function Catat({ lang, c, mulai, eventId, aturan, hadir, refresh, onClose }: Isi & { onClose(): void }) {
    const t = MG[lang].datang;
    // Nothing is chosen until they choose it: an arrival must never be recorded by a reflex.
    const [pilih, setPilih] = useState<Pilihan | null>(null),
        [why, setWhy] = useState("");
    const [menit, setMenit] = useState(() =>
        Math.min(120, Math.max(1, Math.floor((jamServer() - Date.parse(mulai)) / 60_000))),
    );
    const gugur = pilih === "absen" || (pilih === "telat" && menit > aturan.late);
    const ada = c.case || c.here;
    const galat = (r: RecFail) => t.galat[r.kode] ?? false;
    const selesai = (teks: string) => {
        refresh();
        bilang(teks);
        return true;
    };
    const buang = () => recPost<{ ok: true }>("iv-case-clear", { stage: "mengajar", id: c.id });
    async function kirim() {
        if (!pilih) return t.pilihDulu;
        if (pilih === "izin" && !why) return t.alasanDulu;
        if (pilih === "hadir") {
            const r = c.case ? await buang() : null;
            if (r && isFail(r)) return galat(r);
            const h = c.here ? null : await recPost<{ ok: true }>("attend-manual", { id: c.id, event: eventId });
            if (h && isFail(h)) {
                refresh();
                return galat(h);
            }
            return selesai(t.dicatat(c.nama));
        }
        const r = await recPost<{ ok: true }>("iv-case", {
            stage: "mengajar",
            id: c.id,
            kind: pilih === "telat" ? "telat" : "absen",
            ...(pilih === "telat" ? { minutes: menit } : { why: pilih === "izin" ? why : "tanpa" }),
        });
        return isFail(r) ? galat(r) : selesai(t.dicatat(c.nama));
    }
    async function hapus() {
        const r = c.case
            ? await buang()
            : await recPost<{ ok: true }>("attend-manual", { id: c.id, event: eventId, undo: true });
        if (isFail(r)) return bilang(galat(r) || t.galat.tanpa_hak, "danger");
        selesai(t.dihapus(c.nama));
        onClose();
    }
    return (
        <SetelanDialog
            lang={lang}
            title={t.judul(c.nama)}
            kotor={!!pilih}
            selalu
            simpan={gugur ? t.gugurkan : undefined}
            kirim={kirim}
            onClose={onClose}
        >
            {ada && (
                <p className="pan-mgada">
                    <Badge tone={tanda(lang, c).tone}>{tanda(lang, c).teks}</Badge>
                    {(c.case || hadir) && (
                        <button type="button" className="linkbtn" onClick={() => void hapus()}>
                            {t.hapus}
                        </button>
                    )}
                </p>
            )}
            <div className="pan-mgpilih" role="group" aria-label={t.judul(c.nama)}>
                {PILIHAN.filter((k) => (k === "hadir" ? hadir : k !== "izin" || aturan.ajar.alasan.length > 0)).map(
                    (k) => (
                        <button
                            key={k}
                            type="button"
                            className="chipbtn"
                            aria-pressed={pilih === k}
                            onClick={() => setPilih(k)}
                        >
                            {t.pilih[k]}
                        </button>
                    ),
                )}
            </div>
            {pilih === "telat" && (
                <Field label={t.menit}>
                    <Stepper value={menit} min={1} max={120} onChange={setMenit} lang={lang} />
                </Field>
            )}
            {pilih === "izin" && (
                <div className="pan-grup" role="group" aria-label={t.alasan}>
                    <span className="lbl">{t.alasan}</span>
                    <div className="pan-mgpilih pan-mgalasan">
                        {aturan.ajar.alasan.map((a) => (
                            <button
                                key={a.key}
                                type="button"
                                className="chipbtn"
                                aria-pressed={why === a.key}
                                onClick={() => setWhy(a.key)}
                            >
                                {bi(a.label, lang)}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            {pilih && (
                <p className="pan-mgakibat" role="status">
                    {pilih === "hadir"
                        ? t.akibat.hadir
                        : pilih === "izin"
                          ? t.akibat.izin(aturan.excuse, aturan.ajar.bukti)
                          : pilih === "absen"
                            ? t.akibat.absen
                            : gugur
                              ? t.akibat.lewat(aturan.late)
                              : t.akibat.telat(aturan.late)}
                </p>
            )}
        </SetelanDialog>
    );
}
