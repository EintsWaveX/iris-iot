/** What each level means: of Pemahaman, Pengerjaan and the Bonus, or of one criterion of the group, which also has a name. */
import { useState } from "react";
import { TrashIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import { idBaru, type Bi } from "../../../../../lib/recruitment/interview/interview";
import type { AturTubes } from "../../../../../lib/recruitment/tubes/scores";
import Confirm from "../../../../ui/Confirm";
import { bi } from "../../iv/ivStrings";
import DuaIsian from "../../iv/mengajar/atur/DuaIsian";
import { sama } from "../../iv/wawancara/form";
import { FK } from "../../iv/wawancara/formKata";
import { bilang } from "../../jadwal/bantu";
import { AT } from "./aturKata";
import BagianDialog, { ubahTubes } from "./BagianDialog";

const KOSONG: Bi = { id: "", en: "" };
interface Hal {
    lang: Lang;
    a: AturTubes;
    segar(): void;
    tutup(): void;
}

const Arti = ({ lang, tingkat, teks, ubah }: { lang: Lang; tingkat: number[]; teks: Bi[]; ubah(n: Bi[]): void }) =>
    tingkat.map((n, i) => (
        <DuaIsian
            key={i}
            lang={lang}
            label={AT[lang].arti(n)}
            nilai={teks[i]!}
            ubah={(x) => ubah(teks.with(i, x))}
            maks={600}
        />
    ));

export function RubrikDialog({ lang, a, bagian, segar, tutup }: Hal & { bagian: keyof AturTubes["rubrik"] }) {
    const t = AT[lang],
        tingkat = bagian === "bonus" ? a.tingkatBonus : a.tingkat;
    return (
        <BagianDialog<"tubesNilai", { teks: Bi[] }>
            lang={lang}
            judul={t[bagian]}
            sub={t.rubrikIsi}
            lebar
            kunci="tubesNilai"
            kini={a}
            ambil={(v) => v.rubrik[bagian]}
            awal={{ teks: a.rubrik[bagian] }}
            pasang={(v, { teks }) => ({ ...v, rubrik: { ...v.rubrik, [bagian]: teks } })}
            segar={segar}
            tutup={tutup}
        >
            {({ teks }, ubah) => (
                <div className="pan-soaliv">
                    <Arti lang={lang} tingkat={tingkat} teks={teks} ubah={(n) => ubah({ teks: n })} />
                </div>
            )}
        </BagianDialog>
    );
}

type Kriteria = AturTubes["kriteria"][number];
export function KriteriaDialog({
    lang,
    a,
    krit,
    segar,
    tutup,
}: Hal & { /** null: a new one */ krit: Kriteria | null }) {
    const t = AT[lang],
        f = FK[lang],
        [tanya, setTanya] = useState(false),
        [sibuk, setSibuk] = useState(false);
    const cari = (v: AturTubes) => v.kriteria.find((x) => x.key === krit?.key) ?? null;
    async function hapus() {
        setSibuk(true);
        const r = await ubahTubes("tubesNilai", (k) =>
            sama(cari(k), krit) ? { ...k, kriteria: k.kriteria.filter((x) => x.key !== krit!.key) } : null,
        );
        setSibuk(false);
        setTanya(false);
        if (r !== "ok") return bilang(r === "basi" ? f.basi : f.gagal, "danger");
        segar();
        bilang(f.disimpan);
        tutup();
    }
    return (
        <>
            <BagianDialog<"tubesNilai", Kriteria>
                lang={lang}
                judul={krit ? t.kritUbah : t.kritBaru}
                sub={t.kriteriaIsi}
                lebar
                kunci="tubesNilai"
                kini={a}
                ambil={cari}
                awal={
                    krit ?? {
                        key: idBaru(
                            "k",
                            a.kriteria.map((x) => x.key),
                        ),
                        label: KOSONG,
                        ciri: a.tingkat.map(() => KOSONG),
                    }
                }
                pasang={(v, isi) => ({
                    ...v,
                    kriteria: krit ? v.kriteria.map((x) => (x.key === krit.key ? isi : x)) : [...v.kriteria, isi],
                })}
                selalu={!krit}
                segar={segar}
                tutup={tutup}
            >
                {(isi, ubah) => (
                    <div className="pan-soaliv">
                        <DuaIsian
                            lang={lang}
                            label={t.nama}
                            nilai={isi.label}
                            ubah={(label) => ubah({ label })}
                            maks={60}
                            baris={1}
                        />
                        <Arti lang={lang} tingkat={a.tingkat} teks={isi.ciri} ubah={(ciri) => ubah({ ciri })} />
                        {krit && a.kriteria.length > 1 && (
                            <button type="button" className="btn btn--text-danger" onClick={() => setTanya(true)}>
                                <TrashIcon aria-hidden="true" />
                                {t.kritHapus}
                            </button>
                        )}
                    </div>
                )}
            </BagianDialog>
            {tanya && (
                <Confirm
                    lang={lang}
                    danger
                    busy={sibuk}
                    title={t.kritHapusTanya(bi(krit!.label, lang))}
                    body={t.kritHapusIsi}
                    no={f.batal}
                    yes={f.hapus}
                    onNo={() => setTanya(false)}
                    onYes={() => void hapus()}
                />
            )}
        </>
    );
}
