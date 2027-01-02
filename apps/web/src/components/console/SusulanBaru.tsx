/** The form of a new makeup draft (date, start, module, groups), shared by the Konsol home and Persiapan. */
import { useState } from "react";
import { HttpError, postJson, tanggalPanjang } from "../../lib/app";
import { KELOMPOK_MAKS } from "../../lib/schedule/timetable";
import { useMenitWib } from "../../lib/clock";
import type { Lang } from "../../lib/language";
import { tambahHari } from "../../lib/console/home";
import { menitDariJam } from "../../lib/session/start-rules";
import Field from "../ui/Field";
import Stepper from "../ui/Stepper";
import { HV } from "./home/homeV2Strings";
import { ModulPick } from "./home/Luncur";
import { pesan, S } from "./strings";
import DateInput from "../ui/DateInput";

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
                        <DateInput type="date" min={hariIni} value={tanggal} onChange={setTanggal} />
                    </Field>
                    <Field label={v.susTime}>
                        <DateInput type="time" value={jam} onChange={setJam} />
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
