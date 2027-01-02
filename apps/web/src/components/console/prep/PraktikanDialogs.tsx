/** Adding praktikan to the semester's list: one by hand, many pasted, or a whole XLSX file. Each way shows its rows with the reason one is left out. */
import { useMemo, useState } from "react";
import { FileXlsIcon } from "@phosphor-icons/react";
import { KELOMPOK_NAMA, postJson } from "../../../lib/app";
import type { Kelas, Lang } from "../../../lib/language";
import { kelasLabel, kelompokLabel } from "../../../lib/labels";
import type { Anggota, Grup } from "../../../lib/session/preparation";
import { bacaSheet, bacaTempel, cekBaris, salahNim, type Baris } from "../../../lib/session/student-rows";
import Badge from "../../ui/Badge";
import Dialog from "../../ui/Dialog";
import Field from "../../ui/Field";
import { P } from "../prepStrings";
import { PS } from "./persiapanStrings";
import { Paged } from "../../ui/Pager";

const MAKS = 10 * 1024 * 1024;

const kirim = (rows: { nim: string; nama: string; kelas: Kelas }[]) =>
    postJson<{ ok: boolean; ditambah?: number }>("/api/session/praktikan", {
        rows: rows.map(({ nim, nama, kelas }) => ({ nim, nama, kelas })),
    }).catch(() => ({ ok: false, ditambah: 0 }));

function Pratinjau({ rows, lang, sheet = false }: { rows: ReturnType<typeof cekBaris>; lang: Lang; sheet?: boolean }) {
    const p = P[lang];
    const baik = rows.filter((r) => !r.err).length;
    return (
        <>
            <p className="small">
                <Badge tone="ok">{p.ready(baik)}</Badge>{" "}
                {rows.length > baik && <Badge tone="danger">{p.skipped(rows.length - baik)}</Badge>}
            </p>
            <Paged items={rows} id="praktikan-impor" size={10} lang={lang}>
                {(hal) => (
                    <div className="tscroll prev" tabIndex={0}>
                        <table>
                            <thead>
                                <tr>
                                    {sheet && <th>{p.sheet}</th>}
                                    <th>{p.row}</th>
                                    <th>{p.nim}</th>
                                    <th>{p.name}</th>
                                    <th>{p.kelas}</th>
                                    <th>{p.status}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {hal.map((r) => (
                                    <tr key={`${r.sheet ?? ""}-${r.i}`}>
                                        {sheet && <td>{r.sheet}</td>}
                                        <td className="mono">{r.i}</td>
                                        <td className="mono">{r.nim || "·"}</td>
                                        <td>{r.nama}</td>
                                        <td>{kelasLabel(r.kelas, lang)}</td>
                                        <td data-bad={r.err ? "" : undefined}>{r.err ? p[r.err] : p.ok}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Paged>
        </>
    );
}

export function TambahDialog({
    lang,
    ada,
    grup,
    kunci,
    onMasuk,
    onSelesai,
    onTutup,
}: {
    lang: Lang;
    ada: Set<string>;
    grup: Grup[];
    kunci: boolean;
    onMasuk: (x: Anggota, nomor: number) => void;
    onSelesai: () => void;
    onTutup: () => void;
}) {
    const p = P[lang];
    const [banyak, setBanyak] = useState(false);
    const [nim, setNim] = useState("");
    const [nama, setNama] = useState("");
    const [kelas, setKelas] = useState<Kelas>("reguler");
    const [ke, setKe] = useState(0);
    const [tempel, setTempel] = useState("");
    const [sibuk, setSibuk] = useState(false);
    const salah = salahNim(nim, ada);
    const rows = useMemo(() => cekBaris(bacaTempel(tempel), ada), [tempel, ada]);
    const baik = rows.filter((r) => !r.err);
    const siap = banyak ? baik.length > 0 : !!nim && !salah && nama.trim().length > 2;

    async function tambah() {
        setSibuk(true);
        const isi = banyak ? baik : [{ nim, nama: nama.trim(), kelas }];
        const r = await kirim(isi);
        setSibuk(false);
        if (!r.ok) return window.Toast?.show(p.addFail, "danger");
        if (!r.ditambah && !banyak) return window.Toast?.show(PS[lang].nimElsewhere, "warn");
        window.Toast?.show(isi.length === 1 ? p.addedOne(isi[0]!.nama) : p.addedMany(r.ditambah ?? 0), "ok");
        if (!banyak && ke) onMasuk({ nim, nama: nama.trim() }, ke);
        onSelesai();
        onTutup();
    }

    return (
        <Dialog
            open
            onClose={onTutup}
            title={p.addTitle}
            sub={p.addDesc}
            size={banyak ? "wide" : "default"}
            lang={lang}
            actions={
                <button
                    type="button"
                    className="btn btn--primary"
                    disabled={!siap || sibuk}
                    aria-busy={sibuk || undefined}
                    onClick={() => void tambah()}
                >
                    {banyak ? p.addMany(baik.length) : p.addOne}
                </button>
            }
        >
            <div className="addp">
                <div className="seg" role="group" aria-label={p.addTitle}>
                    <button type="button" aria-pressed={!banyak} onClick={() => setBanyak(false)}>
                        {p.one}
                    </button>
                    <button type="button" aria-pressed={banyak} onClick={() => setBanyak(true)}>
                        {p.many}
                    </button>
                </div>
                {banyak ? (
                    <>
                        <Field label={p.pasteLabel} hint={p.pasteHint}>
                            <textarea
                                className="mono"
                                rows={6}
                                value={tempel}
                                onChange={(e) => setTempel(e.target.value)}
                            />
                        </Field>
                        {rows.length > 0 && <Pratinjau rows={rows} lang={lang} />}
                    </>
                ) : (
                    <>
                        <Field label={p.nim} error={salah ? p[salah] : undefined}>
                            <input
                                className="mono"
                                inputMode="numeric"
                                autoComplete="off"
                                placeholder="1032231300"
                                value={nim}
                                aria-invalid={salah ? true : undefined}
                                onChange={(e) => setNim(e.target.value.trim())}
                            />
                        </Field>
                        <Field label={p.fullName}>
                            <input
                                autoComplete="off"
                                placeholder={p.fullNamePh}
                                value={nama}
                                onChange={(e) => setNama(e.target.value)}
                            />
                        </Field>
                        <div className="fld" role="group" aria-label={p.kelas}>
                            <span>{p.kelas}</span>
                            <div className="seg">
                                {(["reguler", "internasional"] as const).map((k) => (
                                    <button
                                        key={k}
                                        type="button"
                                        aria-pressed={kelas === k}
                                        onClick={() => setKelas(k)}
                                    >
                                        {kelasLabel(k, lang)}
                                    </button>
                                ))}
                            </div>
                        </div>
                        {!kunci && (
                            <Field label={p.straight}>
                                <select value={ke} onChange={(e) => setKe(Number(e.target.value))}>
                                    <option value={0}>{p.notYet}</option>
                                    {grup
                                        .filter((g) => g.aktif)
                                        .map((g) => (
                                            <option
                                                key={g.nomor}
                                                value={g.nomor}
                                            >{`${kelompokLabel(g.nomor, lang)} · ${KELOMPOK_NAMA[g.nomor] ?? ""} (${g.members.length})`}</option>
                                        ))}
                                </select>
                            </Field>
                        )}
                    </>
                )}
            </div>
        </Dialog>
    );
}

export function ImporDialog({
    lang,
    ada,
    onSelesai,
    onTutup,
}: {
    lang: Lang;
    ada: Set<string>;
    onSelesai: () => void;
    onTutup: () => void;
}) {
    const p = P[lang];
    const v = PS[lang];
    const [berkas, setBerkas] = useState<{ nama: string; sheet: number } | null>(null);
    const [baris, setBaris] = useState<Baris[] | null>(null);
    const [gagal, setGagal] = useState<string | null>(null);
    const [atas, setAtas] = useState(false);
    const [sibuk, setSibuk] = useState(false);
    const rows = useMemo(() => cekBaris(baris ?? [], ada), [baris, ada]);
    const baik = rows.filter((r) => !r.err);

    async function baca(f: File | undefined) {
        if (!f) return;
        setBaris(null);
        setBerkas(null);
        setGagal(null);
        if (f.size > MAKS) return setGagal(v.fileBig);
        try {
            const { default: readExcelFile } = await import("read-excel-file/browser");
            const all = (await readExcelFile(f)) as { sheet: string; data: unknown[][] }[];
            setBerkas({ nama: f.name, sheet: all.length });
            const isi = all.map((s) => bacaSheet(s.sheet, s.data)).filter((x) => x !== null);
            if (!isi.length) return setGagal(p.impNoCols);
            setBaris(isi.flat());
        } catch {
            setGagal(p.impRead);
        }
    }
    async function impor() {
        setSibuk(true);
        const r = await kirim(baik);
        setSibuk(false);
        if (!r.ok) return window.Toast?.show(p.addFail, "danger");
        window.Toast?.show(p.impDone(r.ditambah ?? 0, rows.length - (r.ditambah ?? 0)), "ok");
        onSelesai();
        onTutup();
    }

    return (
        <Dialog
            open
            onClose={onTutup}
            title={p.impTitle}
            sub={berkas ? `${berkas.nama} · ${p.impSheets(berkas.sheet)}` : p.impHint}
            size="wide"
            lang={lang}
            actions={
                <button
                    type="button"
                    className="btn btn--primary"
                    disabled={!baik.length || sibuk}
                    aria-busy={sibuk || undefined}
                    onClick={() => void impor()}
                >
                    {p.impDo(baik.length)}
                </button>
            }
        >
            <div className="addp">
                <label
                    className="dropbox"
                    data-over={atas || undefined}
                    onDragOver={(e) => (e.preventDefault(), setAtas(true))}
                    onDragLeave={() => setAtas(false)}
                    onDrop={(e) => (e.preventDefault(), setAtas(false), void baca(e.dataTransfer.files[0]))}
                >
                    <FileXlsIcon aria-hidden="true" />
                    <b>{p.impPick}</b>
                    <span className="small">{v.fileHint}</span>
                    <input
                        type="file"
                        className="sr"
                        accept=".xlsx"
                        onChange={(e) => (void baca(e.target.files?.[0]), (e.target.value = ""))}
                    />
                </label>
                {gagal && (
                    <p className="fld__error" role="alert">
                        {gagal}
                    </p>
                )}
                {baris && <Pratinjau rows={rows} lang={lang} sheet />}
            </div>
        </Dialog>
    );
}
