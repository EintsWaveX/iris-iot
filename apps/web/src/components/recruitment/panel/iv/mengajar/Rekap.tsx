/** Every sheet of Mengajar in one list, and sending it all to the Cutting. The scores stay here: only the result and the conclusion are decided on. */
import { useState } from "react";
import { CheckCircleIcon, DownloadSimpleIcon, MagnifyingGlassIcon, WarningIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import { isFail, recPost } from "../../../../../lib/recruitment/client";
import { useRekap } from "../../../../../lib/recruitment/interview/client";
import type { RekapResponse, RekapRow } from "../../../../../lib/recruitment/interview/teaching";
import { bukaBagian } from "../../../../../lib/recruitment/panel-tab";
import { useUrlState, useUrlText } from "../../../../../lib/recruitment/url-state";
import { unduhXlsx } from "../../../../../lib/xlsx";
import Pager, { NOUN, usePager } from "../../../../ui/Pager";
import Badge from "../../../../ui/Badge";
import Drawer from "../../../../ui/Drawer";
import LoadView from "../../../../ui/LoadView";
import StateView from "../../../../ui/StateView";
import { bilang, hariSingkat, wib } from "../../jadwal/bantu";
import { bi, IV, kasusText } from "../ivStrings";
import { NV } from "../wawancara/nilai/nilaiKata";
import { PN } from "../penilaianStrings";
import { unduhLembarMengajar } from "../lembarPdf";
import IsiLembar from "./IsiLembar";
import { MG } from "./mengajarStrings";
import { RK } from "./rekapKata";
import type { ResultsProps } from "../TahapIv";

const M = "mengajar";
const HASIL = ["lolos", "ragu", "cut"] as const;
const SARING = ["semua", ...HASIL, "belum", "tidak"] as const;
type Hasil = Exclude<(typeof SARING)[number], "semua">;
const NADA = { lolos: "ok", ragu: "warn", cut: "danger", belum: "muted" } as const;
/** Out is out and an Izin waits for its Susulan, whatever the sheet has already. */
const hasilnya = (r: RekapRow): Hasil => (r.case?.status ? "tidak" : r.dikirim ? r.verdict! : "belum");
/** Gugur is settled; an Izin still owes the sheet of its Susulan, as the server counts it */
const hutang = (r: RekapRow) => !r.dikirim && r.case?.status !== "gugur";
/** More than this many names fold into a number */
const NAMA_MAX = 6;

export default function Rekap({ lang, rinci, bukaRinci, bukaLembar }: ResultsProps) {
    const t = RK[lang],
        q = useRekap(),
        d = q.data;
    return (
        <div className="pan-nilai pan-mgrekap">
            {!d ? (
                <div className="pan-kosong">
                    <LoadView lang={lang} poll={q} loading={t.muat} failed={t.gagal} body={t.gagalIsi} />
                </div>
            ) : d.rows.length ? (
                <Semua
                    lang={lang}
                    d={d}
                    rinci={rinci}
                    bukaRinci={bukaRinci}
                    bukaLembar={(id) => bukaLembar(id, true)}
                    segar={q.refresh}
                />
            ) : (
                <div className="pan-kosong">
                    <StateView kind="empty" title={t.kosong} body={t.kosongIsi} />
                </div>
            )}
        </div>
    );
}

function Semua({
    lang,
    d,
    rinci,
    bukaRinci,
    bukaLembar,
    segar,
}: {
    lang: Lang;
    d: RekapResponse;
    rinci: string;
    bukaRinci(id: string): void;
    bukaLembar(id: number): void;
    segar(): void;
}) {
    const t = RK[lang],
        [sibuk, setSibuk] = useState(false),
        [menyusun, setMenyusun] = useState(false);
    const [cari, setCari] = useUrlText("rq"),
        [saring, setSaring] = useUrlState("rf", "semua", SARING),
        kata = cari.trim().toLowerCase();
    const n = (h: Hasil) => d.rows.filter((r) => hasilnya(r) === h).length;
    const nama = (h: Hasil) =>
        h === "belum" ? t.belum : h === "tidak" ? t.tidak : bi(d.hasil[HASIL.indexOf(h)]!, lang);
    /** Why somebody is not judged */
    const sebab = ({ case: c }: RekapRow) => {
        if (!c?.status) return "";
        const w = MG[lang].datang;
        if (c.kind === "telat") return w.telat(c.minutes ?? 0);
        if (c.kind !== "absen") return kasusText(IV(lang).kasus.kinds[c.kind as "sakit"] ?? c.kind, M, lang, null);
        return c.status === "gugur"
            ? w.pilih.absen
            : `${w.pilih.izin}: ${bi(d.alasan.find((x) => x.key === c.why)?.label ?? { id: "-", en: "-" }, lang)}`;
    };
    const tanda = (r: RekapRow) => {
        const h = hasilnya(r);
        return h === "tidak" ? (
            <Badge tone={r.case!.status === "gugur" ? "danger" : "warn"}>{MG[lang].datang[r.case!.status!]}</Badge>
        ) : (
            <Badge tone={NADA[h]}>{nama(h)}</Badge>
        );
    };
    const tempat = (r: RekapRow) =>
        r.startsAt ? `${r.room} · ${hariSingkat(wib(r.startsAt).tanggal, lang)}, ${wib(r.startsAt).jam}` : t.tanpaSesi;
    const isi = (r: RekapRow) => sebab(r) || (r.dikirim ? t.dari(r.diisi, r.dari) : "–");

    const list = d.rows.filter(
        (r) =>
            (saring === "semua" || hasilnya(r) === saring) &&
            (!kata || `${r.nama} ${r.nim} ${r.kode ?? ""}`.toLowerCase().includes(kata)),
    );
    const pg = usePager(list, { id: "rekap-mengajar", size: 20, reset: [kata, saring] });
    const pilih = d.rows.find((r) => String(r.id) === rinci),
        kurang = d.rows.filter(hutang);
    const sebut = (nama: string[]) =>
        [...nama.slice(0, NAMA_MAX), nama.length > NAMA_MAX && t.lagi(nama.length - NAMA_MAX)]
            .filter(Boolean)
            .join(", ");
    const kirim = async (on: boolean) => {
        setSibuk(true);
        const r = await recPost<{ ok: true }>("stage-send", { stage: M, on });
        setSibuk(false);
        if (isFail(r)) bilang(t.galat[r.kode] ?? t.gagalKirim, "danger");
        else bilang(on ? t.dikirim : t.ditarik);
        segar();
    };
    const unduh = () => {
        const kolom = d.rows.find((r) => r.lembar)?.lembar?.baris.map((x) => bi(x.label, lang)) ?? [];
        void unduhXlsx(
            "rekap-mengajar",
            [
                "CaAs",
                "NIM",
                "Kode CaAs",
                t.sesi,
                t.penguji,
                t.hasil,
                t.tidak,
                t.kesimpulan,
                t.tambahan,
                t.info,
                ...kolom,
            ],
            list.map((r) => [
                r.nama,
                r.nim,
                r.kode ?? "",
                tempat(r),
                r.penguji.join(", "),
                hasilnya(r) === "tidak" ? MG[lang].datang[r.case!.status!] : nama(hasilnya(r)),
                sebab(r),
                r.lembar?.kesimpulan ?? "",
                r.lembar?.tambahan ?? "",
                r.lembar?.info ?? "",
                ...(r.lembar?.baris.map((x) => x.skor) ?? []),
            ]),
            "Rekap",
        );
    };
    const pdf = async (r: RekapRow) => {
        setMenyusun(true);
        const ok = await unduhLembarMengajar(r, r.verdict && nama(r.verdict), lang).catch(() => false);
        setMenyusun(false);
        if (!ok) bilang(PN[lang].pdfFail, "danger");
    };
    const saatKirim = d.terkirim && wib(d.terkirim.at);
    return (
        <>
            {d.terkirim ? (
                <div className="gbanner">
                    <CheckCircleIcon aria-hidden="true" />
                    <p>{t.terkirim(d.terkirim.by, hariSingkat(saatKirim!.tanggal, lang), saatKirim!.jam)}</p>
                    {!d.terkunci && (
                        <button type="button" className="btn" disabled={sibuk} onClick={() => void kirim(false)}>
                            {t.tarik}
                        </button>
                    )}
                    <button type="button" className="btn" onClick={() => bukaBagian(M, "cutting")}>
                        {t.bukaCutting}
                    </button>
                </div>
            ) : (
                kurang.length > 0 &&
                !d.latihan && (
                    <div className="gbanner gbanner--warn">
                        <WarningIcon aria-hidden="true" />
                        <p>
                            {t.tunggu(kurang.length)} <b>{sebut(kurang.map((r) => r.nama))}</b>
                        </p>
                    </div>
                )
            )}
            {!d.terkirim && !d.latihan && d.tanpaSesi.length > 0 && (
                <div className="gbanner gbanner--warn">
                    <WarningIcon aria-hidden="true" />
                    <p>
                        {t.belumSesi(d.tanpaSesi.length)} <b>{sebut(d.tanpaSesi)}</b>
                    </p>
                </div>
            )}
            <dl className="figs">
                <div>
                    <dt>{t.masuk}</dt>
                    <dd>{`${d.rows.filter((r) => r.dikirim).length}/${d.rows.filter((r) => r.dikirim || hutang(r)).length}`}</dd>
                </div>
                {([...HASIL, "tidak"] as const).map((h) => (
                    <div key={h}>
                        <dt>{nama(h)}</dt>
                        <dd>{n(h)}</dd>
                    </div>
                ))}
            </dl>
            <div className="fbar11">
                <label className="field field--grow">
                    <MagnifyingGlassIcon aria-hidden="true" />
                    <input
                        type="search"
                        placeholder={PN[lang].search}
                        aria-label={PN[lang].search}
                        value={cari}
                        onChange={(e) => setCari(e.target.value)}
                    />
                </label>
                <div className="seg seg--wrap" role="group" aria-label={PN[lang].filterLabel}>
                    {SARING.map((x) => (
                        <button key={x} type="button" aria-pressed={saring === x} onClick={() => setSaring(x)}>
                            {x === "semua" ? t.semua : nama(x)}
                        </button>
                    ))}
                </div>
                <button type="button" className="btn" onClick={unduh}>
                    <DownloadSimpleIcon aria-hidden="true" />
                    {NV[lang].xlsx}
                </button>
            </div>
            {!list.length ? (
                <div className="pan-kosong">
                    <StateView kind="empty" title={NV[lang].takCocok} body={NV[lang].takCocokIsi} />
                </div>
            ) : (
                <div className="tw11">
                    <table className="tbl t11 pan-tbl">
                        <thead>
                            <tr>
                                <th>CaAs</th>
                                <th>{t.sesi}</th>
                                <th>{t.penguji}</th>
                                <th>{t.hasil}</th>
                                <th>{t.nilai}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {pg.rows.map((r) => (
                                <tr key={r.id}>
                                    <td className="who">
                                        <button type="button" className="row11" onClick={() => bukaRinci(String(r.id))}>
                                            <b>{r.nama}</b>
                                            <span className="small mono">{r.kode ?? r.nim}</span>
                                        </button>
                                    </td>
                                    <td>{tempat(r)}</td>
                                    <td className="mono">{r.penguji.join(" ")}</td>
                                    <td className="status">{tanda(r)}</td>
                                    <td>{isi(r)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            <Pager pg={pg} noun={NOUN[lang].caas} lang={lang} />
            <p className="small">{t.jelas}</p>
            {!d.terkirim && (
                <div className="acts justify-end">
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={(kurang.length > 0 && !d.latihan) || sibuk}
                        onClick={() => void kirim(true)}
                    >
                        {t.kirim}
                    </button>
                </div>
            )}
            {pilih && (
                <Drawer
                    key={pilih.id}
                    open
                    onClose={() => bukaRinci("")}
                    title={pilih.nama}
                    sub={
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                            {tempat(pilih)} {tanda(pilih)}{" "}
                            {pilih.penguji.length > 0 && <span className="mono">{pilih.penguji.join(" ")}</span>}
                        </span>
                    }
                    lang={lang}
                    foot={
                        <span className="acts">
                            {pilih.lembar && (
                                <button
                                    type="button"
                                    className="btn"
                                    disabled={menyusun}
                                    aria-busy={menyusun || undefined}
                                    onClick={() => void pdf(pilih)}
                                >
                                    {menyusun ? PN[lang].pdfBusy : NV[lang].pdf}
                                </button>
                            )}
                            <button type="button" className="btn btn--primary" onClick={() => bukaLembar(pilih.id)}>
                                {t.bukaLembar}
                            </button>
                        </span>
                    }
                >
                    <div className="pan-nilrinci">
                        {pilih.lembar ? (
                            <IsiLembar lang={lang} l={pilih.lembar} />
                        ) : (
                            <StateView
                                kind="empty"
                                title={sebab(pilih) || t.belumIsi}
                                body={sebab(pilih) ? "" : t.belumIsiSub}
                            />
                        )}
                    </div>
                </Drawer>
            )}
        </>
    );
}
