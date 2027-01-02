/**
 * The Cutting of one stage: any Panitia with the right proposes Lolos, Tahan or Gagal per CaAs, a cut line proposes for
 * everyone at once, and the Ketua locks. Locked results open by themselves at the stage's Pengumuman. Everything shown is the server's,
 * live on the reccutting topic; a press shows at once and goes back when the server refuses it.
 */
import { useEffect, useRef, useState } from "react";
import { MagnifyingGlassIcon, WarningIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import { isFail, recPost, useRecCut, useRecEdition, useRecSettings } from "../../../../lib/recruitment/client";
import {
    boardOrder,
    matchesReason,
    reasonsOf,
    tahapCuttingAktif,
    tally,
    thresholdProposals,
    usulanPenguji,
    type CutRow,
    type Reason,
    type ReasonFilter,
} from "../../../../lib/recruitment/admission/cutting";
import { useRecOrang } from "../../../../lib/recruitment/practice-client";
import { bukaBagian } from "../../../../lib/recruitment/panel-tab";
import { CUTTING_DEFAULT, cuttingFor, type SettingMap } from "../../../../lib/recruitment/settings";
import type {
    CutRowView,
    CutStage,
    Proposal,
    ProposeRequest,
    ProposeResponse,
    RecEvent,
    RecRights,
} from "../../../../lib/recruitment/types";
import { useUrlState, useUrlText } from "../../../../lib/recruitment/url-state";
import Menu, { Baris } from "../../../reports/home/Menu";
import Pager, { NOUN, usePager } from "../../../ui/Pager";
import Badge from "../../../ui/Badge";
import LoadView from "../../../ui/LoadView";
import StateView from "../../../ui/StateView";
import { S2 } from "../../s2Strings";
import { tgl } from "../../waktu";
import CaasLaci from "../caas/CaasLaci";
import { bi } from "../iv/ivStrings";
import { RK } from "../iv/mengajar/rekapKata";
import { RT } from "../tubes/rekapKata";
import Alur from "./Alur";
import { AturTitikAwal, UbahTeksAmplop } from "./CutSettings";
import { CS } from "./cutStrings";
import CutTabel, { angka } from "./CutTabel";
import { CW } from "./cutWhyStrings";
import Garis, { type Aturan } from "./Garis";

const SARING = [
    "semua",
    "belum",
    "lolos",
    "tahan",
    "gagal",
    "absen",
    "catatan",
    "potensi",
    "dekat",
    "ragu",
    "selisih",
    "susulan",
] as const;
type Saring = (typeof SARING)[number];

interface Props {
    lang: Lang;
    /** The stage whose page this is */
    stage: CutStage;
    events: RecEvent[];
    hariIni: string;
    rights: RecRights;
}

/** Another stage starts from nothing: its own line, presses and open row. */
export default function CuttingTab(p: Props) {
    return (
        <div className="v2">
            <Papan key={p.stage} {...p} />
        </div>
    );
}

function Papan({ lang, events, hariIni, rights, stage }: Props) {
    const t = S2[lang].cut,
        c = CS[lang],
        w = CW[lang],
        rk = RK[lang].cutting,
        rekap = stage === "tubes" ? RT[lang].cutting : rk,
        tahap = t.stageName[stage];
    const aktif = tahapCuttingAktif(events, hariIni).includes(stage);
    const papan = useRecCut(stage, aktif);
    const skala = papan.data?.skala ?? 100;
    const cfg = useRecSettings(aktif);
    const edisi = useRecEdition();
    const setelan = <K extends "cutting" | "words">(key: K) =>
        cfg.data?.settings.find((x) => x.key === key) as { value: SettingMap[K]; canEdit: boolean } | undefined;
    const mulai = cuttingFor(setelan("cutting")?.value, stage, skala) ?? CUTTING_DEFAULT.berkas;
    // Only what was changed here: until then the line follows the setting.
    const [ubahan, setUbahan] = useState<Partial<Aturan>>({});
    const [q, setQ] = useUrlText("cq");
    const [f, setF] = useUrlState<Saring>("cf", "semua", SARING);
    const [atur, setAtur] = useState<"awal" | "teks" | null>(null);
    const [terbuka, setTerbuka] = useState<number | null>(null);
    // What was just pressed, until the board was read after it was written. Presses go out one after another.
    const [lokal, setLokal] = useState<
        Record<number, { proposal: Proposal | null; no: number; ditulis: string | null }>
    >({});
    const nomor = useRef(0);
    const antre = useRef(Promise.resolve());
    /** The seats that see the scores of every group */
    const bukaRekap = rights.plotting;

    const iv = stage === "wawancara" || stage === "mengajar" || stage === "tubes";
    /** Mengajar has the examiners' decision and no score, Tubes a score and no decision */
    const ajar = stage === "mengajar",
        bervonis = iv && stage !== "tubes",
        bergaris = stage === "tes_tulis" || (iv && !ajar);
    const d = papan.data;
    const urut = boardOrder(d?.rows ?? []).map((r) => {
        const l = lokal[r.id];
        return l && (l.ditulis === null || d!.now < l.ditulis) ? { ...r, proposal: l.proposal } : r;
    });
    const cari = q.trim().toLowerCase();

    const aturan: Aturan = {
        mode: "top",
        min: mulai.minScore,
        absen: true,
        timpa: false,
        ...ubahan,
        n: Math.min(ubahan.n ?? mulai.top, urut.length),
    };
    const baris: CutRow[] = urut.map((r) => ({
        id: r.id,
        total: r.total,
        present: r.tt,
        proposal: r.proposal,
    }));
    const garis =
        aturan.mode === "top" ? { mode: "top" as const, n: aturan.n } : { mode: "min" as const, min: aturan.min };
    const putusan = bergaris
        ? [...thresholdProposals(baris, garis, { noShowsFail: aturan.absen, replaceExisting: true })]
        : [];
    const lolos = new Set(putusan.filter(([, x]) => x === "lolos").map(([id]) => id));
    // Where the line stands: after the last one it lets through. Somebody above it who was not there does not pass, so this is no count.
    const dalam = bergaris ? urut.findLastIndex((r) => lolos.has(r.id)) + 1 : null;
    const tempat = new Map(urut.map((r, i) => [r.id, i + 1]));
    const alasan = new Map<number, Reason[]>(
        urut.map((r, i) => [r.id, reasonsOf(r, { stage, ivStage: iv, rank: i + 1, passN: dalam, near: mulai.near })]),
    );

    // My proposal changed by a colleague: the row alone would tell it to nobody.
    const aku = useRecOrang()?.kode;
    const lama = useRef(d);
    useEffect(() => {
        const dulu = lama.current;
        lama.current = d;
        if (!d || !dulu || dulu === d || !aku) return;
        const ganti = d.rows.filter((r) => {
            const x = dulu.rows.find((y) => y.id === r.id);
            return (
                x?.proposal &&
                x.proposedBy === aku &&
                r.proposal !== x.proposal &&
                r.proposedBy !== aku &&
                lokal[r.id]?.proposal !== r.proposal
            );
        });
        const [satu] = ganti;
        if (ganti.length === 1)
            window.Toast?.show(
                satu.proposal && satu.proposedBy
                    ? c.replaced(satu.proposedBy, satu.nama.split(" ")[0], t.reason[satu.proposal])
                    : c.withdrawn(satu.nama.split(" ")[0]),
                "warn",
            );
        else if (satu) window.Toast?.show(c.replacedN(ganti.length), "warn");
    }, [d]);

    const pilihan = SARING.filter((x) =>
        x === "absen"
            ? stage === "tes_tulis"
            : x === "dekat"
              ? bergaris
              : x === "selisih"
                ? bervonis && !ajar
                : x === "ragu" || x === "susulan"
                  ? bervonis
                  : true,
    );
    const kini: Saring = pilihan.includes(f) ? f : "semua";
    const cocok = (r: CutRowView, x: Saring) =>
        x === "semua" ||
        (x === "belum"
            ? !r.proposal
            : x === "lolos" || x === "tahan" || x === "gagal"
              ? r.proposal === x
              : x === "absen"
                ? !r.tt || !r.fm
                : matchesReason(x as ReasonFilter, alasan.get(r.id) ?? [], r));
    const namaSaring = (x: Saring) =>
        x === "semua"
            ? t.all
            : x === "belum"
              ? t.notProposed
              : x === "lolos"
                ? t.proposedLolos
                : x === "tahan"
                  ? t.proposedTahan
                  : x === "gagal"
                    ? t.proposedGagal
                    : x === "absen"
                      ? t.missed
                      : w.filters[x];
    const tampil = urut.filter(
        (r) => cocok(r, kini) && (!cari || `${r.nama} ${r.nim} ${r.kode ?? ""}`.toLowerCase().includes(cari)),
    );
    const pg = usePager(tampil, { id: "cutting", size: 20, reset: [cari, kini] });

    if (!aktif) {
        const e = events.find((x) => x.stage === stage && x.kind === "cutting");
        return (
            <div className="pan-kosong">
                <StateView
                    kind="empty"
                    title={c.notYet}
                    body={
                        e
                            ? t.cutWhen(
                                  tahap,
                                  tgl(e.startsOn, lang),
                                  e.endsOn === e.startsOn ? null : tgl(e.endsOn, lang),
                              )
                            : t.belumAda
                    }
                />
            </div>
        );
    }
    if (!d)
        return (
            <div className="pan-kosong">
                <LoadView lang={lang} poll={papan} loading={c.loading} failed={c.loadFail} body={c.loadFailBody} />
            </div>
        );

    const lock = d.lock;
    const belum = d.belumDikirim === true,
        bisa = rights.cuttingPropose && !lock.locked && !belum;
    const vonis = (v: "lolos" | "ragu" | "cut") =>
        d.hasil ? bi(d.hasil[{ lolos: 0, ragu: 1, cut: 2 }[v]]!, lang) : w.verdicts[v];
    const jumlah = tally(urut);
    const sebar = bergaris
        ? [
              ...thresholdProposals(baris, garis, {
                  noShowsFail: aturan.absen,
                  replaceExisting: aturan.timpa,
              }),
          ].filter(([id]) => !urut[tempat.get(id)! - 1].locked)
        : [];
    const sisa = urut.filter((r) => !r.proposal && !r.locked);
    const dariVonis = sisa.flatMap((r) => {
        const proposal = usulanPenguji(r.iv);
        return proposal ? [{ id: r.id, proposal }] : [];
    });

    function usul(items: { id: number; proposal: Proposal | null }[], jadi?: string) {
        const no = ++nomor.current;
        const ini = (ditulis: string | null) =>
            Object.fromEntries(items.map((i) => [i.id, { proposal: i.proposal, no, ditulis }]));
        setLokal((x) => ({ ...x, ...ini(null) }));
        antre.current = antre.current.then(async () => {
            const r = await recPost<ProposeResponse>("propose", {
                stage,
                items,
            } satisfies ProposeRequest);
            // A newer press on the same row stays as it is.
            setLokal((x) => ({
                ...x,
                ...Object.fromEntries(
                    items
                        .filter((i) => x[i.id]?.no === no)
                        .map((i) => [i.id, { proposal: i.proposal, no, ditulis: isFail(r) ? "" : r.now }]),
                ),
            }));
            if (isFail(r)) window.Toast?.show(r.kode === "terkunci" ? t.locked2 : t.proposeFail, "danger");
            else {
                if (jadi) window.Toast?.show(jadi, "ok");
                for (const o of r.overwrote) {
                    const x = items.find((i) => i.id === o.id)?.proposal,
                        nama = urut.find((y) => y.id === o.id)?.nama;
                    if (x && nama) window.Toast?.show(t.overwrote(o.by, nama.split(" ")[0], t.reason[x]));
                }
            }
            papan.refresh();
        });
    }
    const tekan = (r: CutRowView, x: Proposal) => usul([{ id: r.id, proposal: r.proposal === x ? null : x }]);

    /** Opens this CaAs in another stage's part of the panel, with a way back to here. */
    const pindah = (st: Exclude<CutStage, "berkas">, cand: number) => {
        // The interview sheet has an address of its own.
        if (st === "wawancara" || st === "mengajar")
            return bukaBagian(st, null, { lembar: String(cand), lihat: "1", dari: stage });
        if (st === "tubes")
            return bukaBagian(
                st,
                null,
                bukaRekap ? { tb: "rekap", tq: urut.find((r) => r.id === cand)?.nama ?? null } : { tb: "presentasi" },
            );
        bukaBagian("tes");
    };
    const buka = urut.find((r) => r.id === terbuka);

    return (
        <section className="card pan-cut">
            {belum && (
                <div className="gbanner gbanner--warn">
                    <WarningIcon aria-hidden="true" />
                    <p>
                        <b>{rekap.belum}</b> {rekap.belumIsi}
                    </p>
                    {(ajar || bukaRekap) && (
                        <button
                            type="button"
                            className="btn"
                            onClick={() =>
                                ajar
                                    ? bukaBagian("mengajar", null, { iv: "rekap" })
                                    : bukaBagian("tubes", null, { tb: "rekap" })
                            }
                        >
                            {rekap.keRekap}
                        </button>
                    )}
                </div>
            )}
            <Alur
                lang={lang}
                stage={stage}
                rows={urut}
                lock={lock}
                ketua={rights.cuttingLock}
                belum={belum}
                onAtur={setelan("cutting")?.canEdit ? () => setAtur("awal") : undefined}
                onTeks={setelan("words")?.canEdit ? () => setAtur("teks") : undefined}
                onLihat={setF}
                onUbah={papan.refresh}
            />
            {!belum && (
                <>
                    <div className="pan-garis">
                        <div>
                            <h3>
                                {bergaris ? c.line : ajar ? rk.judul : c.berkasCol}
                                {typeof d.scoreFinal === "boolean" && (
                                    <Badge tone={d.scoreFinal ? "ok" : "warn"}>
                                        {d.scoreFinal ? t.scoresFinal : t.scoresProvisional}
                                    </Badge>
                                )}
                            </h3>
                            <p className="small">
                                {bergaris ? c.by(tahap, angka(skala, lang)) : ajar ? rk.urut : c.berkas}{" "}
                                {d.target && c.target(d.target.min, d.target.max)}
                            </p>
                            {bergaris && urut.length > 0 && (
                                <Garis
                                    lang={lang}
                                    rows={urut}
                                    aturan={aturan}
                                    skala={skala}
                                    lolos={lolos}
                                    jumlah={sebar.length}
                                    bisa={bisa}
                                    ubah={(a) => setUbahan((x) => ({ ...x, ...a }))}
                                    onTerapkan={() =>
                                        usul(
                                            sebar.map(([id, proposal]) => ({ id, proposal })),
                                            t.applied(sebar.length),
                                        )
                                    }
                                />
                            )}
                            {bisa && stage === "berkas" && (
                                <button
                                    type="button"
                                    className="btn"
                                    disabled={!sisa.length}
                                    onClick={() =>
                                        usul(
                                            sisa.map((r) => ({
                                                id: r.id,
                                                proposal: r.berkas?.status === "approved" ? "lolos" : "gagal",
                                            })),
                                            t.fromBerkasDone,
                                        )
                                    }
                                >
                                    {t.fromBerkas}
                                </button>
                            )}
                            {bisa && bervonis && (
                                <button
                                    type="button"
                                    className="btn"
                                    disabled={!dariVonis.length}
                                    onClick={() => usul(dariVonis, t.fromVerdictDone)}
                                >
                                    {t.fromVerdict(stage)}
                                </button>
                            )}
                        </div>
                        <dl className="figs pan-cut__figs">
                            {(["lolos", "tahan", "gagal", "belum"] as const).map((x) => (
                                <div key={x}>
                                    <dt>{c.figs[x]}</dt>
                                    <dd>{jumlah[x]}</dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                    {urut.length > 0 && (
                        <div className="fbar11">
                            <label className="field field--grow">
                                <MagnifyingGlassIcon aria-hidden="true" />
                                <input
                                    type="search"
                                    placeholder={c.search}
                                    aria-label={t.searchLabel}
                                    value={q}
                                    onChange={(e) => setQ(e.target.value)}
                                />
                            </label>
                            <Menu label={t.filter} value={namaSaring(kini)} set={kini !== "semua"}>
                                {(tutup) =>
                                    pilihan.map((x) => (
                                        <Baris
                                            key={x}
                                            on={kini === x}
                                            sub={String(urut.filter((r) => cocok(r, x)).length)}
                                            onClick={() => {
                                                tutup();
                                                setF(x);
                                            }}
                                        >
                                            {namaSaring(x)}
                                        </Baris>
                                    ))
                                }
                            </Menu>
                            <span className="small pan-jumlah" role="status">
                                {t.of(tampil.length, urut.length)}
                            </span>
                        </div>
                    )}
                    {!tampil.length ? (
                        <div className="pan-kosong">
                            <StateView
                                kind="empty"
                                title={urut.length ? c.none : t.empty}
                                body={urut.length ? c.noneHint : c.empty}
                            />
                        </div>
                    ) : (
                        <CutTabel
                            lang={lang}
                            stage={stage}
                            rows={pg.rows}
                            tempat={tempat}
                            alasan={alasan}
                            garis={
                                kini === "semua" && !cari && dalam && dalam < urut.length ? dalam - (pg.from - 1) : -1
                            }
                            vonis={vonis}
                            teksGaris={c.cutMark(lolos.size, putusan.length - lolos.size)}
                            amplop={(lock.locked || lock.sisa > 0) && lock.revealed}
                            bisa={bisa}
                            onBuka={setTerbuka}
                            onUsul={tekan}
                        />
                    )}
                    <Pager pg={pg} noun={NOUN[lang].caas} lang={lang} />
                </>
            )}

            {buka && (
                <CaasLaci
                    lang={lang}
                    id={buka.id}
                    antrean={[]}
                    rights={rights}
                    canAdd={edisi.data?.canAdd === true}
                    cut={{
                        stage,
                        row: buka,
                        // One that left the filter keeps its place, so the next one is still the next one.
                        list: urut.filter((r) => r === buka || tampil.includes(r)),
                        rank: tempat.get(buka.id)!,
                        total: urut.length,
                        garis: bergaris ? { lolos: lolos.size, dalam: lolos.has(buka.id) } : null,
                        skala,
                        vonis,
                        alasan: alasan.get(buka.id) ?? [],
                        bisa: bisa && !buka.locked,
                        onUsul: tekan,
                        rekapTubes: bukaRekap,
                        onTahap: (st) => pindah(st, buka.id),
                    }}
                    onPindah={setTerbuka}
                    onTutup={() => setTerbuka(null)}
                    onUbah={papan.refresh}
                />
            )}
            {atur === "awal" && (
                <AturTitikAwal
                    lang={lang}
                    stage={stage}
                    skala={skala}
                    value={setelan("cutting")?.value}
                    onClose={() => setAtur(null)}
                    onSaved={() => {
                        setUbahan({});
                        cfg.refresh();
                        papan.refresh();
                    }}
                />
            )}
            {atur === "teks" && (
                <UbahTeksAmplop
                    lang={lang}
                    stage={stage}
                    value={setelan("words")?.value}
                    onClose={() => setAtur(null)}
                    onSaved={cfg.refresh}
                />
            )}
        </section>
    );
}
