/** The questions of the interview, one group at a time, with what they add up to. */
import { useRef, useState } from "react";
import { DownloadSimpleIcon, PlusIcon } from "@phosphor-icons/react";
import { localeOf } from "../../../../../../lib/app";
import { useMinWidth } from "../../../../../../lib/hooks";
import type { Lang } from "../../../../../../lib/language";
import {
    IV_PRIOS,
    sortByGroups,
    type IvPrio,
    type IvQuestion,
} from "../../../../../../lib/recruitment/interview/interview";
import { useUrlText } from "../../../../../../lib/recruitment/url-state";
import StateView from "../../../../../ui/StateView";
import { bilang } from "../../../jadwal/bantu";
import { bi } from "../../ivStrings";
import { unduhTemplate } from "../../templateDocx";
import { TP } from "../../templateStrings";
import { tukar } from "../DwiBahasa";
import { ubahForm, type Form } from "../form";
import { FK } from "../formKata";
import { LB } from "../lembar/lembarKata";
import KelompokDialog from "./KelompokDialog";
import SoalDialog, { muncul } from "./SoalDialog";
import OrderButtons from "../../../../../ui/OrderButtons";

export default function Tanya({ lang, form }: { lang: Lang; form: Form }) {
    const f = form.t!,
        { bisa, segar } = form,
        t = FK[lang],
        a = t.tanya,
        p = TP[lang],
        lebar = useMinWidth(1100);
    const [pilih, setPilih] = useUrlText("kelompok"),
        [daftar, setDaftar] = useState(false);
    const [dialog, setDialog] = useState<"kelompok" | "baru" | IvQuestion | null>(null);
    const antre = useRef(Promise.resolve());
    const kini = f.groups.find((g) => g.key === pilih) ?? f.groups[0],
        soal = f.questions.filter((q) => q.g === kini?.key);
    const satu = (n: number) => n.toLocaleString(localeOf(lang), { maximumFractionDigits: 1 });
    const menit = f.questions.reduce((n, q) => n + (q.only ? 0 : q.m), 0),
        per = (k: IvPrio) => satu(f.questions.reduce((n, q) => n + (q.prio === k && !q.only ? q.m : 0), 0));
    const params = new Map(f.params.map((x) => [x.key, bi(x.label, lang)]));

    /** One place up or down inside its group. Quick presses wait for each other. */
    const geser = (id: string, arah: -1 | 1) => {
        antre.current = antre.current.then(async () => {
            const r = await ubahForm("wawancara", (k) => {
                const i = k.questions.findIndex((q) => q.id === id),
                    j = i + arah;
                return i < 0 || k.questions[j]?.g !== k.questions[i].g
                    ? null
                    : { ...k, questions: tukar(k.questions, i, j) };
            });
            if (r !== "ok") bilang(r === "basi" ? t.basi : t.gagal, "danger");
            segar();
        });
    };
    const kembalikan = async (q: IvQuestion, di: number) => {
        const r = await ubahForm("wawancara", (k) =>
            k.questions.some((x) => x.id === q.id)
                ? k
                : sortByGroups({ ...k, questions: k.questions.toSpliced(di, 0, q) }),
        );
        if (r !== "ok") bilang(t.gagal, "danger");
        segar();
    };

    const kelompok = (
        <ul>
            {f.groups.map((g) => (
                <li key={g.key}>
                    <button
                        type="button"
                        aria-current={g.key === kini?.key ? "step" : undefined}
                        onClick={() => {
                            setDaftar(false);
                            setPilih(g.key);
                        }}
                    >
                        <b>{bi(g.label, lang)}</b>
                        <span className="small num">{f.questions.filter((q) => q.g === g.key).length}</span>
                    </button>
                </li>
            ))}
        </ul>
    );
    return (
        <div className="pan-tny">
            <dl className="figs">
                {[f.questions.length, null, f.questions.filter((q) => q.only).length].map((n, i) => (
                    <div key={a.figs[i]}>
                        <dt>{a.figs[i]}</dt>
                        <dd data-lebih={(n === null && menit > f.minutes) || undefined}>
                            {n ?? `${satu(menit)}/${f.minutes}`}
                        </dd>
                    </div>
                ))}
            </dl>
            <div className="pan-tny__atas">
                <p className="small">
                    {menit > f.minutes && `${a.lebih} `}
                    {IV_PRIOS.map((k) => `${p.wb.prios[k]} ${per(k)}`).join(", ")} {lang === "id" ? "menit" : "minutes"}
                    . {a.khusus}
                </p>
                <span className="acts">
                    <button type="button" className="btn" onClick={() => unduhTemplate(f, "wawancara", lang)}>
                        <DownloadSimpleIcon aria-hidden="true" />
                        {a.docx}
                    </button>
                    {bisa && (
                        <button type="button" className="btn" onClick={() => setDialog("kelompok")}>
                            {a.aturKelompok}
                        </button>
                    )}
                    {bisa && kini && (
                        <button
                            type="button"
                            className="btn btn--primary"
                            disabled={f.questions.length >= 120}
                            onClick={() => setDialog("baru")}
                        >
                            <PlusIcon aria-hidden="true" />
                            {a.tambah}
                        </button>
                    )}
                </span>
            </div>
            {!kini ? (
                <div className="pan-kosong">
                    <StateView kind="empty" title={a.tanpa} body={a.tanpaIsi} />
                </div>
            ) : (
                <div className="grid gap-5 items-start desktop:grid-cols-[17rem_minmax(0,1fr)] wide:grid-cols-[20rem_minmax(0,1fr)]">
                    {lebar ? (
                        <nav className="card pan-lwdaf" aria-label={a.kelompok}>
                            {kelompok}
                        </nav>
                    ) : (
                        <details
                            className="card pan-lipat pan-lwdaf"
                            open={daftar}
                            onToggle={(e) => setDaftar(e.currentTarget.open)}
                        >
                            <summary>
                                {bi(kini.label, lang)} <span className="small num">{soal.length}</span>
                            </summary>
                            {kelompok}
                        </details>
                    )}
                    <section className="card" aria-label={bi(kini.label, lang)}>
                        <div className="card__head">
                            <h3>{bi(kini.label, lang)}</h3>
                            <span className="small num">
                                {LB[lang].menit(soal.reduce((n, q) => n + (q.only ? 0 : q.m), 0))}
                            </span>
                        </div>
                        {!soal.length ? (
                            <StateView kind="empty" title={a.kosong} />
                        ) : (
                            <ol className="m-0 p-0 list-none grid">
                                {soal.map((q, i) => {
                                    const isi = (
                                        <>
                                            <b>{bi(q.t, lang)}</b>
                                            <span className="small">
                                                {[
                                                    LB[lang].menit(q.m),
                                                    params.get(q.p),
                                                    q.prio && p.wb.prios[q.prio],
                                                    q.only && muncul(lang)[q.only],
                                                    q.reveal && a.menampilkan,
                                                ]
                                                    .filter(Boolean)
                                                    .join(" · ")}
                                            </span>
                                        </>
                                    );
                                    return (
                                        <li key={q.id} className="pan-tny__s">
                                            {bisa ? (
                                                <button type="button" className="row11" onClick={() => setDialog(q)}>
                                                    {isi}
                                                </button>
                                            ) : (
                                                <span className="row11">{isi}</span>
                                            )}
                                            {bisa && (
                                                <span className="acts">
                                                    <OrderButtons
                                                        lang={lang}
                                                        name={bi(q.t, lang)}
                                                        index={i}
                                                        count={soal.length}
                                                        onMove={(step) => geser(q.id, step)}
                                                    />
                                                </span>
                                            )}
                                        </li>
                                    );
                                })}
                            </ol>
                        )}
                    </section>
                </div>
            )}
            {dialog === "kelompok" && <KelompokDialog lang={lang} t={f} segar={segar} tutup={() => setDialog(null)} />}
            {dialog && dialog !== "kelompok" && kini && (
                <SoalDialog
                    lang={lang}
                    t={f}
                    q={dialog === "baru" ? null : dialog}
                    g={kini.key}
                    segar={segar}
                    tutup={() => setDialog(null)}
                    dihapus={(q, di) => {
                        setDialog(null);
                        segar();
                        bilang(a.dihapus, "ok", () => void kembalikan(q, di));
                    }}
                />
            )}
        </div>
    );
}
