/** Impor, two ways: paste the sheet, or arrange the seats by hand. */
import { useEffect, useState, type RefObject } from "react";
import { postJson } from "../../../lib/app";
import { SLOT_MULAI } from "../../../lib/jadwal";
import type { HasilJadwal } from "../../../lib/jadwal-parser";
import type { Lang } from "../../../lib/kelas";
import { hariLabel, slotLabel } from "../../../lib/labels";
import Confirm from "../../v2/Confirm";
import Field from "../../v2/Field";
import { J, pesanJ } from "../strings";
import type { DataJadwal } from "../types";
import AturSeret from "./AturSeret";
import type { Jaga } from "./fokus";
import { JS } from "./jadwalStrings";
import type { Slot } from "./Minggu";
import { Paged } from "../../ui/Pager";

interface Pratinjau {
    pratinjau: HasilJadwal;
    rencana: {
        ubah: number;
        tambah: number;
        tutup: Slot[];
        pasanganDibuang: number;
        pjLepas: string[];
        lebih: (Slot & { asisten: number; kelompok: number })[];
    };
    /** The schedule it was made from: the save goes back with it. */
    dasar: string;
}

interface Isi {
    lang: Lang;
    semester: string;
    label: string;
    onSelesai: () => void;
}

export default function Impor({
    data,
    aku,
    jaga,
    pergi,
    onUbah,
    ...isi
}: Isi & {
    data: DataJadwal;
    aku: string;
    jaga: RefObject<Jaga | null>;
    pergi: (ke: () => void) => void;
    onUbah: () => void;
}) {
    const t = J[isi.lang].imp;
    const [cara, setCara] = useState<"tempel" | "atur">("tempel");
    // Kept here, so a look at the other way does not drop what was pasted.
    const [def, setDef] = useState("");
    const [peng, setPeng] = useState("");
    return (
        <>
            <div className="seg seg--big" role="group" aria-label={t.modes}>
                {(["tempel", "atur"] as const).map((x) => (
                    <button
                        key={x}
                        type="button"
                        aria-pressed={cara === x}
                        onClick={() => x !== cara && pergi(() => setCara(x))}
                    >
                        {x === "tempel" ? t.paste : t.drag}
                    </button>
                ))}
            </div>
            {cara === "tempel" ? (
                <Tempel {...isi} def={def} setDef={setDef} peng={peng} setPeng={setPeng} />
            ) : (
                <AturSeret lang={isi.lang} semester={isi.semester} data={data} aku={aku} jaga={jaga} onUbah={onUbah} />
            )}
        </>
    );
}

/** The sheet's two blocks, read as you paste; the preview says what changes and what goes before anything is replaced. */
function Tempel({
    lang,
    semester,
    label,
    onSelesai,
    def,
    setDef,
    peng,
    setPeng,
}: Isi & { def: string; setDef: (x: string) => void; peng: string; setPeng: (x: string) => void }) {
    const t = J[lang];
    const v = JS[lang].imp;
    const [pre, setPre] = useState<Pratinjau | "baca" | "gagal" | null>(null);
    const [ulang, setUlang] = useState(0);
    const [tanya, setTanya] = useState(false);
    const [busy, setBusy] = useState(false);

    // Read a moment after the last keystroke; an answer to older text is dropped.
    useEffect(() => {
        if (!def.trim()) return setPre(null);
        let hidup = true;
        setPre("baca");
        const id = setTimeout(() => {
            postJson<{ ok: boolean } & Pratinjau>("/api/session/schedule", {
                semester,
                teksDefault: def,
                teksPengganti: peng,
            })
                .then((d) => hidup && setPre(d.ok ? d : "gagal"))
                .catch(() => hidup && setPre("gagal"));
        }, 400);
        return () => {
            hidup = false;
            clearTimeout(id);
        };
    }, [def, peng, semester, ulang]);

    async function simpan() {
        setBusy(true);
        const r = await postJson<{ ok: boolean; kode?: string; disimpan?: number }>("/api/session/schedule", {
            semester,
            teksDefault: def,
            teksPengganti: peng,
            simpan: true,
            dasar: isi?.dasar,
        }).catch((e: { kode?: string }) => ({ ok: false, kode: e.kode, disimpan: 0 }));
        setBusy(false);
        setTanya(false);
        if (r.kode === "jadwal_berubah") setUlang((n) => n + 1); // the preview is made again from the schedule as it is now
        if (!r.ok) return window.Toast?.show(r.kode === "jadwal_kosong" ? t.imp.empty : pesanJ(t, r.kode), "danger");
        window.Toast?.show(t.imp.replaced(label, r.disimpan ?? 0), "ok");
        onSelesai();
    }

    const nama = (x: Slot) => `${hariLabel(x.hari, lang)} · ${slotLabel(x.slot)} · ${SLOT_MULAI[x.slot]}`;
    const isi = typeof pre === "object" ? pre : null;
    const slot = isi?.pratinjau.slot ?? [];
    const asing = isi?.pratinjau.asing ?? [];
    const takDikenal = isi?.pratinjau.kodeTakDikenal ?? [];
    const r = isi?.rencana;
    const sama = !!r && !r.ubah && !r.tambah && !r.tutup.length;
    const akibat = !r
        ? []
        : sama
          ? [v.same]
          : [
                r.ubah || r.tambah ? v.changes(r.ubah, r.tambah) : "",
                r.tutup.length ? v.gone(r.tutup.map(nama)) : "",
                r.lebih.length ? v.over(r.lebih.map((x) => v.overOne(nama(x), x.asisten, x.kelompok))) : "",
                r.pjLepas.length ? v.pj(r.pjLepas) : "",
                r.pasanganDibuang ? v.lists(r.pasanganDibuang) : "",
                peng.trim() ? "" : v.subsKept,
                v.kept,
            ].filter(Boolean);
    const dikenal = new Set(
        slot.flatMap((s) => s.asisten.map((k) => k.toUpperCase())).filter((k) => k && !takDikenal.includes(k)),
    ).size;

    return (
        <div className="grid grid-cols-2 gap-5 max-desktop:grid-cols-1 imp">
            <div className="card">
                <div className="card__head">
                    <h2>{t.imp.pasteTitle}</h2>
                </div>
                <Field label={v.def}>
                    <textarea
                        rows={7}
                        className="mono"
                        spellCheck={false}
                        value={def}
                        onChange={(e) => setDef(e.target.value)}
                    />
                </Field>
                <Field label={v.subs}>
                    <textarea
                        rows={4}
                        className="mono"
                        spellCheck={false}
                        value={peng}
                        onChange={(e) => setPeng(e.target.value)}
                    />
                </Field>
                <p className="small">{v.pasteHint}</p>
            </div>
            <div className="card" aria-live="polite" aria-busy={pre === "baca" || undefined}>
                <div className="card__head">
                    <h2>{t.imp.preview}</h2>
                </div>
                {pre === null && <p className="small">{t.imp.nothing}</p>}
                {pre === "baca" && <p className="small">{t.imp.reading}</p>}
                {pre === "gagal" && (
                    <span className="acts">
                        <span>{v.fail}</span>
                        <button type="button" className="btn btn--small" onClick={() => setUlang((n) => n + 1)}>
                            {t.retry}
                        </button>
                    </span>
                )}
                {isi && !slot.length && <p>{t.imp.empty}</p>}
                {isi && (slot.length > 0 || asing.length > 0) && (
                    <>
                        {slot.length > 0 && (
                            <p className="imp__n">
                                <b>{t.imp.slots(slot.length)}</b>
                                <span>{t.imp.subs(slot.reduce((a, s) => a + s.pengganti.length, 0))}</span>
                                <span>{t.imp.codes(dikenal)}</span>
                            </p>
                        )}
                        {(
                            [
                                [t.imp.unknown, takDikenal],
                                [t.imp.ignored, asing],
                            ] as const
                        ).map(
                            ([judul, x]) =>
                                x.length > 0 && (
                                    <div key={judul} className="imp__bad">
                                        <span className="lbl">{judul}</span>
                                        <p>
                                            {x.slice(0, 12).map((k, i) => (
                                                <span key={i} className="badge badge--warn">
                                                    {k}
                                                </span>
                                            ))}
                                            {x.length > 12 && <span className="small">+{x.length - 12}</span>}
                                        </p>
                                    </div>
                                ),
                        )}
                        {slot.length > 0 && (
                            <>
                                {!takDikenal.length && <p className="small">{t.imp.allKnown}</p>}
                                <Paged items={akibat} id="jadwal-akibat" size={5} lang={lang}>
                                    {(hal) => (
                                        <ul className="imp__akibat">
                                            {hal.map((x) => (
                                                <li key={x}>{x}</li>
                                            ))}
                                        </ul>
                                    )}
                                </Paged>
                                <div className="endrow">
                                    <p className="small">{t.imp.replaceHint}</p>
                                    <button
                                        type="button"
                                        className="btn btn--primary"
                                        disabled={sama || busy}
                                        onClick={() => setTanya(true)}
                                    >
                                        {t.imp.replace(label)}
                                    </button>
                                </div>
                            </>
                        )}
                    </>
                )}
            </div>
            {tanya && (
                <Confirm
                    lang={lang}
                    title={t.imp.replaceH}
                    body={akibat.join(" ")}
                    no={t.cancel}
                    yes={t.imp.replace(label)}
                    danger
                    busy={busy}
                    onNo={() => setTanya(false)}
                    onYes={() => void simpan()}
                />
            )}
        </div>
    );
}
