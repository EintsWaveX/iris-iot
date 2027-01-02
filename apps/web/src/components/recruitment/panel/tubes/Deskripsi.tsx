/** What one group builds, on a page of its own: the description its examiners write, what it handed in, and the questions only it gets. */
import { useState } from "react";
import { ArrowLeftIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import { idBaru, IV_PRIOS, type IvPrio } from "../../../../lib/recruitment/interview/interview";
import type { TubesGiliran, TubesGiliranJawab } from "../../../../lib/recruitment/tubes/api";
import {
    BARIS_BANYAK,
    BARIS_MAX,
    cekDeskripsi,
    DESKRIPSI_MAX,
    TANYA_GRUP_MAX,
    type DeskripsiTb,
} from "../../../../lib/recruitment/tubes/scores";
import Badge from "../../../ui/Badge";
import Field from "../../../ui/Field";
import StateView from "../../../ui/StateView";
import { LM } from "../iv/lembarStrings";
import { bi } from "../iv/ivStrings";
import { wib } from "../jadwal/bantu";
import SetelanDialog from "../SetelanDialog";
import { useKirim } from "./bantu";
import { Berkas } from "./KumpulLaci";
import { ML } from "./malamKata";
import { TB } from "./tubesKata";
import { Paged } from "../../../ui/Pager";

const BUTIR = ["usulan", "request", "qna"] as const;
type Kirim = (bagian: "deskripsi" | "tanya", isi: unknown, dari: unknown) => Promise<boolean | string>;

export default function Deskripsi({
    lang,
    d,
    g,
    refresh,
    tutup,
}: {
    lang: Lang;
    d: TubesGiliranJawab;
    g: TubesGiliran;
    refresh(): void;
    tutup(): void;
}) {
    const m = ML[lang],
        t = m.desk,
        { kirim: kirimnya } = useKirim(lang, refresh),
        [ubah, setUbah] = useState<"deskripsi" | "tanya" | null>(null);
    const kirim: Kirim = async (bagian, isi, dari) =>
        (await kirimnya("tubes-desk", { teamId: g.id, bagian, isi, dari })) ?? true;
    const isi = g.deskripsi,
        tanya = g.tanya ?? [];
    return (
        <div className="pan-tbdesk">
            <button type="button" className="btn btn--ghost pan-ivbalik" onClick={tutup}>
                <ArrowLeftIcon aria-hidden="true" />
                {t.kembali}
            </button>
            <header className="pan-tbkepala">
                <div>
                    <h2>{g.name}</h2>
                    <p>{g.topic?.title ?? TB[lang].tanpaTopik}</p>
                    <p className="small">
                        {[
                            g.table,
                            g.giliran && m.antara(wib(g.giliran[0]).jam, wib(g.giliran[1]).jam),
                            g.penguji.length > 0 && m.giliran.penguji(g.penguji.map((a) => a.kode).join(", ")),
                        ]
                            .filter(Boolean)
                            .join(", ")}
                    </p>
                </div>
                {g.tulis && isi && (
                    <button type="button" className="btn" onClick={() => setUbah("deskripsi")}>
                        {t.ubah}
                    </button>
                )}
            </header>
            <div className="pan-tbdua">
                <div>
                    {isi ? (
                        <section className="card">
                            {isi.deskripsi && (
                                <p className="max-w-[75ch] whitespace-pre-line break-words">{isi.deskripsi}</p>
                            )}
                            {BUTIR.filter((k) => isi[k].length).map((k) => (
                                <div key={k} data-bagian={k}>
                                    <h3>{t[k]}</h3>
                                    <ul className="mt-1.5 mb-0 pl-5 list-disc grid gap-1 max-w-[75ch]">
                                        {isi[k].map((x, i) => (
                                            <li key={i}>{x}</li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                            <p className="small">{t.dilihat}</p>
                        </section>
                    ) : (
                        <div className="pan-kosong">
                            <StateView
                                kind="empty"
                                title={t.belum}
                                body={t.belumIsi}
                                action={
                                    g.tulis && (
                                        <button
                                            type="button"
                                            className="btn btn--primary"
                                            onClick={() => setUbah("deskripsi")}
                                        >
                                            {t.ubah}
                                        </button>
                                    )
                                }
                            />
                        </div>
                    )}
                    <section className="card" data-bagian="tanya">
                        <div className="pan-tbkepala">
                            <div>
                                <h3>{t.tanya}</h3>
                                <p className="small">{t.tanyaIsi}</p>
                            </div>
                            {g.tulis && (
                                <button type="button" className="btn" onClick={() => setUbah("tanya")}>
                                    {t.ubahTanya}
                                </button>
                            )}
                        </div>
                        {tanya.length ? (
                            <Paged items={tanya} id="tubes-tanya" size={10} lang={lang}>
                                {(hal) => (
                                    <ol className="pan-baris">
                                        {hal.map((q) => (
                                            <li key={q.id}>
                                                <span>
                                                    <b>{bi(q.text, lang)}</b>
                                                    <small>{bi(q.cari, lang)}</small>
                                                </span>
                                                <Badge tone={q.prio === "wajib" ? "accent" : "muted"}>
                                                    {LM[lang].prio[q.prio]}
                                                </Badge>
                                            </li>
                                        ))}
                                    </ol>
                                )}
                            </Paged>
                        ) : (
                            <p className="small">{t.tanyaKosong}</p>
                        )}
                    </section>
                </div>
                <aside>
                    <section className="card">
                        <h3>{t.berkas}</h3>
                        <Berkas
                            lang={lang}
                            t={g}
                            parts={d.parts}
                            nama={(nim) => g.anggota.find((a) => a.nim === nim)?.nama ?? nim}
                        />
                    </section>
                    {g.topic?.brief && (
                        <section className="card">
                            <h3>{t.topik}</h3>
                            <p className="max-w-[75ch] whitespace-pre-line break-words">{g.topic.brief}</p>
                        </section>
                    )}
                </aside>
            </div>
            {ubah === "deskripsi" && <UbahDeskripsi lang={lang} g={g} kirim={kirim} tutup={() => setUbah(null)} />}
            {ubah === "tanya" && <UbahTanya lang={lang} g={g} kirim={kirim} tutup={() => setUbah(null)} />}
        </div>
    );
}

const teks = (d: DeskripsiTb | null) => ({
    deskripsi: d?.deskripsi ?? "",
    ...(Object.fromEntries(BUTIR.map((k) => [k, (d?.[k] ?? []).join("\n")])) as Record<(typeof BUTIR)[number], string>),
});

function UbahDeskripsi({ lang, g, kirim, tutup }: { lang: Lang; g: TubesGiliran; kirim: Kirim; tutup(): void }) {
    const t = ML[lang].desk,
        [dari] = useState(g.deskripsi),
        [awal] = useState(() => teks(dari)),
        [v, setV] = useState(awal),
        [periksa, setPeriksa] = useState(false);
    const butir = (x: string) =>
            x
                .split("\n")
                .map((y) => y.trim())
                .filter(Boolean),
        salah = (x: string) => butir(x).length > BARIS_BANYAK || butir(x).some((y) => y.length > BARIS_MAX);
    async function simpan() {
        setPeriksa(true);
        const isi = cekDeskripsi({
            deskripsi: v.deskripsi,
            usulan: butir(v.usulan),
            request: butir(v.request),
            qna: butir(v.qna),
        });
        return isi ? kirim("deskripsi", isi, dari) : t.periksa;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={t.ubah}
            sub={g.name}
            size="wide"
            kotor={JSON.stringify(v) !== JSON.stringify(awal)}
            kirim={simpan}
            onClose={tutup}
        >
            <Field label={t.judul}>
                <textarea
                    rows={4}
                    maxLength={DESKRIPSI_MAX}
                    value={v.deskripsi}
                    onChange={(e) => setV({ ...v, deskripsi: e.target.value })}
                />
            </Field>
            {BUTIR.map((k) => (
                <Field key={k} label={t[k]} hint={t.baris} error={periksa && salah(v[k]) ? t.terlalu : undefined}>
                    <textarea rows={4} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
                </Field>
            ))}
        </SetelanDialog>
    );
}

interface Soal {
    id: string;
    prio: IvPrio;
    text: string;
    cari: string;
}
/** Asked aloud by the examiners themselves, so one text serves every language. */
function UbahTanya({ lang, g, kirim, tutup }: { lang: Lang; g: TubesGiliran; kirim: Kirim; tutup(): void }) {
    const t = ML[lang].desk,
        [dari] = useState(g.tanya),
        [awal] = useState<Soal[]>(() =>
            (dari ?? []).map((q) => ({ id: q.id, prio: q.prio, text: q.text.id, cari: q.cari.id })),
        );
    const [v, setV] = useState(awal),
        [periksa, setPeriksa] = useState(false);
    const set = (id: string, x: Partial<Soal>) => setV((y) => y.map((q) => (q.id === id ? { ...q, ...x } : q)));
    async function simpan() {
        setPeriksa(true);
        if (v.some((q) => !q.text.trim())) return t.periksa;
        const dua = (x: string) => ({ id: x.trim(), en: x.trim() });
        return kirim(
            "tanya",
            v.map((q) => ({ id: q.id, prio: q.prio, text: dua(q.text), cari: dua(q.cari) })),
            dari,
        );
    }
    return (
        <SetelanDialog
            lang={lang}
            title={t.ubahTanya}
            sub={g.name}
            size="wide"
            kotor={JSON.stringify(v) !== JSON.stringify(awal)}
            kirim={simpan}
            onClose={tutup}
        >
            {v.map((q, i) => (
                <section key={q.id} className="pan-tbsoal" aria-label={`${t.pertanyaan} ${i + 1}`}>
                    <Field
                        label={`${t.pertanyaan} ${i + 1}`}
                        error={periksa && !q.text.trim() ? t.isiTanya : undefined}
                    >
                        <textarea
                            rows={2}
                            maxLength={600}
                            value={q.text}
                            onChange={(e) => set(q.id, { text: e.target.value })}
                        />
                    </Field>
                    <Field label={t.cari}>
                        <textarea
                            rows={2}
                            maxLength={400}
                            value={q.cari}
                            onChange={(e) => set(q.id, { cari: e.target.value })}
                        />
                    </Field>
                    <div className="acts">
                        <span className="seg" role="group" aria-label={t.prio}>
                            {IV_PRIOS.map((p) => (
                                <button
                                    key={p}
                                    type="button"
                                    aria-pressed={q.prio === p}
                                    onClick={() => set(q.id, { prio: p })}
                                >
                                    {LM[lang].prio[p]}
                                </button>
                            ))}
                        </span>
                        <button
                            type="button"
                            className="icon-btn"
                            aria-label={t.hapusTanya(i + 1)}
                            onClick={() => setV(v.filter((x) => x !== q))}
                        >
                            <TrashIcon aria-hidden="true" />
                        </button>
                    </div>
                </section>
            ))}
            {v.length < TANYA_GRUP_MAX && (
                <button
                    type="button"
                    className="btn pan-tbplus"
                    onClick={() =>
                        setV([
                            ...v,
                            {
                                id: idBaru(
                                    "c",
                                    v.map((q) => q.id),
                                ),
                                prio: "penting",
                                text: "",
                                cari: "",
                            },
                        ])
                    }
                >
                    <PlusIcon aria-hidden="true" />
                    {t.tambahTanya}
                </button>
            )}
        </SetelanDialog>
    );
}
