/**
 * Tambah CaAs (mockup 14): what somebody wrote on another form, then their PDFs, then the code to send them. With `edit` it corrects a CaAs who
 * is already there: the first step alone, and the code stays.
 */
import { useState, type FormEvent } from "react";
import { CheckIcon, TrashIcon, UploadSimpleIcon } from "@phosphor-icons/react";
import { adaBelumSimpan, useTahanPergi } from "../../../../lib/belum-simpan";
import type { Lang } from "../../../../lib/kelas";
import { cekNama, cekNimOprec, NAMA_MAX } from "../../../../lib/recruitment/akun";
import { isFail, recPost, useRecCandidate, useRecEdition } from "../../../../lib/recruitment/client";
import { useDocRules } from "../../../../lib/recruitment/doc-rules";
import { PENDAFTARAN_DEF, daftarAngkatan } from "../../../../lib/recruitment/pendaftaran";
import { cekBiodataFormulir } from "../../../../lib/recruitment/validate";
import { PRODI, type Biodata, type CandidateAddResponse, type Prodi } from "../../../../lib/recruitment/types";
import BelumDisimpan from "../../../schedule/v2/BelumDisimpan";
import Dialog from "../../../v2/Dialog";
import Field from "../../../v2/Field";
import { PN } from "../panelStrings";
import { KodeBesar } from "./KodeCaas";
import { LACI } from "./laciStrings";
import { useUnggah } from "./UnggahBerkas";

type Medan = "nama" | "nim" | "angkatan" | "prodi" | "kelas" | "phone" | "lineId" | "mkIot" | "praktikumIot";
type Isian = Record<Medan, string>;
const URUT: Medan[] = ["nama", "nim", "angkatan", "prodi", "kelas", "phone", "lineId", "mkIot", "praktikumIot"];

/** TT-49- for Telekomunikasi 2025: the class code's first two parts. */
const awalanKelas = (prodi: string, angkatan: string) =>
    prodi && angkatan ? `${prodi.toUpperCase()}-${48 + Number(angkatan) - 2024}-` : "";
const yaTidak = (v: boolean | null | undefined) => (v === true ? "ya" : v === false ? "tidak" : "");
const benar = (v: string) => (v === "" ? null : v === "ya");

function isianDari(edit?: { nim: string; nama: string; biodata: Biodata | null }): Isian {
    const b = edit?.biodata;
    return {
        nama: edit?.nama ?? "",
        nim: edit?.nim ?? "",
        angkatan: b?.angkatan ? String(b.angkatan) : "",
        prodi: b?.prodi ?? "",
        kelas: b?.kelas ?? "",
        phone: b?.phone ?? "",
        lineId: b?.lineId ?? "",
        mkIot: yaTidak(b?.mkIot),
        praktikumIot: yaTidak(b?.praktikumIot),
    };
}

export default function FormCaas({
    lang,
    edit,
    onClose,
    onSaved,
}: {
    lang: Lang;
    edit?: { id: number; nim: string; nama: string; biodata: Biodata | null };
    onClose(): void;
    onSaved(): void;
}) {
    const t = PN[lang].tambah;
    const edisi = useRecEdition().data,
        punya = edit?.biodata?.angkatan;
    const angkatan = [
        ...new Set([...(punya ? [punya] : []), ...daftarAngkatan(edisi?.angkatan ?? PENDAFTARAN_DEF)]),
    ].sort();
    const jurusan = edisi?.jurusan ?? PRODI.map((prodi) => ({ prodi, nama: "" }));
    const [awal, setAwal] = useState(() => isianDari(edit));
    const [f, setF] = useState(awal);
    const [salah, setSalah] = useState<Partial<Isian>>({});
    const [gagal, setGagal] = useState<string | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const [baru, setBaru] = useState<CandidateAddResponse["candidate"] | null>(null);
    const [langkah, setLangkah] = useState(0);
    const [tanya, setTanya] = useState(false);
    const kotor = langkah === 0 && URUT.some((k) => f[k] !== awal[k]);
    useTahanPergi(kotor);

    const set = (p: Partial<Isian>) => setF((x) => ({ ...x, ...p }));
    // The class starts as the programme and batch; typing past it keeps what was typed.
    const pilih = (p: Partial<Isian>) =>
        setF((x) => {
            const n = { ...x, ...p };
            if (!x.kelas || x.kelas === awalanKelas(x.prodi, x.angkatan)) n.kelas = awalanKelas(n.prodi, n.angkatan);
            if (n.prodi !== "te") n.praktikumIot = "";
            return n;
        });
    const biodata = () => ({
        angkatan: f.angkatan ? Number(f.angkatan) : null,
        prodi: f.prodi as Prodi,
        kelas: f.kelas,
        phone: f.phone,
        lineId: f.lineId,
        mkIot: benar(f.mkIot),
        praktikumIot: benar(f.praktikumIot),
    });

    /** Every field that is wrong, not only the first. */
    function periksa() {
        const s: Partial<Isian> = {};
        if (!cekNama(f.nama)) s.nama = t.err.nama;
        if (!cekNimOprec(f.nim.trim())) s.nim = t.err.nim;
        const contoh: Record<string, unknown> = {
            angkatan: angkatan[0],
            prodi: f.prodi || jurusan[0]?.prodi,
            kelas: "x",
            phone: "081200000000",
            lineId: "x",
            mkIot: true,
            praktikumIot: true,
        };
        const b = biodata();
        for (const k of URUT.slice(2)) {
            if (k === "praktikumIot" && f.prodi !== "te") continue;
            const r = cekBiodataFormulir(
                { ...contoh, [k]: b[k as keyof typeof b] },
                jurusan.map((j) => j.prodi),
                angkatan,
            );
            if (!r.ok && r.field === k) s[k] = t.err[k];
        }
        if (f.kelas && f.kelas === awalanKelas(f.prodi, f.angkatan)) s.kelas = t.err.kelas;
        setSalah(s);
        return Object.keys(s).length === 0;
    }

    async function simpan(): Promise<boolean> {
        setGagal(null);
        if (sibuk || !periksa()) return false;
        setSibuk(true);
        const r = await recPost<CandidateAddResponse>("candidate-add", {
            nim: f.nim.trim(),
            nama: f.nama,
            biodata: biodata(),
            ...((edit || baru) && { ubah: true }),
        });
        setSibuk(false);
        if (isFail(r)) {
            if (r.kode === "data_salah" && typeof r.field === "string" && r.field in t.err)
                setSalah({ [r.field]: t.err[r.field as Medan] });
            else if (r.kode === "sudah_daftar") setSalah({ nim: t.err.sudahDaftar });
            else if (r.kode === "nim_asisten") setSalah({ nim: t.err.nimAsisten });
            else
                setGagal(
                    r.kode === "kode_habis" ? t.err.kodeHabis : r.kode === "offline" ? LACI[lang].putus : t.err.lain,
                );
            return false;
        }
        window.Toast?.show(edit || baru ? t.diubah : t.ditambah(r.candidate.nama), "ok");
        onSaved();
        setAwal(f);
        if (!edit) {
            setBaru(r.candidate);
            setLangkah(1);
        }
        return true;
    }
    /** A file is on its way: only here would its failure be seen. */
    const tunggu = () => {
        const ya = langkah === 1 && adaBelumSimpan();
        if (ya) window.Toast?.show(LACI[lang].unggah.tunggu, "warn");
        return ya;
    };
    const kirim = async (e?: FormEvent) => {
        e?.preventDefault();
        if ((await simpan()) && edit) onClose();
    };

    const teks = (
        k: Medan,
        label: string,
        x: {
            hint?: string;
            ph?: string;
            mono?: boolean;
            mode?: "numeric" | "tel";
            max: number;
            tetap?: boolean;
            rapi?(v: string): string;
        },
    ) => (
        <Field label={label} hint={salah[k] ? undefined : x.hint} error={salah[k]}>
            <input
                className={x.mono ? "mono" : undefined}
                value={f[k]}
                placeholder={x.ph}
                inputMode={x.mode}
                maxLength={x.max}
                readOnly={x.tetap}
                autoComplete="off"
                onChange={(e) => set({ [k]: x.rapi ? x.rapi(e.target.value) : e.target.value })}
            />
        </Field>
    );
    const daftar = (k: "angkatan" | "prodi", label: string, opsi: [string, string][]) => (
        <Field label={label} error={salah[k]}>
            <select value={f[k]} onChange={(e) => pilih({ [k]: e.target.value })}>
                <option value="">{t.pilih}</option>
                {opsi.map(([v, l]) => (
                    <option key={v} value={v}>
                        {l}
                    </option>
                ))}
            </select>
        </Field>
    );
    const duaan = (k: "mkIot" | "praktikumIot", label: string, hint?: string) => (
        <div className="pan-grup">
            <span className="lbl">{label}</span>
            <div className="seg" role="group" aria-label={label}>
                {(["ya", "tidak"] as const).map((v) => (
                    <button key={v} type="button" aria-pressed={f[k] === v} onClick={() => set({ [k]: v })}>
                        {t[v]}
                    </button>
                ))}
            </div>
            {hint && <p className="small">{hint}</p>}
            {salah[k] && (
                <p className="fld__error" role="alert">
                    {salah[k]}
                </p>
            )}
        </div>
    );

    return (
        <>
            <Dialog
                open
                size="wide"
                onClose={onClose}
                tahan={() => sibuk || tunggu() || (kotor && (setTanya(true), true))}
                title={edit ? t.titleEdit : t.title}
                sub={edit ? t.descEdit : t.desc}
                lang={lang}
                actions={
                    langkah === 0 ? (
                        <>
                            <button
                                type="button"
                                className="btn dlg__left"
                                disabled={sibuk}
                                onClick={() => (kotor ? setTanya(true) : onClose())}
                            >
                                {t.batal}
                            </button>
                            <button
                                type="submit"
                                form="form-caas"
                                className="btn btn--primary"
                                disabled={sibuk}
                                aria-busy={sibuk || undefined}
                            >
                                {edit ? t.simpanEdit : t.simpan}
                            </button>
                        </>
                    ) : langkah === 1 ? (
                        <>
                            <button type="button" className="btn dlg__left" onClick={() => tunggu() || setLangkah(0)}>
                                {t.kembali}
                            </button>
                            <button
                                type="button"
                                className="btn btn--primary"
                                onClick={() => tunggu() || setLangkah(2)}
                            >
                                {t.selesai}
                            </button>
                        </>
                    ) : (
                        <button type="button" className="btn btn--primary" onClick={onClose}>
                            {t.tutup}
                        </button>
                    )
                }
            >
                {!edit && (
                    <ol className="pan-langkah" aria-label={t.stepsLabel}>
                        {t.steps.map((s, i) => (
                            <li
                                key={s}
                                aria-current={i === langkah ? "step" : undefined}
                                data-sudah={i < langkah ? "" : undefined}
                            >
                                <span>{i < langkah ? <CheckIcon aria-hidden="true" /> : i + 1}</span>
                                {s}
                            </li>
                        ))}
                    </ol>
                )}
                {langkah === 0 && (
                    <form id="form-caas" className="pan-form" noValidate onSubmit={(e) => void kirim(e)}>
                        {teks("nama", t.nama, { ph: t.ph.nama, max: NAMA_MAX })}
                        {teks("nim", t.nim, {
                            hint: t.nimHint,
                            ph: t.ph.nim,
                            mono: true,
                            mode: "numeric",
                            max: 12,
                            tetap: !!edit || !!baru,
                            rapi: (v) => v.replace(/\D/g, ""),
                        })}
                        {daftar(
                            "prodi",
                            t.prodi,
                            jurusan.map((j) => [
                                j.prodi,
                                (lang !== "id" && t.prodiNama[j.prodi]) || j.nama || t.prodiNama[j.prodi],
                            ]),
                        )}
                        {daftar(
                            "angkatan",
                            t.angkatan,
                            angkatan.map((y) => [String(y), String(y)]),
                        )}
                        {teks("kelas", t.kelas, {
                            hint: t.kelasHint,
                            ph: t.ph.kelas,
                            mono: true,
                            max: 40,
                            rapi: (v) => v.toUpperCase(),
                        })}
                        {teks("phone", t.phone, { ph: t.ph.phone, mono: true, mode: "tel", max: 20 })}
                        {teks("lineId", t.line, { ph: t.ph.line, max: 40 })}
                        {duaan("mkIot", t.mkIot)}
                        {f.prodi === "te" && duaan("praktikumIot", t.praktikumIot, t.praktikumHint)}
                        {gagal && (
                            <p className="fld__error tablet:col-span-2" role="alert">
                                {gagal}
                            </p>
                        )}
                    </form>
                )}
                {langkah === 1 && baru && <Berkas lang={lang} id={baru.id} onUbah={onSaved} />}
                {langkah === 2 && baru && (
                    <div className="pan-siap">
                        <h3>{t.siap}</h3>
                        <p>{t.siapIsi}</p>
                        {baru.kode && <KodeBesar lang={lang} nim={baru.nim} kode={baru.kode} />}
                    </div>
                )}
            </Dialog>
            {tanya && (
                <BelumDisimpan
                    lang={lang}
                    body={LACI[lang].belumTersimpan(t.isian)}
                    busy={sibuk}
                    onStay={() => setTanya(false)}
                    onDiscard={onClose}
                    onSave={() =>
                        void simpan().then((ok) => {
                            setTanya(false);
                            if (ok && edit) onClose();
                        })
                    }
                />
            )}
        </>
    );
}

function Berkas({ lang, id, onUbah }: { lang: Lang; id: number; onUbah(): void }) {
    const t = PN[lang].tambah,
        b = LACI[lang].berkas;
    const rules = useDocRules();
    const rinci = useRecCandidate(id);
    const punya = rinci.data?.documents ?? [];
    const u = useUnggah({
        lang,
        id,
        rules,
        onUbah: () => {
            rinci.refresh();
            onUbah();
        },
    });
    const kurang = rules.required.filter((k) => !punya.some((d) => d.kind === k)).length;
    return (
        <>
            <p className="small">{kurang ? t.kurang(kurang) : t.lengkap}</p>
            <ul className="pan-unggah">
                {[...rules.required, ...rules.optional].map((k) => {
                    const ada = punya.some((d) => d.kind === k),
                        jalan = u.kirim?.kind === k;
                    return (
                        <li key={k}>
                            <span>
                                <b>{u.nama(k)}</b>
                                <span className="small" role={jalan ? "status" : undefined}>
                                    {jalan
                                        ? b.mengunggah(u.kirim!.persen)
                                        : [
                                              ada ? t.sudahAda : t.pdfMax(Math.round(rules.maxBytes(k) / 1048576)),
                                              rules.optional.includes(k) && b.opsional,
                                          ]
                                              .filter(Boolean)
                                              .join(" · ")}
                                </span>
                                {u.galat?.kind === k && (
                                    <span className="fld__error" role="alert">
                                        {u.galat.msg}
                                    </span>
                                )}
                            </span>
                            <span className="acts">
                                <button
                                    type="button"
                                    className="btn btn--small"
                                    disabled={u.kirim !== null}
                                    aria-label={`${ada ? b.ganti : t.pilihPdf}: ${u.nama(k)}`}
                                    onClick={() => u.pilih(k)}
                                >
                                    <UploadSimpleIcon aria-hidden="true" />
                                    {ada ? b.ganti : t.pilihPdf}
                                </button>
                                {ada && (
                                    <button
                                        type="button"
                                        className="icon-btn icon-btn--sm"
                                        disabled={u.kirim !== null}
                                        aria-label={b.hapus(u.nama(k))}
                                        onClick={() => u.hapus(k)}
                                    >
                                        <TrashIcon aria-hidden="true" />
                                    </button>
                                )}
                            </span>
                        </li>
                    );
                })}
            </ul>
            {u.alat}
        </>
    );
}
