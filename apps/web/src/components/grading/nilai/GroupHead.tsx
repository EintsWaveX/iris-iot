import { useState, type CSSProperties } from "react";
import { LockSimpleIcon } from "@phosphor-icons/react";
import { postJson, sejak, useDetik } from "../../../lib/app";
import { emptyLeft } from "../../../lib/score-entry";
import { namaAsisten } from "../../../lib/people";
import type { Lang } from "../../../lib/kelas";
import Badge from "../../ui/Badge";
import Dialog from "../../ui/Dialog";
import Field from "../../ui/Field";
import { jam } from "../../tp/shared";
import { S, pesan } from "../../console/strings";
import { SL } from "../../console/seelabs/strings";
import { BC } from "../../console/seelabs/bacaStrings";
import type { KelompokSeelabs, SeelabsData } from "../../console/seelabs/data";
import { angka, bandingkan, beda, periksaSesi, type BacaKelompok } from "../../console/seelabs/SeelabsBaca";
import type { NilaiLive } from "../../console/data";
import type { AsistenRef, NilaiKelompok } from "../../console/types";
import { resendSeelabs, sendGroup } from "./send";
import { SC } from "./scoreStrings";
import { tampil } from "../../../lib/nomor-tampil";

const ALASAN_MIN = 5;
/** The badge a SeeLabs status wears. */
export const TONE = {
    terkirim: "ok",
    berubah: "warn",
    siap: "muted",
    butuh_akun: "warn",
    kosong: "muted",
} as const;

/** Where a group's sending stands: its SeeLabs row, when its scores last went out, what SeeLabs flags, and whether they can go again. */
export function kirimState(
    nomor: number,
    nilai: NilaiLive,
    seelabs: SeelabsData | null,
    baca: BacaKelompok | undefined,
    canEdit: boolean,
) {
    const sent = nilai.data?.terkirim[nomor];
    const sl = seelabs?.kelompok.find((x) => x.nomor === nomor);
    // a resend that landed in SeeLabs is the newer Terkirim
    const sentAt =
        sent && sl?.status === "terkirim" && sl.disimpanPada && new Date(sl.disimpanPada) > new Date(sent.pada)
            ? sl.disimpanPada
            : sent?.pada;
    const flag = baca?.status !== "sama" ? baca?.status : undefined;
    const resend = canEdit && ((!!sent && sl?.status === "berubah") || flag === "beda" || flag === "hilang");
    return { sl, sentAt, flag, resend };
}

/** The account a group's scores go to SeeLabs with, and their status there. */
export function SlChip({ lang, sl, asisten }: { lang: Lang; sl: KelompokSeelabs; asisten: Map<string, AsistenRef> }) {
    return (
        <span className="slchip">
            {SC[lang].seelabs} <b className="mono">{sl.akun ? (asisten.get(sl.akun)?.kode ?? sl.akun) : "–"}</b>
            <Badge tone={TONE[sl.status]}>{SL[lang].status[sl.status]}</Badge>
        </span>
    );
}

/**
 * A group's row in the score table: whose it is, what is left, and its actions. Mine (or free): Nilai and Kirim Nilai,
 * the SeeLabs line, and the v1 extras without a mockup place (plan ruling R3): marking members who never signed in as
 * Tidak Hadir, and Alihkan Penilaian for the PJ of an ended session. Another assistant's: one "Hanya lihat" lock.
 */
export default function GroupHead({
    lang,
    group: g,
    komponen,
    holder,
    canEdit,
    nilai,
    seelabs,
    baca,
    onBaca,
    bolehAlih,
    notSignedIn,
    asisten,
    onOpen,
}: {
    lang: Lang;
    group: NilaiKelompok;
    komponen: string[];
    holder: AsistenRef | undefined;
    canEdit: boolean;
    nilai: NilaiLive;
    seelabs: SeelabsData | null;
    /** What the robot read back from SeeLabs for this group. */
    baca: BacaKelompok | undefined;
    /** Read the read-back again (after Periksa Sekarang). */
    onBaca: () => void;
    bolehAlih: boolean;
    /** Members who never signed in this session and still have empty boxes (known only with the live roster). */
    notSignedIn: string[];
    asisten: Map<string, AsistenRef>;
    onOpen: () => void;
}) {
    const t = SC[lang];
    const ct = S[lang];
    const [busy, setBusy] = useState(false);
    const [handing, setHanding] = useState(false);
    const sesiId = nilai.sesiId!;
    const left = emptyLeft(g, komponen);
    const { sl, sentAt, flag, resend } = kirimState(g.nomor, nilai, seelabs, baca, canEdit);
    const run = async (f: () => Promise<void>) => {
        setBusy(true);
        await f();
        setBusy(false);
    };
    const absentAll = () =>
        run(async () => {
            let ok = 0;
            for (const n of notSignedIn) if ((await nilai.setAbsen(n, true)) === "ok") ok++;
            window.Toast?.show(
                ct.markedAbsent(ok, notSignedIn.length - ok),
                ok === notSignedIn.length ? "ok" : "danger",
            );
        });

    // the PJ hands over any group of an ended session, above all one held by someone else (v1)
    const alih = bolehAlih && (
        <button type="button" className="btn btn--small" onClick={() => setHanding(true)}>
            {t.handOver}
        </button>
    );

    return (
        <tr className="grouprow" data-g={g.nomor}>
            <td colSpan={14}>
                <div className="grow__in">
                    <span className="grp" style={{ "--g": `var(--group-${tampil(g.nomor)})` } as CSSProperties}>
                        <i />
                        <b>{t.groupN(g.nomor)}</b>
                    </span>
                    <span className="text-muted">{holder ? namaAsisten(holder) : ct.notHeld}</span>
                    {sentAt ? (
                        <span className="text-ok font-semibold text-[0.9rem]">{t.sent(jam(sentAt))}</span>
                    ) : left > 0 ? (
                        <span className="text-warn font-semibold text-[0.9rem]">{t.left(left)}</span>
                    ) : (
                        <span className="text-ok font-semibold text-[0.9rem]">{t.ready}</span>
                    )}
                    {canEdit && sl && <SlChip lang={lang} sl={sl} asisten={asisten} />}
                    {canEdit ? (
                        <span className="grow__acts">
                            {notSignedIn.length > 0 && (
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    disabled={busy}
                                    onClick={() => void absentAll()}
                                >
                                    {ct.markAbsent(notSignedIn.length)}
                                </button>
                            )}
                            {resend && (
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    disabled={busy}
                                    onClick={() => void run(() => resendSeelabs(sesiId, g.nomor))}
                                >
                                    {BC[lang].kirimUlang}
                                </button>
                            )}
                            {alih}
                            <button type="button" className="btn btn--small" onClick={onOpen}>
                                {t.nilai}
                            </button>
                            {!sentAt && (
                                <button
                                    type="button"
                                    className="btn btn--small btn--primary"
                                    aria-disabled={left > 0 || busy || undefined}
                                    title={left > 0 ? ct.kirimLeft(left) : undefined}
                                    onClick={() =>
                                        left === 0 && !busy && void run(() => sendGroup(ct, nilai, g.id, left))
                                    }
                                >
                                    {t.kirim}
                                </button>
                            )}
                        </span>
                    ) : (
                        <span className="grow__lock">
                            <LockSimpleIcon aria-hidden="true" />
                            {t.viewOnly}
                        </span>
                    )}
                    {!canEdit && alih && <span className="grow__acts">{alih}</span>}
                </div>
                {baca && flag && <BacaDetail lang={lang} sesiId={sesiId} row={baca} onBaca={onBaca} />}
                {handing && (
                    <HandOver
                        lang={lang}
                        sesiId={sesiId}
                        group={g}
                        holder={holder?.nim ?? null}
                        asisten={asisten}
                        onClose={() => setHanding(false)}
                        onDone={nilai.reload}
                    />
                )}
            </td>
        </tr>
    );
}

/** Alihkan Penilaian: the PJ of an ended session hands a group's scoring to another assistant, with a reason (the
 *  same request as v1 ChangeAssistant; the server checks the right and logs it). */
function HandOver({
    lang,
    sesiId,
    group,
    holder,
    asisten,
    onClose,
    onDone,
}: {
    lang: Lang;
    sesiId: number;
    group: NilaiKelompok;
    holder: string | null;
    asisten: Map<string, AsistenRef>;
    onClose: () => void;
    onDone: () => void;
}) {
    const t = SC[lang];
    const ct = S[lang];
    const options = [...asisten.values()].filter((a) => a.nim !== holder).sort((a, b) => a.kode.localeCompare(b.kode));
    const [to, setTo] = useState(options[0]?.nim ?? "");
    const [why, setWhy] = useState("");
    const [busy, setBusy] = useState(false);
    const ok = !!to && why.trim().length >= ALASAN_MIN;
    async function go() {
        setBusy(true);
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/assignment", {
            sesiId,
            kelompokId: group.id,
            asistenNim: to,
            alasan: "ubah",
            catatan: why.trim(),
        }).catch(() => ({ ok: false, kode: undefined }) as { ok: boolean; kode?: string });
        setBusy(false);
        if (!r.ok) return window.Toast?.show(pesan(ct, r.kode), "danger");
        window.Toast?.show(ct.chgDone, "ok");
        onDone();
        onClose();
    }
    return (
        <Dialog
            open
            onClose={onClose}
            title={`${t.handOver} · ${t.groupN(group.nomor)}`}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn" onClick={onClose}>
                        {t.cancel}
                    </button>
                    <button type="button" className="btn btn--primary" disabled={!ok || busy} onClick={() => void go()}>
                        {t.handOver}
                    </button>
                </>
            }
        >
            <Field label={t.handOverTo}>
                <select value={to} onChange={(e) => setTo(e.target.value)}>
                    {options.map((a) => (
                        <option key={a.nim} value={a.nim}>
                            {namaAsisten(a)}
                        </option>
                    ))}
                </select>
            </Field>
            <Field label={t.handOverWhy}>
                <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder={ct.chgWhyPh} />
            </Field>
        </Dialog>
    );
}

/** A group SeeLabs flags (v1's score-table row): what it found, IRIS and SeeLabs side by side with the differing value
 *  marked, when it was read, and Periksa Sekarang. Kirim Ulang ke SeeLabs is in the row's actions. */
export function BacaDetail({
    lang,
    sesiId,
    row,
    onBaca,
}: {
    lang: Lang;
    sesiId: number;
    row: BacaKelompok;
    onBaca: () => void;
}) {
    const b = BC[lang];
    const now = useDetik();
    const [busy, setBusy] = useState(false);
    const [judul, isi] =
        row.status === "beda"
            ? [b.bedaH, b.bedaBody]
            : row.status === "hilang"
              ? [b.hilangH, b.hilangBody]
              : [b.hanyaH, b.hanyaBody];
    const { nims, kolom } = bandingkan(row);
    const head = { tp: "TP", ta: "TA", praktikum: b.praktikum, jurnal: b.jurnal };
    return (
        <details className="slbaca">
            <summary>{judul}</summary>
            <p className="small">{isi}</p>
            {/* a SeeLabs-only group has no IRIS means to set beside SeeLabs's */}
            {row.status !== "hanya_seelabs" && (
                <div className="overflow-x-auto">
                    <table className="slbaca__tbl">
                        <thead>
                            <tr>
                                <th scope="col" rowSpan={2}>
                                    {b.kolNama}
                                </th>
                                {kolom.map((c) => (
                                    <th key={c} scope="colgroup" colSpan={2} className="num">
                                        {head[c]}
                                    </th>
                                ))}
                            </tr>
                            <tr>
                                {kolom.map((c) => [
                                    <th key={`${c}i`} scope="col" className="num">
                                        {b.kolIris}
                                    </th>,
                                    <th key={`${c}s`} scope="col" className="num">
                                        {b.kolSeelabs}
                                    </th>,
                                ])}
                            </tr>
                        </thead>
                        <tbody>
                            {nims.map((nim) => (
                                <tr key={nim}>
                                    <td>
                                        {row.nama[nim] ?? nim} <span className="mono small">{nim}</span>
                                    </td>
                                    {kolom.map((c) => [
                                        <td key={`${c}i`} className="num">
                                            {angka(row.iris[nim]?.[c])}
                                        </td>,
                                        <td
                                            key={`${c}s`}
                                            className="num"
                                            data-beda={beda(row.iris[nim]?.[c], row.seelabs[nim]?.[c]) || undefined}
                                        >
                                            {angka(row.seelabs[nim]?.[c])}
                                        </td>,
                                    ])}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            <p className="flex flex-wrap items-center gap-3">
                <span className="small">{b.dicek(sejak(row.dibacaPada, lang, now))}</span>
                <button
                    type="button"
                    className="btn btn--small"
                    disabled={busy}
                    onClick={async () => {
                        setBusy(true);
                        await periksaSesi(sesiId, b);
                        setBusy(false);
                        onBaca();
                    }}
                >
                    {b.periksa}
                </button>
            </p>
        </details>
    );
}
