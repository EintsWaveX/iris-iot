/** Who is in the group (mockup 04): when each signed in and how many blanks they filled, the ways to help one who is not in, and the
 *  group's note. */
import { useEffect, useState } from "react";
import { jamMenit } from "../../../lib/app";
import { jamServer } from "../../../lib/jam";
import type { Say } from "../../../lib/konsol-room";
import { kelompokLabel } from "../../../lib/labels";
import Dialog from "../../v2/Dialog";
import Field from "../../v2/Field";
import { cellOf } from "../RunBoard";
import { SIDE } from "../sideStrings";
import type { Anggota } from "../useHadirSlot";
import { Lead, type GroupPageProps } from "./GroupPage";
import { useNote } from "./useNote";

const ALASAN_MIN = 5;
const CATATAN_MAKS = 300;

export default function AnggotaPart(p: GroupPageProps & { say: Say }) {
    const { lang, sesi, g, mtx, slot, say } = p;
    const t = SIDE[lang];
    const [busy, setBusy] = useState<string | null>(null);
    const [dibuka, setDibuka] = useState<Record<string, string>>({});
    const [pindah, setPindah] = useState(false);
    const note = useNote(p.me.nim, sesi.id, g.id, g.catatan, p.onChanged, () =>
        window.Toast?.show(t.noteLost(kelompokLabel(g.nomor, lang)), "danger"),
    );
    // a NIM that just locked itself out is not announced: ask when the part opens
    useEffect(() => {
        if (!p.ended) slot.refresh();
    }, []);

    const anggota: Anggota[] =
        slot.data?.kelompok.find((x) => x.id === g.id)?.anggota ??
        g.anggota.map((m) => ({ nim: m.nim, nama: m.nama, masukPada: null, manual: false }));
    const isian = Object.values(mtx?.sel[g.id] ?? {}).filter((c) => cellOf(c) !== "e");
    const blank = (nim: string) => isian.filter((c) => c.olehNim === nim).length;
    const masuk = (m: Anggota) => !!m.masukPada || !!g.anggota.find((x) => x.nim === m.nim)?.hadir;
    async function buat(m: Anggota, aksi: "praktikan" | "bukakunci") {
        setBusy(m.nim);
        const kalimat =
            aksi === "praktikan" ? t.marked(m.nama) : t.unlocked(jamMenit(new Date(jamServer())), p.me.kode);
        if ((await slot.kirim({ aksi, nim: m.nim }, kalimat)) && aksi === "bukakunci")
            setDibuka((x) => ({ ...x, [m.nim]: kalimat }));
        setBusy(null);
    }

    return (
        <>
            <Lead tone={say.tone}>{say.text}</Lead>
            <ul className="rows">
                {anggota.map((m) => {
                    const kunci = !!m.terkunci && !dibuka[m.nim];
                    return (
                        <li key={m.nim}>
                            <span>
                                <b>{m.nama}</b> <span className="mono">{m.nim}</span>{" "}
                                {m.asal !== undefined && (
                                    <span className="tag">{t.from(kelompokLabel(m.asal, lang))}</span>
                                )}
                            </span>
                            {kunci ? (
                                <span className="tag tag--warn">{t.locked}</span>
                            ) : (
                                <span className="mono">
                                    {!masuk(m)
                                        ? t.notIn
                                        : p.ended
                                          ? t.wasIn(blank(m.nim))
                                          : m.manual || !m.masukPada
                                            ? t.byHand(blank(m.nim))
                                            : t.inAt(jamMenit(m.masukPada), blank(m.nim))}
                                </span>
                            )}
                            {kunci && (
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    disabled={busy === m.nim}
                                    onClick={() => void buat(m, "bukakunci")}
                                >
                                    {t.unlock}
                                </button>
                            )}
                            {!masuk(m) && !p.ended && (
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    disabled={busy === m.nim}
                                    onClick={() => void buat(m, "praktikan")}
                                >
                                    {t.mark}
                                </button>
                            )}
                            {dibuka[m.nim] && <span className="small basis-full">{dibuka[m.nim]}</span>}
                        </li>
                    );
                })}
            </ul>
            {p.bolehPasang && !p.ended && (
                <div className="acts">
                    <button type="button" className="btn btn--small" onClick={p.onAdd}>
                        {t.add}
                    </button>
                    {anggota.length > 0 && p.groups.filter((x) => x.sesiAktif).length > 1 && (
                        <button type="button" className="btn btn--small" onClick={() => setPindah(true)}>
                            {t.move}
                        </button>
                    )}
                </div>
            )}
            <h3 className="h3">{t.note}</h3>
            <textarea
                className="notes"
                aria-label={t.noteFor(kelompokLabel(g.nomor, lang))}
                aria-describedby="note-why"
                placeholder={t.notePh}
                maxLength={CATATAN_MAKS}
                readOnly={sesi.kendali === false}
                value={note.teks}
                onChange={(e) => note.ketik(e.target.value)}
                onBlur={() => void note.simpan()}
            />
            <div className="notes__foot">
                <p className="small" id="note-why">
                    {t.noteWhy}
                </p>
                <span className="small" role="status" data-status={note.status || undefined}>
                    {note.status && { simpan: t.noteSaving, beres: t.noteSaved, gagal: t.noteFail }[note.status]}
                </span>
                {note.status === "gagal" && (
                    <button type="button" className="btn btn--small" onClick={() => void note.simpan()}>
                        {t.noteRetry}
                    </button>
                )}
            </div>
            {pindah && <Pindah {...p} anggota={anggota} onClose={() => setPindah(false)} />}
        </>
    );
}

/** Pindah Kelompok (mockup 04 d-pindah): one student to another group of this session, with the reason Laporan keeps. */
function Pindah({
    lang,
    g,
    groups,
    slot,
    anggota,
    onClose,
}: GroupPageProps & { anggota: Anggota[]; onClose: () => void }) {
    const t = SIDE[lang];
    const tujuan = groups.filter((x) => x.sesiAktif && x.id !== g.id);
    const [nim, setNim] = useState(anggota[0].nim);
    const [ke, setKe] = useState(tujuan[0].nomor);
    const [why, setWhy] = useState("");
    const [busy, setBusy] = useState(false);
    async function kirim() {
        setBusy(true);
        const ok = await slot.kirim(
            { aksi: "pindah", nim, ke, alasan: why.trim() },
            t.moved(anggota.find((m) => m.nim === nim)!.nama, kelompokLabel(ke, lang)),
        );
        setBusy(false);
        if (ok) onClose();
    }
    return (
        <Dialog
            open
            onClose={onClose}
            title={t.move}
            sub={t.moveNote}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn" onClick={onClose}>
                        {t.cancel}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={busy || why.trim().length < ALASAN_MIN}
                        onClick={() => void kirim()}
                    >
                        {t.moveDo}
                    </button>
                </>
            }
        >
            <fieldset className="pick">
                <legend>{t.moveWho}</legend>
                {anggota.map((m) => (
                    <label key={m.nim}>
                        <input type="radio" name="pindah" checked={nim === m.nim} onChange={() => setNim(m.nim)} />
                        <b>{m.nama}</b>
                    </label>
                ))}
            </fieldset>
            <Field label={t.moveTo}>
                <select value={ke} onChange={(e) => setKe(Number(e.target.value))}>
                    {tujuan.map((x) => (
                        <option key={x.id} value={x.nomor}>
                            {kelompokLabel(x.nomor, lang)}
                        </option>
                    ))}
                </select>
            </Field>
            <Field label={t.why}>
                <textarea
                    rows={2}
                    maxLength={300}
                    placeholder={t.movePh}
                    value={why}
                    onChange={(e) => setWhy(e.target.value)}
                />
            </Field>
        </Dialog>
    );
}
