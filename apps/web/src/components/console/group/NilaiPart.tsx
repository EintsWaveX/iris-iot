/** A group's scores in the Konsol (mockup 04): who still has empty boxes, one value for everyone (Isi Sekaligus), a compact row per
 *  student, then Kirim Nilai. The boxes, their guide and the sending are page 03's. */
import { useState } from "react";
import { HandCoinsIcon } from "@phosphor-icons/react";
import { jamMenit } from "../../../lib/app";
import { canEditGroup, emptyLeft } from "../../../lib/score-entry";
import { namaAsisten } from "../../../lib/people";
import Field from "../../ui/Field";
import { BacaDetail, kirimState, SlChip } from "../../grading/nilai/GroupHead";
import { CellGuide, useScoreActions } from "../../grading/nilai/scoreActions";
import ScoreCell from "../../grading/nilai/ScoreCell";
import { SC } from "../../grading/nilai/scoreStrings";
import { resendSeelabs, sendGroup } from "../../grading/nilai/send";
import type { Pasangan } from "../data";
import { l1Anggota, l1DariSistem } from "../data";
import { keperluanAkun, useAkunPinjaman } from "../seelabs/AkunPicker";
import { useBacaSesi } from "../seelabs/SeelabsBaca";
import SeelabsStrip from "../seelabs/SeelabsStrip";
import { SL } from "../seelabs/strings";
import { SIDE } from "../sideStrings";
import { S } from "../strings";
import { Lead, type GroupPageProps } from "./GroupPage";
import IsiSekaligus from "./IsiSekaligus";
import Switch from "../../ui/Switch";

export default function NilaiPart(p: GroupPageProps & { mine: boolean; riwayat: Pasangan[] }) {
    const { lang, sesi, g, groups, owner, asisten, me, nilai, seelabs } = p;
    const t = SIDE[lang];
    const ct = S[lang];
    const sc = SC[lang];
    const nama = (nim: string | null) => (nim ? namaAsisten(asisten.get(nim), nim) : ct.notHeld);
    const baca = useBacaSesi(sesi.id);
    const { save, hadir, dialog } = useScoreActions(lang, nilai, () => nama(owner));
    const [focus, setFocus] = useState<HTMLInputElement | null>(null);
    const [typed, setTyped] = useState<string | null>(null);
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);
    // boxes Isi Sekaligus just filled, to show where the value went
    const [baru, setBaru] = useState<Set<string>>(new Set());

    const data = nilai.data;
    const k = data?.kelompok.find((x) => x.id === g.id);
    if (!data) return <span className="skeleton" style={{ height: 320 }} aria-busy="true" />;
    if (!k?.anggota.length) return <p className="small">{ct.noGroups}</p>;

    const { komponen } = data;
    const edit = canEditGroup(data.pemilik, g.id, me.nim);
    const row = baca.data?.ok ? baca.data.kelompok.find((x) => x.nomor === g.nomor) : undefined;
    const { sl, sentAt, flag, resend } = kirimState(g.nomor, nilai, seelabs, row, edit);
    const left = emptyLeft(k, komponen);
    const total = k.anggota.length * komponen.length;
    const tpDari = new Set(data.tpDari ?? []);
    const depan = k.anggota.map((a) => a.nama.split(" ")[0]);
    const run = async (f: () => Promise<void>) => {
        setBusy(true);
        await f();
        setBusy(false);
    };
    const isian = {
        lang,
        onNote: setNote,
        onDraft: setTyped,
        onFocusBox: (el: HTMLInputElement | null) => (setTyped(null), setFocus(el)),
    };

    return (
        <div
            className="gv"
            onBlur={(e) => {
                if (!(e.relatedTarget as Element | null)?.closest?.(".cellpop")) setFocus(null);
            }}
        >
            {p.mine && <Pinjam {...p} />}
            {!edit ? (
                <Lead tone={left === 0 ? "ok" : ""}>{t.filledBy(nama(owner), total - left, total)}</Lead>
            ) : (
                <Lead tone={sentAt || left === 0 ? "ok" : ""}>
                    {sentAt ? t.sentAt(jamMenit(sentAt)) : left ? t.leftN(left) : t.full}
                </Lead>
            )}
            {edit && (
                <IsiSekaligus
                    {...isian}
                    k={k}
                    komponen={komponen}
                    tpDari={tpDari}
                    nilai={nilai}
                    onFilled={(keys) => {
                        setBaru(new Set(keys));
                        setTimeout(() => setBaru(new Set()), 1600);
                    }}
                />
            )}
            <div className="tscroll">
                <table className="ntab">
                    <thead>
                        <tr>
                            <th scope="col">{t.student}</th>
                            <th scope="col">{t.present}</th>
                            {komponen.map((c) => (
                                <th key={c} scope="col">
                                    {c}
                                </th>
                            ))}
                            <th scope="col">{t.total}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {k.anggota.map((a, i) => (
                            <tr key={a.nim} data-nim={a.nim} data-g={k.nomor}>
                                <th scope="row" title={a.nama}>
                                    {depan.filter((x) => x === depan[i]).length > 1 ? a.nama : depan[i]}
                                    {a.absen ? (
                                        <span className="tag">{sc.absen}</span>
                                    ) : (
                                        !g.anggota.find((m) => m.nim === a.nim)?.hadir && (
                                            <span className="small">{t.notIn}</span>
                                        )
                                    )}
                                </th>
                                <td className="col-hadir">
                                    <Switch
                                        checked={!a.absen}
                                        disabled={!edit}
                                        aria-label={sc.hadirOf(a.nama)}
                                        onChange={(on) => hadir(a, g.id, on)}
                                    />
                                </td>
                                {komponen.map((c) => (
                                    <td key={c} className="num">
                                        <ScoreCell
                                            {...isian}
                                            part={c}
                                            label={`${a.nama}, ${c}`}
                                            value={c === "L1" ? l1Anggota(a, k.l1) : a.skor[c]}
                                            auto={c === "L1" && l1DariSistem(a)}
                                            readOnly={
                                                c === "TP" && tpDari.has(a.nim)
                                                    ? { reason: sc.tpLock }
                                                    : !edit || a.absen
                                                      ? { reason: "" }
                                                      : undefined
                                            }
                                            mode="table"
                                            onCommit={(raw) => void save(a.nim, c, g.id, raw)}
                                            state={nilai.states[`${a.nim}.${c}`]}
                                            flash={nilai.flash[`${a.nim}.${c}`] || baru.has(`${a.nim}.${c}`)}
                                        />
                                    </td>
                                ))}
                                <td className="num ntot">{a.total}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <p className="cell-note" hidden={!note} aria-live="polite">
                {note}
            </p>
            <p className="small">{edit ? t.keysHint : t.onlyBy(p.facts.owner ?? nama(owner))}</p>
            {edit && (
                <div className="nsend">
                    {!sentAt && (
                        <button
                            type="button"
                            className="btn btn--primary"
                            aria-disabled={left > 0 || busy || undefined}
                            aria-describedby="nsend-why"
                            onClick={() => left === 0 && !busy && void run(() => sendGroup(ct, nilai, g.id, left))}
                        >
                            {t.send}
                        </button>
                    )}
                    {resend && (
                        <button
                            type="button"
                            className="btn"
                            disabled={busy}
                            onClick={() => void run(() => resendSeelabs(sesi.id, g.nomor))}
                        >
                            {t.resend}
                        </button>
                    )}
                    {!sentAt && (
                        <span className="small" id="nsend-why">
                            {left ? t.whyNot : t.afterSend}
                        </span>
                    )}
                    {sl && <SlChip lang={lang} sl={sl} asisten={asisten} />}
                </div>
            )}
            {edit && sentAt && <SeelabsStrip sesiId={sesi.id} nomor={g.nomor} />}
            {row && flag && <BacaDetail lang={lang} sesiId={sesi.id} row={row} onBaca={baca.refresh} />}
            {p.riwayat.length > 0 && (
                <>
                    <h3 className="h3">{t.pairs}</h3>
                    <ul className="rows">
                        {p.riwayat.map((x) => (
                            <li key={x.pada}>
                                <span>
                                    {ct.chgLine(nama(x.ke), g.nomor, nama(x.awal ?? x.dari))}
                                    {x.alasan && <span className="small"> {ct.chgReason(x.alasan)}</span>}
                                </span>
                                <span className="mono">
                                    {jamMenit(x.pada)} · {asisten.get(x.aktorNim)?.kode ?? x.aktorNim}
                                </span>
                            </li>
                        ))}
                    </ul>
                </>
            )}
            <CellGuide lang={lang} focus={focus} typed={typed} kelompok={data.kelompok} groups={groups} />
            {dialog}
        </div>
    );
}

/** The account to borrow when mine is taken: a second group in this session, or a third session today. */
function Pinjam({ lang, seelabs, g, me, onChanged }: GroupPageProps) {
    const t = SL[lang];
    const a = useAkunPinjaman({ lang, seelabs, nomor: g.nomor, meNim: me.nim, onChanged });
    const { perlu, penuh, punyaku } = keperluanAkun(seelabs, me.nim, g.nomor);
    if (!a || !perlu) return null;
    return (
        <div className="lend">
            <HandCoinsIcon weight="fill" aria-hidden="true" />
            <div>
                <b>{penuh ? t.capTitle : t.holdTitle(punyaku.length)}</b>
                <p className="small">{penuh ? t.capBody : t.holdBody(a.label)}</p>
                <Field label={t.accountFor(a.label)}>
                    <select value={a.value} disabled={a.busy} onChange={(e) => void a.pilih(e.target.value)}>
                        {a.options.map((o) => (
                            <option key={o.value} value={o.value} disabled={"disabled" in o && !!o.disabled}>
                                {o.label}
                                {"note" in o && o.note ? ` · ${o.note}` : ""}
                            </option>
                        ))}
                    </select>
                </Field>
            </div>
        </div>
    );
}
