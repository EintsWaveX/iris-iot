/** The rules of Mengajar: the rows of the rubric, and every number, name and list behind the sheet, the session and the arrival. */
import { useState, type ReactNode } from "react";
import { PlusIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../../../lib/language";
import { idBaru, IV_DEFAULT, PARAMS_MAX, type IvParam } from "../../../../../../lib/recruitment/interview/interview";
import type { VarianSetting } from "../../../../../../lib/recruitment/interview/teaching";
import Field from "../../../../../ui/Field";
import Stepper from "../../../../../ui/Stepper";
import { bi } from "../../ivStrings";
import { TP } from "../../templateStrings";
import AturDialog from "../../wawancara/aturan/AturDialog";
import ParameterDialog from "../../wawancara/aturan/ParameterDialog";
import DwiBahasa, { tukar } from "../../wawancara/DwiBahasa";
import { ubahForm, type Form } from "../../wawancara/form";
import { FK } from "../../wawancara/formKata";
import { AK } from "./aturKata";
import DuaIsian from "./DuaIsian";
import NumberRow from "../../../../../ui/NumberRow";
import Switch from "../../../../../ui/Switch";
import SettingsPage, { OrderedRow, RuleCard, SettingRow, useQueue } from "../../../SettingsPage";
import { isFail, ubahSetelan } from "../../../../../../lib/recruitment/client";
import { VARIAN_MAX } from "../../../../../../lib/recruitment/interview/teaching";
import { bilang } from "../../../jadwal/bantu";
import SetelanDialog from "../../../SetelanDialog";
import { LK } from "../lembar/lembarKata";

/** What is different in the code of each variant letter: an answer key, kept apart from the form. */
const BASI = new Error("basi");

function VarianDialog({
    lang,
    huruf,
    isi: mula,
    segar,
    tutup,
}: {
    lang: Lang;
    huruf: string;
    isi: VarianSetting["isi"];
    segar(): void;
    tutup(): void;
}) {
    const t = FK[lang],
        a = AK[lang],
        [awal] = useState(mula),
        [isi, setIsi] = useState(mula);
    const beda = [...huruf].filter((h) => (isi[h] ?? "").trim() !== (awal[h] ?? ""));
    async function kirim() {
        try {
            const r = await ubahSetelan("varian", (kini) => {
                const lama = kini?.isi ?? {};
                // Another letter of a colleague stays; the same one is theirs.
                if (beda.some((h) => (lama[h] ?? "") !== (awal[h] ?? ""))) throw BASI;
                return { isi: { ...lama, ...Object.fromEntries(beda.map((h) => [h, isi[h] ?? ""])) } };
            });
            if (isFail(r)) return false;
        } catch (e) {
            if (e === BASI) return t.basi;
            throw e;
        }
        segar();
        bilang(t.disimpan);
        return true;
    }
    return (
        <SetelanDialog
            lang={lang}
            title={a.isiVarian}
            sub={a.isiVarianSub}
            size="wide"
            kotor={beda.length > 0}
            kirim={kirim}
            onClose={tutup}
        >
            <div className="pan-soaliv pan-mgkode">
                {[...huruf].map((h) => (
                    <Field key={h} label={`${LK[lang].varian} ${h}`}>
                        <textarea
                            rows={4}
                            maxLength={VARIAN_MAX}
                            spellCheck={false}
                            value={isi[h] ?? ""}
                            onChange={(e) => setIsi({ ...isi, [h]: e.target.value })}
                        />
                    </Field>
                ))}
            </div>
        </SetelanDialog>
    );
}

const M = "mengajar";
const KOSONG = { id: "", en: "" };
const jam = (n: number) => `${String(n).padStart(2, "0")}.00`;
/** Jobs the web itself knows: the holder of the QR screen and whoever may stand in. */
const BERTUGAS = ["pj_luar", "pj_dalam"];
const DAFTAR = ["siap", "tugasLuar", "tugasDalam"] as const;
type Buka =
    | "waktu"
    | "rencana"
    | "datang"
    | "izin"
    | "hasil"
    | "skor"
    | "kalimat"
    | "aturan"
    | "peran"
    | "huruf"
    | "varian"
    | "kelompok"
    | "baru"
    | (typeof DAFTAR)[number];

export default function Aturan({ lang, form }: { lang: Lang; form: Form }) {
    const f = form.t!,
        ajar = f.ajar!,
        { bisa, segar } = form,
        t = FK[lang],
        a = AK[lang],
        u = t.atur,
        p = TP[lang];
    const [buka, setBuka] = useState<Buka | IvParam | null>(null);
    const ubahUrut = useQueue(lang, segar);
    const tutup = () => setBuka(null),
        bersama = { lang, t: f, segar, tutup };
    const varian = (form.semua?.find((x) => x.key === "varian")?.value as VarianSetting | undefined)?.isi ?? {};
    const namaPeran = (k: string) => bi(ajar.peran.find((x) => x.key === k)?.label ?? KOSONG, lang);
    const nama: Record<(typeof DAFTAR)[number], string> = {
        siap: u.siap,
        tugasLuar: a.tugas(namaPeran("pj_luar")),
        tugasDalam: a.tugas(namaPeran("pj_dalam")),
    };

    const baris = (k: Buka, judul: string, isi: string) => (
        <SettingRow key={k} lang={lang} name={judul} value={isi} onEdit={bisa ? () => setBuka(k) : undefined} />
    );
    const angka = (
        name: string,
        hint: string,
        value: number,
        min: number,
        max: number,
        onChange: (n: number) => void,
        x: { step?: number; fmt?(n: number): string } = {},
    ) => <NumberRow lang={lang} name={name} hint={hint} value={value} min={min} max={max} onChange={onChange} {...x} />;
    const saklar = (judul: string, bantu: string, on: boolean, ubah: (on: boolean) => void) => (
        <Switch checked={on} onChange={ubah}>
            <span>
                {judul}
                {bantu && <small>{bantu}</small>}
            </span>
        </Switch>
    );
    const isian = (judul: string, isi: ReactNode) => (
        <div className="fld col-span-full">
            <span>{judul}</span>
            {isi}
        </div>
    );
    /** One place up or down among the rows of its own group. */
    const geser = (key: string, arah: -1 | 1) =>
        ubahUrut(() =>
            ubahForm(M, (k) => {
                const i = k.params.findIndex((x) => x.key === key),
                    g = k.params[i]?.g;
                let j = i + arah;
                while (k.params[j] && k.params[j]!.g !== g) j += arah;
                return i < 0 || !k.params[j] ? null : { ...k, params: tukar(k.params, i, j) };
            }),
        );

    return (
        <SettingsPage
            lang={lang}
            settingKey={M}
            canReset={bisa && form.disesuaikan}
            resetBody={a.bawaanIsi}
            outdated={form.disesuaikan && f.rev < IV_DEFAULT.mengajar.rev}
            refresh={segar}
        >
            <div className="pan-atr__dua">
                <RuleCard
                    title={a.baris}
                    intro={a.barisIsi}
                    actions={
                        bisa && (
                            <span className="acts">
                                <button type="button" className="btn btn--small" onClick={() => setBuka("kelompok")}>
                                    {a.kelompok}
                                </button>
                                {f.params.length < PARAMS_MAX && (
                                    <button type="button" className="btn btn--small" onClick={() => setBuka("baru")}>
                                        <PlusIcon aria-hidden="true" />
                                        {a.barisTambah}
                                    </button>
                                )}
                            </span>
                        )
                    }
                >
                    {ajar.rubrik.map((g) => (
                        <div key={g.key} className="pan-atr__kel">
                            <h4>{bi(g.label, lang)}</h4>
                            <ul className="pan-baris pan-atr__par">
                                {f.params
                                    .filter((x) => x.g === g.key)
                                    .map((x, i, isi) => (
                                        <OrderedRow
                                            key={x.key}
                                            lang={lang}
                                            name={bi(x.label, lang)}
                                            index={i}
                                            count={isi.length}
                                            onMove={bisa ? (arah) => geser(x.key, arah) : undefined}
                                            onEdit={() => setBuka(x)}
                                        />
                                    ))}
                            </ul>
                        </div>
                    ))}
                </RuleCard>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
                    <RuleCard title={a.kLembar}>
                        <ul className="pan-baris">
                            {baris(
                                "skor",
                                a.skor,
                                a.skorIsi(ajar.wajibNilai, bi(f.levels[0]!, lang), bi(f.levels.at(-1)!, lang)),
                            )}
                            {baris("hasil", a.hasil, ajar.hasil.map((x) => bi(x, lang)).join(", "))}
                            {baris(
                                "kalimat",
                                a.kalimat,
                                a.kalimatIsi([ajar.catatanKedua, ajar.pesan].filter((x) => x.id).length),
                            )}
                            {baris("aturan", a.aturan, t.berapa(ajar.aturan.length))}
                        </ul>
                    </RuleCard>
                    <RuleCard title={a.kWaktu}>
                        <ul className="pan-baris">
                            {baris("waktu", a.waktu, a.waktuIsi(f.minutes))}
                            {baris(
                                "rencana",
                                a.rencana,
                                ajar.rencana.map((x) => `${bi(x.label, lang)} ${x.menit}`).join(", ") || t.berapa(0),
                            )}
                            {baris("datang", a.datang, a.datangIsi(ajar.datang, f.late))}
                            {baris("izin", a.izin, a.izinIsi(f.excuse, ajar.alasan.length, ajar.bukti))}
                        </ul>
                    </RuleCard>
                    <RuleCard title={a.kSesi}>
                        <ul className="pan-baris">
                            {baris(
                                "peran",
                                a.peran,
                                a.peranIsi(
                                    f.per,
                                    ajar.peran
                                        .filter((x) => x.n)
                                        .map((x) => `${x.n} ${bi(x.label, lang)}`)
                                        .join(", "),
                                ),
                            )}
                            {baris("huruf", a.huruf, a.hurufIsi(ajar.varian, ajar.acak))}
                            {bisa &&
                                baris(
                                    "varian",
                                    a.isiVarian,
                                    a.isiVarianAda(
                                        [...ajar.varian].filter((h) => varian[h]).length,
                                        ajar.varian.length,
                                    ),
                                )}
                            {DAFTAR.map((k) => baris(k, nama[k], t.berapa(f[k].length)))}
                        </ul>
                    </RuleCard>
                </div>
            </div>
            {buka === "waktu" && (
                <AturDialog {...bersama} judul={a.waktu} kunci={["minutes", "maxMinutes"]}>
                    {(x, ubah) => (
                        <div className="pan-angka">
                            {angka(
                                a.waktu,
                                a.waktuBantu,
                                x.minutes,
                                5,
                                600,
                                (minutes) => ubah({ minutes, maxMinutes: Math.max(minutes, x.maxMinutes) }),
                                { step: 5 },
                            )}
                        </div>
                    )}
                </AturDialog>
            )}
            {buka === "rencana" && (
                <AturDialog {...bersama} lebar judul={a.rencana} sub={a.rencanaSub} kunci={["rencana"]}>
                    {(x, ubah) => (
                        <DwiBahasa
                            lang={lang}
                            nama={a.rencana}
                            nilai={x.rencana}
                            ubah={(rencana) => ubah({ rencana })}
                            baru={() => ({ label: KOSONG, menit: 10 })}
                            tambah={a.rencanaTambah}
                            panjang={80}
                            maks={8}
                            lain={(y, ganti) => (
                                <Stepper
                                    lang={lang}
                                    value={y.menit}
                                    min={1}
                                    max={600}
                                    unit={a.menit}
                                    onChange={(menit) => ganti({ menit })}
                                />
                            )}
                        />
                    )}
                </AturDialog>
            )}
            {buka === "datang" && (
                <AturDialog {...bersama} judul={a.datang} kunci={["datang", "late"]}>
                    {(x, ubah) => (
                        <div className="pan-angka">
                            {angka(a.datangAwal, a.datangAwalIsi, x.datang, 0, 240, (datang) => ubah({ datang }), {
                                step: 5,
                            })}
                            {angka(a.toleransi, a.toleransiIsi, x.late, 0, 120, (late) => ubah({ late }))}
                        </div>
                    )}
                </AturDialog>
            )}
            {buka === "izin" && (
                <AturDialog
                    {...bersama}
                    lebar
                    judul={a.izin}
                    kunci={["excuse", "bukti", "alasan", "makeupDays", "makeupHour"]}
                >
                    {(x, ubah) => (
                        <div className="pan-angka">
                            {angka(p.excuse.name, p.excuse.hint, x.excuse, 0, 1440, (excuse) => ubah({ excuse }), {
                                step: 5,
                            })}
                            {angka(p.makeupDays.name, p.makeupDays.hint, x.makeupDays, 0, 14, (makeupDays) =>
                                ubah({ makeupDays }),
                            )}
                            {angka(
                                p.makeupHour.name,
                                p.makeupHour.hint,
                                x.makeupHour,
                                0,
                                23,
                                (makeupHour) => ubah({ makeupHour }),
                                { fmt: jam },
                            )}
                            {saklar(a.bukti, "", x.bukti, (bukti) => ubah({ bukti }))}
                            {isian(
                                a.alasan,
                                <DwiBahasa
                                    lang={lang}
                                    nama={a.alasan}
                                    nilai={x.alasan}
                                    ubah={(alasan) => ubah({ alasan })}
                                    baru={() => ({
                                        key: idBaru(
                                            "a",
                                            x.alasan.map((y) => y.key),
                                        ),
                                        label: KOSONG,
                                    })}
                                    tambah={a.alasanTambah}
                                    panjang={60}
                                    maks={12}
                                />,
                            )}
                        </div>
                    )}
                </AturDialog>
            )}
            {buka === "hasil" && (
                <AturDialog {...bersama} lebar judul={a.hasil} sub={a.hasilSub} kunci={["hasil"]}>
                    {(x, ubah) => (
                        <div className="pan-soaliv">
                            {x.hasil.map((y, i) => (
                                <DuaIsian
                                    key={i}
                                    lang={lang}
                                    label={a.hasilNama[i]!}
                                    nilai={y}
                                    ubah={(n) =>
                                        ubah({ hasil: x.hasil.map((z, k) => (k === i ? n : z)) as typeof x.hasil })
                                    }
                                    maks={40}
                                    baris={1}
                                />
                            ))}
                        </div>
                    )}
                </AturDialog>
            )}
            {buka === "skor" && (
                <AturDialog {...bersama} lebar judul={a.skor} kunci={["wajibNilai", "levels"]}>
                    {(x, ubah) => (
                        <div className="pan-angka">
                            {saklar(a.wajib, a.wajibIsi, x.wajibNilai, (wajibNilai) => ubah({ wajibNilai }))}
                            {isian(
                                a.tingkat,
                                <DwiBahasa
                                    lang={lang}
                                    nama={a.tingkat}
                                    nilai={x.levels}
                                    ubah={(levels) => ubah({ levels })}
                                    tetap
                                    panjang={40}
                                />,
                            )}
                        </div>
                    )}
                </AturDialog>
            )}
            {buka === "kalimat" && (
                <AturDialog
                    {...bersama}
                    lebar
                    judul={a.kalimat}
                    kunci={["catatanKedua", "pesan"]}
                    salah={`${t.dua} ${a.grup.satuBahasa}`}
                >
                    {(x, ubah) => (
                        <div className="pan-soaliv">
                            <DuaIsian
                                lang={lang}
                                label={a.atasKedua}
                                nilai={x.catatanKedua}
                                ubah={(catatanKedua) => ubah({ catatanKedua })}
                                maks={400}
                            />
                            <DuaIsian
                                lang={lang}
                                label={a.bawahHasil}
                                nilai={x.pesan}
                                ubah={(pesan) => ubah({ pesan })}
                                maks={400}
                            />
                        </div>
                    )}
                </AturDialog>
            )}
            {buka === "aturan" && (
                <AturDialog {...bersama} lebar judul={a.aturan} sub={a.aturanSub} kunci={["aturan"]}>
                    {(x, ubah) => (
                        <DwiBahasa
                            lang={lang}
                            nama={a.aturan}
                            nilai={x.aturan}
                            ubah={(aturan) => ubah({ aturan })}
                            baru={() => KOSONG}
                            tambah={a.aturanTambah}
                            panjang={600}
                            maks={40}
                        />
                    )}
                </AturDialog>
            )}
            {buka === "peran" && (
                <AturDialog
                    {...bersama}
                    lebar
                    judul={a.peran}
                    sub={a.peranSub(namaPeran("pj_luar"), namaPeran("pj_dalam"))}
                    kunci={["per", "peran"]}
                >
                    {(x, ubah) => (
                        <div className="pan-angka">
                            {angka(a.penguji, a.pengujiIsi, x.per, 1, 8, (per) => ubah({ per }))}
                            {isian(
                                a.peranTiap,
                                <DwiBahasa
                                    lang={lang}
                                    nama={a.peranTiap}
                                    nilai={x.peran}
                                    ubah={(peran) => ubah({ peran })}
                                    baru={() => ({
                                        key: idBaru(
                                            "r",
                                            x.peran.map((y) => y.key),
                                        ),
                                        label: KOSONG,
                                        n: 1,
                                    })}
                                    tambah={a.peranTambah}
                                    panjang={40}
                                    maks={8}
                                    tahan={(y) => (BERTUGAS.includes(y.key) ? a.peranTetap : undefined)}
                                    lain={(y, ganti) => (
                                        <Stepper
                                            lang={lang}
                                            value={y.n}
                                            min={0}
                                            max={10}
                                            onChange={(n) => ganti({ n })}
                                        />
                                    )}
                                />,
                            )}
                        </div>
                    )}
                </AturDialog>
            )}
            {buka === "huruf" && (
                <AturDialog {...bersama} judul={a.huruf} kunci={["varian", "acak"]} salah={a.hurufKosong}>
                    {(x, ubah) => (
                        <div className="pan-angka">
                            <Field label={a.hurufLabel} hint={a.hurufBantu}>
                                <input
                                    maxLength={52}
                                    autoCapitalize="characters"
                                    autoComplete="off"
                                    value={x.varian}
                                    onChange={(e) =>
                                        ubah({
                                            varian: [
                                                ...new Set(e.target.value.toUpperCase().replace(/[^A-Z]/g, "")),
                                            ].join(""),
                                        })
                                    }
                                />
                            </Field>
                            {saklar(a.acak, a.acakIsi, x.acak, (acak) => ubah({ acak }))}
                        </div>
                    )}
                </AturDialog>
            )}
            {buka === "varian" && (
                <VarianDialog lang={lang} huruf={ajar.varian} isi={varian} segar={segar} tutup={tutup} />
            )}
            {buka === "kelompok" && (
                <AturDialog {...bersama} lebar judul={a.kelompok} sub={a.kelompokSub} kunci={["rubrik"]}>
                    {(x, ubah) => (
                        <DwiBahasa
                            lang={lang}
                            nama={a.kelompok}
                            nilai={x.rubrik}
                            ubah={(rubrik) => ubah({ rubrik })}
                            baru={() => ({
                                key: idBaru(
                                    "k",
                                    x.rubrik.map((y) => y.key),
                                ),
                                label: KOSONG,
                            })}
                            tambah={a.kelompokTambah}
                            panjang={80}
                            maks={8}
                            tahan={(y) => {
                                const n = f.params.filter((z) => z.g === y.key).length;
                                return n ? a.kelompokIsi(n) : undefined;
                            }}
                        />
                    )}
                </AturDialog>
            )}
            {DAFTAR.map(
                (k) =>
                    buka === k && (
                        <AturDialog key={k} {...bersama} lebar judul={nama[k]} sub={u.tugasIsi} kunci={[k]}>
                            {(x, ubah) => (
                                <DwiBahasa
                                    lang={lang}
                                    nama={nama[k]}
                                    nilai={x[k]}
                                    ubah={(n) => ubah({ [k]: n })}
                                    baru={() => KOSONG}
                                    tambah={u.tambah}
                                />
                            )}
                        </AturDialog>
                    ),
            )}
            {(buka === "baru" || (buka && typeof buka === "object")) && (
                <ParameterDialog lang={lang} t={f} param={buka === "baru" ? null : buka} segar={segar} tutup={tutup} />
            )}
        </SettingsPage>
    );
}
