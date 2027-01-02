/**
 * Kelola TP › Pengumuman: write a notice to Praktikan from a template or freely, in the Reguler and Internasional languages, from now or later until a time; the two
 * notices IRIS sends by itself; and what was posted. Every Asisten reads it; the TP right and Admins write. ?tpl= picks a template. What is being written lives in the
 * page (KelolaTpPage), so another tab does not lose it.
 */
import { useState } from "react";
import { InfoIcon, MegaphoneIcon } from "@phosphor-icons/react";
import { getJson, postJson, useTick } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import { jamServer } from "../../lib/clock";
import type { Lang } from "../../lib/language";
import { bagiWib, isoWib, type JendelaTp } from "../../lib/tp/tp";
import {
    ISI_MAKS,
    JENIS_KABAR,
    JUDUL_MAKS,
    templatKabar,
    type JenisKabar,
    type KabarSimpan,
    type OtoKabar,
    type SasaranKabar,
    type TeksKabar,
} from "../../lib/tp/notices";
import { waktuPanjang } from "../tp/shared";
import Beberapa from "../ui/Beberapa";
import Confirm from "../ui/Confirm";
import Field from "../ui/Field";
import { KS } from "./kabarStrings";
import { KT } from "./kelolaStrings";
import LoadView from "../ui/LoadView";
import Switch from "../ui/Switch";
import DateInput from "../ui/DateInput";

/** A notice as Kelola TP lists it: who posted it, and a message's Praktikan. */
export type KabarDiKelola = KabarSimpan & {
    oleh: string;
    pada: string;
    nama: string | null;
    milikku: boolean;
};

interface DataKabar {
    boleh: boolean;
    oto: OtoKabar;
    jendela: Record<string, JendelaTp | null>;
    kabar: KabarDiKelola[];
}

type Waktu = ReturnType<typeof bagiWib>;

/** The notice being written. */
export interface IsianKabar {
    jenis: JenisKabar;
    modul: number | null;
    sasaran: SasaranKabar;
    judul: TeksKabar;
    isi: TeksKabar;
    /** null: from now. */
    mulai: Waktu | null;
    sampai: Waktu;
    /** Holds words of mine, not only a template's. */
    diketik: boolean;
}

const JAM = 3_600_000;
const wib = (ms: number) => bagiWib(new Date(ms).toISOString());
const iso = (w: Waktu) => isoWib(w.tanggal, w.jam);

function tplDariUrl(): JenisKabar {
    const v = new URLSearchParams(location.search).get("tpl");
    return JENIS_KABAR.find((x) => x === v) ?? "bebas";
}

/** A template's notice for a module: up until the window closes when that is still ahead (opening, reminder), else for a week. */
function dariTemplat(jenis: JenisKabar, modul: number | null, jendela: DataKabar["jendela"]): IsianKabar {
    const j = modul ? (jendela[modul] ?? null) : null;
    const keTutup = (jenis === "buka" || jenis === "ingat") && j && Date.parse(j.tutup) > jamServer();
    return {
        ...(modul ? templatKabar(jenis, modul, j) : templatKabar("bebas", 1, null)),
        jenis,
        modul,
        mulai: null,
        sampai: keTutup ? bagiWib(j.tutup) : wib(jamServer() + 7 * 24 * JAM),
        diketik: false,
    };
}

/** Where Jadwalkan starts: the window's opening for TP Dibuka while that is ahead, else the next full hour but one. */
function mulaiAwal(jenis: JenisKabar, modul: number | null, jendela: DataKabar["jendela"]): Waktu {
    const buka = modul && jenis === "buka" ? jendela[modul]?.buka : undefined;
    return buka && Date.parse(buka) > jamServer() ? bagiWib(buka) : wib(Math.ceil(jamServer() / JAM) * JAM + JAM);
}

type SetIsian = React.Dispatch<React.SetStateAction<IsianKabar | null>>;

export default function KabarTab({
    lang,
    modul,
    isian,
    setIsian,
}: {
    lang: Lang;
    modul: number;
    isian: IsianKabar | null;
    setIsian: SetIsian;
}) {
    const t = KS[lang];
    const poll = usePoll(() => getJson<DataKabar>("/api/tp/kabar"), 120_000, true, ["tp"]);
    const d = poll.data;
    if (!d) return <LoadView lang={lang} poll={poll} loading={KT[lang].memuat} failed={KT[lang].gagalMuat} />;
    return (
        <div className="ktp18__set">
            <div>
                {d.boleh ? (
                    <Tulis
                        lang={lang}
                        modulAwal={modul}
                        jendela={d.jendela}
                        isian={isian}
                        setIsian={setIsian}
                        onDone={poll.refresh}
                    />
                ) : (
                    <div className="gbanner">
                        <InfoIcon aria-hidden="true" />
                        <span>{t.bacaSaja}</span>
                    </div>
                )}
            </div>
            <div>
                <Otomatis lang={lang} oto={d.oto} boleh={d.boleh} onDone={poll.refresh} />
                <Sudah lang={lang} kabar={d.kabar} boleh={d.boleh} onDone={poll.refresh} />
            </div>
        </div>
    );
}

function Tulis({
    lang,
    modulAwal,
    jendela,
    isian,
    setIsian,
    onDone,
}: {
    lang: Lang;
    modulAwal: number;
    jendela: DataKabar["jendela"];
    isian: IsianKabar | null;
    setIsian: SetIsian;
    onDone: () => void;
}) {
    const t = KS[lang];
    const k = KT[lang];
    const [awal] = useState(() => {
        const jenis = tplDariUrl();
        return dariTemplat(jenis, jenis === "bebas" ? null : modulAwal, jendela);
    });
    const [sibuk, setSibuk] = useState(false);
    /** A template (or its other module) picked over my own words: asked first. */
    const [ganti, setGanti] = useState<{ jenis: JenisKabar; modul: number | null } | null>(null);
    const f = isian ?? awal;
    const ubah = (x: Partial<IsianKabar>) => setIsian((y) => ({ ...(y ?? awal), ...x }));
    const teks = (apa: "judul" | "isi", b: "id" | "en", v: string) =>
        setIsian((y) => {
            const lama = y ?? awal;
            const baru = { ...lama, [apa]: { ...lama[apa], [b]: v } };
            return { ...baru, diketik: [baru.judul, baru.isi].some((z) => (z.id + z.en).trim()) };
        });

    const templat = (jenis: JenisKabar, modul: number | null) => {
        const x = dariTemplat(jenis, jenis === "bebas" ? modul : (modul ?? modulAwal), jendela);
        setIsian({ ...x, mulai: f.mulai && mulaiAwal(jenis, x.modul, jendela) });
    };
    const pilihJenis = (jenis: JenisKabar) => {
        if (!f.diketik) templat(jenis, f.modul);
        // Free writing takes over whatever is there; only a template would replace it.
        else if (jenis === "bebas") ubah({ jenis });
        else setGanti({ jenis, modul: f.modul });
    };

    async function kirim() {
        setSibuk(true);
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/tp/kabar", {
            modul: f.modul,
            jenis: f.jenis,
            sasaran: f.modul ? f.sasaran : "semua",
            judul: f.judul,
            isi: f.isi,
            ...(f.mulai ? { mulai: iso(f.mulai) } : {}),
            sampai: iso(f.sampai),
        }).catch((): { ok: boolean; kode?: string } => ({ ok: false }));
        setSibuk(false);
        if (!r.ok) return window.Toast?.show(t.galat[r.kode ?? ""] ?? t.gagal, "warn");
        const nanti = f.mulai && Date.parse(iso(f.mulai)) > jamServer();
        window.Toast?.show(f.mulai && nanti ? t.jadwalOk(waktuPanjang(iso(f.mulai), lang)) : t.umumkanOk, "ok");
        // Words typed while it was on its way stay.
        setIsian((y) => (y === isian ? dariTemplat("bebas", f.modul, jendela) : y));
        onDone();
    }

    const kolom = (apa: "judul" | "isi", b: "id" | "en", label: string, hint?: string) => (
        <Field label={label} hint={hint}>
            {apa === "judul" ? (
                <input value={f.judul[b]} maxLength={JUDUL_MAKS} onChange={(e) => teks("judul", b, e.target.value)} />
            ) : (
                <textarea
                    rows={4}
                    value={f.isi[b]}
                    maxLength={ISI_MAKS}
                    onChange={(e) => teks("isi", b, e.target.value)}
                />
            )}
        </Field>
    );
    const seg = <T extends string>(label: string, pilihan: [T, string][], kini: T, onPilih: (v: T) => void) => (
        <div className="fld">
            <span>{label}</span>
            <div className="seg" role="group" aria-label={label}>
                {pilihan.map(([v, teksnya]) => (
                    <button key={v} type="button" aria-pressed={kini === v} onClick={() => onPilih(v)}>
                        {teksnya}
                    </button>
                ))}
            </div>
        </div>
    );
    const waktu = (w: Waktu, onUbah: (w: Waktu) => void, tanggal: string, jam: string) => (
        <div className="ktp18__dt">
            <DateInput
                type="date"
                value={w.tanggal}
                aria-label={tanggal}
                onChange={(v) => onUbah({ ...w, tanggal: v })}
            />
            <DateInput type="time" value={w.jam} aria-label={jam} onChange={(v) => onUbah({ ...w, jam: v })} />
        </div>
    );
    const siap =
        f.judul.id.trim() &&
        f.isi.id.trim() &&
        f.sampai.tanggal &&
        f.sampai.jam &&
        (!f.mulai || (f.mulai.tanggal && f.mulai.jam));

    return (
        <section className="card" aria-labelledby="ktp-tl">
            <div className="card__head">
                <div>
                    <h2 id="ktp-tl">{t.tulisH}</h2>
                    <p className="small">{t.tulisLede}</p>
                </div>
            </div>
            {seg(
                t.templat,
                JENIS_KABAR.map((j) => [j, t.jenis[j]]),
                f.jenis,
                pilihJenis,
            )}
            <div className="ktp18__two">
                <Field label={t.modul}>
                    <select
                        value={f.modul ?? 0}
                        onChange={(e) => {
                            const m = Number(e.target.value) || null;
                            if (!f.diketik) templat(f.jenis, m);
                            else if (f.jenis === "bebas") ubah({ modul: m });
                            else setGanti({ jenis: f.jenis, modul: m });
                        }}
                    >
                        {f.jenis === "bebas" && <option value={0}>{t.semuaModul}</option>}
                        {[1, 2, 3, 4].map((m) => (
                            <option key={m} value={m}>
                                {t.modulN(m)}
                            </option>
                        ))}
                    </select>
                </Field>
                {f.modul !== null &&
                    seg<SasaranKabar>(
                        t.sasaran,
                        [
                            ["semua", t.sSemua],
                            ["belum", t.sBelum],
                        ],
                        f.sasaran,
                        (sasaran) => ubah({ sasaran }),
                    )}
            </div>
            <div className="ktp18__two">
                <div>
                    {kolom("judul", "id", t.judulReg)}
                    {kolom("isi", "id", t.isiReg)}
                </div>
                <div>
                    {kolom("judul", "en", t.judulInt)}
                    {kolom("isi", "en", t.isiInt, t.intHint)}
                </div>
            </div>
            <div className="ktp18__two">
                <div>
                    {seg<"kini" | "nanti">(
                        t.kapan,
                        [
                            ["kini", t.kSekarang],
                            ["nanti", t.kJadwal],
                        ],
                        f.mulai ? "nanti" : "kini",
                        (v) =>
                            ubah({
                                mulai: v === "nanti" ? (f.mulai ?? mulaiAwal(f.jenis, f.modul, jendela)) : null,
                            }),
                    )}
                    {f.mulai && waktu(f.mulai, (mulai) => ubah({ mulai }), t.tglMulai, t.jamMulai)}
                </div>
                <div className="fld">
                    <span>{t.sampai}</span>
                    {waktu(f.sampai, (sampai) => ubah({ sampai }), t.tglSampai, t.jamSampai)}
                </div>
            </div>
            <Pratinjau lang={lang} f={f} />
            <div className="acts justify-end">
                <button
                    type="button"
                    className="btn btn--primary"
                    disabled={sibuk || !siap}
                    aria-busy={sibuk || undefined}
                    onClick={() => void kirim()}
                >
                    <MegaphoneIcon aria-hidden="true" />
                    {f.mulai ? t.jadwalkan : t.umumkan}
                </button>
            </div>
            {ganti && (
                <Confirm
                    title={k.gantiH}
                    body={k.gantiBody}
                    no={t.batal}
                    yes={k.ganti}
                    lang={lang}
                    onNo={() => setGanti(null)}
                    onYes={() => {
                        templat(ganti.jenis, ganti.modul);
                        setGanti(null);
                    }}
                />
            )}
        </section>
    );
}

/** The notice as each class reads it; an empty English one falls back to the Indonesian, as it does for them. */
function Pratinjau({ lang, f }: { lang: Lang; f: IsianKabar }) {
    const t = KS[lang];
    const ada = f.judul.id.trim() || f.isi.id.trim();
    return (
        <div className="ktp18__prev">
            <span className="lbl">{t.pratinjau}</span>
            {!ada ? (
                <p className="small">{t.pratinjauKosong}</p>
            ) : (
                <div>
                    {(["id", "en"] as const).map((b) => (
                        <div key={b} className="ktp18__note">
                            <span className="small">{b === "id" ? t.pratinjauReg : t.pratinjauInt}</span>
                            <p lang={b}>
                                <b>{f.judul[b].trim() || f.judul.id}</b>
                            </p>
                            <p lang={b}>{f.isi[b].trim() || f.isi.id}</p>
                            {f.modul && <span className="small">{t.modulN(f.modul)}</span>}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

function Otomatis({ lang, oto, boleh, onDone }: { lang: Lang; oto: OtoKabar; boleh: boolean; onDone: () => void }) {
    const t = KS[lang];
    const k = KT[lang];
    const [sibuk, setSibuk] = useState(false);
    async function ubah(x: Partial<OtoKabar>) {
        setSibuk(true);
        const r = await postJson<{ ok: boolean }>("/api/tp/kabar-oto", x).catch(() => ({ ok: false }));
        setSibuk(false);
        window.Toast?.show(r.ok ? t.otoOk : t.gagal, r.ok ? "ok" : "warn");
        if (r.ok) onDone();
    }
    const saklar = (apa: "buka" | "mepet", judul: string, hint: string) => (
        <Switch checked={oto[apa]} disabled={!boleh || sibuk} onChange={(on) => void ubah({ [apa]: on })} end>
            <span>
                <b>{judul}</b>
                <span className="small">{hint}</span>
            </span>
        </Switch>
    );
    return (
        <section className="card" aria-labelledby="ktp-ot">
            <div className="card__head">
                <div>
                    <h2 id="ktp-ot">{t.otoH}</h2>
                    <p className="small">{t.otoLede}</p>
                </div>
            </div>
            <ul className="ktp18__oto">
                <li>{saklar("buka", t.otoBuka, t.otoBukaHint)}</li>
                <li>
                    {saklar("mepet", k.mepet, t.otoMepetHint)}
                    {oto.mepet && (
                        <Field label={k.mepetKapan}>
                            <select
                                value={oto.jam}
                                disabled={!boleh || sibuk}
                                onChange={(e) => void ubah({ jam: Number(e.target.value) })}
                            >
                                {Array.from({ length: 24 }, (_, i) => (
                                    <option key={i} value={i + 1}>
                                        {k.jamSebelum(i + 1)}
                                    </option>
                                ))}
                            </select>
                        </Field>
                    )}
                </li>
            </ul>
        </section>
    );
}

function Sudah({
    lang,
    kabar,
    boleh,
    onDone,
}: {
    lang: Lang;
    kabar: KabarDiKelola[];
    boleh: boolean;
    onDone: () => void;
}) {
    const t = KS[lang];
    useTick(60_000);
    const [hapus, setHapus] = useState<number | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const now = jamServer();
    const keadaan = (x: KabarDiKelola) => {
        if (x.sampai && Date.parse(x.sampai) <= now) return t.selesai;
        if (Date.parse(x.mulai) > now) return t.dijadwalkan(waktuPanjang(x.mulai, lang));
        return x.sampai ? t.tampilSampai(waktuPanjang(x.sampai, lang)) : t.tampilTerus;
    };
    async function buang() {
        setSibuk(true);
        const r = await postJson<{ ok: boolean }>("/api/tp/kabar-hapus", { id: hapus }).catch(() => ({
            ok: false,
        }));
        setSibuk(false);
        setHapus(null);
        window.Toast?.show(r.ok ? t.hapusOk : t.gagal, r.ok ? "ok" : "warn");
        if (r.ok) onDone();
    }
    return (
        <section className="card" aria-labelledby="ktp-sd">
            <h2 id="ktp-sd">{t.sudahH}</h2>
            {kabar.length === 0 ? (
                <p className="small">{t.sudahKosong}</p>
            ) : (
                <Beberapa id="tp-kabar" className="ktp18__rows" lang={lang}>
                    {kabar.map((x) => (
                        <li key={x.id} data-lewat={x.sampai && Date.parse(x.sampai) <= now ? "" : undefined}>
                            <span>
                                <b>{x.judul.id}</b>
                                {x.sasaran === "satu" && <span>{x.isi.id}</span>}
                                <span className="small">
                                    {[
                                        x.modul && t.modulN(x.modul),
                                        x.sasaran === "belum" && t.untukBelum,
                                        x.sasaran === "satu" && t.untukSatu(x.nama ?? x.nim ?? ""),
                                        keadaan(x),
                                    ]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </span>
                                <span className="small">{t.oleh(x.oleh, waktuPanjang(x.pada, lang))}</span>
                            </span>
                            {(boleh || x.milikku) && (
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    aria-label={`${t.hapus}: ${x.judul.id}`}
                                    onClick={() => setHapus(x.id)}
                                >
                                    {t.hapus}
                                </button>
                            )}
                        </li>
                    ))}
                </Beberapa>
            )}
            {hapus !== null && (
                <Confirm
                    title={t.hapusH}
                    body={t.hapusBody}
                    no={t.batal}
                    yes={t.hapus}
                    danger
                    busy={sibuk}
                    lang={lang}
                    onNo={() => setHapus(null)}
                    onYes={() => void buang()}
                />
            )}
        </section>
    );
}
