/**
 * The session report's attendance blocks: Asisten Attendance (check-in,
 * status, cut, the PJ's notes), Score Input (each group's Kirim Nilai and
 * SeeLabs times, same day or late) and a plain report text to copy.
 * Data comes with GET /api/session/rekap (api/_lib/reports/attendance-report.ts).
 */
import { tanggalPanjang } from "../../lib/app";
import { kelasLabel, kelompokLabel, modulLabel } from "../../lib/labels";
import type { Kelas, Lang } from "../../lib/language";
import type { StatusLive } from "../../lib/team/teaching-attendance";
import { nilaiUntukTeks, teksLaporanHadir, rupiahSingkat } from "../../lib/team/teaching-attendance";
import Badge from "../ui/Badge";
import { jamWib, tanggalWib } from "./data";
import { H, NADA_HADIR, labelHadir } from "./hadirStrings";
import { Orang, type Ctx } from "./home/umum";
import { Paged } from "../ui/Pager";

/** Izin is a fact, not a fault. */
const NADA_BADGE = { ...NADA_HADIR, izin: "muted", belum: "muted", lepas: "muted" } as const;
const STATUS_NILAI = {
    tepat: { tone: "ok", kata: "sameDay" },
    menyusul: { tone: "warn", kata: "lateIn" },
    lupa: { tone: "danger", kata: "lateOpen" },
    terbuka: { tone: "muted", kata: "open" },
} as const;

export interface HadirSesiData {
    kunci: string;
    otomatis: string | null;
    geser: { dari: string; ke: string; alasan: string; oleh: string } | null;
    pj: string | null;
    baris: {
        nim: string;
        kode: string;
        status: StatusLive;
        menit: number | null;
        hadirPada: string | null;
        /** Only on your own row, unless ADS or Admin. */
        potong?: number;
        nolkanUnit?: boolean;
        hitungMangkir: boolean;
        ubah: { status: string; alasan: string | null; oleh: string | null } | null;
    }[];
    ambilAlih: { dari: string; nomor: number | null; oleh: string; pada: string }[];
}

export interface InputNilaiData {
    nomor: number;
    pemegang: string | null;
    kirim: { oleh: string; pada: string } | null;
    simpan: { pada: string; cara: "robot" | "tangan" | null; akun: string } | null;
    kurang: ("kirim" | "seelabs")[];
    menyusulPada: string | null;
    alasanAkun: "kelompok_kedua" | "sesi_ketiga" | null;
    status: "tepat" | "menyusul" | "lupa" | "terbuka";
}

interface SesiMini {
    kelompokDari: number;
    tanggal: string;
    slot: number | null;
    modul: number;
    kelas: Kelas;
    status: string;
}

/** "12:29", or the long date and the time when it is not the practicum day itself. */
function waktu(iso: string, tanggal: string, lang: Lang): string {
    const hari = tanggalWib(iso);
    return hari === tanggal ? jamWib(iso) : `${tanggalPanjang(hari, lang)} ${jamWib(iso)}`;
}

export default function HadirSesi({
    hadir,
    nilai,
    sesi,
    c,
}: {
    hadir: HadirSesiData | null;
    nilai: InputNilaiData[] | null;
    sesi: SesiMini;
    c: Ctx;
}) {
    const { lang, dir } = c;
    const t = H[lang];
    const kode = (nim: string | null | undefined) => (nim ? (dir.byNim.get(nim)?.kode ?? nim) : "?");
    const selesai = sesi.status === "selesai";

    const teks = hadir
        ? teksLaporanHadir({
              kelompokDari: sesi.kelompokDari,
              lang,
              tanggal: tanggalPanjang(sesi.tanggal, lang),
              sesi: lang === "en" ? `Session ${sesi.slot ?? "?"}` : `Sesi ${sesi.slot ?? "?"}`,
              modul: modulLabel(sesi.modul, lang),
              kelas: kelasLabel(sesi.kelas, lang),
              mulaiOtomatis: hadir.otomatis ? jamWib(hadir.otomatis) : null,
              geser: hadir.geser,
              orang: hadir.baris.map((b) => ({
                  kode: b.kode,
                  status: b.status,
                  menit: b.menit,
                  jam: b.hadirPada ? jamWib(b.hadirPada) : null,
                  potong: b.potong,
                  hitungMangkir: b.hitungMangkir,
                  ambilAlih: hadir.ambilAlih
                      .filter((a) => a.dari === b.nim)
                      .map((a) => ({ kode: kode(a.oleh), nomor: a.nomor, jam: jamWib(a.pada) })),
                  ubah: b.ubah?.alasan && b.ubah.oleh ? { oleh: kode(b.ubah.oleh), alasan: b.ubah.alasan } : null,
              })),
              nilai: selesai && nilai ? nilaiUntukTeks(nilai, (iso) => waktu(iso, sesi.tanggal, lang)) : null,
          })
        : "";

    const salin = async () => {
        try {
            await navigator.clipboard.writeText(teks);
            window.Toast?.show(t.copied, "ok");
        } catch {
            window.Toast?.show(t.copyFail, "danger");
        }
    };

    return (
        <>
            <section className="card" aria-labelledby="ha11-h">
                <div className="card__head">
                    <div>
                        <h2 id="ha11-h">{t.attTitle}</h2>
                        {hadir && (
                            <p className="small">
                                {[
                                    hadir.otomatis ? t.attStarted(jamWib(hadir.otomatis)) : null,
                                    hadir.geser ? t.attClockMoved(hadir.geser.dari, hadir.geser.ke) : t.attClockKept,
                                    hadir.pj ? t.attPj(hadir.pj.toUpperCase()) : null,
                                ]
                                    .filter(Boolean)
                                    .join(" · ")}
                            </p>
                        )}
                    </div>
                    {hadir && (
                        <button type="button" className="btn" onClick={() => void salin()}>
                            {t.copyText}
                        </button>
                    )}
                </div>
                {!hadir?.baris.length ? (
                    <p className="muted">{t.attNone}</p>
                ) : (
                    <Paged items={hadir.baris} id="laporan-hadir" size={20} lang={lang}>
                        {(hal) => (
                            <div className="tw11">
                                <table className="tbl t11">
                                    <thead>
                                        <tr>
                                            {[t.colAsisten, t.colHere, t.colStatus, t.colCut, t.colNote].map((k) => (
                                                <th key={k}>{k}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {hal.map((b) => {
                                            const catatan = [
                                                ...hadir.ambilAlih
                                                    .filter((a) => a.dari === b.nim)
                                                    .map((a) => t.tookOver(a.nomor, kode(a.oleh), jamWib(a.pada))),
                                                b.status === "mm" && b.hitungMangkir ? t.mmCounted : null,
                                                b.ubah?.alasan && b.ubah.oleh
                                                    ? t.changedBy(kode(b.ubah.oleh), b.ubah.alasan)
                                                    : null,
                                            ]
                                                .filter(Boolean)
                                                .join(" ");
                                            const potong = b.nolkanUnit
                                                ? t.notPaid
                                                : b.potong
                                                  ? rupiahSingkat(b.potong)
                                                  : "";
                                            return (
                                                <tr key={b.nim}>
                                                    <td className="who">
                                                        <Orang nim={b.nim} c={c} />
                                                        <span className="small desktop:hidden">
                                                            {[potong, catatan].filter(Boolean).join(" · ")}
                                                        </span>
                                                    </td>
                                                    <td className="mono total">
                                                        {b.hadirPada ? jamWib(b.hadirPada, true) : "-"}
                                                    </td>
                                                    <td className="status">
                                                        <Badge tone={NADA_BADGE[b.status]}>
                                                            {labelHadir(lang, b.status, b.menit)}
                                                        </Badge>
                                                    </td>
                                                    <td className="mono">{potong || "-"}</td>
                                                    <td className="small muted">{catatan || "-"}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Paged>
                )}
                {hadir && (
                    <details className="teks11">
                        <summary>{t.textTitle}</summary>
                        <p className="kutip11">{teks}</p>
                    </details>
                )}
            </section>

            {nilai && nilai.length > 0 && (
                <section className="card" aria-labelledby="in11-h">
                    <div className="card__head">
                        <div>
                            <h2 id="in11-h">{t.scoreTitle}</h2>
                            <p className="small">{t.scoreHint}</p>
                        </div>
                    </div>
                    <Paged items={nilai} id="laporan-nilai" size={20} lang={lang}>
                        {(hal) => (
                            <div className="tw11">
                                <table className="tbl t11">
                                    <thead>
                                        <tr>
                                            {[t.colGroup, t.colAsisten, t.colSent, t.colSaved, t.colStatus].map((k) => (
                                                <th key={k}>{k}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {hal.map((n) => {
                                            const dari = (hadir?.ambilAlih ?? [])
                                                .filter((a) => a.nomor === n.nomor)
                                                .map((a) => t.dari(kode(a.dari)));
                                            const pada = n.simpan && waktu(n.simpan.pada, sesi.tanggal, lang);
                                            const st = STATUS_NILAI[n.status];
                                            return (
                                                <tr key={n.nomor}>
                                                    <td className="who">
                                                        <b>{kelompokLabel(n.nomor, lang, sesi.kelompokDari)}</b>
                                                        <span className="small desktop:hidden">
                                                            {n.pemegang ? dir.nama(n.pemegang) : ""}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        {n.pemegang ? <Orang nim={n.pemegang} c={c} /> : "-"}
                                                        <span className="small muted">{dari}</span>
                                                    </td>
                                                    <td className="mono">
                                                        {n.kirim ? waktu(n.kirim.pada, sesi.tanggal, lang) : "-"}
                                                    </td>
                                                    <td>
                                                        {n.simpan && pada ? (
                                                            <>
                                                                {n.simpan.cara === "robot"
                                                                    ? t.viaRobot(pada)
                                                                    : n.simpan.cara === "tangan"
                                                                      ? t.viaHand(pada)
                                                                      : t.saved(pada)}
                                                                {n.simpan.akun !== n.pemegang && (
                                                                    <span className="small muted">
                                                                        {" "}
                                                                        {t.lewat(
                                                                            kode(n.simpan.akun),
                                                                            n.alasanAkun === "sesi_ketiga"
                                                                                ? t.alasanKetiga(kode(n.pemegang))
                                                                                : t.alasanKedua,
                                                                        )}
                                                                    </span>
                                                                )}
                                                            </>
                                                        ) : (
                                                            "-"
                                                        )}
                                                    </td>
                                                    <td className="status">
                                                        <span className="nil11">
                                                            <Badge tone={st.tone}>{t[st.kata]}</Badge>
                                                            {n.status === "menyusul" && n.menyusulPada && (
                                                                <span className="small">
                                                                    {waktu(n.menyusulPada, sesi.tanggal, lang)}
                                                                </span>
                                                            )}
                                                            {n.status === "lupa" && (
                                                                <span className="small">
                                                                    {t.missing(
                                                                        n.kurang.includes("kirim"),
                                                                        n.kurang.includes("seelabs"),
                                                                    )}
                                                                </span>
                                                            )}
                                                        </span>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Paged>
                </section>
            )}
        </>
    );
}
