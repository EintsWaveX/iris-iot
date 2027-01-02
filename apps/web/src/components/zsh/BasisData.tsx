import { useEffect, useMemo, useRef, useState } from "react";
import {
    ArrowUUpLeftIcon,
    CaretDownIcon,
    CaretLeftIcon,
    CaretRightIcon,
    DownloadSimpleIcon,
    MagnifyingGlassIcon,
    PlusIcon,
    TrashIcon,
} from "@phosphor-icons/react";
import { unduhCsv } from "../../lib/csv";
import Tabs from "../ui/Tabs";
import DiagramTabel from "./DiagramTabel";
import PohonTabel, { type Tabel } from "./PohonTabel";
import Sql, { sebutIkut, type Ikut } from "./Sql";
import { susunUbahan, type Baris, type Kolom, type Suntingan, type Ubahan } from "./tabel";
import Memuat from "./Memuat";
import { useBerkala, usePanel, type Isi } from "./zsh";

interface Struktur {
    tabel: string;
    kolom: Kolom[];
    tersembunyi: string[];
    kunci: string[];
    batas: { nama: string; isi: string }[];
    indeks: string[];
    dipakai: { tabel: string; isi: string }[];
    hanyaBaca: boolean;
}
interface Halaman {
    kolom: string[];
    baris: (string | null)[][];
    lebih: boolean;
    struktur: Struktur;
}
const BANYAK = 50;

export default function BasisData() {
    const { z } = usePanel();
    const [tabel, setTabel] = useState<Tabel[]>([]);
    const [cari, setCari] = useState("");
    const [pilih, setPilih] = useState("asisten");
    const [bagian, setBagian] = useState("data");
    /** In a narrow panel the tree is folded under the chosen table's name. */
    const [pohon, setPohon] = useState(false);
    const [s, setS] = useState<Struktur | null>(null);
    /** Unsaved cells: another table waits until they are saved or dropped. */
    const [kotor, setKotor] = useState(0);
    const muatTabel = (isi?: Isi) => void z<{ tabel: Tabel[] }>("db-tabel", isi).then((r) => r.ok && setTabel(r.tabel));
    const muatStruktur = (isi?: Isi) =>
        void z<{ struktur: Struktur }>("db-struktur", { tabel: pilih, ...isi }).then((r) => r.ok && setS(r.struktur));
    useBerkala(muatTabel, null);
    useEffect(() => setS(null), [pilih]);
    useEffect(() => {
        if (bagian === "struktur" && !s) muatStruktur();
    }, [bagian, pilih, s, z]);

    return (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 items-start @min-[900px]/zsh:grid-cols-[16rem_minmax(0,1fr)] @min-[900px]/zsh:gap-5 @min-[1440px]/zsh:grid-cols-[21rem_minmax(0,1fr)]">
            <button
                type="button"
                className="btn zsh__lipat"
                aria-expanded={pohon}
                aria-controls="zsh-pohon"
                onClick={() => setPohon(!pohon)}
            >
                <span className="mono">{pilih}</span>
                <span className="small">{pohon ? "Tutup daftar" : `Pilih dari ${tabel.length} tabel`}</span>
                <CaretDownIcon aria-hidden="true" />
            </button>
            <aside id="zsh-pohon" className="zsh__tree" aria-label="Tabel" data-lipat={!pohon || undefined}>
                <label className="field">
                    <MagnifyingGlassIcon aria-hidden="true" />
                    <input
                        type="search"
                        placeholder="Cari tabel"
                        aria-label="Cari tabel"
                        value={cari}
                        onChange={(e) => setCari(e.target.value)}
                    />
                </label>
                <span className="lbl">public · {tabel.length} tabel</span>
                {!tabel.length && <Memuat lagi={muatTabel} />}
                <PohonTabel
                    tabel={tabel}
                    cari={cari.trim().toLowerCase()}
                    pilih={pilih}
                    terkunci={kotor > 0}
                    onPilih={(nama) => {
                        setPilih(nama);
                        setPohon(false);
                        // A press on a table that the search hides: the whole tree again, with that table in view.
                        if (!nama.includes(cari.trim().toLowerCase())) setCari("");
                    }}
                />
            </aside>
            <div className="grid gap-3 min-w-0">
                <Tabs
                    label="Basis Data"
                    panels
                    tabs={[
                        { id: "z-data", label: "Data" },
                        { id: "z-struktur", label: "Struktur" },
                        { id: "z-diagram", label: "Diagram" },
                        { id: "z-sql", label: "SQL" },
                    ]}
                    value={`z-${bagian}`}
                    onChange={(id) => setBagian(id.slice(2))}
                />
                <div
                    role="tabpanel"
                    id="p-z-data"
                    aria-labelledby="t-z-data"
                    className="zsh__pane"
                    hidden={bagian !== "data"}
                >
                    <Data key={pilih} tabel={pilih} onKotor={setKotor} />
                </div>
                <div
                    role="tabpanel"
                    id="p-z-struktur"
                    aria-labelledby="t-z-struktur"
                    className="zsh__pane"
                    hidden={bagian !== "struktur"}
                >
                    {s ? <LihatStruktur s={s} /> : bagian === "struktur" && <Memuat lagi={muatStruktur} />}
                </div>
                <div
                    role="tabpanel"
                    id="p-z-diagram"
                    aria-labelledby="t-z-diagram"
                    className="zsh__pane"
                    hidden={bagian !== "diagram"}
                >
                    {bagian === "diagram" && tabel.length > 0 && (
                        <DiagramTabel tabel={tabel} pilih={pilih} terkunci={kotor > 0} onPilih={setPilih} />
                    )}
                </div>
                <div
                    role="tabpanel"
                    id="p-z-sql"
                    aria-labelledby="t-z-sql"
                    className="zsh__pane"
                    hidden={bagian !== "sql"}
                >
                    <Sql />
                </div>
            </div>
        </div>
    );
}

function LihatStruktur({ s }: { s: Struktur }) {
    return (
        <>
            <div className="tw11">
                <table className="zsh__grid">
                    <thead>
                        <tr>
                            <th>Kolom</th>
                            <th>Tipe</th>
                            <th>Boleh kosong</th>
                            <th>Bawaan</th>
                            <th>Catatan</th>
                        </tr>
                    </thead>
                    <tbody>
                        {s.kolom.map((k) => (
                            <tr key={k.nama}>
                                <td className="mono">{k.nama}</td>
                                <td className="mono small">{k.tipe}</td>
                                <td>{k.wajib ? "tidak" : "ya"}</td>
                                <td className="mono small">{k.bawaan}</td>
                                <td className="small">{k.kunci ? "kunci utama" : ""}</td>
                            </tr>
                        ))}
                        {s.tersembunyi.map((k) => (
                            <tr key={k}>
                                <td className="mono">{k}</td>
                                <td colSpan={3} />
                                <td className="small">tidak pernah ditampilkan</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <dl className="zsh__kv">
                {s.batas.length > 0 && <dt>Batas</dt>}
                {s.batas.map((b) => (
                    <dd key={b.nama} className="mono small">
                        {b.isi}
                    </dd>
                ))}
                {s.indeks.length > 0 && <dt>Indeks</dt>}
                {s.indeks.map((i) => (
                    <dd key={i} className="mono small">
                        {i.replace(/^CREATE (UNIQUE )?INDEX (\S+) ON \S+ USING /, "$2 $1")}
                    </dd>
                ))}
                {s.dipakai.length > 0 && <dt>Dirujuk oleh</dt>}
                {s.dipakai.map((d, i) => (
                    <dd key={i} className="mono small">
                        {d.tabel} · {d.isi}
                    </dd>
                ))}
            </dl>
        </>
    );
}

function Data({ tabel, onKotor }: { tabel: string; onKotor(n: number): void }) {
    const { z, tahan, kabar } = usePanel();
    const [saring, setSaring] = useState("");
    const [tanya, setTanya] = useState<{
        saring: string;
        urut: string | null;
        turun: boolean;
        mulai: number;
    }>({ saring: "", urut: null, turun: false, mulai: 0 });
    const [h, setH] = useState<Halaman | null>(null);
    const [sunting, setSunting] = useState<ReadonlyMap<number, Suntingan>>(new Map());
    const [baruan, setBaruan] = useState<Record<string, string>[]>([]);
    const [sibuk, setSibuk] = useState(false);
    const urutan = useRef(0);

    async function muat(isi?: Isi) {
        const n = ++urutan.current;
        const r = await z<Halaman>("db-baris", { tabel, ...tanya, banyak: BANYAK, ...isi });
        if (n !== urutan.current || !r.ok) return;
        setH(r);
        setSunting(new Map());
        setBaruan([]);
    }
    const muatKini = useRef(muat);
    muatKini.current = muat;
    useEffect(() => void muatKini.current(), [tanya]);

    const s = h?.struktur;
    const baris = useMemo<Baris[]>(
        () => (h ? h.baris.map((b) => Object.fromEntries(h.kolom.map((k, i) => [k, b[i] ?? null]))) : []),
        [h],
    );
    const ubahan: Ubahan[] = s ? susunUbahan(tabel, s.kolom, baris, sunting, baruan) : [];
    const n = ubahan.length;
    useEffect(() => onKotor(n), [n, onKotor]);
    useEffect(() => () => onKotor(0), [onKotor]);
    if (!h || !s) return <Memuat lagi={muat} />;
    const bisa = !s.hanyaBaca && s.kunci.length > 0;

    const ketik = (i: number, kolom: string, v: string) =>
        setSunting((m) => new Map(m).set(i, { ...m.get(i), isi: { ...m.get(i)?.isi, [kolom]: v } }));
    const tandai = (i: number) =>
        setSunting((m) => new Map(m).set(i, { isi: m.get(i)?.isi ?? {}, hapus: !m.get(i)?.hapus }));

    async function simpan() {
        setSibuk(true);
        const t = await z<{ hasil: { sql: string; ikut: Ikut[]; bisaUrung: boolean }[] }>("db-tinjau", {
            ubahan,
        });
        if (t.ok) {
            const ikut = t.hasil.flatMap((x) => x.ikut);
            const ya = await tahan({
                judul: "Simpan ke Basis Data?",
                isi: "Kueri yang akan dijalankan, dalam satu transaksi:",
                sql: `BEGIN;\n${t.hasil.map((x) => `${x.sql};`).join("\n")}\nCOMMIT;`,
                catatan: `${ikut.length ? `Ikut berubah: ${sebutIkut(ikut)}. ` : ""}${t.hasil.every((x) => x.bisaUrung) ? "Tercatat di Audit dengan nilai sebelumnya, jadi bisa diurungkan." : "Tercatat di Audit, tetapi tidak semuanya bisa diurungkan."}`,
                tombol: "Tahan untuk Simpan",
            });
            if (ya && (await z("db-simpan", { ubahan })).ok) {
                kabar(`${n} perubahan tersimpan dan tercatat di Audit.`);
                await muat();
            }
        }
        setSibuk(false);
    }
    async function ekspor() {
        const r = await z<Halaman>("db-baris", { tabel, ...tanya, mulai: 0, banyak: 500 });
        if (!r.ok) return;
        unduhCsv(
            `${tabel}.csv`,
            r.kolom,
            r.baris.map((b) => b.map((x) => x ?? "")),
        );
        if (r.lebih) kabar("Hanya 500 baris pertama yang diekspor. Saring untuk sisanya.", "warn");
    }
    const urutkan = (kolom: string) =>
        setTanya((t) => ({ ...t, mulai: 0, urut: kolom, turun: t.urut === kolom && !t.turun }));

    return (
        <>
            <form
                className="fb"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (!n) setTanya((t) => ({ ...t, saring, mulai: 0 }));
                }}
            >
                <b className="mono">{tabel}</b>
                <label className="field flex-1 min-w-48">
                    <span className="mono small">WHERE</span>
                    <input
                        className="mono"
                        value={saring}
                        placeholder="status = 'aktif'"
                        aria-label="Saring dengan WHERE"
                        spellCheck={false}
                        onChange={(e) => setSaring(e.target.value)}
                    />
                </label>
                <button type="submit" className="btn" disabled={n > 0}>
                    Saring
                </button>
                {bisa && (
                    <button type="button" className="btn" onClick={() => setBaruan((b) => [...b, {}])}>
                        <PlusIcon aria-hidden="true" />
                        Tambah Baris
                    </button>
                )}
                <button type="button" className="btn" onClick={() => void ekspor()}>
                    <DownloadSimpleIcon aria-hidden="true" />
                    Ekspor CSV
                </button>
            </form>
            <div className="tw11">
                <table className="zsh__grid">
                    <thead>
                        <tr>
                            {s.kolom.map((k) => (
                                <th
                                    key={k.nama}
                                    aria-sort={
                                        tanya.urut === k.nama ? (tanya.turun ? "descending" : "ascending") : undefined
                                    }
                                >
                                    <button type="button" disabled={n > 0} onClick={() => urutkan(k.nama)}>
                                        {k.nama}
                                        {tanya.urut === k.nama && (tanya.turun ? " ↓" : " ↑")}
                                    </button>
                                </th>
                            ))}
                            {bisa && (
                                <th>
                                    <span className="sr">Hapus</span>
                                </th>
                            )}
                        </tr>
                    </thead>
                    <tbody>
                        {baris.map((b, i) => {
                            const u = sunting.get(i);
                            return (
                                <tr key={i} data-hapus={u?.hapus || undefined}>
                                    {s.kolom.map((k) => {
                                        const asli = b[k.nama] ?? "";
                                        if (!bisa || k.kunci)
                                            return (
                                                <td
                                                    key={k.nama}
                                                    className={`mono${b[k.nama] === null ? " zsh__null" : ""}`}
                                                >
                                                    {b[k.nama] === null
                                                        ? "NULL"
                                                        : asli.length > 120
                                                          ? `${asli.slice(0, 120)}…`
                                                          : asli}
                                                </td>
                                            );
                                        const v = u?.isi[k.nama] ?? asli;
                                        return (
                                            <td key={k.nama}>
                                                {/* A text area, because an input would drop the line breaks of a longer text. */}
                                                <textarea
                                                    rows={1}
                                                    className="zsh__cell"
                                                    value={v}
                                                    placeholder={b[k.nama] === null ? "NULL" : undefined}
                                                    disabled={u?.hapus}
                                                    data-changed={v !== asli || undefined}
                                                    aria-label={`${k.nama}, baris ${tanya.mulai + i + 1}`}
                                                    spellCheck={false}
                                                    onChange={(e) => ketik(i, k.nama, e.target.value)}
                                                />
                                            </td>
                                        );
                                    })}
                                    {bisa && (
                                        <td>
                                            <button
                                                type="button"
                                                className="icon-btn icon-btn--sm"
                                                aria-pressed={!!u?.hapus}
                                                aria-label={`${u?.hapus ? "Batal hapus" : "Hapus"} baris ${tanya.mulai + i + 1}`}
                                                onClick={() => tandai(i)}
                                            >
                                                {u?.hapus ? (
                                                    <ArrowUUpLeftIcon aria-hidden="true" />
                                                ) : (
                                                    <TrashIcon aria-hidden="true" />
                                                )}
                                            </button>
                                        </td>
                                    )}
                                </tr>
                            );
                        })}
                        {baruan.map((b, i) => (
                            <tr key={`baru-${i}`} data-baru>
                                {s.kolom.map((k) => (
                                    <td key={k.nama}>
                                        <textarea
                                            rows={1}
                                            className="zsh__cell"
                                            data-changed
                                            value={b[k.nama] ?? ""}
                                            placeholder={k.bawaan ?? (k.wajib ? "wajib" : "NULL")}
                                            aria-label={`${k.nama}, baris baru ${i + 1}`}
                                            spellCheck={false}
                                            onChange={(e) =>
                                                setBaruan((d) =>
                                                    d.map((x, j) => (j === i ? { ...x, [k.nama]: e.target.value } : x)),
                                                )
                                            }
                                        />
                                    </td>
                                ))}
                                <td>
                                    <button
                                        type="button"
                                        className="icon-btn icon-btn--sm"
                                        aria-label={`Batalkan baris baru ${i + 1}`}
                                        onClick={() => setBaruan((d) => d.filter((_, j) => j !== i))}
                                    >
                                        <TrashIcon aria-hidden="true" />
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {!baris.length && !baruan.length && <p className="small">Tidak ada baris yang cocok.</p>}
            {n > 0 && (
                <div className="zsh__dirty">
                    <span className="small">
                        <b>{n}</b> perubahan belum disimpan
                    </span>
                    <button
                        type="button"
                        className="btn btn--ghost"
                        disabled={sibuk}
                        onClick={() => {
                            setSunting(new Map());
                            setBaruan([]);
                        }}
                    >
                        Batalkan
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        disabled={sibuk}
                        aria-busy={sibuk || undefined}
                        onClick={() => void simpan()}
                    >
                        Tinjau dan Simpan
                    </button>
                </div>
            )}
            <div className="zsh__foot">
                <p className="small">
                    {baris.length ? `Baris ${tanya.mulai + 1} sampai ${tanya.mulai + baris.length}` : "0 baris"}
                    {s.hanyaBaca
                        ? " · hanya bisa dibaca"
                        : bisa
                          ? " · klik sel untuk mengubah, sel kosong menjadi NULL bila boleh"
                          : " · tanpa kunci utama, hanya bisa dibaca"}
                    {s.tersembunyi.length > 0 && `. Kolom ${s.tersembunyi.join(", ")} tidak pernah ditampilkan.`}
                </p>
                <span className="acts">
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-label="Baris sebelumnya"
                        disabled={!tanya.mulai || n > 0}
                        onClick={() => setTanya((t) => ({ ...t, mulai: Math.max(0, t.mulai - BANYAK) }))}
                    >
                        <CaretLeftIcon aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className="icon-btn icon-btn--sm"
                        aria-label="Baris berikutnya"
                        disabled={!h.lebih || n > 0}
                        onClick={() => setTanya((t) => ({ ...t, mulai: t.mulai + BANYAK }))}
                    >
                        <CaretRightIcon aria-hidden="true" />
                    </button>
                </span>
            </div>
        </>
    );
}
