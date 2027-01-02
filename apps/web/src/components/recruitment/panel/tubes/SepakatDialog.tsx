/** One score the examiners are too far apart on, settled by a control seat; or what was agreed, changed or taken back. */
import { useState } from "react";
import type { Lang } from "../../../../lib/language";
import type { RekapGrupTb } from "../../../../lib/recruitment/tubes/api";
import Field from "../../../ui/Field";
import { bilang } from "../jadwal/bantu";
import SetelanDialog from "../SetelanDialog";
import { useKirim } from "./bantu";
import { angka } from "./lembar/Nilai";
import { RT } from "./rekapKata";

export default function SepakatDialog({
    lang,
    g,
    kunci,
    nama,
    refresh,
    tutup,
}: {
    lang: Lang;
    g: RekapGrupTb;
    kunci: string;
    /** What is scored, and of whom */ nama: string;
    refresh(): void;
    tutup(): void;
}) {
    const t = RT[lang],
        s = t.sepakat,
        { sibuk, kirim } = useKirim(lang, refresh);
    // What stood here when it opened: somebody else's agreement meanwhile refuses this one.
    const [dari] = useState(() => g.sepakat[kunci] ?? null),
        [oleh] = useState(() =>
            g.penguji.flatMap((x) =>
                g.oleh[x.nim]?.[kunci] === undefined ? [] : [{ nim: x.nim, kode: x.kode, v: g.oleh[x.nim]![kunci]! }],
            ),
        );
    const [awal] = useState(dari === null ? "" : angka(dari, lang)),
        [isi, setIsi] = useState(awal);
    const rata = Math.round((100 * oleh.reduce((n, x) => n + x.v, 0)) / oleh.length) / 100;
    const pilihan = [...new Set([...oleh.map((x) => x.v), rata])].sort((a, b) => a - b);
    const simpan = async (nilai: number | null) => {
        const galat = await kirim("tubes-sepakat", {
            team: g.id,
            key: kunci,
            nilai,
            dari,
            oleh: Object.fromEntries(oleh.map((x) => [x.nim, x.v])),
        });
        if (!galat) bilang(nilai === null ? s.lepas : s.jadi);
        return galat;
    };
    async function kirimkan() {
        const n = Number(isi.replace(",", "."));
        if (!isi.trim() || !(n >= 0 && n <= 100)) return s.salah;
        return (await simpan(n)) ?? true;
    }
    async function lepas() {
        const galat = await simpan(null);
        if (galat) bilang(galat, "danger");
        else tutup();
    }
    return (
        <SetelanDialog
            lang={lang}
            title={s.judul}
            sub={s.sub}
            kotor={isi !== awal}
            selalu={dari === null}
            kirim={kirimkan}
            onClose={tutup}
        >
            <p className="m-0 grid gap-1">
                <b>{`${nama}, ${g.name}`}</b>
                <span>{oleh.map((x) => s.memberi(x.kode, angka(x.v, lang))).join(", ")}</span>
            </p>
            <Field label={s.nilai}>
                <input
                    inputMode="decimal"
                    autoComplete="off"
                    maxLength={6}
                    value={isi}
                    onChange={(e) => setIsi(e.target.value)}
                />
            </Field>
            <div className="acts">
                {pilihan.map((v) => (
                    <button
                        key={v}
                        type="button"
                        className="chipbtn"
                        aria-pressed={isi === angka(v, lang)}
                        onClick={() => setIsi(angka(v, lang))}
                    >
                        {v === rata && !oleh.some((x) => x.v === v) ? `${s.rata} ${angka(v, lang)}` : angka(v, lang)}
                    </button>
                ))}
            </div>
            {dari !== null && (
                <button
                    type="button"
                    className="btn btn--text-danger pan-tbplus"
                    disabled={sibuk}
                    onClick={() => void lepas()}
                >
                    {s.batal}
                </button>
            )}
        </SetelanDialog>
    );
}
