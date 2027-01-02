import { useState, type ReactNode } from "react";
import {
    CalendarXIcon,
    DatabaseIcon,
    DesktopTowerIcon,
    FloppyDiskIcon,
    GitCommitIcon,
    HardDrivesIcon,
    RobotIcon,
    UsersIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import { jamServer } from "../../lib/clock";
import { tanggalPanjang } from "../../lib/app";
import { VERSION } from "../../lib/versi";
import Audit from "./Audit";
import { bilangan, lama, ukuran, useBerkala, usePanel, waktu } from "./zsh";

interface Ringkasan {
    pc: { beban: number; ram: number; ramTotal: number; detik: number };
    db: { ukuran: number; koneksi: number; maks: number };
    galat: { sejakDetik: number | null; jumlah: number; rute: { rute: string; n: number }[] };
    masuk: { asisten: number; halaman: number | null };
    robot: { nyala: boolean; antre: number };
    versi: string | null;
    cadangan: { pada: number; telat: boolean } | null;
    disk: { sisa: number; total: number };
    retensi: { semester: string; berikut: string };
}
/** Exports have to be done before the semester is deleted: a warning from this many days on. */
const EKSPOR_HARI = 30;

const Ubin = (p: { ikon: ReactNode; nama: string; nilai: string; isi: string; nada?: "ok" | "warn" }) => (
    <article className="zsh__tile" data-tone={p.nada}>
        <span className="zsh__ic">{p.ikon}</span>
        <span className="lbl">{p.nama}</span>
        <b className="mono">{p.nilai}</b>
        <span className="small">{p.isi}</span>
    </article>
);

export default function Ringkas() {
    const { z, buka } = usePanel();
    const [r, setR] = useState<Ringkasan | null>(null);
    useBerkala(
        () => void z<{ ringkas: Ringkasan }>("ringkas", { diam: true }).then((x) => x.ok && setR(x.ringkas)),
        30_000,
    );

    const padat = r && (r.pc.beban > 0.9 || r.pc.ram / r.pc.ramTotal > 0.9);
    const penuh = r && r.disk.sisa / r.disk.total < 0.1;
    const hariRetensi = r && Math.ceil((Date.parse(`${r.retensi.berikut}T00:00:00+07:00`) - jamServer()) / 86_400_000);
    return (
        <>
            {r ? (
                <div className="zsh__tiles">
                    <Ubin
                        ikon={<DesktopTowerIcon aria-hidden="true" />}
                        nama="PC Server P313"
                        nilai={padat ? "Padat" : "Sehat"}
                        nada={padat ? "warn" : "ok"}
                        isi={`Beban CPU ${Math.round(r.pc.beban * 100)}% · RAM ${bilangan(r.pc.ram / 1024 ** 3)} dari ${bilangan(r.pc.ramTotal / 1024 ** 3)} GB · nyala ${lama(r.pc.detik)}`}
                    />
                    <Ubin
                        ikon={<DatabaseIcon aria-hidden="true" />}
                        nama="Basis Data"
                        nilai={ukuran(r.db.ukuran)}
                        isi={`${r.db.koneksi} dari ${r.db.maks} koneksi`}
                    />
                    <Ubin
                        ikon={<WarningIcon aria-hidden="true" />}
                        nama="Galat sejak web nyala"
                        nilai={bilangan(r.galat.jumlah)}
                        nada={r.galat.jumlah ? "warn" : "ok"}
                        isi={
                            r.galat.rute.map((x) => `${x.n} di ${x.rute}`).join(", ") ||
                            (r.galat.sejakDetik === null ? "Tidak ada" : `Tidak ada dalam ${lama(r.galat.sejakDetik)}`)
                        }
                    />
                    <Ubin
                        ikon={<UsersIcon aria-hidden="true" />}
                        nama="Sedang masuk"
                        nilai={bilangan(r.masuk.asisten)}
                        isi={`Asisten aktif${r.masuk.halaman === null ? "" : ` · ${r.masuk.halaman} halaman terbuka`}`}
                    />
                    <Ubin
                        ikon={<RobotIcon aria-hidden="true" />}
                        nama="Robot SeeLabs"
                        nilai={r.robot.nyala ? "Nyala" : "Mati"}
                        nada={r.robot.nyala ? "ok" : undefined}
                        isi={`Antrean ${r.robot.antre} tugas`}
                    />
                    <Ubin
                        ikon={<GitCommitIcon aria-hidden="true" />}
                        nama="Versi Web"
                        nilai={`v${VERSION}`}
                        isi={r.versi?.slice(0, 7) ?? "Yang sedang berjalan"}
                    />
                    <Ubin
                        ikon={<FloppyDiskIcon aria-hidden="true" />}
                        nama="Cadangan terakhir"
                        nilai={r.cadangan ? `${lama((jamServer() - r.cadangan.pada) / 1000)} lalu` : "Belum ada"}
                        nada={r.cadangan && !r.cadangan.telat ? "ok" : "warn"}
                        isi={
                            !r.cadangan
                                ? "Tidak ada cadangan yang terlihat dari web"
                                : r.cadangan.telat
                                  ? "Cadangan malam terakhir tidak jadi. Lihat Sistem."
                                  : waktu(new Date(r.cadangan.pada))
                        }
                    />
                    <Ubin
                        ikon={<HardDrivesIcon aria-hidden="true" />}
                        nama="Ruang disk"
                        nilai={`${ukuran(r.disk.sisa)} kosong`}
                        nada={penuh ? "warn" : "ok"}
                        isi={`dari ${ukuran(r.disk.total)}`}
                    />
                    <Ubin
                        ikon={<CalendarXIcon aria-hidden="true" />}
                        nama="Data semester dihapus"
                        nilai={tanggalPanjang(r.retensi.berikut, "id")}
                        nada={hariRetensi! <= EKSPOR_HARI ? "warn" : undefined}
                        isi={`${hariRetensi} hari lagi · ekspor dulu dari Laporan`}
                    />
                </div>
            ) : (
                <p className="small">Memuat…</p>
            )}
            <section className="card">
                <div className="card__head">
                    <h2>Aktivitas ZSH terakhir</h2>
                    <button type="button" className="btn btn--ghost btn--small" onClick={() => buka("log")}>
                        Semua di Log
                    </button>
                </div>
                <Audit banyak={5} />
            </section>
        </>
    );
}
