/** The evening itself: the turns by hour, one's own first, with who came. What a group builds opens as a page of its own. */
import { useTick } from "../../../../lib/app";
import { selisihJam } from "../../../../lib/clock";
import type { Lang } from "../../../../lib/language";
import type { TubesGiliran, TubesGiliranJawab } from "../../../../lib/recruitment/tubes/api";
import { useUrlState } from "../../../../lib/recruitment/url-state";
import Badge from "../../../ui/Badge";
import StateView from "../../../ui/StateView";
import { tgl } from "../../waktu";
import { wib } from "../jadwal/bantu";
import Kehadiran from "./Kehadiran";
import { ML } from "./malamKata";
import { TB } from "./tubesKata";

export interface HalGiliran {
    lang: Lang;
    d: TubesGiliranJawab;
    refresh(): void;
    ubah(f: (d: TubesGiliranJawab) => TubesGiliranJawab): void;
    buka(id: number): void;
    /** Opens the reader's own sheet of a group */
    nilai(id: number): void;
}

export default function Presentasi({ lang, d, refresh, ubah, buka, nilai }: HalGiliran) {
    const m = ML[lang],
        t = m.giliran,
        saya = d.groups.filter((g) => g.periksa),
        kini = useTick(10_000) + selisihJam();
    const [mau, setMau] = useUrlState<"" | "saya" | "semua">("giliran", "", ["", "saya", "semua"]);
    // Off the committee everything that comes is theirs to see: nothing to choose between.
    const pisah = d.panitia && saya.length > 0 && saya.length < d.groups.length,
        tampil = pisah && mau !== "semua" ? saya : d.groups;
    if (!d.groups.length)
        return (
            <div className="pan-kosong">
                <StateView
                    kind="empty"
                    title={d.panitia ? t.kosongSemua : t.kosong}
                    body={d.panitia ? t.kosongSemuaIsi : t.kosongIsi}
                />
            </div>
        );
    const jam = new Map<string, TubesGiliran[]>();
    for (const g of tampil) jam.set(g.giliran?.join() ?? "", [...(jam.get(g.giliran?.join() ?? "") ?? []), g]);
    const berikut = tampil.find((g) => g.giliran && Date.parse(g.giliran[0]) > kini)?.giliran?.[0];
    return (
        <div className="pan-tbgil">
            <div className="pan-tbkepala">
                <p>
                    {d.presentasiAt && t.judul(tgl(wib(d.presentasiAt).tanggal, lang), d.place)}
                    <span className="small">{t.lama(d.minutes)}</span>
                </p>
                {pisah && (
                    <div className="seg pan-tbsaring" role="group" aria-label={t.saring}>
                        <button type="button" aria-pressed={mau !== "semua"} onClick={() => setMau("saya")}>
                            {t.saya} <span className="n">{saya.length}</span>
                        </button>
                        <button type="button" aria-pressed={mau === "semua"} onClick={() => setMau("semua")}>
                            {t.semua} <span className="n">{d.groups.length}</span>
                        </button>
                    </div>
                )}
            </div>
            {!d.plot && <p className="small">{t.belumKunci}</p>}
            {[...jam].map(([k, groups]) => {
                const g = groups[0].giliran,
                    main = !!g && Date.parse(g[0]) <= kini && kini < Date.parse(g[1]);
                return (
                    <section key={k} className="pan-tbjam" data-kini={main || undefined}>
                        <h2>
                            {g ? m.antara(wib(g[0]).jam, wib(g[1]).jam) : t.tanpa}{" "}
                            {main ? (
                                <Badge tone="accent">{t.kini}</Badge>
                            ) : (
                                g && g[0] === berikut && <Badge tone="muted">{t.berikut}</Badge>
                            )}
                        </h2>
                        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 items-start wide:grid-cols-2">
                            {groups.map((x) => (
                                <Giliran
                                    key={x.id}
                                    lang={lang}
                                    d={d}
                                    g={x}
                                    refresh={refresh}
                                    ubah={ubah}
                                    buka={buka}
                                    nilai={nilai}
                                />
                            ))}
                        </div>
                    </section>
                );
            })}
            {tampil.some((g) => g.catat) && <p className="small">{t.aturan}</p>}
        </div>
    );
}

function Giliran({ lang, d, g, refresh, ubah, buka, nilai }: HalGiliran & { g: TubesGiliran }) {
    const t = ML[lang].giliran;
    return (
        <article className="card" data-grup={g.id} aria-labelledby={`tb-g${g.id}`}>
            <div className="pan-tbgkepala">
                <div>
                    <h3 id={`tb-g${g.id}`}>{g.name}</h3>
                    <p>{g.topic?.title ?? TB[lang].tanpaTopik}</p>
                    <p className="small">
                        {[
                            g.table,
                            g.penguji.length ? t.penguji(g.penguji.map((a) => a.kode).join(", ")) : t.tanpaPenguji,
                        ]
                            .filter(Boolean)
                            .join(", ")}
                    </p>
                </div>
                <div className="acts">
                    <button type="button" className="btn" onClick={() => buka(g.id)}>
                        {t.deskripsi}
                    </button>
                    {g.periksa && (
                        <button
                            type="button"
                            className={g.sheet?.sent || d.terkirim ? "btn" : "btn btn--primary"}
                            onClick={() => nilai(g.id)}
                        >
                            {g.sheet?.sent || d.terkirim ? t.lihatNilai : g.sheet ? t.lanjutNilai : t.nilai}
                        </button>
                    )}
                </div>
            </div>
            <ul className="pan-baris">
                {g.anggota.map((a) => (
                    <li key={a.candidateId}>
                        <span>{a.nama}</span>
                        <Kehadiran lang={lang} g={g} a={a} tetap={d.terkirim} refresh={refresh} ubah={ubah} />
                    </li>
                ))}
            </ul>
        </article>
    );
}
