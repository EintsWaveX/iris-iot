/** Akun, Ringkasan: my pay, my attendance, my week and what the students said. Each card says it when its own load failed. */
import { getJson } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/kelas";
import type { Beranda } from "../../lib/konsol-home";
import { useDirektori } from "../../lib/people";
import { useBayar } from "../bayar/data";
import Pendapatan from "../bayar/Pendapatan";
import { B } from "../bayar/strings";
import { MingguKu, UmpanKu } from "../console/home/Bulanku";
import { HV } from "../console/home/homeV2Strings";
import { useHadirOrang } from "../reports/hadir-orang";
import { H } from "../reports/hadirStrings";
import Kehadiran from "../reports/Kehadiran";

export default function Ringkasan({ lang, nim }: { lang: Lang; nim: string }) {
    const v = HV[lang];
    const h = H[lang];
    const dir = useDirektori();
    const bayar = useBayar();
    const hadir = useHadirOrang("saya=1");
    const beranda = usePoll(
        () =>
            getJson<{ ok: boolean } & Beranda>("/api/session/beranda").then((x) =>
                x.ok ? x : Promise.reject(new Error("beranda")),
            ),
        300_000,
        true,
        ["jadwal", "tim"],
    );
    return (
        <div className="akun-ring">
            {bayar.data ? (
                <Pendapatan data={bayar.data} nim={nim} judul={B[lang].earnings} lang={lang} dir={dir} />
            ) : (
                <section className="card" aria-busy={!bayar.fail || undefined}>
                    <h2 className="h3">{B[lang].earnings}</h2>
                    {bayar.fail ? (
                        <p className="ed__row" role="alert">
                            {v.earnFail}
                            <button type="button" className="btn btn--small" onClick={() => void bayar.load()}>
                                {v.retry}
                            </button>
                        </p>
                    ) : (
                        <span
                            className="block h-40 rounded-ctl bg-surface-2 motion-safe:animate-pulse"
                            aria-hidden="true"
                        />
                    )}
                </section>
            )}
            <section className="card" aria-labelledby="akun-hadir">
                <div className="card__head">
                    <div>
                        <h2 id="akun-hadir">{h.mineTitle}</h2>
                        <p className="small">{h.mineHint}</p>
                    </div>
                </div>
                <Kehadiran {...hadir} lang={lang} />
            </section>
            <MingguKu
                minggu={beranda.data?.mingguSaya ?? null}
                hari={beranda.data?.hari}
                lagi={beranda.errors > 0 ? beranda.refresh : undefined}
                lang={lang}
            />
            <UmpanKu lang={lang} lengkap />
        </div>
    );
}
