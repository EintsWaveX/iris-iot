/** Isi Sekaligus (mockup 04 .bulk): one value per part for everyone present. It says what it will fill before it does. */
import { useId, useState } from "react";
import { CaretRightIcon, UsersThreeIcon } from "@phosphor-icons/react";
import { localeOf } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { adaTingkat } from "../../../lib/nilai-rubrik";
import { MAX } from "../../grading/nilai/PartGuide";
import ScoreCell from "../../grading/nilai/ScoreCell";
import { SC } from "../../grading/nilai/scoreStrings";
import { l1DariSistem, type NilaiLive } from "../data";
import { SIDE } from "../sideStrings";
import type { NilaiKelompok } from "../types";

export default function IsiSekaligus({
    lang,
    k,
    komponen,
    tpDari,
    nilai,
    onNote,
    onDraft,
    onFocusBox,
    onFilled,
}: {
    lang: Lang;
    k: NilaiKelompok;
    komponen: string[];
    /** Students whose TP comes from TP grading: it is not filled here. */
    tpDari: Set<string>;
    nilai: NilaiLive;
    onNote: (text: string) => void;
    onDraft: (v: string | null) => void;
    onFocusBox: (el: HTMLInputElement | null) => void;
    /** The boxes that just took a value ("nim.part"). */
    onFilled: (keys: string[]) => void;
}) {
    const t = SIDE[lang];
    const id = useId();
    const [open, setOpen] = useState(false);
    const [isi, setIsi] = useState<Record<string, string>>({});
    // what is being typed counts too, so Terapkan is ready before the box is left
    const [ketik, setKetik] = useState<{ part: string; v: string } | null>(null);
    const [busy, setBusy] = useState(false);
    const [hasil, setHasil] = useState("");

    const hadir = k.anggota.filter((a) => !a.absen);
    const takers = (c: string) => hadir.filter((a) => !(c === "TP" && tpDari.has(a.nim)));
    const list = (xs: string[]) => new Intl.ListFormat(localeOf(lang), { type: "conjunction" }).format(xs);
    const now: Record<string, string> = ketik ? { ...isi, [ketik.part]: ketik.v } : isi;
    const sah = (c: string) => !!now[c] && (adaTingkat(c) || Number(now[c]) <= (MAX[c] ?? 100));
    const parts = komponen.filter(sah);
    // TP may be graded elsewhere for some of them: name and count who really gets a value
    const dapat = parts.length ? hadir.filter((a) => parts.some((c) => takers(c).includes(a))) : hadir;
    const who = list(dapat.map((a) => a.nama.split(" ")[0]));
    const tpTetap = parts.includes("TP") && takers("TP").length < hadir.length ? ` ${t.bulkTp}` : "";
    const ganti = parts.reduce(
        (n, c) =>
            n +
            takers(c).filter(
                (a) => a.skor[c] != null && !(c === "L1" && l1DariSistem(a)) && a.skor[c] !== Number(now[c]),
            ).length,
        0,
    );

    async function terapkan() {
        const nilaiBaru = parts.map((c) => [c, now[c], takers(c).map((a) => a.nim)] as const);
        setBusy(true);
        const keys: string[] = [];
        const gagal: string[] = [];
        for (const [c, v, nims] of nilaiBaru) {
            const r = await nilai.saveMany(nims, c, v);
            if (r === "ok" || r === "same") keys.push(...nims.map((n) => `${n}.${c}`));
            else gagal.push(c);
        }
        setBusy(false);
        setKetik(null);
        // what did not save stays typed, so Terapkan tries exactly that again
        setIsi(Object.fromEntries(nilaiBaru.filter(([c]) => gagal.includes(c)).map(([c, v]) => [c, v])));
        const beres = nilaiBaru.map(([c]) => c).filter((c) => !gagal.includes(c));
        setHasil(gagal.length ? t.bulkSome(list(gagal)) : t.bulkDone(list(beres), who) + tpTetap);
        onFilled(keys);
    }

    return (
        <div className="bulk">
            <button
                type="button"
                className="bulk__t"
                aria-expanded={open}
                aria-controls={id}
                onClick={() => setOpen(!open)}
            >
                <CaretRightIcon aria-hidden="true" />
                <span className="bulk__ic">
                    <UsersThreeIcon weight="fill" aria-hidden="true" />
                </span>
                <span>
                    <b>{t.bulk}</b>
                    <span className="small">{t.bulkSub}</span>
                </span>
            </button>
            {open && (
                <div className="bulk__body" id={id}>
                    <div className="tscroll">
                        <table className="ntab ntab--bulk">
                            <thead>
                                <tr>
                                    {komponen.map((c) => (
                                        <th key={c} scope="col">
                                            {c}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    {komponen.map((c) => (
                                        <td key={c} className="num">
                                            <ScoreCell
                                                lang={lang}
                                                part={c}
                                                label={t.sameFor(c)}
                                                value={isi[c] ? Number(isi[c]) : undefined}
                                                readOnly={
                                                    takers(c).length
                                                        ? undefined
                                                        : { reason: hadir.length ? SC[lang].tpLock : "" }
                                                }
                                                mode="table"
                                                onCommit={(raw) => (setHasil(""), setIsi((x) => ({ ...x, [c]: raw })))}
                                                onNote={onNote}
                                                onFocusBox={onFocusBox}
                                                onDraft={(v) => {
                                                    onDraft(v);
                                                    setKetik(v === null ? null : { part: c, v });
                                                    if (v !== null) setHasil("");
                                                }}
                                            />
                                        </td>
                                    ))}
                                </tr>
                            </tbody>
                        </table>
                    </div>
                    <div className="bulk__acts">
                        <p className="small" role="status">
                            {!hadir.length
                                ? t.bulkNobody
                                : hasil ||
                                  (parts.length
                                      ? `${t.bulkWill(list(parts), who)}${tpTetap}${ganti ? ` ${t.bulkOver(ganti)}` : ""}`
                                      : t.bulkFor(who))}
                        </p>
                        <button
                            type="button"
                            className="btn btn--small btn--primary"
                            disabled={busy || !parts.length || !hadir.length}
                            onClick={() => void terapkan()}
                        >
                            {t.apply(dapat.length)}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
