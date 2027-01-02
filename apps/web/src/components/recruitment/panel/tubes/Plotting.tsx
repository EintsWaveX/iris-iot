/** The evening before it starts: how many tables, which group sits where and when, who examines it, and the lock. */
import { useState } from "react";
import {
    ArrowsLeftRightIcon,
    CheckCircleIcon,
    LockIcon,
    PencilSimpleIcon,
    PlusIcon,
    ShuffleIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import type { TubesBoard, TubesBoardTable, TubesBoardTeam } from "../../../../lib/recruitment/tubes/api";
import Menu, { Baris } from "../../../reports/home/Menu";
import Confirm from "../../../ui/Confirm";
import StateView from "../../../ui/StateView";
import Stepper from "../../../ui/Stepper";
import { wib } from "../jadwal/bantu";
import { kapan, useKirim, type HalTubes } from "./bantu";
import { ML } from "./malamKata";
import { TB } from "./tubesKata";
import { Paged } from "../../../ui/Pager";
import OrderButtons from "../../../ui/OrderButtons";
import type { Lang } from "../../../../lib/language";
import PilihOrang from "../tes/malam/PilihOrang";
import SetelanDialog from "../SetelanDialog";

/** Picking the examiners of one group, or the PJ of the evening: who is free stands first, with what the others already do. */
/** `t` null: the PJ. */
function PilihPenguji({
    lang,
    b,
    t,
    sub,
    kirim,
    tutup,
}: {
    lang: Lang;
    b: TubesBoard;
    t: TubesBoardTeam | null;
    sub: string;
    kirim(aksi: string, body: unknown): Promise<string | null>;
    tutup(): void;
}) {
    const w = ML[lang].plot;
    const [awal] = useState(t ? t.penguji : b.pj),
        [isi, setIsi] = useState(awal);
    const lain = (nim: string) => b.teams.filter((x) => x.id !== t?.id && x.penguji.includes(nim));
    const jam = t?.giliran,
        bentrok = (nim: string) =>
            jam ? lain(nim).find((x) => x.giliran && x.giliran[0] < jam[1] && jam[0] < x.giliran[1]) : undefined;
    const [urut] = useState(() =>
        [...b.asisten].sort(
            (x, y) =>
                Number(!!bentrok(x.nim)) - Number(!!bentrok(y.nim)) ||
                lain(x.nim).length - lain(y.nim).length ||
                x.kode.localeCompare(y.kode),
        ),
    );
    const ket = (nim: string) => {
        const x = bentrok(nim),
            n = lain(nim).length;
        return x ? w.sibuk(x.name) : t && b.pj.includes(nim) ? w.jagaPj : n ? w.beban(n) : null;
    };
    const simpan = async () =>
        (await (t
            ? kirim("tubes-penguji", { teamId: t.id, nims: isi, dari: awal })
            : kirim("tubes-pj", { nims: isi, dari: awal }))) ?? true;
    return (
        <SetelanDialog
            lang={lang}
            title={t ? w.penguji(t.name) : w.pj}
            sub={sub}
            kotor={isi.join() !== awal.join()}
            kirim={simpan}
            onClose={tutup}
        >
            <PilihOrang
                lang={lang}
                label={t ? w.label : w.pj}
                hint={w.tekan}
                people={urut}
                value={isi}
                onChange={setIsi}
                ket={ket}
            />
        </SetelanDialog>
    );
}

export default function Plotting({ lang, b, refresh, ubah }: HalTubes) {
    const w = TB[lang],
        m = ML[lang],
        t = m.plot,
        { sibuk, kirim, tekan } = useKirim(lang, refresh);
    const [banyak, setBanyak] = useState<number | null>(null),
        [tanya, setTanya] = useState<"bagi" | "kunci" | "buka" | null>(null),
        [pilih, setPilih] = useState<number | "pj" | null>(null);
    const atur = b.rights.order && !b.plot,
        uji = b.rights.penguji && !b.plot;
    const tim = new Map(b.teams.map((x) => [x.id, x])),
        nama = (id: number) => tim.get(id)?.name ?? "",
        kode = (nim: string) => b.asisten.find((a) => a.nim === nim)?.kode ?? nim;
    const tanpa = b.teams.filter((x) => x.size && !x.table),
        n = banyak ?? (b.tables.length || 1),
        jamKe = (g: [string, string]) => m.antara(wib(g[0]).jam, wib(g[1]).jam);
    const ya = async (aksi: string, body?: unknown) => {
        await tekan(aksi, body);
        setTanya(null);
    };
    /** One table in a new order; whoever is put there leaves the other table. The rows move at once, their hours with the next answer. */
    async function susun(meja: TubesBoardTable, teamIds: number[]) {
        if (await tekan("tubes-order-set", { slotId: meja.slotId, teamIds, dari: meja.teamIds }))
            ubah((x) => ({
                ...x,
                tables: x.tables.map((y) => ({
                    ...y,
                    teamIds: y.slotId === meja.slotId ? teamIds : y.teamIds.filter((id) => !teamIds.includes(id)),
                })),
            }));
    }
    const geser = (meja: TubesBoardTable, i: number, ke: number) => {
        const ids = [...meja.teamIds];
        ids.splice(ke, 0, ...ids.splice(i, 1));
        return susun(meja, ids);
    };
    if (!b.presentasiEventId || !b.teams.length)
        return (
            <div className="pan-kosong">
                <StateView
                    kind="empty"
                    title={b.teams.length ? t.belumAcara : t.belumAda}
                    body={b.teams.length ? t.belumAcaraIsi : t.belumAdaIsi}
                />
            </div>
        );
    const terbuka = typeof pilih === "number" ? tim.get(pilih) : undefined,
        mejaDari = (x: TubesBoardTeam) => b.tables.find((y) => y.slotId === x.table?.slotId);
    return (
        <>
            {b.plot && (
                <div className="gbanner">
                    <LockIcon aria-hidden="true" />
                    <p>{t.terkunci(b.plot.by, kapan(b.plot.at, lang))}</p>
                    {b.rights.penguji && (
                        <button type="button" className="btn" disabled={sibuk} onClick={() => setTanya("buka")}>
                            {t.buka}
                        </button>
                    )}
                </div>
            )}
            <div className="pan-tbatur">
                {atur ? (
                    <>
                        <span className="acts">
                            <span className="lbl">{t.meja}</span>
                            <Stepper value={n} min={1} max={12} lang={lang} onChange={setBanyak} />
                            {n !== b.tables.length && (
                                <button
                                    type="button"
                                    className="btn btn--primary"
                                    disabled={sibuk}
                                    onClick={() =>
                                        void tekan("tubes-tables-make", { tables: n }).then(
                                            (ok) => ok && setBanyak(null),
                                        )
                                    }
                                >
                                    {t.terapkan(n)}
                                </button>
                            )}
                        </span>
                        {b.tables.length > 0 && (
                            <button
                                type="button"
                                className="btn"
                                disabled={sibuk}
                                onClick={() =>
                                    b.tables.some((x) => x.teamIds.length)
                                        ? setTanya("bagi")
                                        : void tekan("tubes-order-deal")
                                }
                            >
                                <ShuffleIcon aria-hidden="true" />
                                {t.bagi}
                            </button>
                        )}
                    </>
                ) : null}
                <span className="small">{t.lama(b.turnMinutes, b.jeda)}</span>
                {b.tables.length > 0 && (
                    <span className="pan-tbpj">
                        <span>
                            {t.pj} <b>{b.pj.map(kode).join(", ") || t.pjKosong}</b>
                        </span>
                        {b.rights.penguji && (
                            <button type="button" className="btn btn--small" onClick={() => setPilih("pj")}>
                                {b.pj.length ? t.pjUbah : t.pjPilih}
                            </button>
                        )}
                    </span>
                )}
            </div>
            {!b.plot && b.tables.length > 0 && (
                <Masalah
                    lang={lang}
                    b={b}
                    nama={nama}
                    kode={kode}
                    kunci={b.rights.penguji ? () => setTanya("kunci") : null}
                    sibuk={sibuk}
                />
            )}
            {tanpa.length > 0 && b.tables.length > 0 && (
                <section className="pan-tbbebas pan-tbtanpa" aria-labelledby="tb-tanpa">
                    <h2 id="tb-tanpa">{t.tanpaMeja}</h2>
                    <Paged items={tanpa} id="tubes-tanpa" size={10} lang={lang}>
                        {(hal) => (
                            <ul>
                                {hal.map((x) => (
                                    <li key={x.id} data-grup={x.id}>
                                        <b>{x.name}</b>
                                        {atur && (
                                            <Menu
                                                label={t.pilihMeja}
                                                pemicu={
                                                    <button
                                                        type="button"
                                                        className="btn btn--small"
                                                        disabled={sibuk}
                                                        aria-label={`${t.pilihMeja}: ${x.name}`}
                                                    >
                                                        {t.pilihMeja}
                                                    </button>
                                                }
                                                align="end"
                                            >
                                                {(tutup) =>
                                                    b.tables.map((y) => (
                                                        <Baris
                                                            key={y.slotId}
                                                            onClick={() => {
                                                                tutup();
                                                                void susun(y, [...y.teamIds, x.id]);
                                                            }}
                                                        >
                                                            {y.room}
                                                        </Baris>
                                                    ))
                                                }
                                            </Menu>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Paged>
                </section>
            )}
            {b.tables.length ? (
                <div className="grid grid-cols-[minmax(0,1fr)] gap-5 items-start wide:grid-cols-2">
                    {b.tables.map((x) => {
                        const isi = x.teamIds.flatMap((id) => tim.get(id) ?? []),
                            awal = isi.at(0)?.giliran,
                            akhir = isi.at(-1)?.giliran;
                        return (
                            <section key={x.slotId} className="card pan-tbmeja" aria-label={x.room}>
                                <div>
                                    <h2>{x.room}</h2>
                                    <p className="small">
                                        {awal && akhir
                                            ? `${t.giliran(isi.length)}, ${jamKe([awal[0], akhir[1]])}`
                                            : t.kosong}
                                    </p>
                                </div>
                                {x.lewat > 0 && (
                                    <p className="pan-catat">
                                        <WarningIcon aria-hidden="true" />
                                        <span>{t.lewat(x.lewat)}</span>
                                    </p>
                                )}
                                {isi.length > 0 && (
                                    <ol>
                                        {isi.map((g, i) => (
                                            <li key={g.id} data-grup={g.id}>
                                                <span className="num">{g.giliran && wib(g.giliran[0]).jam}</span>
                                                <span className="grid min-w-0">
                                                    <b className="nm">{g.name}</b>
                                                    <span className="small">
                                                        {b.topics.find((y) => y.id === g.topicId)?.title ??
                                                            w.tanpaTopik}
                                                    </span>
                                                </span>
                                                {atur && (
                                                    <span className="pan-tbgeser">
                                                        <OrderButtons
                                                            lang={lang}
                                                            name={g.name}
                                                            index={i}
                                                            count={isi.length}
                                                            disabled={sibuk}
                                                            onMove={(step) => void geser(x, i, i + step)}
                                                        />
                                                        <Menu
                                                            label={t.pindah(g.name)}
                                                            kecil
                                                            icon={<ArrowsLeftRightIcon aria-hidden="true" />}
                                                            align="end"
                                                        >
                                                            {(tutup) => (
                                                                <>
                                                                    {b.tables
                                                                        .filter((y) => y !== x)
                                                                        .map((y) => (
                                                                            <Baris
                                                                                key={y.slotId}
                                                                                onClick={() => {
                                                                                    tutup();
                                                                                    void susun(y, [...y.teamIds, g.id]);
                                                                                }}
                                                                            >
                                                                                {y.room}
                                                                            </Baris>
                                                                        ))}
                                                                    <Baris
                                                                        onClick={() => {
                                                                            tutup();
                                                                            void susun(
                                                                                x,
                                                                                x.teamIds.filter((id) => id !== g.id),
                                                                            );
                                                                        }}
                                                                    >
                                                                        {t.lepas}
                                                                    </Baris>
                                                                </>
                                                            )}
                                                        </Menu>
                                                    </span>
                                                )}
                                                <span className="flex flex-wrap items-center gap-1.5 max-tablet:col-start-2 max-tablet:col-span-2 tablet:justify-end">
                                                    {g.penguji.map((nim) => (
                                                        <span
                                                            key={nim}
                                                            className="pan-tbkode"
                                                            title={b.asisten.find((a) => a.nim === nim)?.nama}
                                                            data-merah={
                                                                b.masalah.some(
                                                                    (y) =>
                                                                        y.jenis === "bentrok" &&
                                                                        y.siapa === nim &&
                                                                        y.grup.includes(g.id),
                                                                ) || undefined
                                                            }
                                                        >
                                                            {kode(nim)}
                                                        </span>
                                                    ))}
                                                    {uji ? (
                                                        <button
                                                            type="button"
                                                            className={
                                                                g.penguji.length
                                                                    ? "icon-btn icon-btn--sm"
                                                                    : "btn btn--small"
                                                            }
                                                            aria-label={t.penguji(g.name)}
                                                            onClick={() => setPilih(g.id)}
                                                        >
                                                            {g.penguji.length ? (
                                                                <PencilSimpleIcon aria-hidden="true" />
                                                            ) : (
                                                                <PlusIcon aria-hidden="true" />
                                                            )}
                                                            {!g.penguji.length && t.pilihPenguji}
                                                        </button>
                                                    ) : (
                                                        !g.penguji.length && (
                                                            <span className="small">{m.giliran.tanpaPenguji}</span>
                                                        )
                                                    )}
                                                </span>
                                            </li>
                                        ))}
                                    </ol>
                                )}
                            </section>
                        );
                    })}
                </div>
            ) : (
                <div className="pan-kosong">
                    <StateView kind="empty" title={t.belumMeja} body={atur ? t.belumMejaIsi : ""} />
                </div>
            )}
            {tanya === "bagi" && (
                <Confirm
                    lang={lang}
                    title={t.bagiTanya}
                    body={t.bagiIsi}
                    no={w.batal}
                    yes={t.bagi}
                    busy={sibuk}
                    onNo={() => setTanya(null)}
                    onYes={() => void ya("tubes-order-deal")}
                />
            )}
            {tanya === "kunci" && (
                <Confirm
                    lang={lang}
                    title={t.kunciTanya}
                    body={t.kunciIsi}
                    no={w.batal}
                    yes={t.kunciYa}
                    busy={sibuk}
                    onNo={() => setTanya(null)}
                    onYes={() => void ya("tubes-plot-lock", { on: true })}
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
                    onYes={() => void ya("tubes-plot-lock", { on: false })}
                />
            )}
            {terbuka && (
                <PilihPenguji
                    key={terbuka.id}
                    lang={lang}
                    b={b}
                    t={terbuka}
                    sub={terbuka.giliran ? `${mejaDari(terbuka)?.room}, ${jamKe(terbuka.giliran)}` : t.tanpaMeja}
                    kirim={kirim}
                    tutup={() => setPilih(null)}
                />
            )}
            {pilih === "pj" && (
                <PilihPenguji lang={lang} b={b} t={null} sub={t.pjSub} kirim={kirim} tutup={() => setPilih(null)} />
            )}
        </>
    );
}

/** What keeps the plotting open, by name, and what is only worth a look. */
function Masalah({
    lang,
    b,
    nama,
    kode,
    kunci,
    sibuk,
}: Pick<HalTubes, "lang" | "b"> & {
    nama(id: number): string;
    kode(nim: string): string;
    kunci: (() => void) | null;
    sibuk: boolean;
}) {
    const t = ML[lang].plot,
        ada = b.masalah.length > 0;
    const kalimat = (x: TubesBoard["masalah"][number]) =>
        x.jenis === "bentrok"
            ? t.bentrok(kode(x.siapa), nama(x.grup[0]), nama(x.grup[1]))
            : x.jenis === "kurang"
              ? t.kurang(nama(x.grup[0]), x.n)
              : t.tanpaMejaIsi(nama(x.grup[0]));
    const belum = b.times.submit === "tutup" ? b.teams.filter((x) => x.status !== "complete").length : 0,
        kosong = b.tables.filter((x) => !x.teamIds.length).map((x) => x.room);
    const lihat = [belum > 0 && t.belumLengkap(belum), kosong.length > 0 && t.mejaKosong(kosong.join(", "))]
        .filter(Boolean)
        .join(" ");
    return (
        <section className={`gbanner pan-tbmasalah${ada ? " gbanner--warn" : ""}`} aria-label={t.beres}>
            {ada ? <WarningIcon aria-hidden="true" /> : <CheckCircleIcon aria-hidden="true" />}
            <div role="status">
                {ada ? (
                    <>
                        <h2>{t.beres}</h2>
                        <ul>
                            {b.masalah.map((x) => (
                                <li key={`${x.jenis}-${x.grup.join("-")}-${"siapa" in x ? x.siapa : ""}`}>
                                    {kalimat(x)}
                                </li>
                            ))}
                        </ul>
                    </>
                ) : (
                    <p>{t.aman}</p>
                )}
                {lihat && <p className="small">{lihat}</p>}
            </div>
            {kunci && (
                <button type="button" className="btn btn--primary" disabled={ada || sibuk} onClick={kunci}>
                    {t.kunci}
                </button>
            )}
        </section>
    );
}
