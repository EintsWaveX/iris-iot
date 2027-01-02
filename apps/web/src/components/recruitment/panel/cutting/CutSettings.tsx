/**
 * Cutting's two settings, for the Ketua and Akademik: Titik Awal (where the cut line starts, the pass target, what counts as near the line)
 * for the stage that is open, and Teks Amplop (what a CaAs reads in an envelope, in both languages; an empty box keeps the built-in text).
 * Each saves only what was changed here, over the newest value on the server.
 */
import { useState } from "react";
import type { Lang } from "../../../../lib/language";
import { isFail, ubahSetelan } from "../../../../lib/recruitment/client";
import {
    cuttingFor,
    envelopeKey,
    isiNama,
    WORD_FIELDS,
    WORD_MAX,
    type CuttingSetting,
    type CuttingStageKey,
    type SettingMap,
    type WordField,
    type WordSide,
} from "../../../../lib/recruitment/settings";
import type { CutStage } from "../../../../lib/recruitment/types";
import Field from "../../../ui/Field";
import Tabs from "../../../ui/Tabs";
import { S2 } from "../../s2Strings";
import SetelanDialog from "../SetelanDialog";
import NumberRow from "../../../ui/NumberRow";

const T = {
    id: {
        start: {
            title: (tahap: string) => `Titik Awal Cutting ${tahap}`,
            desc: "Garis potong dibuka dari angka-angka ini. Pleno tetap memutuskan siapa yang lanjut.",
            top: "N Teratas",
            topHint: "Berapa yang lolos saat garis dibuka.",
            min: "Nilai minimal",
            minHint: "Nilai terendah yang lolos kalau garisnya memakai Nilai Minimal.",
            from: "Target lolos paling sedikit",
            fromHint: "Berapa kandidat yang diharapkan lanjut ke tahap berikutnya.",
            to: "Target lolos paling banyak",
            near: "Dekat garis",
            nearHint: "Berapa tempat di atas dan di bawah garis yang ditandai tipis.",
            saved: "Titik awal Cutting disimpan.",
        },
        words: {
            title: "Teks Amplop",
            desc: "Yang dibaca CaAs saat membuka amplop. Kotak kosong memakai teks bawaan. Tulis {nama} untuk nama depan CaAs.",
            saved: "Teks amplop disimpan.",
            envelope: "Amplop",
            lang: "Bahasa",
            preview: "Pratinjau",
            builtIn: "Teks bawaan dipakai",
            field: {
                lolosTitle: "Heading untuk yang lolos",
                lolosLine: "Kalimat untuk yang lolos",
                gagalTitle: "Heading untuk yang tidak lolos",
                gagalLine: "Kalimat untuk yang tidak lolos",
            },
            terima: {
                lolosTitle: "Heading untuk yang diterima",
                lolosLine: "Kalimat untuk yang diterima",
                gagalTitle: "Heading untuk yang tidak diterima",
                gagalLine: "Kalimat untuk yang tidak diterima (tanpa alasan)",
            },
            tabs: {
                berkas: "Berkas",
                tulis: "Tes Tulis",
                wawancara: "Wawancara",
                tubes: "Tubes",
                mengajar: "Mengajar",
                penerimaan: "Penerimaan",
            },
        },
    },
    en: {
        start: {
            title: (tahap: string) => `Cutting Starting Point: ${tahap}`,
            desc: "The cut line opens from these numbers. The Pleno still decides who moves on.",
            top: "Top N",
            topHint: "How many pass when the line opens.",
            min: "Lowest score",
            minHint: "The lowest score that passes when the line goes by score.",
            from: "Pass target, at least",
            fromHint: "How many candidates are expected to move on to the next stage.",
            to: "Pass target, at most",
            near: "Near the line",
            nearHint: "How many places above and below the line are marked as close.",
            saved: "Cutting starting point saved.",
        },
        words: {
            title: "Envelope Wording",
            desc: "What a CaAs reads when they open an envelope. An empty box keeps the built-in text. Write {nama} for the CaAs's first name.",
            saved: "Envelope wording saved.",
            envelope: "Envelope",
            lang: "Language",
            preview: "Preview",
            builtIn: "Built-in text in use",
            field: {
                lolosTitle: "Heading for those who passed",
                lolosLine: "Line for those who passed",
                gagalTitle: "Heading for those who did not",
                gagalLine: "Line for those who did not",
            },
            terima: {
                lolosTitle: "Heading for those accepted",
                lolosLine: "Line for those accepted",
                gagalTitle: "Heading for those not accepted",
                gagalLine: "Line for those not accepted (no reason given)",
            },
            tabs: {
                berkas: "Documents",
                tulis: "Written Test",
                wawancara: "Interview",
                tubes: "Project",
                mengajar: "Teaching",
                penerimaan: "Acceptance",
            },
        },
    },
} as const;

const sama = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** `value` is what was saved when it opened: a colleague's save meanwhile does not move the numbers under the hand. */
export function AturTitikAwal({
    lang,
    stage,
    skala,
    value,
    onClose,
    onSaved,
}: {
    lang: Lang;
    stage: CutStage;
    skala: number;
    value: SettingMap["cutting"] | undefined;
    onClose(): void;
    onSaved(): void;
}) {
    const s = T[lang].start,
        k = stage as CuttingStageKey;
    const [awal] = useState(() => cuttingFor(value, k, skala)!),
        bawaan = cuttingFor(undefined, k, skala)!;
    const [isi, setIsi] = useState(awal);
    const garis = stage !== "berkas" && stage !== "mengajar";
    const baris: {
        nama: string;
        bantu?: string;
        key: keyof CuttingSetting;
        min: number;
        max: number;
        step?: number;
    }[] = [
        // Berkas and Mengajar have no score line, only a target.
        ...(!garis
            ? []
            : ([
                  { nama: s.top, bantu: s.topHint, key: "top", min: 1, max: 500 },
                  {
                      nama: s.min,
                      bantu: s.minHint,
                      key: "minScore",
                      min: 0,
                      max: skala,
                      step: skala > 1000 ? 50 : skala > 100 ? 10 : 1,
                  },
                  { nama: s.near, bantu: s.nearHint, key: "near", min: 0, max: 50 },
              ] as const)),
        { nama: s.from, bantu: s.fromHint, key: "targetMin", min: 1, max: isi.targetMax },
        { nama: s.to, key: "targetMax", min: isi.targetMin, max: 500 },
    ];
    async function kirim() {
        const r = await ubahSetelan("cutting", (kini) => ({ ...kini, [k]: isi }));
        if (isFail(r)) return false;
        window.Toast?.show(s.saved, "ok");
        onSaved();
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={s.title(S2[lang].cut.stageName[stage])}
            sub={s.desc}
            kotor={!sama(isi, awal)}
            bawaan={sama(isi, bawaan)}
            onBawaan={() => setIsi(bawaan)}
            kirim={kirim}
            onClose={onClose}
        >
            <div className="pan-angka">
                {baris.map((b) => (
                    <NumberRow
                        key={b.key}
                        lang={lang}
                        name={b.nama}
                        hint={b.bantu}
                        value={isi[b.key]}
                        min={b.min}
                        max={b.max}
                        step={b.step}
                        onChange={(n) => setIsi((x) => ({ ...x, [b.key]: n }))}
                    />
                ))}
            </div>
        </SetelanDialog>
    );
}

const AMPLOP = ["berkas", "tulis", "wawancara", "tubes", "mengajar", "penerimaan"] as const;
type Amplop = (typeof AMPLOP)[number];
type Teks = { id: WordSide; en: WordSide };

/** The built-in text of one box, with {nama} left in for the editor to see. */
function bawaan(l: "id" | "en", k: Amplop, f: WordField): string {
    const r = S2[l].reveal;
    return f.endsWith("Title")
        ? r[f as "lolosTitle" | "gagalTitle"]
        : (k === "penerimaan" ? r.terima : r)[f as "lolosLine" | "gagalLine"]("{nama}");
}
/** Only the boxes with something in them. */
const bersih = (s: WordSide): WordSide =>
    Object.fromEntries(WORD_FIELDS.map((f) => [f, s[f]?.trim()]).filter(([, v]) => v));

export function UbahTeksAmplop({
    lang,
    stage,
    value,
    onClose,
    onSaved,
}: {
    lang: Lang;
    stage: CutStage;
    value: SettingMap["words"] | undefined;
    onClose(): void;
    onSaved(): void;
}) {
    const t = T[lang],
        w = t.words;
    const [awal] = useState(
        () =>
            Object.fromEntries(
                AMPLOP.map((k) => [k, { id: { ...value?.[k]?.id }, en: { ...value?.[k]?.en } }]),
            ) as Record<Amplop, Teks>,
    );
    const [isi, setIsi] = useState(awal);
    const [env, setEnv] = useState<Amplop>(envelopeKey(stage) ?? "berkas");
    const [l, setL] = useState<"id" | "en">(lang === "id" ? "id" : "en");
    const sisi = isi[env][l],
        nama = env === "penerimaan" ? w.terima : w.field;
    const ubah = (f: WordField, v: string) =>
        setIsi((x) => ({ ...x, [env]: { ...x[env], [l]: { ...x[env][l], [f]: v } } }));
    const jadi = (k: Amplop, dari: Record<Amplop, Teks>): Teks => ({
        id: bersih(dari[k].id),
        en: bersih(dari[k].en),
    });
    const berubah = AMPLOP.filter((k) => !sama(jadi(k, isi), jadi(k, awal)));
    const kosong = (x: WordSide) => !Object.keys(bersih(x)).length;
    const pakai = (f: WordField) => sisi[f]?.trim() || bawaan(l, env, f);

    async function kirim() {
        const r = await ubahSetelan("words", (kini) => {
            const out: SettingMap["words"] = { ...kini };
            for (const k of berubah) {
                const x = jadi(k, isi);
                delete out[k];
                if (!kosong(x.id) || !kosong(x.en))
                    out[k] = { ...(!kosong(x.id) && { id: x.id }), ...(!kosong(x.en) && { en: x.en }) };
            }
            return out;
        });
        if (isFail(r)) return false;
        window.Toast?.show(w.saved, "ok");
        onSaved();
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            size="wide"
            title={w.title}
            sub={w.desc}
            kotor={berubah.length > 0}
            bawaan={kosong(isi[env].id) && kosong(isi[env].en)}
            onBawaan={() => setIsi((x) => ({ ...x, [env]: { id: {}, en: {} } }))}
            kirim={kirim}
            onClose={onClose}
        >
            <Tabs
                label={w.envelope}
                tabs={AMPLOP.map((k) => ({ id: k, label: w.tabs[k] }))}
                value={env}
                onChange={(k) => setEnv(k as Amplop)}
            />
            <div className="ed__row">
                <div className="seg" role="group" aria-label={w.lang}>
                    {(["id", "en"] as const).map((x) => (
                        <button key={x} type="button" aria-pressed={l === x} onClick={() => setL(x)}>
                            {x === "id" ? "Indonesia" : "English"}
                        </button>
                    ))}
                </div>
                {kosong(sisi) && <span className="small">{w.builtIn}</span>}
            </div>
            <div className="pan-amplop">
                {(["lolos", "gagal"] as const).map((h) => (
                    <div key={h}>
                        <Field label={nama[`${h}Title`]}>
                            <input
                                value={sisi[`${h}Title`] ?? ""}
                                maxLength={WORD_MAX[`${h}Title`]}
                                placeholder={bawaan(l, env, `${h}Title`)}
                                onChange={(e) => ubah(`${h}Title`, e.target.value)}
                            />
                        </Field>
                        <Field label={nama[`${h}Line`]}>
                            <textarea
                                rows={4}
                                value={sisi[`${h}Line`] ?? ""}
                                maxLength={WORD_MAX[`${h}Line`]}
                                placeholder={bawaan(l, env, `${h}Line`)}
                                onChange={(e) => ubah(`${h}Line`, e.target.value)}
                            />
                        </Field>
                        <div className="pan-amplop__lihat" role="group" aria-label={w.preview} data-h={h}>
                            <b>{pakai(`${h}Title`)}</b>
                            <p>{isiNama(pakai(`${h}Line`), "Sari")}</p>
                        </div>
                    </div>
                ))}
            </div>
        </SetelanDialog>
    );
}
