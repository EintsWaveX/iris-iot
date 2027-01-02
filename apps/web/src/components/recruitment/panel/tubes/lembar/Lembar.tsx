/**
 * One examiner's sheet of one group, a page of Tubes. Every tap saves itself; `Kirim Penilaian` makes the sheet count and opens
 * the other examiners' levels. After that a level can still be changed, never emptied, until the recap goes to the Cutting.
 */
import { useRef, useState } from "react";
import { ArrowLeftIcon, CheckCircleIcon, WarningIcon } from "@phosphor-icons/react";
import { useTick } from "../../../../../lib/app";
import { useMinWidth } from "../../../../../lib/hooks";
import { selisihJam } from "../../../../../lib/clock";
import type { Lang } from "../../../../../lib/language";
import { SHEET_TEXT_MAX } from "../../../../../lib/recruitment/interview/interview";
import type { TubesGiliran, TubesGiliranJawab } from "../../../../../lib/recruitment/tubes/api";
import { datar, kurangTb } from "../../../../../lib/recruitment/tubes/scores";
import Badge from "../../../../ui/Badge";
import Confirm from "../../../../ui/Confirm";
import Field from "../../../../ui/Field";
import StateView from "../../../../ui/StateView";
import Tabs from "../../../../ui/Tabs";
import { Bagan } from "../../iv/mengajar/lembar/Waktu";
import { bilang, wib } from "../../jadwal/bantu";
import { pesanTb, useKirim } from "../bantu";
import Kehadiran from "../Kehadiran";
import { ML } from "../malamKata";
import type { HalGiliran } from "../Presentasi";
import { TB } from "../tubesKata";
import Acuan from "./Acuan";
import { LT } from "./lembarKata";
import { Anggota, Sistem, type HalNilai } from "./Nilai";
import { useLembarTb } from "./useLembarTb";

const KOSONG: ReadonlySet<string> = new Set();
const jam = (iso: string | number) => wib(new Date(iso).toISOString()).jam;

/** Where the turn is, by the plotting's hours. */
function Waktu({
    lang,
    g,
    menit: lama,
    henti,
    rencana,
}: {
    lang: Lang;
    g: TubesGiliran;
    menit: number;
    henti: number;
    rencana: Parameters<typeof Bagan>[0]["rencana"];
}) {
    const t = LT[lang],
        kini = useTick(10_000) + selisihJam();
    if (!g.giliran) return null;
    const menit = (kini - Date.parse(g.giliran[0])) / 60_000,
        main = menit >= 0 && menit < henti;
    return (
        <div className="pan-tbwaktu">
            <Badge tone={!main ? "muted" : menit < lama ? "accent" : "danger"}>
                {menit < 0
                    ? t.mulai(jam(g.giliran[0]))
                    : !main
                      ? t.selesai
                      : menit < lama
                        ? t.menit(Math.floor(menit) + 1, lama)
                        : t.lewat(henti)}
            </Badge>
            {rencana.length > 0 && <Bagan lang={lang} rencana={rencana} menit={main ? menit : -1} />}
        </div>
    );
}

const Balik = ({ lang, rekap, onClick }: { lang: Lang; rekap: boolean; onClick(): void }) => (
    <button type="button" className="btn btn--ghost pan-ivbalik" onClick={onClick}>
        <ArrowLeftIcon aria-hidden="true" />
        {rekap ? LT[lang].keRekap : LT[lang].kembali}
    </button>
);

/** Why this sheet does not open for the reader. */
export function Tertutup({ lang, kode, rekap, tutup }: { lang: Lang; kode: string; rekap: boolean; tutup(): void }) {
    const [title, body] = LT[lang].tutup[kode] ?? LT[lang].tutup.lain!;
    return (
        <div className="pan-lw">
            <Balik lang={lang} rekap={rekap} onClick={tutup} />
            <div className="pan-kosong">
                <StateView kind="forbidden" title={title} body={body} />
            </div>
        </div>
    );
}

interface Hal {
    lang: Lang;
    d: TubesGiliranJawab;
    g: TubesGiliran;
    /** Whose sheet, when it is not the reader's own */
    oleh: string | null;
    /** Opened from the recap, so that is where back leads */
    rekap: boolean;
    refresh(): void;
    ubah: HalGiliran["ubah"];
    desk(): void;
    tutup(): void;
}

export default function Lembar({ lang, d: malam, g, oleh, rekap, refresh, ubah, desk, tutup }: Hal) {
    const t = LT[lang],
        s = useLembarTb(g.id, oleh),
        { d, isi } = s,
        lebar = useMinWidth(1280),
        { sibuk, kirim } = useKirim(lang, s.muat),
        akar = useRef<HTMLDivElement>(null);
    const [bagian, setBagian] = useState("nilai"),
        [tandai, setTandai] = useState(false),
        [tanya, setTanya] = useState<"pergi" | "kosongkan" | null>(null);
    const keluar = async (ke: () => void) => ((await s.simpan()) ? ke() : setTanya("pergi"));
    const balik = <Balik lang={lang} rekap={rekap} onClick={() => void keluar(tutup)} />;
    if (!d) {
        if (s.alasan) return <Tertutup lang={lang} kode={s.alasan} rekap={rekap} tutup={tutup} />;
        return (
            <div className="pan-lw">
                {balik}
                <div className="pan-kosong">
                    {s.galat ? (
                        <StateView kind="error" title={t.gagalMuat} body={t.gagalMuatIsi} />
                    ) : (
                        <StateView kind="loading" title={t.muat} />
                    )}
                </div>
            </div>
        );
    }
    const tulis = d.tulis && s.keadaan !== "ditolak",
        orang = g.anggota.map((a) => ({ id: a.candidateId, hadir: a.hadir }));
    const kurang = kurangTb(isi, orang, d.form),
        nilaiKurang = kurang.filter((k) => !k.startsWith("hadir:")).length,
        hadirKurang = kurang.length - nilaiKurang;
    const hal: HalNilai = {
        lang,
        d,
        g,
        isi,
        tulis,
        kurang: tandai ? new Set(kurang) : KOSONG,
        ubah: s.ubah,
        kehadiran: (a) => <Kehadiran lang={lang} g={g} a={a} tetap={d.terkirim} refresh={refresh} ubah={ubah} />,
    };
    const status = s.keadaan !== "diam" ? t.simpan[s.keadaan] : s.saat ? t.simpan.saat(jam(s.saat)) : t.simpan.sendiri;

    async function kirimkan() {
        if (kurang.length) {
            setTandai(true);
            setBagian("nilai");
            const [k] = kurang,
                di = k!.startsWith("hadir:")
                    ? `[data-anggota="${k!.slice(6)}"] .pan-tborangnya`
                    : `[data-nilai="${k}"]`;
            return void setTimeout(() => akar.current?.querySelector<HTMLElement>(`${di} button`)?.focus(), 80);
        }
        if (!(await s.simpan())) return;
        const r = await s.kirim();
        refresh();
        if (r) bilang(pesanTb(r.kode, lang), "danger");
        else bilang(t.terkirim, "ok");
    }
    async function kosongkan() {
        const galat = await kirim("tubes-lembar-kosong", { team: g.id, nim: d!.oleh.nim });
        setTanya(null);
        refresh();
        bilang(galat ?? t.dikosongkan, galat ? "danger" : "ok");
    }

    return (
        <div className="pan-lw" ref={akar}>
            {balik}
            <header className="pan-lw__kepala">
                <div>
                    <h2>{g.name}</h2>
                    <p>{g.topic?.title ?? TB[lang].tanpaTopik}</p>
                    <p className="small">
                        {[
                            g.table,
                            g.giliran && ML[lang].antara(jam(g.giliran[0]), jam(g.giliran[1])),
                            t.punya(d.oleh.kode),
                        ]
                            .filter(Boolean)
                            .join(", ")}
                    </p>
                    <p className="flex flex-wrap items-center gap-2 mt-1">
                        {d.lain.map((x) => (
                            <Badge key={x.nim} tone={x.sent ? "ok" : "muted"}>
                                {x.sent ? t.sudah(x.kode) : t.belumKirim(x.kode)}
                            </Badge>
                        ))}
                    </p>
                </div>
                <div className="flex flex-wrap items-start gap-3">
                    <button type="button" className="btn" onClick={() => void keluar(desk)}>
                        {t.deskripsi}
                    </button>
                    {d.kendali && !d.terkirim && (d.sentAt || Object.keys(datar(isi)).length > 0) && (
                        <button type="button" className="btn btn--text-danger" onClick={() => setTanya("kosongkan")}>
                            {t.kosongkan}
                        </button>
                    )}
                </div>
            </header>
            {s.keadaan === "ditolak" && (
                <div className="pan-catat" role="alert">
                    <WarningIcon aria-hidden="true" />
                    <span>
                        {t.ditolak} {t.kenapa[s.alasan ?? ""] ?? t.kenapa.lain}
                    </span>
                    <button type="button" className="btn btn--small" onClick={s.buang}>
                        {t.muatUlang}
                    </button>
                </div>
            )}
            {(d.sentAt || d.terkirim) && (
                <div className="pan-catat" data-nada="baru" data-terkirim>
                    <CheckCircleIcon aria-hidden="true" />
                    <span>
                        {d.sentAt && <b>{t.sudahKirim(jam(d.sentAt))}</b>} {d.editedAt && t.diubah(jam(d.editedAt))}{" "}
                        {d.terkirim ? t.diCutting : d.tulis && t.masihBisa}
                    </span>
                </div>
            )}
            {!d.sentAt && !d.terkirim && (
                <Waktu lang={lang} g={g} menit={malam.minutes} henti={d.form.henti} rencana={d.form.rencana} />
            )}
            <div className="pan-lmdua" data-acuan={lebar || undefined}>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
                    {!lebar && (
                        <Tabs
                            label={t.bagian}
                            value={bagian}
                            onChange={setBagian}
                            tabs={[
                                { id: "nilai", label: t.nilai },
                                { id: "acuan", label: t.acuan },
                            ]}
                        />
                    )}
                    {!lebar && bagian === "acuan" ? (
                        <Acuan {...hal} />
                    ) : (
                        <>
                            {g.anggota.map((a) => (
                                <Anggota key={a.candidateId} {...hal} a={a} />
                            ))}
                            <Sistem {...hal} />
                            <section className="card">
                                <Field label={t.catatan} hint={t.catatanIsi}>
                                    <textarea
                                        rows={3}
                                        maxLength={SHEET_TEXT_MAX}
                                        readOnly={!tulis}
                                        value={isi.note}
                                        onChange={(e) => s.ubah({ note: e.target.value }, e.target.value)}
                                    />
                                </Field>
                            </section>
                            <p className="small">
                                {t.rumus(d.form.bobot.p, d.form.bobot.k, d.form.bobot.s, d.form.bobot.b)}
                            </p>
                        </>
                    )}
                </div>
                {lebar && <Acuan {...hal} />}
            </div>
            {d.tulis && (
                <div className="savebar pan-lwbar">
                    {tandai && kurang.length > 0 && !d.sentAt ? (
                        <span role="status" data-kurang>
                            {[nilaiKurang && t.kurang(nilaiKurang), hadirKurang && t.kurangHadir(hadirKurang)]
                                .filter(Boolean)
                                .join(" ")}
                        </span>
                    ) : (
                        <span role="status" data-simpan>
                            {status}
                        </span>
                    )}
                    {!d.sentAt && (
                        <span className="acts">
                            <button type="button" className="btn btn--primary" onClick={() => void kirimkan()}>
                                {t.kirim}
                            </button>
                        </span>
                    )}
                </div>
            )}
            {tanya === "pergi" && (
                <Confirm
                    title={t.pergi}
                    body={t.pergiIsi}
                    no={t.tetap}
                    yes={t.tinggalkan}
                    danger
                    onYes={tutup}
                    onNo={() => setTanya(null)}
                    lang={lang}
                />
            )}
            {tanya === "kosongkan" && (
                <Confirm
                    title={t.kosongkanTanya(d.oleh.kode)}
                    body={t.kosongkanIsi}
                    no={t.batal}
                    yes={t.kosongkanYa}
                    danger
                    busy={sibuk}
                    onYes={() => void kosongkan()}
                    onNo={() => setTanya(null)}
                    lang={lang}
                />
            )}
        </div>
    );
}
