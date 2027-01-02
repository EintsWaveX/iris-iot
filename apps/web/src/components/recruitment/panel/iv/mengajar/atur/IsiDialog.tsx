/** One line of a module: a piece of code, a sentence, or a question to ask. */
import { useState } from "react";
import { TrashIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../../lib/language";
import type { IsiModul } from "../../../../../../lib/recruitment/interview/teaching";
import Field from "../../../../../ui/Field";
import SetelanDialog from "../../../SetelanDialog";
import { sama } from "../../wawancara/form";
import { FK } from "../../wawancara/formKata";
import { AK } from "./aturKata";
import DuaIsian from "./DuaIsian";

const KOSONG = { id: "", en: "" };

export default function IsiDialog({
    lang,
    isi: awal,
    simpan,
    hapus,
    tutup,
}: {
    lang: Lang;
    /** null: a new one */ isi: IsiModul | null;
    /** true, or why it was not stored */ simpan(x: IsiModul): Promise<true | string>;
    hapus(): Promise<void>;
    tutup(): void;
}) {
    const t = FK[lang],
        a = AK[lang].tanya;
    const mula = {
        jenis: !awal || "tanya" in awal ? "tanya" : "kode" in awal ? "kode" : "teks",
        kode: awal && "kode" in awal ? awal.kode : "",
        kata: !awal || "kode" in awal ? KOSONG : "tanya" in awal ? awal.tanya : awal.teks,
    } as const;
    const [asal] = useState<{
            jenis: "kode" | "teks" | "tanya";
            kode: string;
            kata: { id: string; en: string };
        }>(mula),
        [x, setX] = useState(asal),
        [sibuk, setSibuk] = useState(false);
    async function kirim() {
        if (x.jenis === "kode") return x.kode.trim() ? simpan({ kode: x.kode }) : a.kodeKosong;
        if (!x.kata.id.trim() || !x.kata.en.trim()) return t.dua;
        return simpan(x.jenis === "teks" ? { teks: x.kata } : { tanya: x.kata });
    }
    return (
        <SetelanDialog
            lang={lang}
            title={awal ? a.isiUbah : a.isiBaru}
            sub={t.baris.parSub}
            size="wide"
            kotor={!sama(x, asal)}
            selalu={!awal}
            kirim={kirim}
            onClose={tutup}
        >
            <div className="pan-soaliv">
                <div className="fld col-span-full">
                    <span>{a.jenis}</span>
                    <div className="seg" role="group" aria-label={a.jenis}>
                        {(["tanya", "teks", "kode"] as const).map((k) => (
                            <button
                                key={k}
                                type="button"
                                aria-pressed={x.jenis === k}
                                onClick={() => setX({ ...x, jenis: k })}
                            >
                                {a[k]}
                            </button>
                        ))}
                    </div>
                </div>
                {x.jenis === "kode" ? (
                    <div className="pan-mgkode col-span-full">
                        <Field label={a.kode}>
                            <textarea
                                rows={8}
                                maxLength={4000}
                                spellCheck={false}
                                value={x.kode}
                                onChange={(e) => setX({ ...x, kode: e.target.value })}
                            />
                        </Field>
                    </div>
                ) : (
                    <DuaIsian
                        lang={lang}
                        label={a[x.jenis]}
                        nilai={x.kata}
                        ubah={(kata) => setX({ ...x, kata })}
                        maks={1000}
                    />
                )}
                {awal && (
                    <button
                        type="button"
                        className="btn btn--text-danger"
                        disabled={sibuk}
                        aria-busy={sibuk || undefined}
                        onClick={() => {
                            setSibuk(true);
                            void hapus().finally(() => setSibuk(false));
                        }}
                    >
                        <TrashIcon aria-hidden="true" />
                        {a.hapusIsi}
                    </button>
                )}
            </div>
        </SetelanDialog>
    );
}
