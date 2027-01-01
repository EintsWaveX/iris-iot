/** The filters of one tab: only what that tab obeys, so no filter stands above a list that ignores it. */
import { useEffect, useState } from "react";
import { tanggalPanjang } from "../../../lib/app";
import type { Kelas } from "../../../lib/kelas";
import { kelasLabel, modulLabel } from "../../../lib/labels";
import { SLOT_MULAI } from "../../../lib/jadwal";
import {
    isiTampilan,
    jumlahSaringan,
    TAMPILAN,
    tampilanKini,
    terapkan,
    type FilterLaporan,
} from "../../../lib/laporan";
import Field from "../../v2/Field";
import Menu, { Baris } from "./Menu";
import type { Ctx } from "./umum";

const PRESET = ["7", "30", "sem", "all"] as const;

interface Props {
    f: FilterLaporan;
    setF(f: FilterLaporan): void;
    hariIni: string;
    c: Ctx;
}

function Rentang({ f, setF, hariIni, c }: Props) {
    const { t, l, lang } = c;
    const kini = terapkan(f, hariIni);
    const [dari, setDari] = useState("");
    const [sampai, setSampai] = useState("");
    useEffect(() => {
        setDari(kini.dari ?? "");
        setSampai(kini.sampai ?? hariIni);
    }, [kini.dari, kini.sampai, hariIni]);
    const label =
        f.preset === "custom"
            ? t.rangeTip(tanggalPanjang(kini.dari!, lang), tanggalPanjang(kini.sampai!, lang))
            : t.presets[f.preset];
    return (
        <Menu label={l.range} value={label} set={f.preset !== "sem"}>
            {(tutup) => (
                <>
                    {PRESET.map((p) => (
                        <Baris
                            key={p}
                            on={f.preset === p}
                            onClick={() => {
                                setF({ ...f, preset: p, dari: null, sampai: null });
                                tutup();
                            }}
                        >
                            {t.presets[p]}
                        </Baris>
                    ))}
                    <form
                        className="menu11__form"
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (!dari || !sampai) return;
                            setF({ ...f, preset: "custom", dari, sampai });
                            tutup();
                        }}
                    >
                        <Field label={t.from}>
                            <input type="date" max={hariIni} value={dari} onChange={(e) => setDari(e.target.value)} />
                        </Field>
                        <Field label={t.to}>
                            <input
                                type="date"
                                max={hariIni}
                                value={sampai}
                                onChange={(e) => setSampai(e.target.value)}
                            />
                        </Field>
                        <button type="submit" className="btn btn--small" disabled={!dari || !sampai}>
                            {t.useRange}
                        </button>
                    </form>
                </>
            )}
        </Menu>
    );
}

/** One filter with a fixed list of choices, "all" first. */
function Pilih<V extends string | number>(p: {
    label: string;
    semua: string;
    isi: readonly [V, string][];
    v: V | "all";
    onPick(v: V | "all"): void;
}) {
    return (
        <Menu label={p.label} value={p.isi.find(([v]) => v === p.v)?.[1] ?? p.semua} set={p.v !== "all"}>
            {(tutup) =>
                ([["all", p.semua], ...p.isi] as [V | "all", string][]).map(([v, teks]) => (
                    <Baris
                        key={v}
                        on={p.v === v}
                        onClick={() => {
                            p.onPick(v);
                            tutup();
                        }}
                    >
                        {teks}
                    </Baris>
                ))
            }
        </Menu>
    );
}

function PilihAsisten({ f, setF, c }: Omit<Props, "hariIni">) {
    const orang = [...c.dir.byNim.values()].sort((a, b) => a.nama.localeCompare(b.nama));
    return (
        <Field label={c.t.asisten}>
            <select value={f.asisten} onChange={(e) => setF({ ...f, asisten: e.target.value })}>
                <option value="all">{c.t.allAsisten}</option>
                {orang.map((o) => (
                    <option key={o.nim} value={o.nim}>
                        {c.dir.nama(o.nim)}
                    </option>
                ))}
            </select>
        </Field>
    );
}

/** Audit obeys the dates and the person, nothing else. */
export function SaringanAudit(p: Props) {
    const { f, setF, c } = p;
    return (
        <div className="fbar11" role="group" aria-label={c.l.filters}>
            <Rentang {...p} />
            <Menu
                label={c.t.asisten}
                value={f.asisten === "all" ? c.t.allAsisten : c.dir.nama(f.asisten)}
                set={f.asisten !== "all"}
                lebar
            >
                {() => (
                    <div className="menu11__form">
                        <PilihAsisten f={f} setF={setF} c={c} />
                    </div>
                )}
            </Menu>
        </div>
    );
}

export default function Saringan(p: Props) {
    const { f, setF, c } = p;
    const { t, l, lang } = c;
    const view = tampilanKini(f, c.me);
    const lain = [f.slot !== "all", f.asisten !== "all", f.tot].filter(Boolean).length;
    const n = jumlahSaringan(f, f.tot);
    return (
        <div className="fbar11" role="group" aria-label={l.filters}>
            <Rentang {...p} />
            <Pilih
                label={t.modul}
                semua={t.allModul}
                v={f.modul}
                isi={[1, 2, 3, 4].map((m) => [m, modulLabel(m, lang)] as [number, string])}
                onPick={(modul) => setF({ ...f, modul })}
            />
            <Pilih
                label={t.status}
                semua={t.allStatus}
                v={f.status}
                isi={(["lengkap", "kurang", "jalan"] as const).map((s) => [s, t.st[s]] as [typeof s, string])}
                onPick={(status) => setF({ ...f, status })}
            />
            <Pilih
                label={t.kelas}
                semua={t.allKelas}
                v={f.kelas}
                isi={(["reguler", "internasional"] as Kelas[]).map((k) => [k, kelasLabel(k, lang)] as [Kelas, string])}
                onPick={(kelas) => setF({ ...f, kelas })}
            />
            <Menu label={l.more} value={l.moreOn(lain)} set={lain > 0} lebar>
                {() => (
                    <div className="menu11__form">
                        <PilihAsisten f={f} setF={setF} c={c} />
                        <Field label={t.slot}>
                            <select
                                value={f.slot}
                                onChange={(e) =>
                                    setF({ ...f, slot: e.target.value === "all" ? "all" : Number(e.target.value) })
                                }
                            >
                                <option value="all">{t.allSlot}</option>
                                {[1, 2, 3, 4].map((s) => (
                                    <option key={s} value={s}>
                                        {t.slotN(s, SLOT_MULAI[s])}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field label={t.sumber}>
                            <select
                                value={f.tot ? "tot" : "asli"}
                                onChange={(e) => setF({ ...f, tot: e.target.value === "tot" })}
                            >
                                <option value="asli">{t.sumberAsli}</option>
                                <option value="tot">{t.sumberTot}</option>
                            </select>
                        </Field>
                    </div>
                )}
            </Menu>
            <Menu label={t.views} value={view ? t.view[view] : l.noView} set={view !== ""}>
                {(tutup) =>
                    (["", ...TAMPILAN] as const).map((v) => (
                        <Baris
                            key={v}
                            on={view === v}
                            onClick={() => {
                                setF(isiTampilan(v, f, c.me));
                                tutup();
                            }}
                        >
                            {v ? t.view[v] : l.noView}
                        </Baris>
                    ))
                }
            </Menu>
            {n > 0 && (
                <button type="button" className="btn btn--ghost" onClick={() => setF(isiTampilan("", f, c.me))}>
                    {t.clear(n)}
                </button>
            )}
        </div>
    );
}
