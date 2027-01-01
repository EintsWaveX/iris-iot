/** The panel's Kandidat (mockup 14): everyone who applied in one table, one filter at a time, and the CaAs drawer over it. */
import { useState } from "react";
import { CaretDownIcon, FlagIcon, MagnifyingGlassIcon, PlusIcon } from "@phosphor-icons/react";
import { tanggalPanjang } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { useRecEdition } from "../../../lib/recruitment/client";
import { useDocRules } from "../../../lib/recruitment/doc-rules";
import { tanggalWib } from "../../../lib/recruitment/gates";
import { LATIHAN_YEAR_GESER } from "../../../lib/recruitment/latihan";
import type { CandidateRow, RecRights } from "../../../lib/recruitment/types";
import { useUrlState, useUrlText } from "../../../lib/recruitment/url-state";
import { unduhXlsx } from "../../../lib/xlsx";
import Menu, { Baris } from "../../reports/home/Menu";
import Pager, { NOUN, usePager, Paged } from "../../ui/Pager";
import Badge from "../../ui/Badge";
import StateView from "../../ui/StateView";
import { REC } from "../recruitmentStrings";
import CaasLaci from "./caas/CaasLaci";
import FormCaas from "./caas/FormCaas";
import AturBerkas from "./kandidat/AturBerkas";
import { antreOf, HENTI, KS, NADA, URUT, type Antre } from "./kandidat/kandidatStrings";
import { NS } from "./nextStrings";
import { PN } from "./panelStrings";
import Dialog from "../../ui/Dialog";

/** The SUMMARY tab of the committee's sheet, kept live: who applied per prodi and where they stand. */
function ProdiHitung({ lang, rows, onClose }: { lang: Lang; rows: CandidateRow[]; onClose(): void }) {
    const k = KS[lang],
        nama = PN[lang].tambah.prodiNama;
    const prodi = [
        ...new Set(["te", "tt", "tb", ...rows.flatMap((c) => c.prodi ?? [])]),
        ...(rows.some((c) => !c.prodi) ? [null] : []),
    ];
    const isi = (di: CandidateRow[]) => {
        const n = (...a: Antre[]) => di.filter((c) => a.includes(antreOf(c))).length;
        return [
            di.length,
            n("menunggu"),
            n("revisi"),
            n("disetujui", "aktif"),
            di.filter((c) => c.potensiCut).length,
            n("berhenti", "mundur"),
        ];
    };
    const sel = (x: number[]) => x.map((v, i) => <td key={i}>{v}</td>);
    return (
        <Dialog open size="wide" onClose={onClose} title={k.byProdi} sub={k.prodiSub} lang={lang}>
            <Paged items={prodi} id="prodi" size={10} lang={lang}>
                {(hal) => (
                    <div className="tw11 pan-prodi" tabIndex={0} role="region" aria-label={k.byProdi}>
                        <table>
                            <thead>
                                <tr>
                                    {k.prodiCols.map((h) => (
                                        <th key={h} scope="col">
                                            {h}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {hal.map((p) => (
                                    <tr key={p}>
                                        <th scope="row">{p ? (nama[p] ?? p.toUpperCase()) : k.prodiNone}</th>
                                        {sel(isi(rows.filter((c) => c.prodi === p)))}
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr>
                                    <th scope="row">{k.total}</th>
                                    {sel(isi(rows))}
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                )}
            </Paged>
        </Dialog>
    );
}

const SARING = ["semua", "ikut", "henti", ...URUT, "potensi"] as const;
type Saring = (typeof SARING)[number];

const cocok = (c: CandidateRow, f: Saring): boolean => {
    const a = antreOf(c);
    return (
        f === "semua" ||
        (f === "potensi"
            ? c.potensiCut
            : f === "henti"
              ? HENTI.includes(a)
              : f === "ikut"
                ? !HENTI.includes(a)
                : a === f)
    );
};
/** "1 Desember, 18:13" */
const pendek = (iso: string, lang: Lang) => {
    const w = tanggalWib(new Date(iso));
    return `${tanggalPanjang(w.tanggal, lang)
        .replace(/^[^,]+, /, "")
        .replace(/ \d{4}$/, "")}, ${w.jam}`;
};

export default function Kandidat({
    lang,
    rights,
    rows,
    refresh,
}: {
    lang: Lang;
    rights: RecRights;
    rows: CandidateRow[];
    refresh(): void;
}) {
    const t = PN[lang].cand,
        k = KS[lang],
        tahap = NS[lang === "id" ? "id" : "en"].stages;
    const rules = useDocRules();
    const edisi = useRecEdition();
    const canAdd = edisi.data?.canAdd === true;
    // The search and the filter live in the address: a refresh or a shared link shows the same list.
    const [q, setQ] = useUrlText("kq");
    const [f, setF] = useUrlState<Saring>("kf", "semua", SARING);
    const [sel, setSel] = useState<number | null>(null);
    const [buka, setBuka] = useState<"tambah" | "atur" | "prodi" | null>(null);

    const cari = q.trim().toLowerCase();
    const urut = [...rows].sort(
        (a, b) =>
            URUT.indexOf(antreOf(a)) - URUT.indexOf(antreOf(b)) ||
            a.appliedAt.localeCompare(b.appliedAt) ||
            a.id - b.id,
    );
    const tampil = urut.filter(
        (c) => cocok(c, f) && (!cari || `${c.nama} ${c.nim} ${c.kode ?? ""}`.toLowerCase().includes(cari)),
    );
    const pg = usePager(tampil, { id: "kandidat", size: 20, reset: [cari, f] });
    const n = (x: Saring) => rows.filter((c) => cocok(c, x)).length;
    const meja = rights.documents && rights.approve;
    const antrean = urut.filter((c) => c.status === "applied");
    const nama = (x: Saring) =>
        x === "semua"
            ? k.all
            : x === "ikut"
              ? k.still
              : x === "henti"
                ? k.stopped
                : x === "potensi"
                  ? k.cutChip
                  : k.q[x];

    function unduh() {
        const y = edisi.data?.edition?.year ?? new Date().getFullYear(),
            latihan = edisi.data?.latihan;
        void unduhXlsx(
            `pendaftar-oprec-${latihan ? `${y - LATIHAN_YEAR_GESER}-latihan` : y}`,
            k.cols,
            urut.map((c) => [
                c.nim,
                c.nama,
                c.kelas ?? "",
                c.angkatan ?? "",
                `${c.docs}/${rules.required.length}`,
                pendek(c.appliedAt, lang),
                tahap[c.stage],
                REC[lang].status[c.status],
                c.prodi ? (PN[lang].tambah.prodiNama[c.prodi] ?? c.prodi.toUpperCase()) : "",
                c.ipk ?? "",
                c.potensiCut ? "x" : "",
                c.revisions,
                c.kode ?? "",
            ]),
            "Pendaftar",
        );
    }

    return (
        <div className="v2">
            <div className="pan-kand">
                <div className="fbar11">
                    <div className="seg" role="group" aria-label={k.filterStatus}>
                        {(["semua", "ikut", "henti"] as const).map((x) => (
                            <button key={x} type="button" aria-pressed={f === x} onClick={() => setF(x)}>
                                {nama(x)} <span className="n">{n(x)}</span>
                            </button>
                        ))}
                    </div>
                    <label className="field field--grow">
                        <MagnifyingGlassIcon aria-hidden="true" />
                        <input
                            type="search"
                            placeholder={k.search}
                            aria-label={t.searchLabel}
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                        />
                    </label>
                    <span className="acts pan-kand__acts">
                        {(rights.candidates || meja || edisi.data?.canDocs) && (
                            <Menu
                                label={k.more}
                                align="end"
                                pemicu={
                                    <button type="button" className="btn">
                                        {k.more}
                                        <CaretDownIcon aria-hidden="true" />
                                    </button>
                                }
                            >
                                {(shut) => {
                                    const lalu = (x: () => void) => () => {
                                        shut();
                                        x();
                                    };
                                    return (
                                        <>
                                            {rights.candidates && (
                                                <Baris onClick={lalu(() => setBuka("prodi"))}>{k.byProdi}</Baris>
                                            )}
                                            {edisi.data?.canDocs && (
                                                <Baris onClick={lalu(() => setBuka("atur"))}>{k.setDocs}</Baris>
                                            )}
                                            {meja && <Baris onClick={lalu(unduh)}>{k.download}</Baris>}
                                        </>
                                    );
                                }}
                            </Menu>
                        )}
                        {canAdd && (
                            <button
                                type="button"
                                className={`btn${meja && antrean.length ? "" : " btn--primary"}`}
                                onClick={() => setBuka("tambah")}
                            >
                                <PlusIcon aria-hidden="true" />
                                {PN[lang].tambah.btn}
                            </button>
                        )}
                        {meja && antrean.length > 0 && (
                            <button type="button" className="btn btn--primary" onClick={() => setSel(antrean[0].id)}>
                                {k.checkNext}
                            </button>
                        )}
                    </span>
                </div>
                {rows.length > 0 && (
                    <div className="pan-saring" role="group" aria-label={k.filterStatus}>
                        <span className="small" role="status">
                            {k.count(tampil.length, rows.length)}
                        </span>
                        {[...URUT, "potensi" as const]
                            .filter((x) => f === x || n(x) > 0)
                            .map((x) => (
                                <button
                                    key={x}
                                    type="button"
                                    className="chipbtn"
                                    aria-pressed={f === x}
                                    onClick={() => setF(f === x ? "semua" : x)}
                                >
                                    {nama(x)} <span className="n">{n(x)}</span>
                                </button>
                            ))}
                    </div>
                )}
                {!tampil.length ? (
                    <div className="pan-kosong">
                        <StateView
                            kind="empty"
                            title={rows.length ? k.none : t.empty}
                            body={rows.length ? k.noneHint : k.emptyHint}
                        />
                    </div>
                ) : (
                    <div className="tw11">
                        <table className="tbl t11 pan-tbl">
                            <thead>
                                <tr>
                                    {k.heads.map((h) => (
                                        <th key={h}>{h}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {pg.rows.map((c) => {
                                    const a: Antre = antreOf(c);
                                    return (
                                        <tr key={c.id} data-henti={HENTI.includes(a) ? "" : undefined}>
                                            <td className="who">
                                                <button type="button" className="row11" onClick={() => setSel(c.id)}>
                                                    <b>{c.nama}</b>
                                                    <span className="small mono">
                                                        {[
                                                            c.kode,
                                                            c.nim,
                                                            c.kelas,
                                                            c.ipk !== null &&
                                                                k.ipkOf(
                                                                    String(c.ipk).replace(
                                                                        ".",
                                                                        lang === "id" ? "," : ".",
                                                                    ),
                                                                ),
                                                        ]
                                                            .filter(Boolean)
                                                            .join(" · ")}
                                                    </span>
                                                </button>
                                            </td>
                                            <td className="status">
                                                {a === "berhenti" ? (
                                                    <Badge tone="danger">{k.stoppedAt(tahap[c.stage])}</Badge>
                                                ) : a === "mundur" ? (
                                                    <Badge tone="muted">{k.q.mundur}</Badge>
                                                ) : (
                                                    tahap[c.stage]
                                                )}
                                                {c.potensiCut && (
                                                    <Badge tone="warn">
                                                        <FlagIcon aria-hidden="true" />
                                                        {k.cutChip}
                                                    </Badge>
                                                )}
                                            </td>
                                            <td className="status">
                                                <Badge tone={NADA[a]}>
                                                    {HENTI.includes(a)
                                                        ? k.docsOf(c.docs, rules.required.length)
                                                        : c.status === "applied" && c.revisions > 0
                                                          ? k.resent
                                                          : k.q[a === "aktif" ? "disetujui" : a]}
                                                </Badge>
                                                {!HENTI.includes(a) && c.docs < rules.required.length && (
                                                    <span className="small">
                                                        {k.docsOf(c.docs, rules.required.length)}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="small mono">{pendek(c.appliedAt, lang)}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
                <Pager pg={pg} noun={NOUN[lang].caas} lang={lang} />
            </div>
            {sel !== null && (
                <CaasLaci
                    lang={lang}
                    id={sel}
                    antrean={antrean}
                    rights={rights}
                    canAdd={canAdd}
                    onPindah={setSel}
                    onTutup={() => setSel(null)}
                    onUbah={refresh}
                />
            )}
            {buka === "tambah" && <FormCaas lang={lang} onClose={() => setBuka(null)} onSaved={refresh} />}
            {buka === "atur" && (
                <AturBerkas lang={lang} docs={rules.docs} onClose={() => setBuka(null)} onSaved={edisi.refresh} />
            )}
            {buka === "prodi" && <ProdiHitung lang={lang} rows={rows} onClose={() => setBuka(null)} />}
        </div>
    );
}
