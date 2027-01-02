/** The question bank of Tubes: what the examiners may ask any group (A) and each member (B). */
import { useRef, useState } from "react";
import { DownloadSimpleIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { unduhDocx, type DocxLine } from "../../../../../lib/docx";
import type { Lang } from "../../../../../lib/language";
import { idBaru, IV_PRIOS } from "../../../../../lib/recruitment/interview/interview";
import { BANK_MAX, type AturTubes, type TanyaTb } from "../../../../../lib/recruitment/tubes/scores";
import StateView from "../../../../ui/StateView";
import { bi } from "../../iv/ivStrings";
import DuaIsian from "../../iv/mengajar/atur/DuaIsian";
import { tukar } from "../../iv/wawancara/DwiBahasa";
import { sama } from "../../iv/wawancara/form";
import { FK } from "../../iv/wawancara/formKata";
import { LM } from "../../iv/lembarStrings";
import { bilang } from "../../jadwal/bantu";
import { LT } from "../lembar/lembarKata";
import { AT } from "./aturKata";
import BagianDialog, { ubahTubes, type Atur } from "./BagianDialog";
import OrderButtons from "../../../../ui/OrderButtons";

type Bagian = "a" | "b";
const BAGIAN = ["a", "b"] as const;
interface Hal {
    lang: Lang;
    d: Atur;
    segar(): void;
}
const denganBank = (v: AturTubes, x: Bagian, n: TanyaTb[]): AturTubes => ({
    ...v,
    bank: { ...v.bank, [x]: n },
});

export default function Pertanyaan({ lang, d, segar }: Hal) {
    const { nilai: a } = d,
        t = AT[lang].tanya,
        l = LT[lang],
        nama = { a: l.bankA, b: l.bankB };
    const unduh = () =>
        unduhDocx("bank-pertanyaan-tubes", [
            { kind: "title", text: t.judulDocx },
            ...BAGIAN.flatMap((x): DocxLine[] => [
                { kind: "heading", text: nama[x] },
                ...a.bank[x].flatMap((q, i): DocxLine[] => [
                    { kind: "text", text: `${i + 1}. ${bi(q.text, lang)} (${LM[lang].prio[q.prio]})` },
                    ...(q.cari.id ? [{ kind: "note" as const, text: l.cari(bi(q.cari, lang)) }] : []),
                ]),
            ]),
        ]);
    return (
        <div className="pan-tny">
            <div className="pan-tny__atas">
                <p className="small">{t.sub}</p>
                <span className="acts">
                    <button type="button" className="btn" onClick={unduh}>
                        <DownloadSimpleIcon aria-hidden="true" />
                        {FK[lang].tanya.docx}
                    </button>
                </span>
            </div>
            <div className="pan-atr__dua">
                {BAGIAN.map((x) => (
                    <Bank key={x} lang={lang} d={d} segar={segar} bagian={x} nama={nama[x]} />
                ))}
            </div>
        </div>
    );
}

function Bank({ lang, d, segar, bagian, nama }: Hal & { bagian: Bagian; nama: string }) {
    const { nilai: a, bisa } = d,
        t = AT[lang].tanya,
        f = FK[lang],
        [buka, setBuka] = useState<TanyaTb | "baru" | null>(null);
    const antre = useRef(Promise.resolve()),
        soal = a.bank[bagian],
        tutup = () => setBuka(null);
    /** Quick presses wait for each other. */
    const ubah = (x: (k: AturTubes) => AturTubes | null) => {
        const r = antre.current.then(async () => {
            const r = await ubahTubes("tubesNilai", x);
            if (r !== "ok") bilang(r === "basi" ? f.basi : f.gagal, "danger");
            segar();
            return r === "ok";
        });
        antre.current = r.then(() => undefined);
        return r;
    };
    const geser = (id: string, arah: -1 | 1) =>
        void ubah((k) => {
            const i = k.bank[bagian].findIndex((q) => q.id === id);
            return i < 0 || !k.bank[bagian][i + arah]
                ? null
                : denganBank(k, bagian, tukar(k.bank[bagian], i, i + arah));
        });
    async function hapus(q: TanyaTb) {
        let di = 0;
        const jadi = await ubah((k) => {
            di = k.bank[bagian].findIndex((x) => x.id === q.id);
            return sama(k.bank[bagian][di], q) ? denganBank(k, bagian, k.bank[bagian].toSpliced(di, 1)) : null;
        });
        if (!jadi) return;
        tutup();
        bilang(
            f.tanya.dihapus,
            "ok",
            () =>
                void ubah((k) =>
                    k.bank[bagian].some((x) => x.id === q.id)
                        ? k
                        : denganBank(k, bagian, k.bank[bagian].toSpliced(di, 0, q)),
                ),
        );
    }
    return (
        <>
            <section className="card" data-bank={bagian} aria-label={nama}>
                <div className="card__head">
                    <h3>{nama}</h3>
                    {bisa && soal.length < BANK_MAX && (
                        <button type="button" className="btn btn--small" onClick={() => setBuka("baru")}>
                            <PlusIcon aria-hidden="true" />
                            {f.tanya.tambah}
                        </button>
                    )}
                </div>
                <p className="small">{(bagian === "a" ? t.ambil : t.ambilB)(a.ambil[bagian])}</p>
                {!soal.length ? (
                    <StateView kind="empty" title={t.kosong} body={t.kosongIsi} />
                ) : (
                    <ol className="m-0 p-0 list-none grid">
                        {soal.map((q, i) => {
                            const teks = bi(q.text, lang);
                            const isi = (
                                <>
                                    <b>{teks}</b>
                                    <span className="small">
                                        {[LM[lang].prio[q.prio], q.cari.id && LT[lang].cari(bi(q.cari, lang))]
                                            .filter(Boolean)
                                            .join(" · ")}
                                    </span>
                                </>
                            );
                            return (
                                <li key={q.id} className="pan-tny__s">
                                    {bisa ? (
                                        <button type="button" className="row11" onClick={() => setBuka(q)}>
                                            {isi}
                                        </button>
                                    ) : (
                                        <span className="row11">{isi}</span>
                                    )}
                                    {bisa && (
                                        <span className="acts">
                                            <OrderButtons
                                                lang={lang}
                                                name={teks}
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
            {buka && (
                <SoalTb
                    lang={lang}
                    a={a}
                    bagian={bagian}
                    nama={nama}
                    q={buka === "baru" ? null : buka}
                    hapus={hapus}
                    segar={segar}
                    tutup={tutup}
                />
            )}
        </>
    );
}

function SoalTb({
    lang,
    a,
    bagian,
    nama,
    q,
    hapus,
    segar,
    tutup,
}: {
    lang: Lang;
    a: AturTubes;
    bagian: Bagian;
    nama: string;
    /** null: a new one */ q: TanyaTb | null;
    hapus(q: TanyaTb): Promise<void>;
    segar(): void;
    tutup(): void;
}) {
    const t = AT[lang].tanya,
        f = FK[lang],
        [sibuk, setSibuk] = useState(false),
        kosong = { id: "", en: "" };
    return (
        <BagianDialog<"tubesNilai", TanyaTb>
            lang={lang}
            judul={q ? t.ubah : t.baruB}
            sub={nama}
            lebar
            kunci="tubesNilai"
            kini={a}
            ambil={(v) => v.bank[bagian].find((x) => x.id === q?.id) ?? null}
            awal={
                q ?? {
                    id: idBaru(
                        "q",
                        [...a.bank.a, ...a.bank.b].map((x) => x.id),
                    ),
                    prio: "penting",
                    text: kosong,
                    cari: kosong,
                }
            }
            pasang={(v, isi) => {
                const rapi = { ...isi, cari: isi.cari.id.trim() ? isi.cari : kosong };
                return denganBank(
                    v,
                    bagian,
                    q ? v.bank[bagian].map((x) => (x.id === q.id ? rapi : x)) : [...v.bank[bagian], rapi],
                );
            }}
            salah={(x) => (!x.cari.id.trim() !== !x.cari.en.trim() ? t.cariDua : undefined)}
            selalu={!q}
            segar={segar}
            tutup={tutup}
        >
            {(isi, ubah) => (
                <div className="pan-soaliv">
                    <DuaIsian
                        lang={lang}
                        label={t.pertanyaan}
                        nilai={isi.text}
                        ubah={(text) => ubah({ text })}
                        maks={600}
                    />
                    <DuaIsian lang={lang} label={t.cari} nilai={isi.cari} ubah={(cari) => ubah({ cari })} maks={400} />
                    <span className="seg" role="group" aria-label={t.prio}>
                        {IV_PRIOS.map((p) => (
                            <button
                                key={p}
                                type="button"
                                aria-pressed={isi.prio === p}
                                onClick={() => ubah({ prio: p })}
                            >
                                {LM[lang].prio[p]}
                            </button>
                        ))}
                    </span>
                    {q && (
                        <button
                            type="button"
                            className="btn btn--text-danger"
                            disabled={sibuk}
                            onClick={() => {
                                setSibuk(true);
                                void hapus(q).finally(() => setSibuk(false));
                            }}
                        >
                            <TrashIcon aria-hidden="true" />
                            {f.tanya.hapus}
                        </button>
                    )}
                </div>
            )}
        </BagianDialog>
    );
}
