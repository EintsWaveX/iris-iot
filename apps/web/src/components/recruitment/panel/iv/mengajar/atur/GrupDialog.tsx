/** The rule of one group of Tahap Kedua: how much of it a sheet owes, for whom, and what the examiner reads with it. */
import { useState } from "react";
import type { Lang } from "../../../../../../lib/kelas";
import type { Bi, IvGroup, IvTemplate } from "../../../../../../lib/recruitment/interview";
import { bilang } from "../../../jadwal/bantu";
import SetelanDialog from "../../../SetelanDialog";
import { bi } from "../../ivStrings";
import DwiBahasa from "../../wawancara/DwiBahasa";
import { sama, tahapDari, ubahForm } from "../../wawancara/form";
import { FK } from "../../wawancara/formKata";
import { AK } from "./aturKata";
import DuaIsian from "./DuaIsian";
import Switch from "../../../../../ui/Switch";
import NumberRow from "../../../../../ui/NumberRow";

const KOSONG = { id: "", en: "" };
const setengah = (x?: Bi) => !!x && !x.id.trim() !== !x.en.trim();

export default function GrupDialog({
    lang,
    t: f,
    g,
    segar,
    tutup,
}: {
    lang: Lang;
    t: IvTemplate;
    g: IvGroup;
    segar(): void;
    tutup(): void;
}) {
    const t = FK[lang],
        a = AK[lang],
        u = a.grup;
    const [awal] = useState(g),
        [isi, setIsi] = useState<IvGroup>(awal);
    const set = (x: Partial<IvGroup>) => setIsi((y) => ({ ...y, ...x }));
    const cara = typeof isi.aturan === "string" ? isi.aturan : "minimal",
        soal = f.questions.filter((q) => q.g === g.key && q.prio !== "lewat").length;
    async function kirim() {
        if (setengah(isi.catatan) || setengah(isi.contoh)) return u.satuBahasa;
        if (isi.amati?.some((x) => !x.id.trim() || !x.en.trim())) return t.dua;
        const { catatan, contoh, amati, only, ...sisa } = isi;
        const jadi: IvGroup = {
            ...sisa,
            ...(only && { only }),
            ...(catatan?.id.trim() && { catatan }),
            ...(contoh?.id.trim() && { contoh }),
            ...(amati?.length && { amati }),
        };
        const r = await ubahForm(tahapDari(f), (k) =>
            sama(
                k.groups.find((x) => x.key === g.key),
                awal,
            )
                ? { ...k, groups: k.groups.map((x) => (x.key === g.key ? jadi : x)) }
                : null,
        );
        if (r === "ok") {
            segar();
            bilang(t.disimpan);
        }
        return r === "ok" || (r === "basi" ? t.basi : false);
    }
    return (
        <SetelanDialog
            lang={lang}
            title={u.judul(bi(g.label, lang))}
            sub={t.baris.parSub}
            size="wide"
            kotor={!sama(isi, awal)}
            kirim={kirim}
            onClose={tutup}
        >
            <div className="pan-soaliv">
                <div className="fld col-span-full">
                    <span>{u.ditanya}</span>
                    <div className="seg" role="group" aria-label={u.ditanya}>
                        {(["minimal", "semua", "diamati"] as const).map((x) => (
                            <button
                                key={x}
                                type="button"
                                aria-pressed={cara === x}
                                onClick={() =>
                                    set({
                                        aturan:
                                            x === "minimal" ? (typeof awal.aturan === "number" ? awal.aturan : 2) : x,
                                    })
                                }
                            >
                                {u[x]}
                            </button>
                        ))}
                    </div>
                </div>
                {typeof isi.aturan === "number" && (
                    <NumberRow
                        lang={lang}
                        name={u.jumlah}
                        hint={u.jumlahIsi}
                        value={isi.aturan}
                        min={1}
                        max={Math.max(1, isi.aturan, soal)}
                        onChange={(aturan) => set({ aturan })}
                    />
                )}
                <Switch
                    className="col-span-full"
                    checked={isi.only === "a24"}
                    onChange={(on) => set({ only: on ? "a24" : undefined })}
                >
                    <span>{a.tanya.khususA24}</span>
                </Switch>
                <DuaIsian
                    lang={lang}
                    label={u.catatan}
                    nilai={isi.catatan ?? KOSONG}
                    ubah={(catatan) => set({ catatan })}
                    maks={400}
                    baris={2}
                />
                <DuaIsian
                    lang={lang}
                    label={u.contoh}
                    nilai={isi.contoh ?? KOSONG}
                    ubah={(contoh) => set({ contoh })}
                    maks={400}
                    baris={2}
                />
                {(cara === "diamati" || !!isi.amati?.length) && (
                    <div className="fld col-span-full">
                        <span>{u.amati}</span>
                        <DwiBahasa
                            lang={lang}
                            nama={u.amati}
                            nilai={isi.amati ?? []}
                            ubah={(amati) => set({ amati })}
                            baru={() => KOSONG}
                            tambah={u.amatiTambah}
                            panjang={400}
                        />
                    </div>
                )}
            </div>
        </SetelanDialog>
    );
}
