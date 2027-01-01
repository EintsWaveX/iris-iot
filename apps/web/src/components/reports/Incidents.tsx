/**
 * Incidents: a session's system lines (start, pairing changes, borrowed SeeLabs accounts, raised hands, announcements) and the
 * notes the asisten write, in time order. A note can be added, edited and deleted (it asks, then offers Undo); a system line
 * has no buttons, as the server refuses it. Laporan's home and one session's report both use this list.
 */
import { useEffect, useRef, useState } from "react";
import { PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import { getJson } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import { hariIniWib } from "../../lib/jadwal";
import { jamServer } from "../../lib/jam";
import { modulLabel } from "../../lib/labels";
import { kejadianAsisten, type Kejadian, type SesiLaporan } from "../../lib/laporan";
import type { Lang } from "../../lib/kelas";
import Confirm from "../v2/Confirm";
import Dialog from "../v2/Dialog";
import Field from "../v2/Field";
import type { Ctx } from "./home/umum";
import { jamWib, kalimatKejadian, kirim, labelSesi } from "./data";
import { Paged } from "../ui/Pager";

const API = "/api/session/kejadian";
const TEKS_MIN = 4;

/** The logs of these sessions, kept fresh. */
export function useKejadian(sesiIds: number[]) {
    const kunci = sesiIds.join(",");
    const { data, errors, refresh } = usePoll(
        async () => {
            if (!kunci) return [];
            const d = await getJson<{ ok: boolean; kejadian: Kejadian[] }>(`${API}?sesiIds=${kunci}`);
            if (!d.ok) throw new Error("kejadian");
            return d.kejadian;
        },
        300_000,
        true,
        ["laporan", "sesi"],
        2_000,
        kunci,
    );
    // Another set of sessions (one started, more shown): the old lines stay until the new ones are here, and with them an open dialog.
    const akhir = useRef(data);
    if (data) akhir.current = data;
    return { rows: akhir.current, fail: errors > 0, load: refresh };
}

export function IncidentList({
    rows,
    dari,
    c,
    onChanged,
}: {
    rows: Kejadian[];
    /** The session's own `kelompokDari`. */ dari: number;
    c: Ctx;
    onChanged(): void;
}) {
    const { t, l, lang, dir } = c;
    const [ubah, setUbah] = useState<Kejadian | null>(null);
    const [hapus, setHapus] = useState<Kejadian | null>(null);
    const [busy, setBusy] = useState(false);
    const jalankan = async (body: Record<string, unknown>): Promise<boolean> => {
        setBusy(true);
        const r = await kirim(API, body);
        setBusy(false);
        if (!r.ok) window.Toast?.show(l.failed, "danger");
        else onChanged();
        return r.ok;
    };
    return (
        <>
            <Paged items={rows} id="kejadian-sesi" size={10} lang={lang}>
                {(hal) => (
                    <ol className="inc11">
                        {hal.map((k) => {
                            const { tag, teks } = kalimatKejadian(k, lang, (n) => dir.nama(n), dari);
                            const d = k.detail as { diubahOleh?: string };
                            return (
                                <li key={k.id}>
                                    <span className="mono small">{jamWib(k.pada)}</span>
                                    <span className="badge badge--muted tag11" data-k={tag}>
                                        {t.tag[tag]}
                                    </span>
                                    <span className="grid gap-0.5 [overflow-wrap:anywhere] max-tablet:col-span-3">
                                        {teks}
                                        {kejadianAsisten(k) && (
                                            <span className="small">
                                                {t.writtenBy(dir.nama(d.diubahOleh ?? k.aktorNim))}
                                                {d.diubahOleh ? ` · ${t.edited}` : ""}
                                            </span>
                                        )}
                                    </span>
                                    {kejadianAsisten(k) && (
                                        <span className="inc11__a">
                                            <button
                                                type="button"
                                                className="icon-btn"
                                                aria-label={t.edit}
                                                title={t.edit}
                                                onClick={() => setUbah(k)}
                                            >
                                                <PencilSimpleIcon aria-hidden="true" />
                                            </button>
                                            <button
                                                type="button"
                                                className="icon-btn"
                                                aria-label={t.del}
                                                title={t.del}
                                                onClick={() => setHapus(k)}
                                            >
                                                <TrashIcon aria-hidden="true" />
                                            </button>
                                        </span>
                                    )}
                                </li>
                            );
                        })}
                    </ol>
                )}
            </Paged>
            {ubah && (
                <TulisKejadian
                    key={ubah.id}
                    c={c}
                    judul={t.editInc}
                    sub={jamWib(ubah.pada)}
                    hint={t.incEditHint}
                    teksAwal={(ubah.detail as { teks?: string }).teks ?? ""}
                    yes={t.save}
                    onClose={() => setUbah(null)}
                    onYes={async (teks) => {
                        if (!(await jalankan({ aksi: "ubah", id: ubah.id, teks }))) return;
                        setUbah(null);
                        window.Toast?.show(t.incUpdated, "ok");
                    }}
                />
            )}
            {hapus && (
                <Confirm
                    title={t.incDelAsk}
                    body={t.incDelBody}
                    no={t.cancel}
                    yes={t.del}
                    danger
                    busy={busy}
                    lang={lang}
                    onNo={() => setHapus(null)}
                    onYes={() =>
                        void (async () => {
                            const { id } = hapus;
                            if (!(await jalankan({ aksi: "hapus", id }))) return;
                            setHapus(null);
                            window.Toast?.show(t.incDeleted, "ok", {
                                undo: () => void jalankan({ aksi: "pulih", id }),
                            });
                        })()
                    }
                />
            )}
        </>
    );
}

/** The dialog both write in: what happened, under anything the caller asks first. */
function TulisKejadian(p: {
    c: Ctx;
    judul: string;
    sub?: string;
    hint: string;
    teksAwal: string;
    yes: string;
    tahan?: boolean;
    children?: React.ReactNode;
    onClose(): void;
    onYes(teks: string): Promise<void>;
}) {
    const { t, lang } = p.c;
    const [teks, setTeks] = useState(p.teksAwal);
    const [busy, setBusy] = useState(false);
    const isi = teks.trim();
    return (
        <Dialog
            open
            onClose={p.onClose}
            title={p.judul}
            sub={p.sub}
            lang={lang}
            actions={
                <>
                    <button type="button" className="btn dlg__left" onClick={p.onClose}>
                        {t.cancel}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={busy || p.tahan || isi.length < TEKS_MIN || isi === p.teksAwal}
                        onClick={() => {
                            setBusy(true);
                            void p.onYes(isi).finally(() => setBusy(false));
                        }}
                    >
                        {p.yes}
                    </button>
                </>
            }
        >
            {p.children}
            <Field label={t.incText} hint={p.hint}>
                <textarea
                    rows={4}
                    maxLength={1000}
                    placeholder={t.incPh}
                    value={teks}
                    onChange={(e) => setTeks(e.target.value)}
                />
            </Field>
        </Dialog>
    );
}

type SesiPilih = Pick<SesiLaporan, "id" | "tanggal" | "slot" | "mulai" | "modul">;

/** Today's session: now; an earlier one, or one that starts later: its start time. */
function jamAwal(s: SesiPilih): string {
    const kini = jamServer();
    const now = jamWib(new Date(kini));
    return s.tanggal !== hariIniWib(kini) || now < s.mulai ? s.mulai : now;
}

const namaSesi = (s: SesiPilih, lang: Lang) => `${labelSesi(s, lang)} · ${modulLabel(s.modul, lang)}`;

/** Tambah Kejadian: the session (when there is more than one to choose from), the time and what happened. */
export function AddIncident({
    sesi: kini,
    c,
    onClose,
    onAdded,
}: {
    sesi: SesiPilih[];
    c: Ctx;
    onClose(): void;
    onAdded(): void;
}) {
    const { t, l, lang } = c;
    const [sesi] = useState(kini); // the list may change or empty behind the dialog
    const [id, setId] = useState(sesi[0]!.id);
    const pilih = sesi.find((s) => s.id === id) ?? sesi[0]!;
    const [jam, setJam] = useState(() => jamAwal(pilih));
    useEffect(() => setJam(jamAwal(pilih)), [id]);
    return (
        <TulisKejadian
            c={c}
            judul={t.addInc}
            sub={sesi.length === 1 ? namaSesi(pilih, lang) : undefined}
            hint={t.incHint}
            teksAwal=""
            yes={t.add}
            tahan={!jam}
            onClose={onClose}
            onYes={async (teks) => {
                const r = await kirim(API, { aksi: "tambah", sesiId: id, jam, teks });
                if (!r.ok) return void window.Toast?.show(l.failed, "danger");
                onClose();
                window.Toast?.show(t.incAdded, "ok");
                onAdded();
            }}
        >
            {sesi.length > 1 && (
                <Field label={l.pickSession}>
                    <select value={id} onChange={(e) => setId(Number(e.target.value))}>
                        {sesi.map((s) => (
                            <option key={s.id} value={s.id}>
                                {namaSesi(s, lang)}
                            </option>
                        ))}
                    </select>
                </Field>
            )}
            <Field label={t.jam}>
                <input type="time" value={jam} onChange={(e) => setJam(e.target.value)} />
            </Field>
        </TulisKejadian>
    );
}
