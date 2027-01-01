/**
 * Kelola TP › Pengaturan TP: what needs a look, who counts in TP (the IRIS roster less the exclusions), the extensions, the semester's default window, the Module 4 quiz, and the IRIS and
 * SeeLabs cross-check. Every Asisten reads it; the exclusions and extensions are the TP right's, the default window the Jadwal right's.
 */
import { useState, type ReactNode } from "react";
import { CaretRightIcon } from "@phosphor-icons/react";
import { getJson, href, postJson, useTick } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import { jamServer } from "../../lib/jam";
import type { Lang } from "../../lib/kelas";
import type { AturanKuis } from "../../lib/kuis/aturan";
import type { IsiBank } from "../../lib/kuis/bank";
import type { PolaJendela } from "../../lib/tp";
import { waktuPanjang } from "../tp/shared";
import { TPS } from "../tp/tpStrings";
import Badge from "../ui/Badge";
import Beberapa from "../ui/Beberapa";
import Confirm from "../ui/Confirm";
import Dialog from "../ui/Dialog";
import Field from "../ui/Field";
import { KT } from "./kelolaStrings";
import KuisAturan from "./KuisAturan";
import LoadView from "../ui/LoadView";
import { PT } from "./pengaturanStrings";
import PerpanjangDialog from "./PerpanjangDialog";

interface Orang {
    nim: string;
    nama: string;
}
type Kecuali = Orang & { alasan: string; oleh: string; pada: string };
type Perpanjang = Orang & {
    modul: number;
    sampai: string;
    alasan: string | null;
    oleh: string;
    pada: string;
};
type Cek =
    | { k: "jendela"; modul: number }
    | { k: "pemegang" | "nilai"; modul: number; n: number }
    | { k: "tanpaSeelabs" | "bukanIris" | "perpanjang"; n: number };

interface Silang {
    iris: number;
    seelabs: {
        pada: string;
        total: number;
        klp: number;
        bukanIris: Orang[];
        tanpaSeelabs: (Orang & { kelas: string })[];
    } | null;
    asisten: (Orang & { kode: string; kelas: string })[];
}

interface Pengaturan {
    bolehPola: boolean;
    bolehKecuali: boolean;
    bolehPerpanjang: boolean;
    peserta: { terdaftar: number; dihitung: number; kecuali: Kecuali[] };
    pola: PolaJendela;
    kuis: AturanKuis;
    kuisIsi: IsiBank;
    silang: Silang;
    cek: Cek[];
    perpanjang: Perpanjang[];
}

const kirimTp = (aksi: string, body: unknown) =>
    postJson<{ ok: boolean; kode?: string }>(`/api/tp/${aksi}`, body).catch((): { ok: boolean; kode?: string } => ({
        ok: false,
    }));

export default function PengaturanTab({ lang }: { lang: Lang }) {
    const poll = usePoll(() => getJson<Pengaturan>("/api/tp/pengaturan"), 120_000, true, ["tp"]);
    const d = poll.data;
    if (!d) return <LoadView lang={lang} poll={poll} loading={KT[lang].memuat} failed={KT[lang].gagalMuat} />;
    return (
        <>
            {d.cek.length > 0 && <PerluDicek lang={lang} cek={d.cek} />}
            <div className="ktp18__set">
                <div>
                    <Peserta lang={lang} peserta={d.peserta} boleh={d.bolehKecuali} onDone={poll.refresh} />
                    <Perpanjangan lang={lang} daftar={d.perpanjang} boleh={d.bolehPerpanjang} onDone={poll.refresh} />
                </div>
                <div>
                    <Bawaan lang={lang} pola={d.pola} boleh={d.bolehPola} onDone={poll.refresh} />
                    <KuisAturan
                        lang={lang}
                        kuis={d.kuis}
                        isi={d.kuisIsi}
                        boleh={d.bolehKecuali}
                        onDone={poll.refresh}
                    />
                    <SilangData lang={lang} silang={d.silang} />
                </div>
            </div>
        </>
    );
}

/** One person in a list: the name, a line under it, and what stands at the right. */
function Baris({ nama, sub, children }: { nama: string; sub: ReactNode; children?: ReactNode }) {
    return (
        <li>
            <span>
                <b>{nama}</b>
                <span className="small">{sub}</span>
            </span>
            {children}
        </li>
    );
}

const nimLalu = (nim: string, ...lain: (string | null)[]) => (
    <>
        <span className="mono">{nim}</span>
        {lain.filter(Boolean).map((x) => ` · ${x}`)}
    </>
);

function Lipat({ judul, children }: { judul: string; children: ReactNode }) {
    return (
        <details className="ktp18__fold">
            <summary>
                {judul}
                <CaretRightIcon aria-hidden="true" />
            </summary>
            {children}
        </details>
    );
}

/** What needs a look, each with the way to it. */
function PerluDicek({ lang, cek }: { lang: Lang; cek: Cek[] }) {
    const t = PT[lang];
    const isi = (c: Cek): { judul: string; hint: string; tombol: string; url?: string; ke?: string } => {
        switch (c.k) {
            case "jendela":
                return {
                    judul: t.cek.jendela(c.modul),
                    hint: t.cek.jendelaHint,
                    tombol: t.bukaModul,
                    url: href(lang, `/modules/${c.modul}?step=tp`),
                };
            case "pemegang":
            case "nilai":
                return {
                    judul: t.cek[c.k](c.n, c.modul),
                    hint: c.k === "nilai" ? t.cek.nilaiHint : t.cek.pemegangHint,
                    tombol: t.keNilai,
                    url: href(lang, `/grading?modul=${c.modul}`),
                };
            case "tanpaSeelabs":
            case "bukanIris":
                return {
                    judul: t.cek[c.k](c.n),
                    hint: c.k === "bukanIris" ? t.cek.bukanIrisHint : t.cek.tanpaSeelabsHint,
                    tombol: t.lihat,
                    ke: "tp-silang",
                };
            default:
                return {
                    judul: t.cek.perpanjang(c.n),
                    hint: t.cek.perpanjangHint,
                    tombol: t.lihat,
                    ke: "tp-perpanjangan",
                };
        }
    };
    return (
        <section className="card ktp18-cek" aria-labelledby="ktp-cek">
            <h2 id="ktp-cek">{t.cekH}</h2>
            <ul className="ktp18__rows">
                {cek.map((c) => {
                    const b = isi(c);
                    return (
                        <Baris key={b.judul} nama={b.judul} sub={b.hint}>
                            {b.url ? (
                                <a className="btn btn--small" href={b.url}>
                                    {b.tombol}
                                </a>
                            ) : (
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    onClick={() => document.getElementById(b.ke!)?.scrollIntoView({ block: "start" })}
                                >
                                    {b.tombol}
                                </button>
                            )}
                        </Baris>
                    );
                })}
            </ul>
        </section>
    );
}

function Peserta({
    lang,
    peserta,
    boleh,
    onDone,
}: {
    lang: Lang;
    peserta: Pengaturan["peserta"];
    boleh: boolean;
    onDone: () => void;
}) {
    const t = PT[lang];
    const [nim, setNim] = useState("");
    const [alasan, setAlasan] = useState("");
    const [sibuk, setSibuk] = useState(false);

    async function kirim(body: { nim: string; alasan: string } | { nim: string; hapus: true }) {
        setSibuk(true);
        const r = await kirimTp("kecuali", body);
        setSibuk(false);
        if (!r.ok) return window.Toast?.show(r.kode ? t.gagalDengan(r.kode, t.galat) : TPS[lang].gagal, "warn");
        if ("alasan" in body) {
            setNim("");
            setAlasan("");
        }
        window.Toast?.show("alasan" in body ? t.kecualiOk : t.ikutkanOk, "ok");
        onDone();
    }

    return (
        <section className="card ktp18-peserta" aria-labelledby="ktp-ps">
            <div className="card__head">
                <div>
                    <h2 id="ktp-ps">{t.pesertaH}</h2>
                    <p className="small">{t.pesertaLede}</p>
                </div>
            </div>
            <dl className="figs">
                {(
                    [
                        [t.terdaftar, peserta.terdaftar],
                        [t.dihitung, peserta.dihitung],
                        [t.dikecualikan, peserta.kecuali.length],
                    ] as const
                ).map(([k, n]) => (
                    <div key={k}>
                        <dt>{k}</dt>
                        <dd className="mono">{n}</dd>
                    </div>
                ))}
            </dl>
            <p className="small">{t.kecualiHint}</p>
            {peserta.kecuali.length > 0 && (
                <Beberapa id="tp-kecuali" className="ktp18__rows" lang={lang}>
                    {peserta.kecuali.map((x) => (
                        <Baris
                            key={x.nim}
                            nama={x.nama}
                            sub={nimLalu(x.nim, x.alasan, t.oleh(x.oleh, waktuPanjang(x.pada, lang)))}
                        >
                            {boleh && (
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    aria-label={`${t.ikutkan}: ${x.nama}`}
                                    disabled={sibuk}
                                    onClick={() => void kirim({ nim: x.nim, hapus: true })}
                                >
                                    {t.ikutkan}
                                </button>
                            )}
                        </Baris>
                    ))}
                </Beberapa>
            )}
            {boleh && (
                <form
                    className="ktp18__ex"
                    onSubmit={(e) => {
                        e.preventDefault();
                        void kirim({ nim, alasan });
                    }}
                >
                    <Field label={t.kecualiNim}>
                        <input
                            className="mono"
                            inputMode="numeric"
                            autoComplete="off"
                            value={nim}
                            onChange={(e) => setNim(e.target.value.replace(/\D/g, ""))}
                        />
                    </Field>
                    <Field label={t.kecualiAlasan}>
                        <input value={alasan} maxLength={200} onChange={(e) => setAlasan(e.target.value)} />
                    </Field>
                    <button type="submit" className="btn" disabled={!nim || sibuk}>
                        {t.kecualikan}
                    </button>
                </form>
            )}
        </section>
    );
}

/** Every extension this semester: the running ones, the next to end first, then those that ended. */
function Perpanjangan({
    lang,
    daftar,
    boleh,
    onDone,
}: {
    lang: Lang;
    daftar: Perpanjang[];
    boleh: boolean;
    onDone: () => void;
}) {
    const t = PT[lang];
    const k = KT[lang];
    useTick(60_000);
    const [ubah, setUbah] = useState<Perpanjang | null>(null);
    const [hapus, setHapus] = useState<Perpanjang | null>(null);
    const [semua, setSemua] = useState(false);
    const [sibuk, setSibuk] = useState(false);
    const jalan = daftar.filter((p) => Date.parse(p.sampai) > jamServer()).reverse();
    const lewat = daftar.filter((p) => !jalan.includes(p));

    async function buang(p: Perpanjang) {
        setSibuk(true);
        const r = await kirimTp("perpanjang", { modul: p.modul, nim: p.nim, sampai: null, alasan: "" });
        setSibuk(false);
        setHapus(null);
        window.Toast?.show(r.ok ? TPS[lang].perpanjangDihapus : TPS[lang].gagal, r.ok ? "ok" : "warn");
        if (r.ok) onDone();
    }
    const baris = (p: Perpanjang, aktif: boolean) => (
        <Baris
            key={`${p.modul}-${p.nim}`}
            nama={p.nama}
            sub={nimLalu(p.nim, p.alasan, t.oleh(p.oleh, waktuPanjang(p.pada, lang)))}
        >
            <span className="grid gap-1 justify-items-start">
                <Badge tone="muted">{t.pjModul(p.modul)}</Badge>
                <span className="small">{t.pjSampai(waktuPanjang(p.sampai, lang))}</span>
            </span>
            {boleh && aktif && (
                <span className="acts">
                    <button
                        type="button"
                        className="btn btn--small"
                        aria-label={`${t.ubah}: ${p.nama}`}
                        onClick={() => setUbah(p)}
                    >
                        {t.ubah}
                    </button>
                    <button
                        type="button"
                        className="btn btn--ghost btn--small"
                        aria-label={`${k.hapus}: ${p.nama}`}
                        onClick={() => setHapus(p)}
                    >
                        {k.hapus}
                    </button>
                </span>
            )}
        </Baris>
    );

    return (
        <section className="card" id="tp-perpanjangan" aria-labelledby="ktp-pj">
            <div className="card__head">
                <div>
                    <h2 id="ktp-pj">{t.pjH}</h2>
                    <p className="small">{jalan.length ? t.pjLede : t.pjKosong}</p>
                </div>
                {boleh && (
                    <button type="button" className="btn" onClick={() => setSemua(true)}>
                        {TPS[lang].semuaTombol}
                    </button>
                )}
            </div>
            {jalan.length > 0 && (
                <Beberapa id="tp-perpanjang" className="ktp18__rows" lang={lang}>
                    {jalan.map((p) => baris(p, true))}
                </Beberapa>
            )}
            {lewat.length > 0 && (
                <Lipat judul={t.pjLewat(lewat.length)}>
                    <Beberapa id="tp-perpanjang-lewat" className="ktp18__rows" lang={lang}>
                        {lewat.map((p) => baris(p, false))}
                    </Beberapa>
                </Lipat>
            )}
            {(semua || ubah) && (
                <PerpanjangDialog
                    open
                    semua={semua}
                    onOpenChange={() => {
                        setSemua(false);
                        setUbah(null);
                    }}
                    lang={lang}
                    modul={ubah?.modul ?? 1}
                    nim={ubah?.nim ?? ""}
                    nama={ubah?.nama ?? ""}
                    ada={ubah}
                    onSaved={onDone}
                />
            )}
            {hapus && (
                <Confirm
                    title={k.hapusPjH(hapus.nama)}
                    body={k.hapusPjBody}
                    no={TPS[lang].batal}
                    yes={k.hapus}
                    danger
                    busy={sibuk}
                    lang={lang}
                    onNo={() => setHapus(null)}
                    onYes={() => void buang(hapus)}
                />
            )}
        </section>
    );
}

function Bawaan({ lang, pola, boleh, onDone }: { lang: Lang; pola: PolaJendela; boleh: boolean; onDone: () => void }) {
    const t = TPS[lang];
    const [ubah, setUbah] = useState(false);
    return (
        <section className="card" aria-labelledby="ktp-jb">
            <h2 id="ktp-jb">{t.jendelaBawaan}</h2>
            <p className="ktp18__big">
                {t.polaTeks(t.hari[pola.hariBuka]!, pola.jamBuka, t.hari[pola.hariTutup]!, pola.jamTutup)}
            </p>
            <p className="small">{t.bawaanHint}</p>
            {boleh && (
                <button type="button" className="btn" onClick={() => setUbah(true)}>
                    {t.ubahBawaan}
                </button>
            )}
            {ubah && <BawaanDialog lang={lang} pola={pola} onClose={() => setUbah(false)} onDone={onDone} />}
        </section>
    );
}

function BawaanDialog({
    lang,
    pola,
    onClose,
    onDone,
}: {
    lang: Lang;
    pola: PolaJendela;
    onClose: () => void;
    onDone: () => void;
}) {
    const t = TPS[lang];
    const [p, setP] = useState(pola);
    const [sibuk, setSibuk] = useState(false);
    async function simpan() {
        setSibuk(true);
        const r = await kirimTp("jendela", { pola: p });
        setSibuk(false);
        window.Toast?.show(r.ok ? t.bawaanDisimpan : t.gagal, r.ok ? "ok" : "warn");
        if (!r.ok) return;
        onClose();
        onDone();
    }
    const pilihHari = (k: "hariBuka" | "hariTutup") => (
        <Field label={t[k]}>
            <select value={p[k]} onChange={(e) => setP({ ...p, [k]: Number(e.target.value) })}>
                {t.hari.slice(1).map((h, i) => (
                    <option key={h} value={i + 1}>
                        {h}
                    </option>
                ))}
            </select>
        </Field>
    );
    const pilihJam = (k: "jamBuka" | "jamTutup") => (
        <Field label={t[k]}>
            <input type="time" value={p[k]} onChange={(e) => setP({ ...p, [k]: e.target.value })} />
        </Field>
    );
    return (
        <Dialog
            open
            onClose={onClose}
            title={t.bawaanJudul}
            sub={t.bawaanHint}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={onClose}>
                        {t.batal}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={sibuk || !p.jamBuka || !p.jamTutup}
                        aria-busy={sibuk || undefined}
                        onClick={() => void simpan()}
                    >
                        {t.simpan}
                    </button>
                </>
            }
        >
            <div className="ktp18__two">
                {pilihHari("hariBuka")}
                {pilihJam("jamBuka")}
                {pilihHari("hariTutup")}
                {pilihJam("jamTutup")}
            </div>
        </Dialog>
    );
}

function SilangData({ lang, silang }: { lang: Lang; silang: Silang }) {
    const t = PT[lang];
    const s = silang.seelabs;
    const daftar = (rows: (Orang & { sub?: string })[]) => (
        <Beberapa id="tp-peserta" className="ktp18__rows" lang={lang}>
            {rows.map((p) => (
                <Baris key={p.nim} nama={p.nama} sub={nimLalu(p.nim, p.sub ?? null)} />
            ))}
        </Beberapa>
    );
    return (
        <section className="card" id="tp-silang" aria-labelledby="ktp-sd">
            <div className="card__head">
                <div>
                    <h2 id="ktp-sd">{t.silangH}</h2>
                    <p className="small">{t.silangLede}</p>
                </div>
            </div>
            <dl className="figs">
                {(
                    [
                        [t.sIris, silang.iris],
                        [t.sSeelabs, s ? s.total : "–"],
                        [t.sAsisten, silang.asisten.length],
                    ] as const
                ).map(([k, n]) => (
                    <div key={k}>
                        <dt>{k}</dt>
                        <dd className="mono">{n}</dd>
                    </div>
                ))}
            </dl>
            <p className="small">
                {s ? t.sSeelabsPada(waktuPanjang(s.pada, lang).split(" · ")[0]!, s.klp) : t.sSeelabsBelum}
            </p>
            {silang.asisten.length > 0 && (
                <Lipat judul={`${t.asistenH} (${silang.asisten.length})`}>
                    <p className="small">{t.asistenHint}</p>
                    {daftar(
                        silang.asisten.map((a) => ({
                            ...a,
                            sub: `${a.kode} · ${t.kelasIris[a.kelas] ?? a.kelas}`,
                        })),
                    )}
                </Lipat>
            )}
            {!!s?.bukanIris.length && <Lipat judul={t.bukanIrisH(s.bukanIris.length)}>{daftar(s.bukanIris)}</Lipat>}
            {!!s?.tanpaSeelabs.length && (
                <Lipat judul={t.tanpaSeelabsH(s.tanpaSeelabs.length)}>
                    {daftar(s.tanpaSeelabs.map((p) => ({ ...p, sub: t.kelasIris[p.kelas] ?? p.kelas })))}
                </Lipat>
            )}
        </section>
    );
}
