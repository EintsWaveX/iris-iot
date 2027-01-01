/** The form of a new makeup draft (date, start, module, groups), shared by the Konsol home and Persiapan. */
import { useState } from "react";
import { HttpError, postJson, tanggalPanjang } from "../../lib/app";
import { KELOMPOK_MAKS } from "../../lib/jadwal";
import { useMenitWib } from "../../lib/jam";
import type { Lang } from "../../lib/kelas";
import { tambahHari } from "../../lib/konsol-home";
import { menitDariJam } from "../../lib/sesi-mulai";
import Field from "../v2/Field";
import Stepper from "../v2/Stepper";
import { HV } from "./home/homeV2Strings";
import { ModulPick } from "./home/Luncur";
import { pesan, S } from "./strings";

export function useSusulanBaru({
    lang,
    hariIni,
    terbuka,
    modulKini,
    onDibuat,
}: {
    lang: Lang;
    hariIni: string;
    terbuka: number[];
    modulKini: number | null;
    onDibuat: (id: number) => void;
}) {
    const v = HV[lang];
    const menit = useMenitWib();
    // 13:00 today, or tomorrow once that has passed: one in the past would start with the first name on its roster.
    const [tanggal, setTanggal] = useState(menit < 13 * 60 ? hariIni : tambahHari(hariIni, 1));
    const [jam, setJam] = useState("13:00");
    const [modul, setModul] = useState<number | null>(modulKini);
    const [jumlah, setJumlah] = useState(5);
    const [sibuk, setSibuk] = useState(false);

    async function buat() {
        setSibuk(true);
        const r = await postJson<{ ok: boolean; kode?: string; id?: number }>("/api/session/susulan", {
            tanggal,
            mulai: jam,
            modul,
            jumlahKelompok: jumlah,
        }).catch((e) => ({
            ok: false,
            kode: e instanceof HttpError ? e.kode : undefined,
            id: undefined,
        }));
        setSibuk(false);
        if (!r.ok || !r.id) return window.Toast?.show(pesan(S[lang], r.kode), "danger");
        window.Toast?.show(v.susCreated, "ok");
        onDibuat(r.id);
    }

    return {
        buat,
        siap: !sibuk && !!tanggal && !!jam && modul !== null,
        isian: (
            <div className="kopt">
                <ModulPick lang={lang} terbuka={terbuka} modul={modul} onModul={setModul} />
                <div className="kopt__two">
                    <Field label={v.susDate}>
                        <input type="date" min={hariIni} value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
                    </Field>
                    <Field label={v.susTime}>
                        <input type="time" value={jam} onChange={(e) => setJam(e.target.value)} />
                    </Field>
                </div>
                {/* the browser writes the date its own way (12/04 or 04/12) */}
                <p className="small">
                    {tanggal && `${tanggalPanjang(tanggal, lang)}. `}
                    {tanggal === hariIni && menitDariJam(jam) - 5 <= menit ? v.susPast : v.susAuto}
                </p>
                <div className="fld" role="group" aria-label={v.susCount}>
                    <span>{v.susCount}</span>
                    <Stepper value={jumlah} min={1} max={KELOMPOK_MAKS} onChange={setJumlah} lang={lang} />
                </div>
            </div>
        ),
    };
}
