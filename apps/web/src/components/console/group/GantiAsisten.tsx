/** Ganti Asisten (mockup 04 d-ganti): one search over the whole lab, this slot's assistants first, a reason, and the line Laporan will show. */
import { useState } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { jamMenit, postJson } from "../../../lib/app";
import type { Lang } from "../../../lib/kelas";
import { kelompokLabel } from "../../../lib/labels";
import { namaAsisten } from "../../../lib/people";
import Dialog from "../../ui/Dialog";
import Field from "../../ui/Field";
import type { Pasangan } from "../data";
import { SIDE } from "../sideStrings";
import { S, pesan } from "../strings";
import type { AsistenRef, GroupRow } from "../types";
import type { Mengajar } from "../useHadirSlot";

const ALASAN_MIN = 5;

export default function GantiAsisten({
    lang,
    sesiId,
    g,
    cur,
    riwayat,
    meNim,
    asisten,
    mengajar,
    ended,
    onClose,
    onDone,
}: {
    lang: Lang;
    sesiId: number;
    g: GroupRow;
    /** Who holds it now (NIM). */
    cur: string | null;
    /** This group's pairing changes, oldest first. */
    riwayat: Pasangan[];
    meNim: string;
    asisten: Map<string, AsistenRef>;
    mengajar: Mengajar[];
    /** Who taught is not asked after the class, so nobody is called unscheduled. */
    ended: boolean;
    onClose: () => void;
    onDone: () => void;
}) {
    const t = SIDE[lang];
    const ct = S[lang];
    const name = kelompokLabel(g.nomor, lang);
    const nama = (nim: string | null) => (nim ? namaAsisten(asisten.get(nim), nim) : "?");
    const slot = mengajar.filter((m) => m.nim !== cur);
    const lain = [...asisten.values()]
        .filter((a) => a.nim !== cur && !slot.some((m) => m.nim === a.nim))
        .sort((a, b) => a.kode.localeCompare(b.kode));
    const [to, setTo] = useState<string>((cur !== meNim ? meNim : slot.find((m) => m.jenis !== "izin")?.nim) ?? "");
    const [why, setWhy] = useState("");
    const [q, setQ] = useState("");
    const [busy, setBusy] = useState(false);
    const cocok = (a: { kode: string; nama: string }) =>
        `${a.kode} ${a.nama}`.toLowerCase().includes(q.trim().toLowerCase());
    const sub = (m: Mengajar) =>
        [
            m.jenis === "izin" ? t.leave : m.jenis === "sukarela" ? t.volunteer : null,
            m.hadirPada ? t.came(jamMenit(m.hadirPada)) : t.notCome,
            m.pegang.length ? t.holds(m.pegang.map((n) => kelompokLabel(n, lang)).join(", ")) : t.holdsNone,
        ]
            .filter(Boolean)
            .join(" · ");
    const bagian = [
        {
            h: t.here,
            rows: slot.filter(cocok).map((m) => ({ nim: m.nim, kode: m.kode, nama: m.nama, sub: sub(m) })),
        },
        {
            h: ended ? t.newOne : t.others,
            rows: lain
                .filter(cocok)
                .map((a) => ({ nim: a.nim, kode: a.kode, nama: a.nama, sub: ended ? "" : t.notSlot })),
        },
    ].filter((b) => b.rows.length > 0);
    const awal = riwayat[0] ? (riwayat[0].awal ?? riwayat[0].dari) : cur;
    const ok = !!to && why.trim().length >= ALASAN_MIN && !busy;

    async function ganti() {
        setBusy(true);
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/assignment", {
            sesiId,
            kelompokId: g.id,
            asistenNim: to,
            alasan: "ubah",
            catatan: why.trim(),
        }).catch((e: { kode?: string }) => ({ ok: false, kode: e.kode }) as { ok: boolean; kode?: string });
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
            title={t.swapTitle(name)}
            sub={t.now(nama(cur))}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn" onClick={onClose}>
                        {t.cancel}
                    </button>
                    <button type="button" className="btn btn--primary" disabled={!ok} onClick={() => void ganti()}>
                        {t.swap}
                    </button>
                </>
            }
        >
            <div className="grid gap-2">
                <label className="field">
                    <MagnifyingGlassIcon aria-hidden="true" />
                    <input
                        type="search"
                        placeholder={t.find}
                        aria-label={t.findLbl}
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                    />
                </label>
                <div
                    className="grid gap-1 max-h-[300px] overflow-y-auto overscroll-contain p-1 -m-1"
                    role="radiogroup"
                    aria-label={t.newOne}
                >
                    {bagian.map((b) => [
                        <p key={b.h} className="apick__sec">
                            {b.h}
                        </p>,
                        ...b.rows.map((a) => (
                            <label key={a.nim} className="arow">
                                <input
                                    type="radio"
                                    name="asisten"
                                    checked={to === a.nim}
                                    onChange={() => setTo(a.nim)}
                                />
                                <b className="mono">{a.kode}</b>
                                <span>
                                    <b>{a.nama}</b>
                                    <span className="small">{a.sub}</span>
                                </span>
                            </label>
                        )),
                    ])}
                    {bagian.length === 0 && <p className="small">{t.noFind}</p>}
                </div>
            </div>
            <Field label={t.why}>
                <textarea
                    rows={2}
                    maxLength={300}
                    placeholder={t.whyPh}
                    value={why}
                    onChange={(e) => setWhy(e.target.value)}
                />
            </Field>
            {to && (
                <div className="audit">
                    <span className="lbl">{t.logged}</span>
                    <p>{ct.chgLine(nama(to), g.nomor, nama(awal))}</p>
                </div>
            )}
            <p className="small">
                {t.swapNote} {!riwayat.some((x) => x.dari !== null) && t.neverSwapped(name)}
            </p>
        </Dialog>
    );
}
