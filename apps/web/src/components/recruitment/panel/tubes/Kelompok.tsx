/** Who works with whom: the CaAs still without a group, every group, and the lock that lets the CaAs see theirs. */
import { useState } from "react";
import { CheckCircleIcon } from "@phosphor-icons/react";
import type { TubesBoardTeam } from "../../../../lib/recruitment/tubes-api";
import Pager, { NOUN, usePager } from "../../../ui/Pager";
import Badge from "../../../v2/Badge";
import Confirm from "../../../v2/Confirm";
import StateView from "../../../v2/StateView";
import type { Lang } from "../../../../lib/kelas";
import { depan } from "../jadwal/bantu";
import { useKirim, type HalTubes } from "./bantu";
import GrupLaci from "./GrupLaci";
import { TB } from "./tubesKata";

export function Ukuran({ lang, t }: { lang: Lang; t: TubesBoardTeam }) {
    const w = TB[lang];
    return t.problem ? <Badge tone="warn">{w.kelompok[t.problem](t.size)}</Badge> : <>{w.orang(t.size)}</>;
}

export default function Kelompok({ lang, b, refresh, rinci, bukaRinci }: HalTubes) {
    const w = TB[lang],
        t = w.kelompok,
        can = b.rights.teams,
        { sibuk, tekan } = useKirim(lang, refresh);
    const [tanya, setTanya] = useState<"bagi" | "kunci" | "buka" | null>(null);
    const bebas = b.candidates.filter((c) => c.teamId === null),
        salah = b.teams.filter((x) => x.problem).length,
        topik = (id: number | null) => b.topics.find((x) => x.id === id)?.title ?? w.tanpaTopik;
    const pg = usePager(b.teams, { id: "tubes-kelompok", size: 20 }),
        pilih = b.teams.find((x) => String(x.id) === rinci);
    const ya = async (aksi: string, body?: unknown) => {
        await tekan(aksi, body);
        setTanya(null);
    };
    if (!b.candidates.length && !b.teams.length)
        return (
            <div className="pan-kosong">
                <StateView kind="empty" title={t.belumAda} body={t.belumAdaIsi} />
            </div>
        );
    return (
        <>
            {/* Practice shows every CaAs their group at once: there is nothing to lock. */}
            {b.times.locked && !b.practice && (
                <div className="gbanner">
                    <CheckCircleIcon aria-hidden="true" />
                    <p>{t.terkunci}</p>
                    {can && (
                        <button type="button" className="btn" disabled={sibuk} onClick={() => setTanya("buka")}>
                            {t.buka}
                        </button>
                    )}
                </div>
            )}
            <dl className="figs">
                {(
                    [
                        [t.jumlah, b.teams.length],
                        [t.sudah, b.candidates.length - bebas.length],
                        [t.belum, bebas.length],
                    ] as const
                ).map(([k, v]) => (
                    <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                    </div>
                ))}
            </dl>
            {bebas.length > 0 && (
                <section className="pan-tbbebas" aria-labelledby="tb-bebas">
                    <div className="pan-tbkepala">
                        <h2 id="tb-bebas">{t.belum}</h2>
                        {can && (
                            <button type="button" className="btn" disabled={sibuk} onClick={() => setTanya("bagi")}>
                                {t.bagi}
                            </button>
                        )}
                    </div>
                    <ul>
                        {bebas.map((c) => (
                            <li key={c.id}>
                                <span>
                                    <b>{c.nama}</b>
                                    <span className="small">{`${c.nim} · ${c.kelas}`}</span>
                                </span>
                                {can && (
                                    <button
                                        type="button"
                                        className="btn btn--small"
                                        disabled={sibuk}
                                        aria-label={`${t.buat}: ${c.nama}`}
                                        onClick={() =>
                                            void tekan(
                                                "tubes-team-admin",
                                                { op: "make", candidateId: c.id },
                                                t.dibuat(depan(c.nama)),
                                            )
                                        }
                                    >
                                        {t.buat}
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            {b.teams.length ? (
                <div className="tw11">
                    <table className="tbl t11 pan-tbl">
                        <thead>
                            <tr>
                                <th>{t.jumlah}</th>
                                <th>{t.topik}</th>
                                <th>{t.anggota}</th>
                                <th>{t.ukuran}</th>
                                <th>{t.mentor}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {pg.rows.map((x) => (
                                <tr key={x.id}>
                                    <td className="who">
                                        <button type="button" className="row11" onClick={() => bukaRinci(String(x.id))}>
                                            <b>{x.name}</b>
                                        </button>
                                    </td>
                                    <td>{topik(x.topicId)}</td>
                                    <td className="pan-tborang">{x.members.map((m) => depan(m.nama)).join(", ")}</td>
                                    <td className="status">
                                        <Ukuran lang={lang} t={x} />
                                    </td>
                                    <td>{x.mentor || "–"}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ) : (
                <div className="pan-kosong">
                    <StateView kind="empty" title={t.kosong} body={can ? t.kosongIsi : ""} />
                </div>
            )}
            <Pager pg={pg} noun={NOUN[lang].tim} lang={lang} />
            {can && !b.times.locked && (
                <div className="flex flex-wrap items-center justify-end gap-x-5 gap-y-3">
                    <p className="small">{t.sebelum}</p>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!b.teams.length || sibuk}
                        onClick={() => setTanya("kunci")}
                    >
                        {t.kunci}
                    </button>
                </div>
            )}
            {tanya === "bagi" && (
                <Confirm
                    lang={lang}
                    title={t.bagiTanya}
                    body={t.bagiIsi(bebas.length, b.setting.teamMin, b.setting.teamMax)}
                    no={w.batal}
                    yes={t.bagiYa}
                    busy={sibuk}
                    onNo={() => setTanya(null)}
                    onYes={() => void ya("tubes-team-auto")}
                />
            )}
            {tanya === "kunci" && (
                <Confirm
                    lang={lang}
                    title={t.kunciTanya}
                    body={[
                        t.kunciIsi,
                        bebas.length > 0 && t.kunciBelum(bebas.length),
                        salah > 0 && t.kunciUkuran(salah),
                    ]
                        .filter(Boolean)
                        .join(" ")}
                    no={w.batal}
                    yes={t.kunciYa}
                    busy={sibuk}
                    onNo={() => setTanya(null)}
                    onYes={() => void ya("tubes-team-lock", { mode: "closed" })}
                />
            )}
            {tanya === "buka" && (
                <Confirm
                    lang={lang}
                    title={t.bukaTanya}
                    body={t.bukaIsi}
                    no={w.batal}
                    yes={t.buka}
                    busy={sibuk}
                    onNo={() => setTanya(null)}
                    onYes={() => void ya("tubes-team-lock", { mode: "open" })}
                />
            )}
            {pilih && (
                <GrupLaci
                    key={pilih.id}
                    lang={lang}
                    b={b}
                    t={pilih}
                    bebas={bebas}
                    refresh={refresh}
                    tutup={() => bukaRinci("")}
                />
            )}
        </>
    );
}
