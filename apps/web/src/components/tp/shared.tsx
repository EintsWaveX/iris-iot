import type { KabarTampil } from "../../lib/tp-kabar";
import { getJson, localeOf, useTick } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import { jamServer } from "../../lib/jam";
import type { Lang } from "../../lib/kelas";
import {
    blokTeks,
    isiSoal,
    soalAkhir,
    tampilSoal,
    type BahasaTp,
    type JendelaTp,
    type KeadaanJendela,
    type KelasTp,
    type SoalTampil,
    type StatusTp,
    type VarianTp,
} from "../../lib/tp";
import { TPS } from "./tpStrings";

/* ------------------------------------------------------------ the data */

export interface JendelaInfo extends JendelaTp {
    sumber: "iris" | "lms";
}

export interface TpSayaModul {
    modul: number;
    jendela: JendelaInfo | null;
    keadaan: KeadaanJendela | null;
    status: StatusTp;
    berkas: { i: number; nama: string; ukuran: number; mime: string }[];
    kirimanId: number | null;
    dikirimPada: string | null;
    diambilPada: string | null;
    telatMenit: number | null;
    /** Their own extension's end, when they have one (2026-10-17). */
    perpanjangan: string | null;
    terkirim: boolean;
    skor: Record<string, { skor: number; catatan: string | null }> | null;
    total: number | null;
    dinilaiOleh: string | null;
    /** The receipt of the current file (2026-10-21): its code (SHA-256,
     *  first 8) and pages. */
    tandaTerima: { kode: string; halaman: number | null } | null;
    bolehUnggah: boolean;
}

export interface TpSaya {
    ok: boolean;
    semester: string;
    kelas: KelasTp;
    nomor: number[];
    /** One module, once its window opened: the final set in my class's
     *  language, and the PDF's instructions. */
    soal?: SoalTampil[];
    petunjuk?: Partial<Record<BahasaTp, string>>;
    modul: TpSayaModul[];
    /** The TP notices they see now (2026-10-21). */
    kabar?: KabarTampil[];
    /** One module: their own submission history, newest first. */
    riwayat?: { id: number; jenis: string; berkas: string[]; pada: string }[];
}

/** A module's question bank as an Asisten loads it (GET /api/tp/paket). */
export interface PaketData {
    ok: boolean;
    paket: {
        modul: number;
        varian: VarianTp[];
        pilih: number[];
        petunjuk: Record<BahasaTp, string>;
        versi: number;
        bawaan: boolean;
        diubahOleh: { kode: string; nama: string } | null;
        diubahPada: string | null;
    };
    beda: number[];
    jendela: JendelaInfo | null;
    keadaan: KeadaanJendela | null;
    semester: string;
    bolehUbah: boolean;
}

export function usePaket(modul: number, enabled = true) {
    return usePoll(
        () => getJson<PaketData>(`/api/tp/paket?modul=${modul}`).then((d) => (d.ok ? d : null)),
        300_000,
        enabled,
        ["tp"],
        0,
        modul,
    );
}

/** One question's key and the diagrams it places. */
export interface KunciTp {
    teks: string;
    gambar?: string[];
}

/** The final set's questions and keys in one language. */
export function soalDari(p: PaketData["paket"], b: BahasaTp): SoalTampil[] {
    return soalAkhir(p.varian, p.pilih).map((s) => tampilSoal(s, b));
}

export function kunciDari(p: PaketData["paket"], b: BahasaTp): KunciTp[] {
    return soalAkhir(p.varian, p.pilih).map((s) => ({ teks: isiSoal(s, b).kunci, gambar: s.gambar }));
}

/** A Praktikan's TP, one module or all four. */
export function useTpSaya(enabled: boolean, modul?: number) {
    return usePoll(
        () =>
            getJson<TpSaya>(`/api/tp/saya${modul ? `?modul=${modul}` : ""}`).then((d) => {
                // Thrown, not null: usePoll keeps the last data on an error, but null
                // would blank the step and drop the pages a Praktikan had picked.
                if (!d.ok) throw new Error("tidak_ok");
                return d;
            }),
        120_000,
        enabled,
        ["tp", "nilai"],
        0,
        modul ?? 0,
    );
}

/* ------------------------------------------------------------ the words */

const WIB = "Asia/Jakarta";

/** "Rabu, 14 Oktober 2026 · 18:00" */
export function waktuPanjang(iso: string, lang: Lang): string {
    return `${tanggalPanjang(iso, lang)} · ${jam(iso)}`;
}

/** "Kamis, 15 Oktober 2026" in WIB, for a date set over its time */
export function tanggalPanjang(iso: string, lang: Lang): string {
    return new Date(iso).toLocaleDateString(localeOf(lang), {
        timeZone: WIB,
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
    });
}

/** "18:00" in WIB */
export function jam(iso: string): string {
    return new Date(iso).toLocaleTimeString("en-GB", {
        timeZone: WIB,
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    });
}

/** "Sabtu pukul 18:00" (the weekday alone when within the week ahead) */
export function hariJam(iso: string, lang: Lang): string {
    const t = TPS[lang];
    const ms = Date.parse(iso) - jamServer();
    if (Math.abs(ms) > 6 * 86_400_000) return waktuPanjang(iso, lang);
    const hari = new Date(iso).toLocaleDateString(localeOf(lang), { timeZone: WIB, weekday: "long" });
    return t.pukul(hari, jam(iso));
}

/** "Sab 18:07" */
export function hariJamPendek(iso: string, lang: Lang): string {
    const hari = new Date(iso).toLocaleDateString(localeOf(lang), {
        timeZone: WIB,
        weekday: "short",
    });
    return `${hari} ${jam(iso)}`;
}

/** "Sab, 28 Nov 18:07" in WIB: a row of a log */
export function tanggalJamPendek(iso: string, lang: Lang): string {
    const tgl = new Date(iso).toLocaleDateString(localeOf(lang), {
        timeZone: WIB,
        weekday: "short",
        day: "numeric",
        month: "short",
    });
    return `${tgl} ${jam(iso)}`;
}

export function ukuran(b: number, lang: Lang): string {
    const fmt = (n: number) => n.toLocaleString(localeOf(lang), { maximumFractionDigits: 1 });
    return b >= 1_048_576 ? `${fmt(b / 1_048_576)} MB` : `${fmt(Math.max(1, b / 1024))} KB`;
}

/** The same on a v2 badge, which has no accent tone. */
export const STATUS_TONE: Record<StatusTp, "muted" | "ok" | "warn" | "danger"> = {
    belum: "muted",
    masuk: "ok",
    panjang: "ok",
    telat: "warn",
    nilai: "ok",
    kosong: "danger",
};

/** The window as a track from opening to closing, with now on it and the
 *  days in between. */
export function WinTrack({ j, lang, compact }: { j: JendelaTp; lang: Lang; compact?: boolean }) {
    const t = TPS[lang];
    useTick(60_000);
    const a = Date.parse(j.buka);
    const b = Date.parse(j.tutup);
    const now = jamServer();
    const ws = now < a ? "belum" : now < b ? "buka" : "tutup";
    const p = Math.max(0, Math.min(100, ((now - a) / (b - a)) * 100));
    // The days between, each named in the middle of its own span.
    const tanda: { p: number; l: string; ujung?: "a" | "b" }[] = [{ p: 0, l: hariJamPendek(j.buka, lang), ujung: "a" }];
    const hari = new Date(a + 7 * 3_600_000);
    hari.setUTCHours(0, 0, 0, 0);
    for (let d = hari.getTime() - 7 * 3_600_000 + 86_400_000; d < b - 6 * 3_600_000; d += 86_400_000) {
        const mid = Math.min(b, d + 43_200_000);
        // the closing day is already named by the end label
        if (mid - a < 6 * 3_600_000 || d + 86_400_000 > b) continue;
        tanda.push({
            p: ((mid - a) / (b - a)) * 100,
            l: new Date(d).toLocaleDateString(localeOf(lang), { timeZone: WIB, weekday: "short" }),
        });
    }
    tanda.push({ p: 100, l: hariJamPendek(j.tutup, lang), ujung: "b" });
    // Midnight ticks, so the uneven first and last days read as such.
    const garis: number[] = [];
    for (let d = hari.getTime() - 7 * 3_600_000 + 86_400_000; d < b; d += 86_400_000)
        garis.push(((d - a) / (b - a)) * 100);
    return (
        <div className={`wtrack${compact ? " wtrack--sm" : ""}`} data-ws={ws} role="img" aria-label={t.jendela}>
            <div className="wtrack__bar">
                <i style={{ width: `${ws === "belum" ? 0 : p}%` }} />
                {!compact && garis.map((x) => <u key={x} style={{ left: `${x}%` }} aria-hidden="true" />)}
                {ws === "buka" && (
                    <b
                        className="wtrack__now"
                        style={{ left: `${p}%` }}
                        data-end={p < 12 ? "a" : p > 88 ? "b" : undefined}
                    >
                        <span>{t.sekarang}</span>
                    </b>
                )}
            </div>
            {!compact && (
                <div className="wtrack__marks">
                    {tanda.map((x) => (
                        <span key={`${x.p}-${x.l}`} style={{ left: `${x.p}%` }} data-end={x.ujung}>
                            {x.l}
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}

/** "Kumpulkan sebelum Sabtu pukul 18:00" and the rest of the hero's head. */
export function judulJendela(k: KeadaanJendela | null, j: JendelaTp | null, lang: Lang): string {
    const t = TPS[lang];
    if (!k || !j) return t.heroNone;
    if (k === "buka") return t.heroBuka(hariJam(j.tutup, lang));
    if (k === "belum") return t.heroBelum(hariJam(j.buka, lang));
    return t.heroTutup;
}

/** A key's light markup (blokTeks) as the page shows it. */
export function TeksTp({ md, gambar, lang }: { md: string; gambar?: string[]; lang: Lang }) {
    const t = TPS[lang];
    return (
        <div className="tpteks">
            {blokTeks(md).map((b, i) => {
                if (b.k === "kode")
                    return (
                        <pre
                            key={i}
                            className="m-0 py-2.5 px-3 overflow-x-auto rounded-ctl border border-hairline bg-page font-mono text-[0.84rem] leading-normal whitespace-pre [tab-size:2]"
                        >
                            <code>{b.teks}</code>
                        </pre>
                    );
                if (b.k === "butir")
                    return (
                        <ul key={i}>
                            {b.teks.map((x, j) => (
                                <li key={j}>{x}</li>
                            ))}
                        </ul>
                    );
                if (b.k === "bagian")
                    return (
                        <p key={i} className="tpteks__bag">
                            <b>{b.huruf}.</b> {b.teks}
                        </p>
                    );
                if (b.k === "tabel")
                    return (
                        <div key={i} className="tpteks__tabel">
                            <table>
                                <thead>
                                    <tr>
                                        {b.baris[0]?.map((c, j) => (
                                            <th key={j}>{c}</th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody>
                                    {b.baris.slice(1).map((r, j) => (
                                        <tr key={j}>
                                            {r.map((c, x) => (
                                                <td key={x}>{c}</td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    );
                if (b.k === "gambar")
                    return gambar?.[b.i] ? (
                        <img
                            key={i}
                            className="max-w-full p-1.5 rounded-ctl bg-[#fff]"
                            src={gambar[b.i]}
                            alt={t.gambarNo(b.i + 1)}
                        />
                    ) : (
                        <p key={i} className="hint">
                            {t.gambarHilang(b.i + 1)}
                        </p>
                    );
                return <p key={i}>{b.teks}</p>;
            })}
        </div>
    );
}

export function inisial(nama: string): string {
    return nama
        .split(/\s+/)
        .filter(Boolean)
        .map((x) => x[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();
}
