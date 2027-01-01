/**
 * Phase 18, the slot PJ's two dialogs on Yang Mengajar Slot Ini (mockup
 * k18-mengajar): Geser Jam Sesi moves the whole slot's clock inside the first
 * hour, Ubah Status overrides one Asisten's status. Both ask for a reason of
 * at least 5 characters, which Reports and Audit show. v2 Dialogs (mockup 04 d-geser, d-ubah); they open over the
 * band's Absensi Asisten sheet and in Persiapan, so their caller puts them inside a `.v2`.
 */
import { useEffect, useState } from "react";
import Dialog from "../v2/Dialog";
import Stepper from "../v2/Stepper";
import type { Lang } from "../../lib/kelas";
import { POTONGAN_AWAL, TELAT_MAKS, hitungHadir, potonganHadir } from "../../lib/hadir-mengajar";
import type { Potongan, StatusLive } from "../../lib/hadir-mengajar";
import type { Strings } from "./strings";
import { bayarBaris, labelStatus, type BarisHadir } from "./HadirTrack";
import { rupiahSingkat } from "../../lib/hadir-mengajar";
import Switch from "../v2/Switch";

const dua = (n: number) => String(n).padStart(2, "0");
const keMenit = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const keJam = (m: number) => `${dua(Math.floor(m / 60) % 24)}:${dua(m % 60)}`;

/** The reason line every PJ change needs; a direct child of the dialog body, as dialog.css styles it. */
function Alasan({ h, v, set, ph }: { h: Strings["lp"]["hd"]; v: string; set: (v: string) => void; ph: string }) {
    return (
        <>
            <label>
                {h.reason}
                <input required maxLength={300} placeholder={ph} value={v} onChange={(e) => set(e.target.value)} />
            </label>
            <p className="small">{h.reasonHint}</p>
        </>
    );
}

/* ---------------------------------------------------------- Geser Jam */

export function GeserJam({
    t,
    lang,
    open,
    onOpenChange,
    normal,
    sekarang,
    alasanAwal,
    onSave,
}: {
    t: Strings;
    lang: Lang;
    open: boolean;
    onOpenChange: (o: boolean) => void;
    /** The slot's own clock, "HH:MM". */
    normal: string;
    /** The clock now in force, "HH:MM". */
    sekarang: string;
    alasanAwal: string;
    /** jam null puts the clock back; resolves true when it was saved. */
    onSave: (jam: string | null, alasan: string) => Promise<boolean>;
}) {
    const h = t.lp.hd;
    const dari = keMenit(normal);
    const [k, setK] = useState(keMenit(sekarang));
    const [alasan, setAlasan] = useState("");
    const [sibuk, setSibuk] = useState(false);
    useEffect(() => {
        if (!open) return;
        setK(sekarang === normal ? dari + 20 : keMenit(sekarang));
        setAlasan(alasanAwal);
    }, [open]);
    const dalam = k > dari && k <= dari + 60;
    const alasanOk = alasan.trim().length >= 5;
    const geser = sekarang !== normal;
    const jalan = async (jam: string | null) => {
        setSibuk(true);
        const ok = await onSave(jam, alasan.trim());
        setSibuk(false);
        if (ok) onOpenChange(false);
    };
    return (
        <Dialog
            open={open}
            onClose={() => onOpenChange(false)}
            title={h.gTitle}
            lang={lang}
            actions={
                <>
                    {geser && (
                        <button
                            type="button"
                            className="btn btn--ghost"
                            disabled={!alasanOk || sibuk}
                            title={alasanOk ? undefined : h.gBackNeed}
                            onClick={() => void jalan(null)}
                        >
                            {h.gBack(normal)}
                        </button>
                    )}
                    <button type="button" className="btn" onClick={() => onOpenChange(false)}>
                        {t.cancel}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!dalam || !alasanOk || sibuk}
                        onClick={() => void jalan(keJam(k))}
                    >
                        {h.gSave}
                    </button>
                </>
            }
        >
            <p>{h.gDesc}</p>
            <div className="fld">
                <span className="lbl">{h.gNew}</span>
                <span className="geser">
                    <Stepper
                        value={k}
                        min={dari + 5}
                        max={dari + 60}
                        step={5}
                        fmt={keJam}
                        onChange={setK}
                        lang={lang}
                    />
                    <span className="small">
                        {h.gWas} <span className="mono">{normal}</span>
                    </span>
                </span>
            </div>
            <Alasan h={h} v={alasan} set={setAlasan} ph={h.gPh} />
        </Dialog>
    );
}

/* -------------------------------------------------------- Ubah Status */

type Pilihan = "ikut" | "tepat" | "telat" | "mm" | "mangkir" | "izin";

export function UbahStatus({
    t,
    lang,
    row,
    base,
    sesiLabel,
    potongan = POTONGAN_AWAL,
    onOpenChange,
    onSave,
}: {
    t: Strings;
    lang: Lang;
    /** The cut setting in force. */
    potongan?: Potongan;
    /** The row being changed; null keeps the dialog closed. */
    row: BarisHadir | null;
    /** The clock now in force (ISO). */
    base: string;
    sesiLabel: string;
    onOpenChange: (o: boolean) => void;
    onSave: (body: { status: Pilihan; menit?: number; hitungMangkir?: boolean; alasan: string }) => Promise<boolean>;
}) {
    const h = t.lp.hd;
    const [s, setS] = useState<Pilihan>("ikut");
    const [m, setM] = useState(3);
    const [hm, setHm] = useState(true);
    const [alasan, setAlasan] = useState("");
    const [sibuk, setSibuk] = useState(false);
    useEffect(() => {
        if (!row) return;
        setS(row.ubah?.status ?? "ikut");
        setM(Math.min(TELAT_MAKS, Math.max(1, row.ubah?.menit ?? row.menit ?? 3)));
        setHm(row.hitungMangkir);
        setAlasan("");
    }, [row?.nim]);
    if (!row) return null;

    // What the clock alone says, so "Follow the Clock" can name it.
    const ikut = hitungHadir({
        hadir: row.hadirPada ? new Date(row.hadirPada) : null,
        base: new Date(base),
        izin: row.izin && !row.ubah,
        diharapkan: true,
        selesai: false,
        now: new Date(),
    });
    const hasil: { status: StatusLive; menit: number | null } =
        s === "ikut" ? ikut : { status: s, menit: s === "telat" ? m : s === "mm" ? TELAT_MAKS : null };
    const pot = potonganHadir(hasil, hm, potongan);
    const bayar = bayarBaris(h, { ...hasil, ...pot }, potongan);
    const ops: [Pilihan, string, string][] = [
        ["ikut", h.uFollow, labelStatus(h, ikut.status, ikut.menit)],
        ["tepat", h.sTepat, h.uTepatH],
        ["telat", h.uTelat, h.uTelatH(rupiahSingkat(potongan.perMenit), potongan.maks)],
        ["mm", h.sMm, h.uMmH],
        ["mangkir", h.sMangkir, h.uMangkirH],
        ["izin", h.sIzin, h.uIzinH],
    ];
    const ok = alasan.trim().length >= 5;
    const simpan = async () => {
        setSibuk(true);
        const sukses = await onSave({
            status: s,
            ...(s === "telat" ? { menit: m } : {}),
            ...(s === "mm" ? { hitungMangkir: hm } : {}),
            alasan: alasan.trim(),
        });
        setSibuk(false);
        if (sukses) onOpenChange(false);
    };
    return (
        <Dialog
            open
            onClose={() => onOpenChange(false)}
            title={h.uTitle(row.kode)}
            sub={h.uDesc(row.nama, sesiLabel)}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn" onClick={() => onOpenChange(false)}>
                        {t.cancel}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!ok || sibuk}
                        onClick={() => void simpan()}
                    >
                        {h.uSave}
                    </button>
                </>
            }
        >
            <fieldset className="pick">
                <legend>Status</legend>
                {ops.map(([v, label, hint]) => (
                    <label key={v}>
                        <input type="radio" name="ubah-status" checked={v === s} onChange={() => setS(v)} />
                        <span>
                            <b>{label}</b> <span className="small">{hint}</span>
                        </span>
                    </label>
                ))}
            </fieldset>
            {s === "telat" && (
                <div className="fld">
                    <span className="lbl">{h.uMinutes}</span>
                    <Stepper value={m} min={1} max={TELAT_MAKS} fmt={h.uMin} onChange={setM} lang={lang} />
                </div>
            )}
            {s === "mm" && (
                <div>
                    <Switch checked={hm} onChange={setHm}>
                        {h.uCount}
                    </Switch>
                    <p className="small">{h.uCountH}</p>
                </div>
            )}
            <p className="small">
                {h.uToPay}: <b data-tone={bayar.tone || undefined}>{bayar.tx}</b>
            </p>
            <Alasan h={h} v={alasan} set={setAlasan} ph={h.uPh} />
        </Dialog>
    );
}
