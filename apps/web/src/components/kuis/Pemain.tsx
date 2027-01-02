/** The Praktikan's screens, made for a phone held in one hand: big tiles to answer, a loud right or wrong, and where you stand. */
import { useEffect, useRef, useState } from "react";
import { CheckCircleIcon, ClockCountdownIcon, XCircleIcon } from "@phosphor-icons/react";
import type { LihatPemain } from "../../lib/quiz/engine";
import { warnaUntuk } from "../../lib/quiz/colours";
import Fade from "../ui/Fade";
import { bunyi, rayakan } from "./fx";
import type { KuisTeks } from "./kuisStrings";
import {
    Angka,
    Avatar,
    Bentuk,
    Cincin,
    DaftarPapan,
    Hitung,
    Panggung,
    Pilihan,
    Pindah,
    useDetikSisa,
    useFokusFase,
} from "./parts";
import type { Aku, Kuis } from "./useKuis";

interface Props {
    v: LihatPemain;
    k: Kuis;
    aku: Aku;
    t: KuisTeks;
}

function Soal({ v, k, t }: Pick<Props, "v" | "k" | "t">) {
    const soal = v.soal!;
    const [lokal, setLokal] = useState<number | null>(null);
    const pilih = lokal ?? v.pilih;
    const sisa = useDetikSisa(v.akhir, v.sisa, k.sekarang, true);
    // The answer did not arrive (refused, or the connection went first): the tiles come back unless it was already in.
    const galatN = useRef(k.galat?.n ?? 0);
    useEffect(() => {
        if (!k.galat || k.galat.n === galatN.current) return;
        galatN.current = k.galat.n;
        if (k.galat.kode !== "sudah-jawab") setLokal(null);
    }, [k.galat]);
    useEffect(() => {
        if (k.status !== "terhubung") setLokal(null);
    }, [k.status]);

    const jawab = (i: number) => {
        if (pilih !== null || k.status !== "terhubung") return;
        setLokal(i);
        bunyi("kunci");
        navigator.vibrate?.(30);
        k.kirim({ t: "jawab", pilih: i, di: v.posisi });
    };

    if (pilih !== null)
        return (
            <section className="kz-pl">
                <span className="kz-pilih">
                    <Bentuk w={warnaUntuk(soal.pilihan.length, pilih)} />
                </span>
                <h1>{t.terkunci}</h1>
                <p>{soal.pilihan[pilih]}</p>
                <p>{v.dijeda ? t.dijeda : t.tunggu}</p>
                <p className="kz-pl__sisa mono" role="timer" aria-label={t.sisaWaktu}>
                    {sisa ?? "·"}
                </p>
            </section>
        );
    return (
        <section className="kz-play--hp flex-1 grid gap-[clamp(0.6rem,1.7dvh,1.5rem)] py-[clamp(0.6rem,2dvh,2rem)] max-tablet:gap-2.5 max-tablet:py-2.5 grid-rows-[auto_minmax(0,1fr)] w-full max-w-5xl mx-auto">
            <div className="kz-qh">
                <div>
                    <h1>{soal.teks}</h1>
                    <p className="small">
                        {t.soalKe(v.nomor, v.total)}
                        {v.dijeda && <b className="kz-jeda"> · {t.dijeda}</b>}
                    </p>
                </div>
                <Cincin
                    totalMs={v.detik * 1000}
                    sisaMs={sisa === null ? null : sisa * 1000}
                    dijeda={v.dijeda}
                    detik={sisa}
                    kunci={`${v.nomor}-${v.akhir ?? 0}`}
                    label={t.sisaWaktu}
                />
            </div>
            <Pilihan soal={soal} t={t} onPilih={jawab} />
        </section>
    );
}

const hasilNya = (h: NonNullable<LihatPemain["hasil"]>) => (h.pilih === null ? "habis" : h.benar ? "benar" : "salah");

function Hasil({ v, t }: Pick<Props, "v" | "t">) {
    const h = v.hasil!;
    const soal = v.soal!;
    const s = v.saya;
    const jenis = hasilNya(h);
    useEffect(() => {
        bunyi(jenis);
        if (jenis === "benar") void rayakan(false);
        else navigator.vibrate?.([60, 40, 60]);
    }, [jenis]);
    const Ikon = { benar: CheckCircleIcon, salah: XCircleIcon, habis: ClockCountdownIcon }[jenis];
    return (
        <section className="kz-res">
            <div className={`kz-res__h kz-res__h--${jenis}`}>
                <Ikon aria-hidden="true" />
                <h1>{t[jenis]}</h1>
                {h.benar && (
                    <p className="kz-res__p mono">
                        +<Angka nilai={h.poin + h.bonus} t={t} awal={0} />
                    </p>
                )}
                {h.bonus > 0 && s && (
                    <p>
                        {t.berturut(s.streak)} · {t.bonus(h.bonus)}
                    </p>
                )}
                {s && (
                    <p className="flex flex-wrap items-center justify-center gap-3 text-[1.1rem]">
                        {t.peringkat(s.peringkat, v.jumlahPemain)} <Pindah naik={s.naik} t={t} kata />
                    </p>
                )}
            </div>
            <div className="kz-why">
                <h2>{t.jawabanIni}</h2>
                <p className="kz-why__b">
                    <Bentuk w={warnaUntuk(soal.pilihan.length, h.benarIndeks)} />
                    <b>{soal.pilihan[h.benarIndeks]}</b>
                </p>
                <p>{h.penjelasan}</p>
            </div>
        </section>
    );
}

/** "4.120 poin · 140 di depan Farah". */
function Jarak({ v, t }: Pick<Props, "v" | "t">) {
    const x = v.selisih;
    const n = (a: number) => a.toLocaleString(t.lokal);
    const nama = x?.nama.split(" ")[0] ?? "";
    return (
        <p>
            <span className="mono">{n(v.saya!.skor)}</span> {t.poin}
            {x && ` · ${x.poin === 0 ? t.seri(nama) : (x.depan ? t.depan : t.belakang)(n(x.poin), nama)}`}
        </p>
    );
}

function Papan({ v, t, aku }: Pick<Props, "v" | "t" | "aku">) {
    const s = v.saya;
    return (
        <section className="kz-pl kz-pl--papan">
            <h1 className="kz-pl__kecil">{t.papan}</h1>
            {s && (
                <>
                    <p className="kz-besar mono">
                        #<Angka nilai={s.peringkat} t={t} />
                    </p>
                    <Jarak v={v} t={t} />
                </>
            )}
            <DaftarPapan baris={v.papan} t={t} saya={aku.nim} />
            {s && s.peringkat > v.papan.length && <DaftarPapan baris={[s]} t={t} saya={aku.nim} />}
        </section>
    );
}

function Podium({ v, t }: Pick<Props, "v" | "t">) {
    const s = v.saya;
    const juara = !!s && s.peringkat <= 3 && s.skor > 0;
    useEffect(() => {
        bunyi(juara ? "juara" : "masuk");
        if (juara) void rayakan(true);
    }, [juara]);
    const [a, tempat, b] = s ? t.kamu(s.peringkat) : ["", "", ""];
    return (
        <section className="kz-end">
            <h1>{t.juara}</h1>
            <Panggung papan={v.papan} t={t} />
            {s && (
                <div className="kz-end__saya">
                    {s.ikut && (
                        <p>
                            {a}
                            <b>{tempat}</b>
                            {b}
                        </p>
                    )}
                    {v.dinilai > 0 && <p>{s.ikut ? t.taMu(s.ta) : t.taTidakMain}</p>}
                    {v.taMasuk !== null && <p>{v.taMasuk ? t.taTersimpan : t.taSudahAda}</p>}
                </div>
            )}
        </section>
    );
}

/** What a screen reader hears when the phase changes; the clock says its own. */
function kabar(v: LihatPemain, t: KuisTeks): string {
    const s = v.saya;
    if (v.fase === "lobi") return `${t.kamuMasuk} ${t.lihatLayar}`;
    if (v.fase === "soal" && v.soal)
        return v.pilih === null
            ? `${t.soalKe(v.nomor, v.total)}. ${v.soal.teks}`
            : `${t.terkunci} ${v.soal.pilihan[v.pilih]}`;
    if (v.fase === "buka" && v.soal && v.hasil)
        return `${t[hasilNya(v.hasil)]} ${t.jawabanIni}: ${v.soal.pilihan[v.hasil.benarIndeks]}`;
    if (v.fase === "papan" && s) return t.peringkat(s.peringkat, v.jumlahPemain);
    if (v.fase === "podium") return s?.ikut ? `${t.juara}. ${t.kamu(s.peringkat).join("")}` : t.juara;
    return "";
}

export default function PemainLayar({ v, k, aku, t }: Props) {
    const main = useFokusFase(`${v.posisi}-${v.pilih !== null}`);
    const sisa = useDetikSisa(v.akhir, v.sisa, k.sekarang, v.fase === "hitung");
    return (
        <>
            <div className="kz-me">
                <Avatar nim={aku.nim} nama={aku.nama} />
                <b>{aku.nama}</b>
                {v.saya && v.fase !== "lobi" && (
                    <span className="mono">
                        <Angka nilai={v.saya.skor} t={t} durasi={0.6} /> {t.poin}
                    </span>
                )}
            </div>
            <p className="sr kz-kabar" role="status">
                {kabar(v, t)}
            </p>
            <main className="kz-main" data-fase={v.fase} ref={main} tabIndex={-1}>
                <Fade k={v.posisi} className="kz-tahap">
                    {v.fase === "lobi" && (
                        <section className="kz-pl">
                            <Avatar nim={aku.nim} nama={aku.nama} besar />
                            <h1>{t.kamuMasuk}</h1>
                            <p>
                                {aku.nama}
                                {v.saya?.kelompok != null && ` · ${t.kelompokN(v.saya.kelompok)}`}
                            </p>
                            <p>{t.lihatLayar}</p>
                            <span className="badge badge--muted">{t.pemainN(v.jumlahPemain)}</span>
                        </section>
                    )}
                    {v.fase === "hitung" && (
                        <Hitung detik={sisa} judul={t.soalKe(v.nomor, v.total)} t={t} dijeda={v.dijeda} />
                    )}
                    {v.fase === "soal" && v.soal && <Soal v={v} k={k} t={t} />}
                    {v.fase === "buka" && v.soal && v.hasil && <Hasil v={v} t={t} />}
                    {v.fase === "papan" && <Papan v={v} t={t} aku={aku} />}
                    {v.fase === "podium" && <Podium v={v} t={t} />}
                </Fade>
            </main>
        </>
    );
}
