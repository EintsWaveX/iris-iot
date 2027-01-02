/** What registration uses: the Kode CaAs of each jurusan, the links on the Rekrutmen page, the batches and the target. */
import { useState } from "react";
import { PlusIcon, TrashIcon } from "@phosphor-icons/react";
import type { Lang } from "../../../../lib/language";
import { isFail, recPost, ubahSetelan, useRecCandidates } from "../../../../lib/recruitment/client";
import { DIGIT_MAX, DIGIT_MIN, KODE_CAAS_DEF, type KodeCaas } from "../../../../lib/recruitment/caas-code";
import {
    PENDAFTARAN_DEF,
    TARGET_MAKS,
    cekTautan,
    type PendaftaranSetting,
} from "../../../../lib/recruitment/registration";
import type { AccountCodesResponse, SettingsResponse } from "../../../../lib/recruitment/types";
import type { RecFail } from "../../../../lib/recruitment/client";
import Field from "../../../ui/Field";
import Stepper from "../../../ui/Stepper";
import SaveBar from "../../../ui/SaveBar";
import { bilang } from "../jadwal/bantu";
import { PK } from "./panitiaKata";

type Baris = KodeCaas["jurusan"][number] & { id: string; baru?: true };
type Form = Omit<PendaftaranSetting, "target"> & { target: string };
/** What is being changed, with the value it was made from. */
export interface DrafDaftar {
    kode?: { awal: KodeCaas; digit: number; baris: Baris[] };
    form?: { awal: PendaftaranSetting; isi: Form };
}

const baris = (k: KodeCaas): Baris[] => k.jurusan.map((j) => ({ ...j, id: j.prodi }));
const jadiForm = (s: PendaftaranSetting): Form => ({ ...s, target: String(s.target) });
const sama = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);

/** Only what was changed here goes over what stands now, so a colleague's other jurusan stays. */
function gabung(kini: KodeCaas, d: NonNullable<DrafDaftar["kode"]>): KodeCaas {
    const dulu = new Map(d.awal.jurusan.map((j) => [j.prodi, j])),
        punya = new Map(d.baris.filter((b) => !b.baru).map((b) => [b.prodi, b]));
    const inti = ({ prodi, huruf, nama }: Baris) => ({ prodi, huruf, nama: nama.trim() });
    return {
        digit: d.digit === d.awal.digit ? kini.digit : d.digit,
        jurusan: [
            ...kini.jurusan.flatMap((j) => {
                const lama = dulu.get(j.prodi),
                    b = punya.get(j.prodi);
                return !lama
                    ? [j]
                    : !b
                      ? []
                      : sama(inti(b), { prodi: lama.prodi, huruf: lama.huruf, nama: lama.nama })
                        ? [j]
                        : [inti(b)];
            }),
            ...d.baris.filter((b) => b.baru).map(inti),
        ],
    };
}

export default function Daftar({
    lang,
    data,
    ubah,
    refresh,
    draf,
    setDraf,
    lihatCaas,
}: {
    lang: Lang;
    data: SettingsResponse;
    ubah(f: (d: SettingsResponse) => SettingsResponse): void;
    refresh(): void;
    draf: DrafDaftar;
    setDraf(f: (d: DrafDaftar) => DrafDaftar): void;
    lihatCaas: boolean;
}) {
    const t = PK[lang].daftar,
        s = t.salah;
    const ambil = (key: string) => data.settings.find((x) => x.key === key);
    const kode = (ambil("kodeCaas")?.value as KodeCaas | undefined) ?? KODE_CAAS_DEF,
        form = (ambil("pendaftaran")?.value as PendaftaranSetting | undefined) ?? PENDAFTARAN_DEF;
    const boleh = ambil("kodeCaas")?.canEdit === true;
    const cand = useRecCandidates(boleh && lihatCaas);
    const tanpa = cand.data?.candidates.filter((c) => !c.kode).length ?? 0;
    const [periksa, setPeriksa] = useState(false);
    const [sibuk, setSibuk] = useState(false);
    const [gagal, setGagal] = useState("");

    const dk = draf.kode ?? { awal: kode, digit: kode.digit, baris: baris(kode) };
    const df = draf.form ?? { awal: form, isi: jadiForm(form) };
    const tulisKode = (p: Partial<typeof dk>) => {
        const baru = { ...dk, ...p };
        setGagal("");
        setDraf((d) => ({
            ...d,
            kode: baru.digit === baru.awal.digit && sama(baru.baris, baris(baru.awal)) ? undefined : baru,
        }));
    };
    const tulisForm = (p: Partial<Form>) => {
        const isi = { ...df.isi, ...p };
        setGagal("");
        setDraf((d) => ({ ...d, form: sama(isi, jadiForm(df.awal)) ? undefined : { ...df, isi } }));
    };
    const tulisBaris = (id: string, p: Partial<Baris>) =>
        tulisKode({ baris: dk.baris.map((b) => (b.id === id ? { ...b, ...p } : b)) });

    const salahBaris = (b: Baris) => {
        const lain = dk.baris.filter((x) => x.id !== b.id);
        const huruf = lain.find((x) => x.huruf && x.huruf === b.huruf),
            prodi = lain.find((x) => x.prodi && x.prodi === b.prodi);
        return {
            huruf: !/^[A-Z]$/.test(b.huruf) ? s.huruf : huruf ? s.hurufSama(huruf.nama || t.baru) : undefined,
            prodi: !b.baru
                ? undefined
                : !/^[a-z0-9]{2,12}$/.test(b.prodi)
                  ? s.singkatan
                  : prodi
                    ? s.singkatanSama(prodi.nama || t.baru)
                    : undefined,
            nama: b.nama.trim() ? undefined : s.nama,
        };
    };
    const target = Number(df.isi.target);
    const salahForm = {
        formulir: cekTautan(df.isi.formulir) === null ? s.tautan : undefined,
        grupLine: cekTautan(df.isi.grupLine) === null ? s.tautan : undefined,
        target: Number.isInteger(target) && target >= 1 && target <= TARGET_MAKS ? undefined : s.target,
    };
    const kotor = !!(draf.kode || draf.form);
    const galat =
        (draf.kode && dk.baris.some((b) => Object.values(salahBaris(b)).some(Boolean))) ||
        (draf.form && Object.values(salahForm).some(Boolean));
    const lihat = <T extends object>(x: T): Partial<T> => (periksa && kotor ? x : {});

    const pesan = (r: RecFail) =>
        r.kode === "jurusan_dipakai"
            ? t.dipakai(String(r.nama), Number(r.n))
            : r.kode === "tanpa_hak"
              ? t.tanpaHak
              : r.kode === "edisi_ditutup"
                ? t.ditutup
                : t.gagal;
    /** What was saved shows at once; the list itself follows. */
    const tetapkan = (key: string, value: unknown) =>
        ubah((d) => ({ ...d, settings: d.settings.map((x) => (x.key === key ? { ...x, value } : x)) }));
    async function simpan() {
        setPeriksa(true);
        if (galat) return setGagal(t.periksa);
        setSibuk(true);
        let salah = "";
        if (draf.kode) {
            let nilai = kode;
            const r = await ubahSetelan("kodeCaas", (kini) => (nilai = gabung(kini ?? KODE_CAAS_DEF, dk)));
            if (isFail(r)) salah = pesan(r);
            else {
                tetapkan("kodeCaas", nilai);
                setDraf((d) => ({ ...d, kode: undefined }));
            }
        }
        if (draf.form) {
            let nilai = form;
            const isi: PendaftaranSetting = {
                ...df.isi,
                formulir: df.isi.formulir.trim(),
                grupLine: df.isi.grupLine.trim(),
                target,
            };
            const beda = Object.fromEntries(
                Object.entries(isi).filter(([k, v]) => v !== df.awal[k as keyof PendaftaranSetting]),
            );
            const r = await ubahSetelan("pendaftaran", (kini) => (nilai = { ...PENDAFTARAN_DEF, ...kini, ...beda }));
            if (isFail(r)) salah = pesan(r);
            else {
                tetapkan("pendaftaran", nilai);
                setDraf((d) => ({ ...d, form: undefined }));
            }
        }
        setSibuk(false);
        refresh();
        setGagal(salah);
        if (salah) return;
        setPeriksa(false);
        bilang(t.disimpan);
    }
    async function buatKode() {
        setSibuk(true);
        const r = await recPost<AccountCodesResponse>("account-codes", {});
        setSibuk(false);
        cand.refresh();
        if (isFail(r)) return bilang(pesan(r), "danger");
        if (r.tanpa.length) bilang(t.sisa(r.tanpa.length), "warn");
        else bilang(t.dibuat(r.dibuat));
    }

    const huruf = dk.baris[0]?.huruf || "E",
        nol = "0".repeat(dk.digit);
    const teks = (k: "formulir" | "grupLine", label: string) => (
        <Field label={label} error={lihat(salahForm)[k]}>
            <input
                name={k}
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                maxLength={300}
                placeholder="https://"
                readOnly={!boleh}
                value={df.isi[k]}
                onChange={(e) => tulisForm({ [k]: e.target.value })}
            />
        </Field>
    );
    const tahun = (k: "dari" | "sampai", label: string) => (
        <div className="ed__row" data-angkatan={k}>
            <span>
                <b>{label}</b>
            </span>
            {boleh ? (
                <Stepper
                    lang={lang}
                    value={df.isi[k]}
                    min={k === "dari" ? Math.max(2000, df.isi.sampai - 9) : df.isi.dari}
                    max={k === "dari" ? df.isi.sampai : Math.min(2100, df.isi.dari + 9)}
                    onChange={(v) => tulisForm({ [k]: v })}
                />
            ) : (
                <b>{df.isi[k]}</b>
            )}
        </div>
    );

    return (
        <>
            <p className="small">{boleh ? t.lede : t.baca}</p>
            <div className="grid gap-5 items-start grid-cols-[minmax(0,1fr)] desktop:grid-cols-2">
                <section className="card" data-kartu="kode" aria-labelledby="df-kode">
                    <div className="card__head">
                        <h2 id="df-kode">{t.kode}</h2>
                        <p className="small">{t.kodeIsi}</p>
                    </div>
                    {tanpa > 0 && (
                        <div className="gbanner gbanner--warn" data-tanpa="">
                            <p>{t.tanpa(tanpa)}</p>
                            <button
                                type="button"
                                className="btn btn--small"
                                disabled={sibuk || !!draf.kode}
                                onClick={() => void buatKode()}
                            >
                                {t.buat}
                            </button>
                        </div>
                    )}
                    <ul className="pan-dfbaris">
                        {dk.baris.map((b) => {
                            const g = lihat(salahBaris(b));
                            return (
                                <li key={b.id} data-jurusan={b.baru ? b.id : b.prodi}>
                                    <Field label={t.huruf} error={g.huruf}>
                                        <input
                                            name="huruf"
                                            maxLength={1}
                                            autoComplete="off"
                                            autoCapitalize="characters"
                                            spellCheck={false}
                                            readOnly={!boleh}
                                            value={b.huruf}
                                            onChange={(e) => tulisBaris(b.id, { huruf: e.target.value.toUpperCase() })}
                                        />
                                    </Field>
                                    <Field label={t.singkatan} error={g.prodi}>
                                        <input
                                            name="singkatan"
                                            maxLength={12}
                                            autoComplete="off"
                                            autoCapitalize="characters"
                                            spellCheck={false}
                                            readOnly={!boleh || !b.baru}
                                            value={b.prodi.toUpperCase()}
                                            onChange={(e) =>
                                                tulisBaris(b.id, { prodi: e.target.value.trim().toLowerCase() })
                                            }
                                        />
                                    </Field>
                                    <Field label={t.jurusan} error={g.nama}>
                                        <input
                                            name="nama"
                                            maxLength={60}
                                            autoComplete="off"
                                            readOnly={!boleh}
                                            value={b.nama}
                                            onChange={(e) => tulisBaris(b.id, { nama: e.target.value })}
                                        />
                                    </Field>
                                    {boleh && (
                                        <button
                                            type="button"
                                            className="icon-btn"
                                            data-buang=""
                                            aria-label={t.buang(b.nama || t.baru)}
                                            title={t.buang(b.nama || t.baru)}
                                            disabled={sibuk || dk.baris.length === 1}
                                            onClick={() => tulisKode({ baris: dk.baris.filter((x) => x.id !== b.id) })}
                                        >
                                            <TrashIcon aria-hidden="true" />
                                        </button>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                    {boleh && dk.baris.length < 12 && (
                        <button
                            type="button"
                            className="btn justify-self-start"
                            onClick={() => {
                                setPeriksa(false);
                                tulisKode({
                                    baris: [
                                        ...dk.baris,
                                        { id: `baru-${Date.now()}`, prodi: "", huruf: "", nama: "", baru: true },
                                    ],
                                });
                            }}
                        >
                            <PlusIcon aria-hidden="true" />
                            {t.tambah}
                        </button>
                    )}
                    <div className="pan-angka">
                        <div className="ed__row">
                            <span>
                                <b>{t.digit}</b>
                                <span className="small" data-contoh="">
                                    {t.contoh(huruf + nol, huruf + "9".repeat(dk.digit), 10 ** dk.digit)}
                                </span>
                            </span>
                            {boleh ? (
                                <Stepper
                                    lang={lang}
                                    value={dk.digit}
                                    min={DIGIT_MIN}
                                    max={DIGIT_MAX}
                                    onChange={(digit) => tulisKode({ digit })}
                                />
                            ) : (
                                <b>{dk.digit}</b>
                            )}
                        </div>
                    </div>
                </section>
                <section className="card" data-kartu="form" aria-labelledby="df-form">
                    <div className="card__head">
                        <h2 id="df-form">{t.formulir}</h2>
                        <p className="small">{t.formulirIsi}</p>
                    </div>
                    {teks("formulir", t.tautan)}
                    {teks("grupLine", t.grup)}
                    <div className="pan-angka">
                        {tahun("dari", t.dari)}
                        {tahun("sampai", t.sampai)}
                    </div>
                    <Field label={t.target} hint={t.targetIsi} error={lihat(salahForm).target}>
                        <input
                            name="target"
                            className="pan-dftarget"
                            inputMode="numeric"
                            maxLength={4}
                            autoComplete="off"
                            readOnly={!boleh}
                            value={df.isi.target}
                            onChange={(e) => tulisForm({ target: e.target.value.replace(/\D/g, "") })}
                        />
                    </Field>
                </section>
            </div>
            {kotor && (
                <SaveBar
                    busy={sibuk}
                    discard={t.buangSemua}
                    onDiscard={() => (setGagal(""), setPeriksa(false), setDraf(() => ({})))}
                    save={t.simpan}
                    onSave={() => void simpan()}
                >
                    {gagal ? (
                        <span className="fld__error" role="alert">
                            {gagal}
                        </span>
                    ) : (
                        t.belum
                    )}
                </SaveBar>
            )}
        </>
    );
}
