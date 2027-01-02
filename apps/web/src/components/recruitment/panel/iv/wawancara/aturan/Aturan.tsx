/** The rules of the interview: every number, limit and list behind the sheet, each with what holds now and a dialog of its own. */
import { useState } from "react";
import { PlusIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../../lib/language";
import {
    idBaru,
    IV_DEFAULT,
    PARAMS_MAX,
    type Bi,
    type IvParam,
    type IvTemplate,
} from "../../../../../../lib/recruitment/interview/interview";
import { bi } from "../../ivStrings";
import { TP } from "../../templateStrings";
import DwiBahasa, { tukar } from "../DwiBahasa";
import { ubahForm, type Form } from "../form";
import { FK } from "../formKata";
import AturDialog from "./AturDialog";
import ParameterDialog from "./ParameterDialog";
import NumberRow from "../../../../../ui/NumberRow";
import Switch from "../../../../../ui/Switch";
import SettingsPage, { OrderedRow, RuleCard, SettingRow, useQueue } from "../../../SettingsPage";

const DAFTAR = ["siap", "tugasLuar", "tugasDalam", "baChips"] as const;
type Daftar = (typeof DAFTAR)[number];
type Buka = "batas" | "waktu" | "telat" | "flag" | "catatan" | "video" | "baru" | Daftar | IvParam;
const jam = (n: number) => `${String(n).padStart(2, "0")}.00`;

export default function Aturan({ lang, form }: { lang: Lang; form: Form }) {
    const f = form.t!,
        { bisa, segar } = form,
        t = FK[lang],
        a = t.atur,
        p = TP[lang];
    const [buka, setBuka] = useState<Buka | null>(null);
    const ubahUrut = useQueue(lang, segar);
    const tutup = () => setBuka(null),
        bersama = { lang, t: f, segar, tutup };
    const bobot = f.params.reduce((n, x) => n + x.weight, 0),
        nama = (k: string) => bi(f.params.find((x) => x.key === k)!.label, lang);
    const judul: Record<Daftar, [string, string]> = {
        siap: [a.siap, a.siapIsi],
        tugasLuar: [a.luar, a.tugasIsi],
        tugasDalam: [a.dalam, a.tugasIsi],
        baChips: [a.ba, a.baIsi],
    };

    const baris = (k: Buka & string, nama: string, isi: string) => (
        <SettingRow key={k} lang={lang} name={nama} value={isi} onEdit={bisa ? () => setBuka(k) : undefined} />
    );
    const angka = (
        n: { name: string; hint: string },
        value: number,
        min: number,
        max: number,
        onChange: (n: number) => void,
        x: { step?: number; fmt?(n: number): string } = {},
    ) => <NumberRow lang={lang} {...n} value={value} min={min} max={max} onChange={onChange} {...x} />;
    const saklar = (n: { name: string; hint?: string }, on: boolean, ubah: (on: boolean) => void) => (
        <Switch checked={on} onChange={ubah}>
            <span>
                {n.name}
                {n.hint && <small>{n.hint}</small>}
            </span>
        </Switch>
    );
    const geser = (key: string, arah: -1 | 1) =>
        ubahUrut(() =>
            ubahForm("wawancara", (k) => {
                const i = k.params.findIndex((x) => x.key === key),
                    j = i + arah;
                return i < 0 || !k.params[j] ? null : { ...k, params: tukar(k.params, i, j) };
            }),
        );

    return (
        <SettingsPage
            lang={lang}
            settingKey="wawancara"
            canReset={bisa && form.disesuaikan}
            resetBody={a.bawaanIsi}
            outdated={form.disesuaikan && f.rev < IV_DEFAULT.wawancara.rev}
            refresh={segar}
        >
            <div className="pan-atr__dua">
                <RuleCard
                    title={a.parameter}
                    intro={a.parameterIsi}
                    actions={
                        bisa &&
                        f.params.length < PARAMS_MAX && (
                            <button type="button" className="btn btn--small" onClick={() => setBuka("baru")}>
                                <PlusIcon aria-hidden="true" />
                                {a.parTambah}
                            </button>
                        )
                    }
                >
                    <ul className="pan-baris pan-atr__par">
                        {f.params.map((x, i) => (
                            <OrderedRow
                                key={x.key}
                                lang={lang}
                                name={bi(x.label, lang)}
                                hint={[
                                    `${Math.round((100 * x.weight) / bobot)}%`,
                                    x.ind.map((y) => bi(y, lang)).join(", "),
                                ]
                                    .filter(Boolean)
                                    .join(" · ")}
                                index={i}
                                count={f.params.length}
                                onMove={bisa ? (arah) => geser(x.key, arah) : undefined}
                                onEdit={() => setBuka(x)}
                            />
                        ))}
                    </ul>
                </RuleCard>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
                    <RuleCard title={a.aturan}>
                        <ul className="pan-baris">
                            {baris("batas", a.batas, a.batasIsi(f.cut[0], f.cut[1], f.wide))}
                            {baris("waktu", a.waktu, a.waktuIsi(f.minutes, f.maxMinutes))}
                            {baris("telat", a.telat, a.telatIsi(f.late, f.excuse, f.makeupDays, jam(f.makeupHour)))}
                            {baris(
                                "flag",
                                a.flag,
                                f.flag ? a.flagIsi(f.flag.keys.map(nama).join(", "), f.flag.max) : a.flagMati,
                            )}
                            {baris(
                                "catatan",
                                a.catatan,
                                a.catatanIsi(f.tags?.red.length ?? 0, f.tags?.plus.length ?? 0),
                            )}
                        </ul>
                    </RuleCard>
                    <RuleCard title={a.daftar}>
                        <ul className="pan-baris">
                            {DAFTAR.map((k) => baris(k, judul[k][0], t.berapa(f[k].length)))}
                            {baris("video", a.video, f.video === null ? a.videoTidak : a.videoAda(f.video))}
                        </ul>
                    </RuleCard>
                </div>
            </div>
            {buka === "batas" && (
                <AturDialog
                    {...bersama}
                    judul={a.batas}
                    sub={p.limits.hint}
                    kunci={["cut", "wide", "hideLevels", "floor"]}
                >
                    {(x, ubah) => (
                        <div className="pan-angka">
                            {angka(p.cutLolos, x.cut[0], x.cut[1], 100, (n) => ubah({ cut: [n, x.cut[1]] }))}
                            {angka(p.cutRagu, x.cut[1], 0, x.cut[0], (n) => ubah({ cut: [x.cut[0], n] }))}
                            {angka(p.wide, x.wide, 1, 100, (wide) => ubah({ wide }))}
                            {saklar(p.hide, x.hideLevels, (hideLevels) => ubah({ hideLevels }))}
                            {saklar(p.wb.floor, x.floor === "zero", (on) => ubah({ floor: on ? "zero" : "min" }))}
                        </div>
                    )}
                </AturDialog>
            )}
            {buka === "waktu" && (
                <AturDialog {...bersama} judul={a.waktu} kunci={["minutes", "maxMinutes"]}>
                    {(x, ubah) => (
                        <div className="pan-angka">
                            {angka(
                                p.minutes,
                                x.minutes,
                                5,
                                600,
                                (minutes) => ubah({ minutes, maxMinutes: Math.max(minutes, x.maxMinutes) }),
                                { step: 5 },
                            )}
                            {angka(p.maxMinutes, x.maxMinutes, x.minutes, 600, (maxMinutes) => ubah({ maxMinutes }), {
                                step: 5,
                            })}
                        </div>
                    )}
                </AturDialog>
            )}
            {buka === "telat" && (
                <AturDialog
                    {...bersama}
                    judul={a.telat}
                    sub={p.rules.hint}
                    kunci={["late", "excuse", "makeupDays", "makeupHour"]}
                >
                    {(x, ubah) => (
                        <div className="pan-angka">
                            {angka(p.late, x.late, 0, 120, (late) => ubah({ late }))}
                            {angka(p.excuse, x.excuse, 0, 1440, (excuse) => ubah({ excuse }), { step: 5 })}
                            {angka(p.makeupDays, x.makeupDays, 0, 14, (makeupDays) => ubah({ makeupDays }))}
                            {angka(p.makeupHour, x.makeupHour, 0, 23, (makeupHour) => ubah({ makeupHour }), {
                                fmt: jam,
                            })}
                        </div>
                    )}
                </AturDialog>
            )}
            {buka === "flag" && (
                <AturDialog {...bersama} judul={a.flag} sub={p.wb.flag.hint} kunci={["flag"]} salah={a.flagKosong}>
                    {({ flag }, ubah) => (
                        <div className="pan-angka">
                            {saklar({ name: p.wb.flag.on }, !!flag, (on) =>
                                ubah({
                                    flag: on ? { keys: f.params.slice(0, 2).map((x) => x.key), max: 2 } : null,
                                }),
                            )}
                            {flag && (
                                <>
                                    <fieldset className="pan-atr__pilih">
                                        <legend>{p.wb.flag.keys}</legend>
                                        {f.params.map((x) => (
                                            <label key={x.key}>
                                                <input
                                                    type="checkbox"
                                                    checked={flag.keys.includes(x.key)}
                                                    onChange={(e) =>
                                                        ubah({
                                                            flag: {
                                                                ...flag,
                                                                keys: f.params
                                                                    .map((y) => y.key)
                                                                    .filter((k) =>
                                                                        k === x.key
                                                                            ? e.target.checked
                                                                            : flag.keys.includes(k),
                                                                    ),
                                                            },
                                                        })
                                                    }
                                                />
                                                {bi(x.label, lang)}
                                            </label>
                                        ))}
                                    </fieldset>
                                    {angka({ name: p.wb.flag.max, hint: "" }, flag.max, 0, 9, (max) =>
                                        ubah({ flag: { ...flag, max } }),
                                    )}
                                </>
                            )}
                        </div>
                    )}
                </AturDialog>
            )}
            {buka === "catatan" && (
                <AturDialog {...bersama} judul={a.catatan} sub={p.wb.tags.hint} lebar kunci={["tags"]}>
                    {(x, ubah) => {
                        const g = x.tags ?? { ...IV_DEFAULT.wawancara.tags!, red: [], plus: [] },
                            ada = [...g.red, ...g.plus].map((y) => y.key);
                        return (
                            <div className="pan-atur">
                                {(["red", "plus"] as const).map((k) => (
                                    <div key={k} className="fld">
                                        <span>{p.wb.tags[k]}</span>
                                        <DwiBahasa
                                            lang={lang}
                                            nama={p.wb.tags[k]}
                                            nilai={g[k]}
                                            ubah={(n) => ubah({ tags: { ...g, [k]: n } })}
                                            baru={() => ({ key: idBaru("t", ada), label: { id: "", en: "" } })}
                                            tambah={a.tambah}
                                            panjang={80}
                                        />
                                    </div>
                                ))}
                                <div className="pan-angka">
                                    {angka(p.wb.many, g.many, 1, 20, (many) => ubah({ tags: { ...g, many } }))}
                                    {angka(p.wb.jago, g.jago, 1, 20, (jago) => ubah({ tags: { ...g, jago } }))}
                                </div>
                            </div>
                        );
                    }}
                </AturDialog>
            )}
            {DAFTAR.map(
                (k) =>
                    buka === k && (
                        <AturDialog key={k} {...bersama} judul={judul[k][0]} sub={judul[k][1]} lebar kunci={[k]}>
                            {(x: Pick<IvTemplate, Daftar>, ubah) => (
                                <DwiBahasa<Bi>
                                    lang={lang}
                                    nama={judul[k][0]}
                                    nilai={x[k]}
                                    ubah={(n) => ubah({ [k]: n })}
                                    baru={() => ({ id: "", en: "" })}
                                    tambah={a.tambah}
                                />
                            )}
                        </AturDialog>
                    ),
            )}
            {buka === "video" && (
                <AturDialog {...bersama} judul={a.video} kunci={["video"]}>
                    {({ video }, ubah) => (
                        <div className="pan-angka">
                            {saklar({ name: a.videoMinta }, video !== null, (on) =>
                                ubah({ video: on ? IV_DEFAULT.wawancara.video : null }),
                            )}
                            {video !== null &&
                                angka(
                                    { name: a.videoMenit, hint: a.videoMenitIsi },
                                    video,
                                    0,
                                    1440,
                                    (n) => ubah({ video: n }),
                                    { step: 15 },
                                )}
                        </div>
                    )}
                </AturDialog>
            )}
            {(buka === "baru" || (buka && typeof buka === "object")) && (
                <ParameterDialog lang={lang} t={f} param={buka === "baru" ? null : buka} segar={segar} tutup={tutup} />
            )}
        </SettingsPage>
    );
}
