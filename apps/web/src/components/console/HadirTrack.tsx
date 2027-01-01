/**
 * Phase 18, Yang Mengajar Slot Ini (mockup k18-mengajar): the slot's clock as
 * a track (on time, ten paid minutes, past the limit) with a dot for each
 * Asisten who checked in and a now line, plus the status pill and pay line of
 * one row. The rule itself is in src/lib/hadir-mengajar.ts; the rows come from
 * GET /api/session/hadir (`hadir`).
 */
import type { CSSProperties } from "react";
import { jamMenit } from "../../lib/app";
import { POTONGAN_AWAL, type Potongan, rupiahSingkat } from "../../lib/hadir-mengajar";
import type { StatusLive } from "../../lib/hadir-mengajar";
import type { Strings } from "./strings";

export interface BarisHadir {
    nim: string;
    kode: string;
    nama: string;
    diharapkan: boolean;
    izin: boolean;
    hadirPada: string | null;
    status: StatusLive;
    menit: number | null;
    /** Absent on someone else's row without the hadir or tim right. */
    potong?: number;
    nolkanUnit?: boolean;
    hitungMangkir: boolean;
    ubah: {
        status: "tepat" | "telat" | "mm" | "mangkir" | "izin";
        menit: number | null;
        alasan: string | null;
        oleh: string | null;
    } | null;
}

export interface HadirSlot {
    kunci: string;
    /** The clock now in force (ISO), a PJ's shift included. */
    base: string;
    geser: { dari: string; alasan: string } | null;
    pj: string | null;
    bolehPj: boolean;
    baris: BarisHadir[];
    /** The cut setting in force; POTONGAN_AWAL only while this loads. */
    potongan?: Potongan;
    ambilAlih: { nim: string; kelompok: number | null; oleh: string; pada: string }[];
}

const TONE: Partial<Record<StatusLive, "ok" | "warn" | "danger" | "violet">> = {
    tepat: "ok",
    telat: "warn",
    mm: "danger",
    mangkir: "danger",
    izin: "violet",
    berjalan: "warn",
    lewat: "danger",
};

type Hd = Strings["lp"]["hd"];

/** The words of one status ("Telat 4 Menit"); "lepas" has none. */
export function labelStatus(h: Hd, s: StatusLive, menit: number | null): string {
    switch (s) {
        case "tepat":
            return h.sTepat;
        case "telat":
            return h.sTelat(menit ?? 0);
        case "mm":
            return h.sMm;
        case "mangkir":
            return h.sMangkir;
        case "izin":
            return h.sIzin;
        case "berjalan":
            return h.sBerjalan(menit ?? 0);
        case "lewat":
            return h.sLewat;
        default:
            return h.sBelum;
    }
}

/** What a status does to pay, with the tone of the line. */
export function bayarBaris(
    h: Hd,
    x: { status: StatusLive; menit: number | null; potong?: number; nolkanUnit?: boolean },
    p: Potongan = POTONGAN_AWAL,
): { tx: string; tone: "ok" | "warn" | "danger" | "" } {
    // Someone else's pay is for ADS and Admins: the API leaves it out.
    if (x.potong === undefined) return { tx: "", tone: "" };
    if (x.nolkanUnit) return { tx: h.pNol, tone: "danger" };
    if (x.status === "izin") return { tx: h.pIzin, tone: "" };
    if (x.status === "tepat") return { tx: h.pTepat, tone: "ok" };
    if (x.status === "berjalan") return { tx: h.pBerjalan(rupiahSingkat((x.menit ?? 0) * p.perMenit)), tone: "warn" };
    if (x.status === "lewat") return { tx: h.pLewat, tone: "danger" };
    if (x.potong > 0) return { tx: h.pCut(rupiahSingkat(x.potong)), tone: "warn" };
    return { tx: "", tone: "" };
}

/**
 * The slot's clock as three zones (mockup 04 d-asisten): on time to the clock, ten paid late minutes, then Mangkir
 * Mengajar, with a mark for each Asisten who came. The strip runs 25 minutes either side of the clock, wider when
 * someone came outside it. Callers put it inside a `.v2`.
 */
export default function HadirTrack({ h, hadir }: { h: Hd; hadir: Pick<HadirSlot, "base" | "geser" | "baris"> }) {
    const base = new Date(hadir.base).getTime();
    const masuk = hadir.baris.filter((b) => b.hadirPada && b.diharapkan);
    const xs = masuk.map((b) => new Date(b.hadirPada!).getTime());
    const a = Math.min(base - 25 * 60_000, ...xs.map((x) => x - 120_000));
    const b = Math.max(base + 25 * 60_000, ...xs.map((x) => x + 120_000));
    const pos = (x: number) => Math.round(((x - a) / (b - a)) * 1000) / 10;
    const jam = (x: number) => jamMenit(new Date(x));
    const lewat = base + 11 * 60_000;
    return (
        <>
            <div className="zwrap">
                {masuk.map((m, i) => (
                    <i
                        key={m.nim}
                        className="mk"
                        data-tone={TONE[m.status]}
                        style={{ "--x": `${pos(xs[i])}%` } as CSSProperties}
                    >
                        {m.kode}
                    </i>
                ))}
                <div className="zones" role="img" aria-label={h.trackLabel(jam(base), jam(lewat - 60_000))}>
                    <span className="z z--ok" style={{ flex: base + 60_000 - a }}>
                        {h.zTepat(jam(base))}
                    </span>
                    <span className="z z--warn" style={{ flex: lewat - base - 60_000 }}>
                        {h.zTelat}
                    </span>
                    <span className="z z--no" style={{ flex: b - lewat }}>
                        {h.zLewat}
                    </span>
                </div>
                <div className="ext__scale" aria-hidden="true">
                    {[a, base, lewat, b].map((x) => (
                        <span key={x}>{jam(x)}</span>
                    ))}
                </div>
            </div>
            {hadir.geser && <p className="small">{h.shifted(hadir.geser.dari, hadir.geser.alasan)}</p>}
        </>
    );
}
