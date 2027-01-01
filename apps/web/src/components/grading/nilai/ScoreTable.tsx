import { Fragment, useMemo, useState } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import {
    blankOf,
    canEditGroup,
    emptyParts,
    filterScores,
    memberStatus,
    statusCounts,
    type ScoreFilter,
} from "../../../lib/score-entry";
import { unduhXlsx } from "../../../lib/xlsx";
import { namaAsisten } from "../../../lib/people";
import type { Lang } from "../../../lib/kelas";
import Badge from "../../ui/Badge";
import FilterBar from "../../ui/FilterBar";
import { l1Anggota, l1DariSistem, type NilaiLive } from "../../console/data";
import { useBacaSesi } from "../../console/seelabs/SeelabsBaca";
import type { SeelabsData } from "../../console/seelabs/data";
import type { AsistenRef, GroupRow, NilaiData } from "../../console/types";
import GroupHead from "./GroupHead";
import ScoreCell from "./ScoreCell";
import ScorePanel from "./ScorePanel";
import { CellGuide, useScoreActions } from "./scoreActions";
import { SC } from "./scoreStrings";
import { tampil } from "../../../lib/nomor-tampil";
import Switch from "../../ui/Switch";

/** The session's scores as one XLSX: the columns v1 had (Stage 12); blanks live when the roster is there. */
export function downloadScores(sesiId: number, data: NilaiData, groups: GroupRow[]) {
    const rows = data.kelompok.flatMap((k) => {
        const lk = groups.find((g) => g.id === k.id);
        return k.anggota.map((a) => [
            a.nim,
            a.nama,
            k.nomor,
            !a.absen && (lk ? (lk.anggota.find((x) => x.nim === a.nim)?.hadir ?? false) : true) ? "ya" : "tidak",
            blankOf(k, lk)?.benar ?? 0,
            blankOf(k, lk)?.total ?? 0,
            ...data.komponen.map((c) => (c === "L1" ? l1Anggota(a, k.l1) : (a.skor[c] ?? ""))),
        ]);
    });
    void unduhXlsx(
        `nilai-sesi-${sesiId}`,
        ["NIM", "Nama", "Kelompok", "Hadir", "Blank benar", "Blank total", ...data.komponen],
        rows,
        "Nilai",
    );
}

/**
 * The session score table (mockups 02 d-sesi and 03), the same in the Konsol and the Penilaian sheet. Rows of my groups
 * (or free ones) can be typed in; another assistant's are bare. The card under the cell in focus explains it; the
 * group panel (Nilai, or a student's name) fills one group. Every value goes through the live score state, so the v1
 * Konsol inspector and other assistants see it at once.
 */
export default function ScoreTable({
    lang,
    sesiId,
    modul,
    nilai,
    groups,
    asisten,
    meNim,
    seelabs,
}: {
    lang: Lang;
    sesiId: number;
    /** For the caption; unknown when the Konsol opens an ended session by ?tabel=ID. */
    modul?: number;
    nilai: NilaiLive;
    /** The live roster (sign-ins, blanks); empty outside a running session. */
    groups: GroupRow[];
    asisten: Map<string, AsistenRef>;
    meNim: string;
    seelabs: SeelabsData | null;
}) {
    const t = SC[lang];
    const [f, setF] = useState<ScoreFilter>({ q: "", status: "semua", group: null });
    const [note, setNote] = useState("");
    const [focus, setFocus] = useState<HTMLInputElement | null>(null);
    const [typed, setTyped] = useState<string | null>(null);
    const [panel, setPanel] = useState<{ id: number; nim?: string } | null>(null);
    const baca = useBacaSesi(sesiId);
    const data = nilai.data;
    const all = useMemo(() => (data ? filterScores(data.kelompok, f, data.komponen) : []), [data, f]);
    const counts = useMemo(() => (data ? statusCounts(data.kelompok, data.komponen) : null), [data]);

    const holderName = (kid: number) => namaAsisten(asisten.get(data?.pemilik[kid] ?? ""));
    const { save, hadir, dialog } = useScoreActions(lang, nilai, holderName);

    if (!data || !counts) return <span className="skeleton" style={{ height: 320 }} />;
    const komponen = data.komponen;
    const canEdit = (kid: number) => canEditGroup(data.pemilik, kid, meNim);
    const tpDari = new Set(data.tpDari ?? []);
    // members who never signed in and still have empty boxes (needs the live roster)
    const notSignedIn = (kid: number) => {
        const lk = groups.find((x) => x.id === kid);
        if (!lk) return [];
        const k = data.kelompok.find((x) => x.id === kid);
        return (k?.anggota ?? [])
            .filter((a) => !a.absen && !a.lengkap && !(lk.anggota.find((x) => x.nim === a.nim)?.hadir ?? false))
            .map((a) => a.nim);
    };

    return (
        <div className="ss">
            <FilterBar>
                <label className="field field--grow">
                    <MagnifyingGlassIcon aria-hidden="true" />
                    <input
                        type="search"
                        placeholder={t.search}
                        aria-label={t.search}
                        value={f.q}
                        onChange={(e) => setF({ ...f, q: e.target.value })}
                    />
                </label>
                <div className="seg" role="group" aria-label={t.status}>
                    {(["semua", "kurang", "lengkap"] as const).map((s) => (
                        <button
                            key={s}
                            type="button"
                            aria-pressed={f.status === s}
                            onClick={() => setF({ ...f, status: s })}
                        >
                            {t[s]}
                            <span className="n">{counts[s]}</span>
                        </button>
                    ))}
                </div>
                <div className="seg ml-auto max-tablet:hidden" role="group" aria-label={t.group}>
                    <span className="self-center pr-2 pl-2.5 t-label text-text max-desktop:hidden">{t.group}</span>
                    <button type="button" aria-pressed={f.group === null} onClick={() => setF({ ...f, group: null })}>
                        {t.semua}
                    </button>
                    {data.kelompok.map((k) => (
                        <button
                            key={k.id}
                            type="button"
                            aria-pressed={f.group === k.nomor}
                            onClick={() => setF({ ...f, group: k.nomor })}
                        >
                            {tampil(k.nomor)}
                        </button>
                    ))}
                </div>
            </FilterBar>
            <div
                className="tbl-wrap"
                data-scope
                onBlur={(e) => {
                    if (!(e.relatedTarget as Element | null)?.closest?.(".cellpop")) setFocus(null);
                }}
            >
                <p className="m-0 py-2.5 px-3.5 border-b border-hairline-faint text-muted text-[0.88rem] max-desktop:hidden">
                    {t.hint}
                </p>
                <table className="tbl">
                    <caption className="sr">{t.caption(modul)}</caption>
                    <thead>
                        <tr>
                            <th scope="col">{t.praktikan}</th>
                            <th scope="col" className="max-wide:hidden">
                                {t.nim}
                            </th>
                            <th scope="col" className="col-part col-hadir">
                                {t.hadir}
                            </th>
                            {komponen.map((c) => (
                                <th key={c} scope="col" className="num col-part">
                                    {c}
                                </th>
                            ))}
                            <th scope="col" className="num col-short">
                                {t.terisi}
                            </th>
                            <th scope="col" className="num">
                                {t.total}
                            </th>
                            <th scope="col">{t.status}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {all.map((k) => {
                            const edit = canEdit(k.id);
                            return (
                                <Fragment key={k.id}>
                                    <GroupHead
                                        lang={lang}
                                        group={data.kelompok.find((x) => x.id === k.id)!}
                                        komponen={komponen}
                                        holder={asisten.get(data.pemilik[k.id] ?? "")}
                                        canEdit={edit}
                                        nilai={nilai}
                                        seelabs={seelabs}
                                        baca={
                                            baca.data?.ok
                                                ? baca.data.kelompok.find((x) => x.nomor === k.nomor)
                                                : undefined
                                        }
                                        onBaca={baca.refresh}
                                        bolehAlih={!!data.bolehAlih}
                                        notSignedIn={notSignedIn(k.id)}
                                        asisten={asisten}
                                        onOpen={() => setPanel({ id: k.id })}
                                    />
                                    {k.anggota.map((a) => {
                                        const st = memberStatus(a, komponen, k.l1);
                                        return (
                                            <tr
                                                key={a.nim}
                                                data-g={k.nomor}
                                                data-nim={a.nim}
                                                data-panel={panel?.id === k.id || undefined}
                                            >
                                                <td className="who">
                                                    <b>
                                                        {edit ? (
                                                            <a
                                                                className="text-inherit no-underline hover:underline"
                                                                href="#"
                                                                onClick={(e) => (
                                                                    e.preventDefault(),
                                                                    setPanel({ id: k.id, nim: a.nim })
                                                                )}
                                                            >
                                                                {a.nama}
                                                            </a>
                                                        ) : (
                                                            a.nama
                                                        )}
                                                    </b>
                                                    <span className="nim">{a.nim}</span>
                                                </td>
                                                <td className="nim max-wide:hidden">{a.nim}</td>
                                                <td className="col-part col-hadir">
                                                    <Switch
                                                        checked={!a.absen}
                                                        disabled={!edit}
                                                        aria-label={t.hadirOf(a.nama)}
                                                        onChange={(on) => hadir(a, k.id, on)}
                                                    />
                                                </td>
                                                {komponen.map((c) => (
                                                    <td key={c} className="num col-part">
                                                        <ScoreCell
                                                            lang={lang}
                                                            part={c}
                                                            label={`${a.nama}, ${c}`}
                                                            value={c === "L1" ? l1Anggota(a, k.l1) : a.skor[c]}
                                                            auto={c === "L1" && l1DariSistem(a)}
                                                            readOnly={
                                                                c === "TP" && tpDari.has(a.nim)
                                                                    ? { reason: t.tpLock }
                                                                    : !edit || a.absen
                                                                      ? { reason: "" }
                                                                      : undefined
                                                            }
                                                            mode="table"
                                                            onCommit={(raw) => void save(a.nim, c, k.id, raw)}
                                                            state={nilai.states[`${a.nim}.${c}`]}
                                                            flash={nilai.flash[`${a.nim}.${c}`]}
                                                            onNote={setNote}
                                                            onFocusBox={(el) => {
                                                                setTyped(null);
                                                                setFocus(el);
                                                            }}
                                                            onDraft={setTyped}
                                                        />
                                                    </td>
                                                ))}
                                                <td className="num col-short">
                                                    {komponen.length - emptyParts(a, komponen, k.l1)}/{komponen.length}
                                                </td>
                                                <td className="num total">{a.total}</td>
                                                <td className="status">
                                                    {st.kind === "absen" ? (
                                                        <Badge tone="muted">{t.absen}</Badge>
                                                    ) : st.kind === "lengkap" ? (
                                                        <Badge tone="ok">{t.lengkap}</Badge>
                                                    ) : (
                                                        <Badge tone="warn">
                                                            {t.kurang} <span className="n">{st.empty}</span>
                                                        </Badge>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </Fragment>
                            );
                        })}
                    </tbody>
                </table>
                <p className="cell-note" hidden={!note} aria-live="polite">
                    {note}
                </p>
            </div>
            <CellGuide lang={lang} focus={focus} typed={typed} kelompok={data.kelompok} groups={groups} />
            {panel && (
                <ScorePanel
                    lang={lang}
                    group={data.kelompok.find((k) => k.id === panel.id)!}
                    blank={blankOf(
                        data.kelompok.find((k) => k.id === panel.id)!,
                        groups.find((x) => x.id === panel.id),
                    )}
                    komponen={komponen}
                    holder={asisten.get(data.pemilik[panel.id] ?? "")}
                    canEdit={canEdit(panel.id)}
                    nilai={nilai}
                    tpDari={tpDari}
                    startNim={panel.nim}
                    onHadir={(a, present) => hadir(a, panel.id, present)}
                    onClose={() => setPanel(null)}
                />
            )}
            {dialog}
        </div>
    );
}
