/** The rules of Tubes: every number and text behind the sheet, the recap and the evening, each saved by itself. */
import { useState } from "react";
import { PlusIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../lib/language";
import { KRITERIA_MAX, RENCANA_MAX, type AturTubes } from "../../../../../lib/recruitment/tubes/scores";
import Stepper from "../../../../ui/Stepper";
import { bi } from "../../iv/ivStrings";
import DwiBahasa, { tukar } from "../../iv/wawancara/DwiBahasa";
import { LT } from "../lembar/lembarKata";
import { AT } from "./aturKata";
import BagianDialog, { ubahTubes, type Atur } from "./BagianDialog";
import { KriteriaDialog, RubrikDialog } from "./Rubrik";
import Tingkat from "./Tingkat";
import NumberRow from "../../../../ui/NumberRow";
import SettingsPage, { OrderedRow, RuleCard, SettingRow, useQueue } from "../../SettingsPage";

const RUBRIK = ["pemahaman", "pengerjaan", "bonus"] as const;
type Buka =
    | "bobot"
    | "tingkat"
    | "tingkatBonus"
    | "penguji"
    | "waktu"
    | "rencana"
    | "ambil"
    | "ukuran"
    | "baru"
    | (typeof RUBRIK)[number]
    | AturTubes["kriteria"][number];

export default function Aturan({ lang, d, segar }: { lang: Lang; d: Atur; segar(): void }) {
    const t = AT[lang],
        { nilai: a, tim, bisa } = d,
        [buka, setBuka] = useState<Buka | null>(null);
    const ubahUrut = useQueue(lang, segar),
        tutup = () => setBuka(null);
    const dasar = { lang, segar, tutup },
        hal = { ...dasar, kunci: "tubesNilai" as const, kini: a };
    const baris = (k: Buka & string, nama: string, isi: string, boleh = bisa) => (
        <SettingRow key={k} lang={lang} name={nama} value={isi} onEdit={boleh ? () => setBuka(k) : undefined} />
    );
    const geser = (key: string, arah: -1 | 1) =>
        ubahUrut(() =>
            ubahTubes("tubesNilai", (k) => {
                const i = k.kriteria.findIndex((x) => x.key === key);
                return i < 0 || !k.kriteria[i + arah] ? null : { ...k, kriteria: tukar(k.kriteria, i, i + arah) };
            }),
        );
    const { p, k, s, b } = a.bobot;
    return (
        <SettingsPage
            lang={lang}
            settingKey="tubesNilai"
            canReset={bisa && d.disesuaikan}
            resetBody={t.bawaanIsi}
            refresh={segar}
        >
            <p className="small">{t.mulai}</p>
            <div className="pan-atr__dua">
                <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
                    <RuleCard
                        title={t.kriteria}
                        intro={t.kriteriaIsi}
                        actions={
                            bisa &&
                            a.kriteria.length < KRITERIA_MAX && (
                                <button type="button" className="btn btn--small" onClick={() => setBuka("baru")}>
                                    <PlusIcon aria-hidden="true" />
                                    {t.kritTambah}
                                </button>
                            )
                        }
                    >
                        <ul className="pan-baris pan-atr__par">
                            {a.kriteria.map((x, i) => (
                                <OrderedRow
                                    key={x.key}
                                    lang={lang}
                                    name={bi(x.label, lang)}
                                    hint={bi(x.ciri.at(-1)!, lang)}
                                    index={i}
                                    count={a.kriteria.length}
                                    onMove={bisa ? (arah) => geser(x.key, arah) : undefined}
                                    onEdit={() => setBuka(x)}
                                />
                            ))}
                        </ul>
                    </RuleCard>
                    <RuleCard title={t.rubrik} intro={t.rubrikIsi}>
                        <ul className="pan-baris">{RUBRIK.map((x) => baris(x, t[x], t.tiap(a.rubrik[x].length)))}</ul>
                    </RuleCard>
                </div>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
                    <RuleCard title={t.nilai}>
                        <ul className="pan-baris">
                            {baris("bobot", t.bobot, t.bobotIsi(p, k, s, b))}
                            {baris("tingkat", t.tingkat, a.tingkat.join(", "))}
                            {baris("tingkatBonus", t.tingkatBonus, a.tingkatBonus.join(", "))}
                            {baris("penguji", t.penguji, t.pengujiIsi(a.penguji, a.selisih))}
                        </ul>
                    </RuleCard>
                    <RuleCard title={t.giliran}>
                        <ul className="pan-baris">
                            {baris("waktu", t.waktu, t.waktuIsi(a.minutes, a.henti, a.jeda))}
                            {baris("rencana", t.rencana, t.rencanaIsi(a.rencana.reduce((n, x) => n + x.menit, 0)))}
                            {baris("ambil", t.ambil, t.ambilIsi(a.ambil.a, a.ambil.b, a.ambil.c))}
                            {baris("ukuran", t.ukuran, t.ukuranIsi(tim.teamMin, tim.teamMax), d.bisaTim)}
                        </ul>
                    </RuleCard>
                </div>
            </div>
            {buka === "bobot" && (
                <BagianDialog
                    {...hal}
                    judul={t.bobot}
                    sub={t.bobotSub}
                    ambil={(v) => v.bobot}
                    awal={a.bobot}
                    pasang={(v, bobot) => ({ ...v, bobot })}
                    salah={(x) => {
                        const n = x.p + x.k + x.s;
                        return n === 100 ? undefined : t.bobotSalah(n);
                    }}
                >
                    {(x, ubah) => (
                        <div className="pan-angka">
                            {(
                                [
                                    ["p", t.pemahaman],
                                    ["k", t.pengerjaan],
                                    ["s", t.sistem],
                                    ["b", t.bonus],
                                ] as const
                            ).map(([y, nama]) => (
                                <NumberRow
                                    key={y}
                                    lang={lang}
                                    name={nama}
                                    hint={t.bobotHint[y]}
                                    value={x[y]}
                                    min={0}
                                    max={100}
                                    step={5}
                                    fmt={(n) => `${n}%`}
                                    onChange={(n) => ubah({ [y]: n })}
                                />
                            ))}
                        </div>
                    )}
                </BagianDialog>
            )}
            {(buka === "tingkat" || buka === "tingkatBonus") && <Tingkat {...dasar} jenis={buka} a={a} />}
            {buka === "penguji" && (
                <BagianDialog
                    {...hal}
                    judul={t.penguji}
                    ambil={(v) => [v.penguji, v.selisih]}
                    awal={{ penguji: a.penguji, selisih: a.selisih }}
                    pasang={(v, x) => ({ ...v, ...x })}
                >
                    {(x, ubah) => (
                        <div className="pan-angka">
                            <NumberRow
                                lang={lang}
                                name={t.pengujiN}
                                hint={t.pengujiHint}
                                value={x.penguji}
                                min={1}
                                max={4}
                                onChange={(penguji) => ubah({ penguji })}
                            />
                            <NumberRow
                                lang={lang}
                                name={t.selisih}
                                hint={t.selisihHint}
                                value={x.selisih}
                                min={0}
                                max={100}
                                step={5}
                                onChange={(selisih) => ubah({ selisih })}
                            />
                        </div>
                    )}
                </BagianDialog>
            )}
            {buka === "waktu" && (
                <BagianDialog
                    {...hal}
                    judul={t.waktu}
                    ambil={(v) => [v.minutes, v.henti, v.jeda]}
                    awal={{ minutes: a.minutes, henti: a.henti, jeda: a.jeda }}
                    pasang={(v, x) => ({ ...v, ...x })}
                >
                    {(x, ubah) => (
                        <div className="pan-angka">
                            <NumberRow
                                lang={lang}
                                name={t.lama}
                                hint={t.lamaHint}
                                value={x.minutes}
                                min={5}
                                max={240}
                                step={5}
                                onChange={(minutes) => ubah({ minutes, henti: Math.max(minutes, x.henti) })}
                            />
                            <NumberRow
                                lang={lang}
                                name={t.henti}
                                hint={t.hentiHint}
                                value={x.henti}
                                min={x.minutes}
                                max={300}
                                onChange={(henti) => ubah({ henti })}
                            />
                            <NumberRow
                                lang={lang}
                                name={t.jeda}
                                hint={t.jedaHint}
                                value={x.jeda}
                                min={0}
                                max={120}
                                onChange={(jeda) => ubah({ jeda })}
                            />
                        </div>
                    )}
                </BagianDialog>
            )}
            {buka === "rencana" && (
                <BagianDialog
                    {...hal}
                    judul={t.rencana}
                    sub={t.rencanaSub}
                    lebar
                    ambil={(v) => v.rencana}
                    awal={{ rencana: a.rencana }}
                    pasang={(v, x) => ({ ...v, ...x })}
                >
                    {({ rencana }, ubah) => (
                        <DwiBahasa
                            lang={lang}
                            nama={t.rencana}
                            nilai={rencana}
                            ubah={(n) => ubah({ rencana: n })}
                            baru={() => ({ label: { id: "", en: "" }, menit: 5 })}
                            tambah={t.rencanaTambah}
                            panjang={80}
                            maks={RENCANA_MAX}
                            lain={(x, ganti) => (
                                <span role="group" aria-label={t.rencanaMenit}>
                                    <Stepper
                                        lang={lang}
                                        value={x.menit}
                                        min={1}
                                        max={240}
                                        fmt={t.menit}
                                        onChange={(menit) => ganti({ menit })}
                                    />
                                </span>
                            )}
                        />
                    )}
                </BagianDialog>
            )}
            {buka === "ambil" && (
                <BagianDialog
                    {...hal}
                    judul={t.ambil}
                    ambil={(v) => v.ambil}
                    awal={a.ambil}
                    pasang={(v, ambil) => ({ ...v, ambil })}
                >
                    {(x, ubah) => (
                        <div className="pan-angka">
                            {(
                                [
                                    ["a", LT[lang].bankA],
                                    ["b", LT[lang].bankB],
                                    ["c", LT[lang].bankC],
                                ] as const
                            ).map(([y, nama]) => (
                                <NumberRow
                                    key={y}
                                    lang={lang}
                                    name={nama}
                                    hint={t.ambilHint[y]}
                                    value={x[y]}
                                    min={0}
                                    max={20}
                                    onChange={(n) => ubah({ [y]: n })}
                                />
                            ))}
                        </div>
                    )}
                </BagianDialog>
            )}
            {buka === "ukuran" && (
                <BagianDialog
                    {...dasar}
                    kunci="tim"
                    kini={tim}
                    judul={t.ukuran}
                    sub={t.ukuranSub}
                    ambil={(v) => [v.teamMin, v.teamMax]}
                    awal={{ teamMin: tim.teamMin, teamMax: tim.teamMax }}
                    pasang={(v, x) => ({ ...v, ...x })}
                >
                    {(x, ubah) => (
                        <div className="pan-angka">
                            <NumberRow
                                lang={lang}
                                name={t.min}
                                hint={t.orang}
                                value={x.teamMin}
                                min={2}
                                max={x.teamMax}
                                onChange={(teamMin) => ubah({ teamMin })}
                            />
                            <NumberRow
                                lang={lang}
                                name={t.maks}
                                hint={t.orang}
                                value={x.teamMax}
                                min={x.teamMin}
                                max={8}
                                onChange={(teamMax) => ubah({ teamMax })}
                            />
                        </div>
                    )}
                </BagianDialog>
            )}
            {(buka === "pemahaman" || buka === "pengerjaan" || buka === "bonus") && (
                <RubrikDialog {...dasar} a={a} bagian={buka} />
            )}
            {(buka === "baru" || (buka && typeof buka === "object")) && (
                <KriteriaDialog {...dasar} a={a} krit={buka === "baru" ? null : buka} />
            )}
        </SettingsPage>
    );
}
