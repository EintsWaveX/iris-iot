/** Every group with what its examiners' sheets come to, the gaps to settle, and sending it all to the Cutting. */
import { useState, type ReactNode } from "react";
import {
    CheckCircleIcon,
    DownloadSimpleIcon,
    MagnifyingGlassIcon,
    PrinterIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import { isFail, recPost } from "../../../../lib/recruitment/client";
import { useRecOrang } from "../../../../lib/recruitment/practice-client";
import { bukaBagian } from "../../../../lib/recruitment/panel-tab";
import type { RekapGrupTb, TubesRekapJawab } from "../../../../lib/recruitment/tubes/api";
import { useUrlText } from "../../../../lib/recruitment/url-state";
import { unduhXlsx } from "../../../../lib/xlsx";
import Badge from "../../../ui/Badge";
import StateView from "../../../ui/StateView";
import { bi } from "../iv/ivStrings";
import { bilang, hariSingkat, wib } from "../jadwal/bantu";
import { NADA_HADIR } from "./Kehadiran";
import { angka } from "./lembar/Nilai";
import { LT } from "./lembar/lembarKata";
import { ML } from "./malamKata";
import { RT } from "./rekapKata";
import SepakatDialog from "./SepakatDialog";
import { TB } from "./tubesKata";
import { Paged } from "../../../ui/Pager";

const T = "tubes";
/** More than this many names fold into a number */
const NAMA_MAX = 6;

interface Hal {
    lang: Lang;
    d: TubesRekapJawab;
    refresh(): void;
    /** Opens an examiner's sheet; without a NIM the reader's own */
    buka(id: number, oleh?: string): void;
}

/** Whether a score still waits for its examiners. */
const menunggu = (d: TubesRekapJawab, g: RekapGrupTb, kunci: string) =>
    g.nilai[kunci] === undefined ||
    (!d.terkirim && g.penguji.filter((x) => g.oleh[x.nim]?.[kunci] !== undefined).length < d.minPenguji);

export default function Rekap({ lang, d, refresh, buka }: Hal) {
    const t = RT[lang],
        [sibuk, setSibuk] = useState(false),
        [cari, setCari] = useUrlText("tq"),
        kata = cari.trim().toLowerCase();
    const [sepakat, setSepakat] = useState<{ g: RekapGrupTb; kunci: string; nama: string } | null>(null);
    const sebut = (nama: string[]) =>
        [...nama.slice(0, NAMA_MAX), nama.length > NAMA_MAX && t.lagi(nama.length - NAMA_MAX)]
            .filter(Boolean)
            .join(", ");
    const list = d.grup.filter(
        (g) =>
            !kata || [g.name, ...g.anggota.flatMap((a) => [a.nama, a.nim])].some((x) => x.toLowerCase().includes(kata)),
    );
    const belum = d.grup.filter((g) => !g.siap),
        saat = d.terkirim && wib(d.terkirim.at);
    async function kirim(on: boolean) {
        setSibuk(true);
        const r = await recPost<{ ok: true }>("stage-send", { stage: T, on });
        setSibuk(false);
        if (isFail(r)) bilang(t.galat[r.kode] ?? t.gagal, "danger");
        else bilang(on ? t.dikirim : t.ditarik);
        refresh();
    }
    function unduh() {
        // A group that began before a criterion changed keeps its own, so the columns are those of all groups together.
        const kolom = new Map(d.grup.flatMap((g) => g.kriteria.map((k) => [k.key, bi(k.label, lang)] as const)));
        void unduhXlsx(
            "rekap-tubes",
            [
                t.kelompok,
                t.nama,
                "NIM",
                t.hadir,
                ...kolom.values(),
                t.sistem,
                t.bonus,
                t.pemahaman,
                t.pengerjaan,
                t.total,
                t.penguji,
            ],
            list.flatMap((g) =>
                g.anggota.map((a) => [
                    g.name,
                    a.nama,
                    a.nim,
                    a.hadir ? ML[lang].giliran.hadir[a.hadir] : "",
                    ...[...kolom.keys()].map((k) =>
                        menunggu(d, g, `g:${k}`) || g.beda.some((x) => x.key === `g:${k}`) ? "" : g.nilai[`g:${k}`]!,
                    ),
                    g.sistem ?? "",
                    g.bonus ?? "",
                    a.p ?? "",
                    a.k ?? "",
                    a.total ?? "",
                    g.penguji.map((x) => x.kode).join(", "),
                ]),
            ),
            "Rekap",
        );
    }
    if (!d.grup.length)
        return (
            <div className="pan-kosong">
                <StateView kind="empty" title={t.kosong} body={t.kosongIsi} />
            </div>
        );
    return (
        <div className="pan-tbrekap">
            {d.terkirim ? (
                <div className="gbanner">
                    <CheckCircleIcon aria-hidden="true" />
                    <p>{t.terkirim(d.terkirim.by, hariSingkat(saat!.tanggal, lang), saat!.jam)}</p>
                    {!d.terkunci && (
                        <button type="button" className="btn" disabled={sibuk} onClick={() => void kirim(false)}>
                            {t.tarik}
                        </button>
                    )}
                    <button type="button" className="btn" onClick={() => bukaBagian(T, "cutting")}>
                        {t.bukaCutting}
                    </button>
                </div>
            ) : (
                belum.length > 0 &&
                !d.latihan && (
                    <div className="gbanner gbanner--warn">
                        <WarningIcon aria-hidden="true" />
                        <p>
                            {t.tunggu(belum.length)} <b>{sebut(belum.map((g) => g.name))}</b>
                        </p>
                    </div>
                )
            )}
            {!d.terkirim && !d.latihan && d.tanpaKelompok.length > 0 && (
                <div className="gbanner gbanner--warn">
                    <WarningIcon aria-hidden="true" />
                    <p>
                        {t.tanpaKelompok(d.tanpaKelompok.length)} <b>{sebut(d.tanpaKelompok)}</b>
                    </p>
                </div>
            )}
            <div className="fbar11">
                <label className="field field--grow">
                    <MagnifyingGlassIcon aria-hidden="true" />
                    <input
                        type="search"
                        placeholder={t.cari}
                        aria-label={t.cari}
                        value={cari}
                        onChange={(e) => setCari(e.target.value)}
                    />
                </label>
                <button type="button" className="btn" onClick={unduh}>
                    <DownloadSimpleIcon aria-hidden="true" />
                    {t.xlsx}
                </button>
                <button type="button" className="btn" onClick={() => window.print()}>
                    <PrinterIcon aria-hidden="true" />
                    {t.cetak}
                </button>
                {!d.terkirim && (
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={(belum.length > 0 && !d.latihan) || sibuk}
                        onClick={() => void kirim(true)}
                    >
                        {t.kirim}
                    </button>
                )}
            </div>
            <p className="small">
                {t.jelas(d.minPenguji, d.selisih)} {LT[lang].rumus(d.bobot.p, d.bobot.k, d.bobot.s, d.bobot.b)}
            </p>
            {list.length ? (
                <Paged items={list} id="tubes-rekap" size={10} lang={lang}>
                    {(hal) => (
                        <div className="pan-tbgrups">
                            {hal.map((g) => (
                                <Grup
                                    key={g.id}
                                    lang={lang}
                                    d={d}
                                    g={g}
                                    buka={buka}
                                    sepakati={(kunci, nama) => setSepakat({ g, kunci, nama })}
                                />
                            ))}
                        </div>
                    )}
                </Paged>
            ) : (
                <div className="pan-kosong">
                    <StateView kind="empty" title={TB[lang].takCocok} body={TB[lang].takCocokIsi} />
                </div>
            )}
            {sepakat && <SepakatDialog lang={lang} {...sepakat} refresh={refresh} tutup={() => setSepakat(null)} />}
        </div>
    );
}

function Grup({
    lang,
    d,
    g,
    buka,
    sepakati,
}: Omit<Hal, "refresh"> & { g: RekapGrupTb; sepakati(kunci: string, nama: string): void }) {
    const t = RT[lang],
        h = ML[lang].giliran.hadir,
        aku = useRecOrang()?.nim;
    const semua = g.kriteria.length + 1 + g.anggota.reduce((n, a) => n + ((a.hadir ?? "hadir") === "hadir" ? 2 : 1), 0);
    const keadaan = (x: RekapGrupTb["penguji"][number]) => {
        const n = x.kurang.filter((k) => !k.startsWith("hadir:")).length;
        return x.sent
            ? [t.terkirimJam(wib(x.sent).jam), x.editedAt && t.diubah].filter(Boolean).join(", ")
            : n === semua
              ? t.belumMulai
              : t.kurang(n);
    };
    /** One score of the group or of a member: the mean, what was agreed, a gap to settle, or still waiting. */
    const nilai = (kunci: string, nama: string): ReactNode => {
        const v = g.nilai[kunci]!,
            oleh = g.penguji.filter((x) => g.oleh[x.nim]?.[kunci] !== undefined);
        const tombol = (teks: string, kelas: string) => (
            <button
                type="button"
                className={kelas}
                aria-label={`${teks}: ${nama}`}
                onClick={() => sepakati(kunci, nama)}
            >
                {teks}
            </button>
        );
        if (g.beda.some((x) => x.key === kunci))
            return (
                <span className="pan-tbsel">
                    <span data-beda>
                        {oleh.map((x) => `${x.kode} ${angka(g.oleh[x.nim]![kunci]!, lang)}`).join(", ")}
                    </span>
                    {tombol(t.sepakati, "btn btn--small")}
                </span>
            );
        if (menunggu(d, g, kunci)) return <span className="small">{t.menunggu}</span>;
        if (g.sepakat[kunci] === undefined) return angka(v, lang);
        return (
            <span className="pan-tbsel">
                {angka(v, lang)}{" "}
                {d.terkirim ? <span className="small">{t.disepakati}</span> : tombol(t.disepakati, "linkbtn")}
            </span>
        );
    };
    const punya = (label: string, a: { nama: string }) => `${label} ${a.nama}`;
    return (
        <section className="card" data-grup={g.id} aria-labelledby={`tr-${g.id}`}>
            <div className="card__head">
                <h3 id={`tr-${g.id}`}>{g.name}</h3>
                {!g.tutup && (
                    <Badge tone={g.siap ? "ok" : g.beda.length ? "danger" : "muted"}>
                        {g.siap ? t.siap : g.beda.length ? t.beda(g.beda.length) : t.belum}
                    </Badge>
                )}
            </div>
            <div className="pan-tboleh">
                {!g.penguji.length && <span className="small">{t.kurangPenguji}</span>}
                {g.penguji.map((x) => {
                    const isi = (
                        <>
                            <b>{x.kode}</b> <span className="small">{keadaan(x)}</span>
                        </>
                    );
                    // Until the own sheet is sent the others' stay closed.
                    return g.tutup ? (
                        <span key={x.nim} data-oleh={x.nim}>
                            {isi}
                        </span>
                    ) : (
                        <button
                            key={x.nim}
                            type="button"
                            className="btn btn--small"
                            data-oleh={x.nim}
                            title={t.bukaLembar(x.kode)}
                            onClick={() => buka(g.id, x.nim === aku ? undefined : x.nim)}
                        >
                            {isi}
                        </button>
                    );
                })}
            </div>
            {g.tutup ? (
                <div className="pan-catat">
                    <WarningIcon aria-hidden="true" />
                    <span>{t.tutup}</span>
                    <button type="button" className="btn btn--small" onClick={() => buka(g.id)}>
                        {ML[lang].giliran.nilai}
                    </button>
                </div>
            ) : (
                <>
                    <dl className="figs">
                        {g.kriteria.map((k) => (
                            <div key={k.key}>
                                <dt>{bi(k.label, lang)}</dt>
                                <dd data-nilai={`g:${k.key}`}>{nilai(`g:${k.key}`, bi(k.label, lang))}</dd>
                            </div>
                        ))}
                        <div>
                            <dt>{t.sistem}</dt>
                            <dd data-sistem>
                                {g.sistem === null ? (
                                    <span className="small">{t.menunggu}</span>
                                ) : (
                                    angka(g.sistem, lang)
                                )}
                            </dd>
                        </div>
                        <div>
                            <dt>{t.bonus}</dt>
                            <dd data-nilai="b">{nilai("b", t.bonus)}</dd>
                        </div>
                    </dl>
                    <div className="tw11">
                        <table className="tbl t11">
                            <thead>
                                <tr>
                                    <th>{t.nama}</th>
                                    <th>{t.hadir}</th>
                                    <th>{t.pemahaman}</th>
                                    <th>{t.pengerjaan}</th>
                                    <th className="num">{t.total}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {g.anggota.map((a) => (
                                    <tr key={a.id} data-anggota={a.id}>
                                        <td className="who">
                                            <b>{a.nama}</b>
                                        </td>
                                        <td className="status">
                                            {a.hadir ? (
                                                <Badge tone={NADA_HADIR[a.hadir]}>{h[a.hadir]}</Badge>
                                            ) : (
                                                <span className="small">{t.belumHadir}</span>
                                            )}
                                        </td>
                                        {(["p", "k"] as const).map((x) => {
                                            const label = x === "p" ? t.pemahaman : t.pengerjaan;
                                            return (
                                                <td key={x} className="status" data-nilai={`${x}:${a.id}`}>
                                                    <span className="small tablet:hidden">{label} </span>
                                                    {x === "p" && a.hadir && a.hadir !== "hadir"
                                                        ? 0
                                                        : nilai(`${x}:${a.id}`, punya(label, a))}
                                                </td>
                                            );
                                        })}
                                        <td className="num total">
                                            {a.total === null ? (
                                                <span className="small">{t.menunggu}</span>
                                            ) : (
                                                <b>{angka(a.total, lang)}</b>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </section>
    );
}
