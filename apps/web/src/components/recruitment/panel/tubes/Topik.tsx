/** The topics with their briefs, who has each, and the way to the wheels of the Techmeet. */
import { useState } from "react";
import { DiceFiveIcon, PlusIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import type { TubesBoard, TubesBoardTopic } from "../../../../lib/recruitment/tubes/api";
import Confirm from "../../../ui/Confirm";
import Drawer from "../../../ui/Drawer";
import Field from "../../../ui/Field";
import StateView from "../../../ui/StateView";
import TechmeetRundown from "../../TechmeetRundown";
import SetelanDialog from "../SetelanDialog";
import { useKirim, type HalTubes } from "./bantu";
import Roda from "./Roda";
import { TB } from "./tubesKata";
import { Paged } from "../../../ui/Pager";
import NumberRow from "../../../ui/NumberRow";

export default function Topik({ lang, b, refresh, rinci, bukaRinci }: HalTubes) {
    const w = TB[lang],
        t = w.topik,
        can = b.rights.topics;
    const [baru, setBaru] = useState(false),
        [layar, setLayar] = useState(false);
    const pilih = b.topics.find((x) => String(x.id) === rinci),
        punya = (id: number) => b.teams.filter((x) => x.topicId === id).map((x) => x.name);
    const tambah = can && (
        <button type="button" className={`btn${b.topics.length ? "" : " btn--primary"}`} onClick={() => setBaru(true)}>
            <PlusIcon aria-hidden="true" />
            {t.tambah}
        </button>
    );
    return (
        <div className="pan-tbtopik">
            {b.topics.length > 0 && (
                <div className="pan-tbkepala">
                    <p>
                        {t.diundi(b.teams.filter((x) => x.drawn).length, b.teams.length)}
                        {b.practice && <span className="small">{t.contoh}</span>}
                    </p>
                    <span className="acts">
                        {tambah}
                        {can && (
                            <button
                                type="button"
                                className="btn btn--primary"
                                disabled={!b.teams.length}
                                onClick={() => setLayar(true)}
                            >
                                <DiceFiveIcon aria-hidden="true" />
                                {t.layar}
                            </button>
                        )}
                    </span>
                </div>
            )}
            {b.topics.length ? (
                <Paged items={b.topics} id="topik" size={20} lang={lang}>
                    {(hal) => (
                        <div className="tw11">
                            <table className="tbl t11 pan-tbl">
                                <thead>
                                    <tr>
                                        <th>{w.bagian.topik}</th>
                                        <th>{t.dipakai}</th>
                                        <th>{t.kelompok}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {hal.map((x) => (
                                        <tr key={x.id}>
                                            <td className="who">
                                                <button
                                                    type="button"
                                                    className="row11"
                                                    onClick={() => bukaRinci(String(x.id))}
                                                >
                                                    <b>{x.title}</b>
                                                    <span className="small pan-tbbrief">{x.brief}</span>
                                                </button>
                                            </td>
                                            <td className="status">{w.dipakai(x.used, x.cap)}</td>
                                            <td className="pan-tborang">{punya(x.id).join(", ") || "–"}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </Paged>
            ) : (
                <div className="pan-kosong">
                    <StateView
                        kind="empty"
                        title={t.kosong}
                        body={can ? t.kosongIsi : ""}
                        action={tambah || undefined}
                    />
                </div>
            )}
            {b.times.techmeetAt && (
                <details className="pan-lipat">
                    <summary>{t.rundown}</summary>
                    <TechmeetRundown lang={lang} mulai={b.times.techmeetAt} />
                </details>
            )}
            {pilih && (
                <TopikLaci
                    key={pilih.id}
                    lang={lang}
                    x={pilih}
                    punya={punya(pilih.id)}
                    can={can}
                    refresh={refresh}
                    tutup={() => bukaRinci("")}
                />
            )}
            {baru && <TopikDialog lang={lang} x={null} refresh={refresh} tutup={() => setBaru(false)} />}
            {layar && <Roda lang={lang} b={b as TubesBoard} refresh={refresh} tutup={() => setLayar(false)} />}
        </div>
    );
}

function TopikLaci({
    lang,
    x,
    punya,
    can,
    refresh,
    tutup,
}: {
    lang: Lang;
    x: TubesBoardTopic;
    punya: string[];
    can: boolean;
    refresh(): void;
    tutup(): void;
}) {
    const w = TB[lang],
        t = w.topik,
        { sibuk, tekan } = useKirim(lang, refresh);
    const [buka, setBuka] = useState<"ubah" | "hapus" | null>(null);
    return (
        <Drawer
            open
            onClose={tutup}
            title={x.title}
            sub={w.dipakai(x.used, x.cap)}
            lang={lang}
            foot={
                can && (
                    <span className="acts">
                        <button type="button" className="btn btn--text-danger" onClick={() => setBuka("hapus")}>
                            {t.hapus}
                        </button>
                        <button type="button" className="btn btn--primary" onClick={() => setBuka("ubah")}>
                            {t.ubah}
                        </button>
                    </span>
                )
            }
        >
            <div className="pan-nilrinci">
                <h3>{t.brief}</h3>
                <p className="whitespace-pre-wrap">{x.brief}</p>
                <h3>{t.kelompok}</h3>
                {punya.length ? (
                    <ul className="pan-baris">
                        {punya.map((n) => (
                            <li key={n}>
                                <span>{n}</span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="small">{t.belumDipakai}</p>
                )}
            </div>
            {buka === "ubah" && <TopikDialog lang={lang} x={x} refresh={refresh} tutup={() => setBuka(null)} />}
            {buka === "hapus" && (
                <Confirm
                    lang={lang}
                    danger
                    title={t.hapusTanya(x.title)}
                    body={t.hapusIsi(x.used)}
                    no={w.batal}
                    yes={t.hapusYa}
                    busy={sibuk}
                    onNo={() => setBuka(null)}
                    onYes={() =>
                        void tekan("tubes-topic-delete", { id: x.id }, t.dihapus).then((ok) =>
                            ok ? tutup() : setBuka(null),
                        )
                    }
                />
            )}
        </Drawer>
    );
}

function TopikDialog({
    lang,
    x,
    refresh,
    tutup,
}: {
    lang: Lang;
    x: TubesBoardTopic | null;
    refresh(): void;
    tutup(): void;
}) {
    const t = TB[lang].topik,
        { kirim } = useKirim(lang, refresh);
    // The topic as this opened it: the server refuses when a colleague's text is there by now.
    const [dari] = useState({ title: x?.title ?? "", brief: x?.brief ?? "", cap: x?.cap ?? 3 });
    const [v, setV] = useState(dari),
        [periksa, setPeriksa] = useState(false);
    const kotor = v.title !== dari.title || v.brief !== dari.brief || v.cap !== dari.cap;
    async function simpan() {
        setPeriksa(true);
        if (!v.title.trim() || !v.brief.trim()) return TB[lang].isi.periksa;
        return (await kirim("tubes-topic-save", x ? { id: x.id, ...v, dari } : v)) ?? true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={x ? t.ubah : t.tambah}
            size="wide"
            kotor={kotor}
            selalu={!x}
            kirim={simpan}
            onClose={tutup}
        >
            <Field label={t.judul} error={periksa && !v.title.trim() ? t.isiJudul : undefined}>
                <input value={v.title} maxLength={80} onChange={(e) => setV({ ...v, title: e.target.value })} />
            </Field>
            <Field label={t.brief} error={periksa && !v.brief.trim() ? t.isiBrief : undefined}>
                <textarea
                    rows={8}
                    value={v.brief}
                    maxLength={2000}
                    onChange={(e) => setV({ ...v, brief: e.target.value })}
                />
            </Field>
            <NumberRow
                lang={lang}
                name={t.cap}
                value={v.cap}
                min={1}
                max={40}
                unit={t.unit}
                onChange={(cap) => setV({ ...v, cap })}
            />
        </SetelanDialog>
    );
}
