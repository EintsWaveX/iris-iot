/** Siapkan Sesi Berikutnya, after a session: the groups that did not finish go on to a makeup, and the room is handed to the next slot. */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CheckIcon } from "@phosphor-icons/react";
import { getJson, href, HttpError, postJson, tanggalPanjang } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import { hariIniWib, SLOT_MULAI } from "../../lib/jadwal";
import { jamServer } from "../../lib/jam";
import { hariDariTanggal } from "../../lib/jadwal-parser";
import type { Lang } from "../../lib/kelas";
import { kelompokLabel, modulLabel } from "../../lib/labels";
import { tampil } from "../../lib/nomor-tampil";
import { kirim as kirimKePc } from "../server/data";
import Dialog from "../v2/Dialog";
import Field from "../v2/Field";
import Stepper from "../v2/Stepper";
import { pesan, type Strings } from "./strings";
import type { SesiSelesai } from "./types";
import type { ServerState } from "./data";

/** The PC service each module runs (Module 1 runs none). */
const LAYANAN: Record<number, string | undefined> = { 2: "modul2-ws", 3: "mosquitto", 4: "modul4" };
const KIT_JEDA = 700;

interface GrupBelum {
    nomor: number;
    benar: number;
    total: number;
    /** Students with every score, of how many. */
    lengkap: number;
    anggota: number;
}

interface SlotHariIni {
    slot: number;
    status: string;
    asisten: string[];
    roster: { praktikan: number };
}

export default function BerikutnyaDialog({
    t,
    lang,
    sesi,
    belum,
    bolehDraf,
    adaBerjalan,
    servers,
    onPrep,
    onHome,
    onChanged,
    onClose,
}: {
    t: Strings;
    lang: Lang;
    sesi: SesiSelesai;
    /** Groups with a blank or a score still open. */
    belum: GrupBelum[];
    /** I may make a makeup draft (the full Pair right). */
    bolehDraf: boolean;
    /** A class is running: restarting its service or the hotspot would cut it off. */
    adaBerjalan: boolean;
    servers: ServerState | null;
    /** Opens Persiapan on a roster: "4-3" for a slot, "d12" for a draft. */
    onPrep: (pilih: string) => void;
    onHome: () => void;
    onChanged: () => void;
    onClose: () => void;
}) {
    const [tutup, setTutup] = useState<Set<number>>(new Set());
    const [pilihan, setPilihan] = useState<string | null>(null);
    const [jam, setJam] = useState("13:00");
    const [busy, setBusy] = useState(false);
    const [draf, setDraf] = useState<{ id: number; tanggal: string } | null>(null);
    const [terkirim, setTerkirim] = useState<Record<string, boolean>>({});
    const beranda = usePoll(
        () => getJson<{ ok: boolean; tanggal: string; hariIni: SlotHariIni[] }>("/api/session/beranda"),
        60_000,
        true,
        ["jadwal", "sesi"],
    );

    // The server's day: a laptop with a wrong date must not hide the next slot.
    const hariIni = beranda.data?.tanggal ?? hariIniWib(jamServer());
    const tanggal = pilihan ?? hariIni;
    const lanjut = belum.filter((g) => !tutup.has(g.nomor)).map((g) => g.nomor);
    const next =
        sesi.tanggal === hariIni
            ? (beranda.data?.hariIni ?? [])
                  .filter(
                      (s) =>
                          s.status === "aktif" &&
                          (sesi.slot ? s.slot > sesi.slot : (SLOT_MULAI[s.slot] ?? "") > sesi.mulai),
                  )
                  .sort((a, b) => a.slot - b.slot)[0]
            : undefined;
    const modul = modulLabel(sesi.modul, lang);
    const layanan = adaBerjalan ? undefined : LAYANAN[sesi.modul];

    // The kit count saves itself a moment after the last press, and at once when the dialog closes.
    const total = sesi.kit?.total ?? sesi.jumlahKelompok ?? 5;
    const [kit, setKit] = useState({
        kembali: sesi.kit?.kembali ?? total,
        rusak: sesi.kit?.rusak ?? 0,
    });
    const jeda = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
    const belumSimpan = useRef<typeof kit | null>(null);
    async function simpanKit(x: typeof kit) {
        clearTimeout(jeda.current);
        belumSimpan.current = null;
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/session/kit", {
            sesiId: sesi.id,
            ...x,
        }).catch((e) => ({ ok: false, kode: e instanceof HttpError ? e.kode : undefined }));
        window.Toast?.show(r.ok ? t.kitSaved : pesan(t, r.kode), r.ok ? "ok" : "danger");
        if (r.ok) onChanged();
        return r.ok;
    }
    function ubahKit(x: typeof kit) {
        setKit(x);
        belumSimpan.current = x;
        clearTimeout(jeda.current);
        jeda.current = setTimeout(() => void simpanKit(x), KIT_JEDA);
    }
    useEffect(() => () => void (belumSimpan.current && simpanKit(belumSimpan.current)), []);
    /** The last button: the count as it stands is saved first (all back counts too), then on to the next slot or the home. */
    async function selesai() {
        setBusy(true);
        const sama = sesi.kit?.kembali === kit.kembali && sesi.kit.rusak === kit.rusak;
        const ok = sama || (await simpanKit(kit));
        setBusy(false);
        if (!ok) return;
        if (next) onPrep(`${hariDariTanggal(sesi.tanggal)}-${next.slot}`);
        else onHome();
    }

    async function buatDraf() {
        setBusy(true);
        const r = await postJson<{ ok: boolean; kode?: string; id?: number }>("/api/session/susulan", {
            tanggal,
            mulai: jam,
            lanjutanDari: sesi.id,
            kelompok: lanjut,
        }).catch((e) => ({
            ok: false,
            kode: e instanceof HttpError ? e.kode : undefined,
            id: undefined,
        }));
        setBusy(false);
        if (!r.ok || !r.id) return window.Toast?.show(pesan(t, r.kode), "danger");
        setDraf({ id: r.id, tanggal });
    }
    async function kirim(aksi: string, argumen: Record<string, string>) {
        const pc = servers?.list ?? [];
        if (pc.length !== 1) return window.Toast?.show(t.cmdNoPc, "warn");
        if (await kirimKePc(pc[0].id, aksi, argumen, lang, false)) setTerkirim((x) => ({ ...x, [aksi]: true }));
        else window.Toast?.show(t.fail, "danger");
    }
    const perintah = (aksi: string, teks: string, argumen: Record<string, string> = {}) => (
        <li>
            <span>{teks}</span>
            {terkirim[aksi] ? (
                <span className="fixline" role="status">
                    <CheckIcon aria-hidden="true" />
                    {t.cmdDone}
                </span>
            ) : (
                <button type="button" className="btn btn--small" onClick={() => void kirim(aksi, argumen)}>
                    {t.cmdRun}
                </button>
            )}
        </li>
    );

    return (
        <Dialog
            open
            onClose={onClose}
            title={t.nextTitle}
            size="wide"
            lang={lang}
            actions={
                <button
                    type="button"
                    className="btn btn--primary"
                    disabled={busy || (!beranda.data && !beranda.errors)}
                    onClick={() => void selesai()}
                >
                    {next ? t.nextDoneSlot : t.nextDoneLab}
                </button>
            }
        >
            <h3 className="h3">{belum.length ? t.unfinTitle : t.unfinNone}</h3>
            <ul className="rows lanjut">
                {belum.map((g) => (
                    <li key={g.nomor}>
                        <span className="grp" style={{ "--g": `var(--group-${tampil(g.nomor)})` } as CSSProperties}>
                            <i />
                            <span>
                                <b>{kelompokLabel(g.nomor, lang)}</b>{" "}
                                <span className="small">
                                    {t.colBlanks} {g.benar}/{g.total} · {t.colScores} {g.lengkap}/{g.anggota}
                                </span>
                            </span>
                        </span>
                        {bolehDraf && !draf && (
                            <span className="seg" role="group" aria-label={kelompokLabel(g.nomor, lang)}>
                                {[false, true].map((ditutup) => (
                                    <button
                                        key={String(ditutup)}
                                        type="button"
                                        aria-pressed={tutup.has(g.nomor) === ditutup}
                                        onClick={() =>
                                            setTutup((x) => {
                                                const y = new Set(x);
                                                if (ditutup) y.add(g.nomor);
                                                else y.delete(g.nomor);
                                                return y;
                                            })
                                        }
                                    >
                                        {ditutup ? t.pickClose : t.pickGo}
                                    </button>
                                ))}
                            </span>
                        )}
                    </li>
                ))}
            </ul>
            {bolehDraf && belum.length > 0 && (
                <div className="draf">
                    {draf ? (
                        <>
                            <span className="fixline" role="status">
                                <CheckIcon aria-hidden="true" />
                                {t.draftMade(tanggalPanjang(draf.tanggal, lang))}
                            </span>
                            <button type="button" className="btn" onClick={() => onPrep(`d${draf.id}`)}>
                                {t.draftOpen}
                            </button>
                        </>
                    ) : (
                        <>
                            <Field label={t.draftDate}>
                                <input
                                    type="date"
                                    min={hariIni}
                                    value={tanggal}
                                    onChange={(e) => setPilihan(e.target.value)}
                                />
                            </Field>
                            <Field label={t.draftTime}>
                                <input type="time" value={jam} onChange={(e) => setJam(e.target.value)} />
                            </Field>
                            <button
                                type="button"
                                className="btn"
                                disabled={busy || !lanjut.length || !tanggal || !jam}
                                onClick={() => void buatDraf()}
                            >
                                {t.draftCreate}
                            </button>
                            {/* the browser writes the date its own way (12/04 or 04/12) */}
                            {tanggal && <p className="small">{tanggalPanjang(tanggal, lang)}</p>}
                        </>
                    )}
                </div>
            )}
            <h3 className="h3">{t.roomTitle}</h3>
            {beranda.data && sesi.tanggal === hariIni && (
                <p>
                    {next ? (
                        <>
                            <b>{t.roomNext(next.slot, SLOT_MULAI[next.slot] ?? "", modul)}</b>{" "}
                            <span className="small">
                                <span className="mono">{[...new Set(next.asisten)].join(" ")}</span> ·{" "}
                                {t.roomStudents(next.roster.praktikan)}
                            </span>
                        </>
                    ) : (
                        t.roomLast
                    )}
                </p>
            )}
            <ul className="rows">
                {layanan && perintah("layanan.mulai_ulang", t.cmdRestart(modul), { layanan })}
                {/* The next hunt turns it on again (Mulai Perburuan). */}
                {sesi.modul === 4 && !adaBerjalan && perintah("ap.mati", t.cmdHotOff)}
                <li className="kit">
                    <span>{t.kitLabel}</span>
                    <a
                        className="btn btn--small"
                        href={href(lang, `/reports?dokumen&baru=kerusakan&konteks=${sesi.id}`)}
                    >
                        {t.kitReport}
                    </a>
                    <span className="basis-full flex flex-wrap gap-x-6 gap-y-2">
                        <span className="inline-flex items-center gap-2 text-muted" role="group" aria-label={t.kitBack}>
                            {t.kitBack}
                            <Stepper
                                value={kit.kembali}
                                min={0}
                                max={total}
                                fmt={(n) => `${n}/${total}`}
                                onChange={(n) => ubahKit({ ...kit, kembali: n })}
                                lang={lang}
                            />
                        </span>
                        <span
                            className="inline-flex items-center gap-2 text-muted"
                            role="group"
                            aria-label={t.kitBroken}
                        >
                            {t.kitBroken}
                            <Stepper
                                value={kit.rusak}
                                min={0}
                                max={total}
                                onChange={(n) => ubahKit({ ...kit, rusak: n })}
                                lang={lang}
                            />
                        </span>
                    </span>
                </li>
            </ul>
        </Dialog>
    );
}
