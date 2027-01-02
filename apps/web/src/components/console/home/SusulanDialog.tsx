/** Praktikum Susulan: start a saved one with its roster, or make a new one and fill its roster in Persiapan. */
import { useState } from "react";
import { getJson, tanggalPanjang } from "../../../lib/app";
import { usePoll } from "../../../lib/hooks";
import { SESI_CAP_MENIT } from "../../../lib/schedule/timetable";
import type { Kelas, Lang } from "../../../lib/language";
import type { Beranda } from "../../../lib/console/home";
import { kelompokLabel, modulLabel } from "../../../lib/labels";
import Dialog from "../../ui/Dialog";
import { batalSusulan, BS } from "../batalSusulan";
import type { SesiBerjalan } from "../PilihSesi";
import type { Strings } from "../strings";
import { useSusulanBaru } from "../SusulanBaru";
import { HV } from "./homeV2Strings";
import { PilihanMulai } from "./Luncur";
import { useMulai } from "./useMulai";

interface Draf {
    id: number;
    tanggal: string;
    mulai: string;
    modul: number;
    jumlahKelompok: number;
    praktikan: number;
}
interface Roster {
    ok: boolean;
    jumlahKelompok: number;
    anggota: { nim: string; nama: string; nomor: number }[];
}

export default function SusulanDialog({
    t,
    lang,
    b,
    berjalan,
    onStarted,
    onPrep,
    onClose,
}: {
    t: Strings;
    lang: Lang;
    b: Beranda;
    berjalan: SesiBerjalan[];
    onStarted: (id?: number) => void;
    onPrep: (pilih: string) => void;
    onClose: () => void;
}) {
    const v = HV[lang];
    const { busy, mulai, tanya } = useMulai({ t, lang, berjalan, onStarted });
    const [pilih, setPilih] = useState<number | "baru" | null>(null);
    const [kelas, setKelas] = useState<Kelas>("reguler");
    const [durasi, setDurasi] = useState(SESI_CAP_MENIT);
    const baru = useSusulanBaru({
        lang,
        hariIni: b.tanggal,
        terbuka: b.terbuka,
        modulKini: b.modulKini ?? null,
        onDibuat: (id) => onPrep(`d${id}`),
    });

    const daftar = usePoll(() => getJson<{ ok: boolean; draf: Draf[] }>("/api/session/susulan"), 120_000, true, [
        "roster",
        "sesi",
    ]);
    const drafs = daftar.data?.draf ?? [];
    // The first one with people in it, else a new one, until someone picks.
    const sel = pilih ?? drafs.find((x) => x.praktikan > 0)?.id ?? "baru";
    const draf = drafs.find((x) => x.id === sel) ?? null;
    const isi = draf !== null && draf.praktikan > 0;
    const roster = usePoll(
        () => getJson<Roster>(`/api/session/rosterslot?sesiId=${draf!.id}`),
        120_000,
        isi,
        ["roster"],
        undefined,
        String(draf?.id),
    );
    const kapan = (x: Draf) => `${tanggalPanjang(x.tanggal, lang)}, ${x.mulai}`;

    return (
        <Dialog
            open
            onClose={onClose}
            title={v.makeup}
            size="wide"
            lang={lang}
            actions={
                draf ? (
                    <>
                        <button
                            type="button"
                            className="btn btn--danger dlg__left"
                            disabled={busy}
                            onClick={() =>
                                void batalSusulan(draf.id, kapan(draf), lang, (pulih) => {
                                    setPilih(pulih ? draf.id : null);
                                    daftar.refresh();
                                })
                            }
                        >
                            {BS[lang].cancel}
                        </button>
                        <button
                            type="button"
                            className={`btn${isi ? "" : " btn--primary"}`}
                            onClick={() => onPrep(`d${draf.id}`)}
                        >
                            {isi ? v.susEdit : v.susFill}
                        </button>
                        {isi && (
                            <button
                                type="button"
                                className="btn btn--primary"
                                disabled={busy}
                                aria-busy={busy || undefined}
                                onClick={() =>
                                    mulai({
                                        jenis: "susulan",
                                        sesiId: draf.id,
                                        modul: draf.modul,
                                        kelas,
                                        durasiMenit: durasi,
                                    })
                                }
                            >
                                {busy ? v.starting : v.startNow}
                            </button>
                        )}
                    </>
                ) : (
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={!baru.siap}
                        onClick={() => void baru.buat()}
                    >
                        {v.susCreate}
                    </button>
                )
            }
        >
            <fieldset className="pick">
                <legend>{v.susPick}</legend>
                {drafs.map((x) => (
                    <label key={x.id}>
                        <input type="radio" name="susulan" checked={sel === x.id} onChange={() => setPilih(x.id)} />
                        <span className="ksus">
                            <b>{kapan(x)}</b>
                            <span className="small">
                                {v.susRow(modulLabel(x.modul, lang), x.praktikan, x.jumlahKelompok)}
                            </span>
                        </span>
                    </label>
                ))}
                {daftar.errors > 0 && !daftar.data && (
                    <p className="kwait__fail">
                        {v.susFail}{" "}
                        <button type="button" className="linkbtn" onClick={daftar.refresh}>
                            {v.retry}
                        </button>
                    </p>
                )}
                <label>
                    <input type="radio" name="susulan" checked={sel === "baru"} onChange={() => setPilih("baru")} />
                    <b>{v.susNew}</b>
                </label>
            </fieldset>
            {draf ? (
                <>
                    {isi ? (
                        <>
                            <h3 className="h3">{v.susRoster}</h3>
                            {roster.data?.ok ? (
                                <ul className="rows krost">
                                    {Array.from({ length: roster.data.jumlahKelompok }, (_, i) => i + 1).map((n) => (
                                        <li key={n}>
                                            <b>{kelompokLabel(n, lang)}</b>
                                            <span className="small">
                                                {roster
                                                    .data!.anggota.filter((a) => a.nomor === n)
                                                    .map((a) => a.nama)
                                                    .join(", ") || v.nobodyIn}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                roster.errors > 0 && <p className="small">{v.rosterFail}</p>
                            )}
                            <PilihanMulai
                                lang={lang}
                                kelas={kelas}
                                durasi={durasi}
                                onKelas={setKelas}
                                onDurasi={setDurasi}
                            />
                        </>
                    ) : (
                        <p>{v.susEmpty}</p>
                    )}
                </>
            ) : (
                baru.isian
            )}
            {tanya}
        </Dialog>
    );
}
