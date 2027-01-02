/** The console's quick choices: numbers for time, ready-made messages, reasons for another draw. */
import { useState } from "react";
import type { Lang } from "../../../../../lib/language";
import { isFail, ubahSetelan } from "../../../../../lib/recruitment/client";
import {
    KONSOL_DEFAULT,
    KONSOL_MAKS,
    checkKonsol,
    type KonsolSetting,
} from "../../../../../lib/recruitment/exam/console";
import Field from "../../../../ui/Field";
import SetelanDialog from "../../SetelanDialog";
import { kabar } from "./bantu";
import { KO } from "./konsolStrings";

const ANGKA = ["kursiMenit", "ulangMenit", "ruangDetik"] as const;
const TEKS = ["pesan", "alasan"] as const;
type Isi = Record<(typeof ANGKA)[number] | (typeof TEKS)[number], string>;
const keTeks = (s: KonsolSetting): Isi => ({
    kursiMenit: s.kursiMenit.join(", "),
    ulangMenit: s.ulangMenit.join(", "),
    ruangDetik: s.ruangDetik.join(", "),
    pesan: (s.pesan ?? []).join("\n"),
    alasan: (s.alasan ?? []).join("\n"),
});
const baca = (key: keyof Isi, teks: string) => {
    if (key !== "pesan" && key !== "alasan")
        return teks
            .split(/[\s,;]+/)
            .filter(Boolean)
            .map(Number);
    const baris = teks
        .split("\n")
        .map((x) => x.trim())
        .filter(Boolean);
    return baris.length ? baris : null;
};

export default function AturanKonsol({
    lang,
    value,
    onClose,
    onSaved,
}: {
    lang: Lang;
    value: KonsolSetting;
    onClose(): void;
    onSaved(): void;
}) {
    const t = KO[lang].atur;
    const [awal] = useState(() => keTeks(value));
    const [isi, setIsi] = useState(awal);
    const [salah, setSalah] = useState<Partial<Record<keyof Isi, string>>>({});
    const beda = (Object.keys(isi) as (keyof Isi)[]).filter((k) => isi[k] !== awal[k]),
        bawaan = keTeks(KONSOL_DEFAULT);
    const ubah = (k: keyof Isi) => (e: { target: { value: string } }) => setIsi((x) => ({ ...x, [k]: e.target.value }));
    async function kirim() {
        // Each box on its own, by the rule the server uses, so the wrong one says so.
        const buruk = beda.filter((k) => !checkKonsol({ [k]: baca(k, isi[k]) }));
        setSalah(
            Object.fromEntries(
                buruk.map((k) => [
                    k,
                    k === "pesan" ? t.pesanSalah : k === "alasan" ? t.alasanSalah : t.salah(KONSOL_MAKS[k]),
                ]),
            ),
        );
        if (buruk.length) return t.cek;
        if (
            isFail(
                await ubahSetelan("konsol", (kini) => ({
                    ...KONSOL_DEFAULT,
                    ...kini,
                    ...Object.fromEntries(beda.map((k) => [k, baca(k, isi[k])])),
                })),
            )
        )
            return false;
        kabar(t.disimpan);
        onSaved();
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={t.judul}
            sub={t.sub}
            kotor={beda.length > 0}
            bawaan={(Object.keys(isi) as (keyof Isi)[]).every((k) => isi[k] === bawaan[k])}
            onBawaan={() => setIsi(bawaan)}
            kirim={kirim}
            onClose={onClose}
        >
            {ANGKA.map((k) => (
                <Field key={k} label={t[k]} hint={t.pisah(KONSOL_MAKS[k])} error={salah[k]}>
                    <input inputMode="numeric" value={isi[k]} onChange={ubah(k)} />
                </Field>
            ))}
            {TEKS.map((k) => (
                <Field key={k} label={t[k]} hint={t[`${k}Isi`]} error={salah[k]}>
                    <textarea rows={4} value={isi[k]} onChange={ubah(k)} />
                </Field>
            ))}
        </SetelanDialog>
    );
}
