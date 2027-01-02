/** Kode Jurnal: the module's files with their gaps, as a draft that is published for everyone (api/_lib/module/code-editor.ts). */
import { useEffect, useMemo, useRef, useState } from "react";
import { PlusIcon } from "@phosphor-icons/react";
import { useTahanPergi } from "../../../../lib/unsaved";
import type { Lang } from "../../../../lib/language";
import {
    BAHASA_KODE,
    BLANK_TOKEN,
    barisDi,
    buatTemplat,
    cariKomentar,
    celahBaru,
    petunjukBaris,
    pindahkanCelah,
    rapikanNomor,
    tandaKomentar,
    urutkanCelah,
    type BahasaKode,
    type Celah,
    type KodeBerkas,
    type Rentang,
} from "../../../../lib/module/journal-code";
import { modulLabel } from "../../../../lib/labels";
import FileDrop from "../../../ui/FileDrop";
import Badge from "../../../ui/Badge";
import Confirm from "../../../ui/Confirm";
import Dialog from "../../../ui/Dialog";
import StateView from "../../../ui/StateView";
import { kapan } from "../kapan";
import { K } from "../kodeStrings";
import { PS } from "../persiapanStrings";
import { TS } from "../tabStrings";
import { CodeArea, CodeView, type Blok, type Tanda } from "./CodeView";
import GapForm from "./GapForm";
import { masalahSemua, useKode, type MasalahBerkas } from "./useKode";
import { RiwayatDialog, TerbitDialog } from "./VersiDialogs";

const MODE = ["celah", "berkas", "pratinjau"] as const;
const barisKe = (src: string, r: Rentang | null) => (r ? src.slice(0, r.awal).split("\n").length : null);
/** Python for a .py sketch; .ino or .cpp for an Arduino one. */
const jenis = (path: string) => (path.endsWith(".py") ? [".py", "text/x-python"] : [".ino", ".cpp", "text/x-c++src"]);

export default function KodeTab({ lang }: { lang: Lang }) {
    const t = K[lang];
    const [modul, setModul] = useState(1);
    const k = useKode(modul, lang);
    const [fi, setFi] = useState(0);
    const [bahasa, setBahasa] = useState<BahasaKode>("id");
    const [mode, setMode] = useState<(typeof MODE)[number]>("celah");
    const [pilih, setPilih] = useState<string | null>(null);
    const [blok, setBlok] = useState<Blok | null>(null);
    /** Whole files pasted and not applied yet, by module, file and language. */
    const [tempel, setTempel] = useState<Record<string, string>>({});
    const [dialog, setDialog] = useState<"terbit" | "riwayat" | "buang" | "hapus" | null>(null);
    const [pindah, setPindah] = useState<number | null>(null);
    const box = useRef<HTMLDivElement>(null);
    const balik = useRef<string | null>(null);
    useTahanPergi(k.dirty || Object.keys(tempel).length > 0);

    const { data, kerja } = k;
    const file = kerja?.[fi] ?? null;
    const src = file?.sumber[bahasa] ?? "";
    const pilihan = file?.celah.find((c) => c.id === pilih) ?? null;
    const masalah = useMemo(() => (kerja ? masalahSemua(kerja) : []), [kerja]);
    const salah = (id: string) => masalah.filter((m) => m.celah === id && m.berat);
    const templat = useMemo(
        () => (file && mode === "pratinjau" ? buatTemplat(file, bahasa) : ""),
        [file, bahasa, mode],
    );
    const tanda = useMemo<Tanda[]>(() => {
        if (mode === "pratinjau")
            return [...templat.matchAll(new RegExp(`${BLANK_TOKEN}.*?\\((\\d+)\\)`, "g"))].map((m) => ({
                r: { awal: m.index, akhir: m.index + BLANK_TOKEN.length },
                n: Number(m[1]),
            }));
        return file?.celah.flatMap((c) => (c.posisi[bahasa] ? [{ r: c.posisi[bahasa]!, c }] : [])) ?? [];
    }, [file, bahasa, mode, templat]);

    // The chosen gap comes into view; closed, the focus goes back to its row in the list.
    useEffect(() => {
        if (pilih) {
            const el = box.current?.querySelector<HTMLElement>("mark[aria-current]")?.closest<HTMLElement>(".kline");
            if (box.current && el) box.current.scrollTop = Math.max(0, el.offsetTop - box.current.clientHeight / 2);
        } else if (balik.current) document.getElementById(`gap-${balik.current}`)?.focus();
        balik.current = pilih;
    }, [pilih, bahasa, fi, mode]);

    const ubahBerkas = (fn: (b: KodeBerkas) => KodeBerkas) =>
        k.setKerja((ks) => ks && ks.map((b, i) => (i === fi ? fn(b) : b)));
    const ubahCelah = (id: string, x: Partial<Celah>) =>
        ubahBerkas((b) => ({ ...b, celah: b.celah.map((c) => (c.id === id ? { ...c, ...x } : c)) }));
    const bilang = (pesan: string) => void window.Toast?.show(pesan, "warn");

    /** Why this span cannot be a gap here, or null. */
    function tolak(r: Rentang, kecuali?: string): string | null {
        if (!file) return "kosong";
        const teks = src.slice(r.awal, r.akhir);
        if (!teks.trim()) return "kosong";
        if (teks.includes("\n")) return "lintas";
        const baris = barisDi(src, r.awal);
        const kom = cariKomentar(src.slice(baris.awal, baris.akhir), tandaKomentar(file.path));
        if (kom !== -1 && baris.awal + kom < r.akhir) return "komentar";
        for (const c of file.celah) {
            const p = c.posisi[bahasa];
            if (!p || c.id === kecuali) continue;
            if (p.awal < r.akhir && r.awal < p.akhir) return "tumpang";
            if (barisDi(src, p.awal).awal === baris.awal) return "sebaris";
        }
        return null;
    }
    function selesaiBlok() {
        setBlok(null);
        window.getSelection()?.removeAllRanges();
    }
    /** The marked text becomes a new gap, or the place of the chosen one in a file where it has none. */
    function jadikan(blok: Blok | null) {
        if (!file) return;
        if (!blok) return bilang(t.gagalPilih.kosong!);
        const c = pilihan && !pilihan.posisi[bahasa] ? pilihan : null;
        const kenapa = c && src.slice(blok.r.awal, blok.r.akhir) !== c.jawaban ? "beda" : tolak(blok.r, c?.id);
        if (kenapa) return bilang(t.gagalPilih[kenapa]!);
        if (c)
            ubahCelah(c.id, {
                posisi: { ...c.posisi, [bahasa]: blok.r },
                petunjuk: {
                    ...c.petunjuk,
                    [bahasa]: c.petunjuk[bahasa] || petunjukBaris(src, blok.r, file.path),
                },
            });
        else {
            const baru = celahBaru(file, bahasa, blok.r);
            ubahBerkas((b) => ({ ...b, celah: [...b.celah, baru] }));
            const lain = bahasa === "id" ? "en" : "id";
            if (!baru.posisi[lain]) bilang(t.tanpaPadanan(lain.toUpperCase()));
            setPilih(baru.id);
        }
        selesaiBlok();
    }

    const kunci = `${modul}|${file?.path}|${bahasa}`;
    const isiBerkas = tempel[kunci] ?? src;
    const lepas = () => setTempel(({ [kunci]: _, ...sisa }) => sisa);
    const tulis = (teks: string) => {
        const v = teks.replace(/\r\n?/g, "\n"); // as a textarea counts it
        if (v === src) lepas();
        else setTempel((x) => ({ ...x, [kunci]: v }));
    };
    const menunggu = Object.keys(tempel).map((x) => x.split("|") as [string, string, BahasaKode]);
    function terapkan() {
        if (!file) return;
        const baru = isiBerkas;
        const { celah, hilang } = pindahkanCelah(file, bahasa, baru);
        ubahBerkas((b) => ({ ...b, sumber: { ...b.sumber, [bahasa]: baru }, celah }));
        lepas();
        window.Toast?.show(
            t.diterapkan(celah.filter((c) => c.posisi[bahasa]).length, hilang.length),
            hilang.length ? "warn" : "ok",
        );
    }
    const mintaModul = (m: number) => (k.dirty ? setPindah(m) : keModul(m));
    function keModul(m: number) {
        setPindah(null);
        setModul(m);
        setFi(0);
        setPilih(null);
        setBlok(null);
    }
    /** To a file that waits for Terapkan; in another module, to that module first. */
    function keBerkas(m: number, path: string, b: BahasaKode) {
        if (m !== modul) return mintaModul(m);
        setMode("berkas");
        setBahasa(b);
        setPilih(null);
        setFi(kerja!.findIndex((x) => x.path === path));
    }
    function lompat(m: MasalahBerkas) {
        setDialog(null);
        setMode("celah");
        setFi(kerja!.findIndex((b) => b.slug === m.berkas));
        if (m.bahasa) setBahasa(m.bahasa);
        setPilih(m.celah ?? null);
    }

    const nama = modulLabel(modul, lang);
    const label = `${file?.path ?? ""} ${bahasa.toUpperCase()}`;
    const tombol = (
        <button
            type="button"
            className="btn btn--small btn--primary"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => jadikan(blok)}
        >
            <PlusIcon aria-hidden="true" />
            {pilihan && !pilihan.posisi[bahasa] ? t.tandaiDi(bahasa.toUpperCase()) : t.jadikan}
        </button>
    );
    const terbit = data?.terbit;
    const draf = data?.draf;
    return (
        <>
            <section className="card kver" aria-label={t.riwayatTitle}>
                <div className="seg" role="group" aria-label={t.modul}>
                    {[1, 2, 3, 4].map((m) => (
                        <button
                            key={m}
                            type="button"
                            aria-pressed={m === modul}
                            onClick={() => m !== modul && mintaModul(m)}
                        >
                            {modulLabel(m, lang)}
                        </button>
                    ))}
                </div>
                {data && (
                    <div className="kver__row">
                        <Badge tone={terbit ? "ok" : "warn"}>{t.terbit(terbit?.nomor ?? null)}</Badge>
                        <p className="small" role="status">
                            {terbit?.terbitPada &&
                                `${t.olehPada(terbit.terbitOleh ?? "", kapan(terbit.terbitPada, lang))}. `}
                            {k.dirty ? (
                                <b>{t.belumDisimpan}</b>
                            ) : draf ? (
                                t.drafAda(draf.diubahOleh, kapan(draf.diubahPada, lang))
                            ) : (
                                t.tanpaDraf
                            )}
                        </p>
                        <span className="acts">
                            <button type="button" className="btn" onClick={() => setDialog("riwayat")}>
                                {t.riwayatTitle}
                            </button>
                            {(draf || k.dirty) && (
                                <button type="button" className="btn btn--danger" onClick={() => setDialog("buang")}>
                                    {t.buang}
                                </button>
                            )}
                            <button
                                type="button"
                                className="btn"
                                disabled={!k.dirty || k.sibuk}
                                aria-busy={k.sibuk || undefined}
                                onClick={() => void k.simpan()}
                            >
                                {t.simpan}
                            </button>
                            <button
                                type="button"
                                className="btn btn--primary"
                                disabled={
                                    (!draf && !k.dirty) || data.terkunci || menunggu.some(([m]) => Number(m) === modul)
                                }
                                onClick={() => setDialog("terbit")}
                            >
                                {t.terbitkan}
                            </button>
                        </span>
                    </div>
                )}
                {data?.terkunci && (
                    <p className="gbanner">
                        <span>{t.terkunci(nama)}</span>
                    </p>
                )}
                {menunggu.length > 0 && (
                    <p className="gbanner gbanner--warn" role="status">
                        <span>
                            {t.belumDiterapkan}{" "}
                            {menunggu.map(([m, path, b]) => (
                                <button
                                    key={`${m}${path}${b}`}
                                    type="button"
                                    className="linkbtn"
                                    onClick={() => keBerkas(Number(m), path, b)}
                                >
                                    {Number(m) === modul ? "" : `${modulLabel(Number(m), lang)} · `}
                                    {path} ({b.toUpperCase()})
                                </button>
                            ))}
                        </span>
                    </p>
                )}
                {k.berubah && (
                    <p className="gbanner gbanner--warn" role="alert">
                        <span>
                            {t.berubah(k.berubah.oleh)}{" "}
                            <button type="button" className="linkbtn" onClick={() => void k.muat(true)}>
                                {t.muatUlang}
                            </button>
                        </span>
                    </p>
                )}
            </section>

            {!file ? (
                k.gagal ? (
                    <StateView
                        kind="error"
                        title={TS[lang].failTitle}
                        body={k.gagal}
                        action={
                            <button type="button" className="btn" onClick={() => void k.muat(true)}>
                                {PS[lang].retry}
                            </button>
                        }
                    />
                ) : (
                    <div className="h-96 rounded-card bg-surface-1 motion-safe:animate-pulse" aria-busy="true" />
                )
            ) : (
                <>
                    <div className="kbar">
                        <div className="seg mono" role="group" aria-label={t.berkas}>
                            {kerja!.map((b, i) => (
                                <button
                                    key={b.slug}
                                    type="button"
                                    aria-pressed={i === fi}
                                    onClick={() => (setFi(i), setPilih(null), setBlok(null))}
                                >
                                    {b.path}
                                </button>
                            ))}
                        </div>
                        <div className="seg" role="group" aria-label={t.bahasa}>
                            {BAHASA_KODE.map((b) => (
                                <button
                                    key={b}
                                    type="button"
                                    aria-pressed={b === bahasa}
                                    onClick={() => (setBahasa(b), setBlok(null))}
                                >
                                    {b.toUpperCase()}
                                </button>
                            ))}
                        </div>
                        <div className="seg" role="group" aria-label={t.mode}>
                            {MODE.map((m) => (
                                <button
                                    key={m}
                                    type="button"
                                    aria-pressed={m === mode}
                                    onClick={() => (setMode(m), setBlok(null))}
                                >
                                    {t.modes[m]}
                                </button>
                            ))}
                        </div>
                    </div>

                    {mode === "celah" && (
                        <div className="grid grid-cols-[minmax(0,1fr)_440px] gap-5 items-start max-desktop:grid-cols-1">
                            <CodeView
                                src={src}
                                path={file.path}
                                tanda={tanda}
                                label={label}
                                pilih={pilih}
                                onPick={(c) => setPilih(c.id)}
                                onBlok={setBlok}
                                onEnter={jadikan}
                                boxRef={box}
                            >
                                {blok && (
                                    <div
                                        className="codev__float"
                                        contentEditable={false}
                                        style={{ left: blok.x, top: blok.y }}
                                    >
                                        {tombol}
                                    </div>
                                )}
                            </CodeView>
                            <aside className="kside">
                                {pilihan ? (
                                    <GapForm
                                        key={pilihan.id}
                                        lang={lang}
                                        c={pilihan}
                                        total={file.celah.length}
                                        baris={{
                                            id: barisKe(file.sumber.id, pilihan.posisi.id),
                                            en: barisKe(file.sumber.en, pilihan.posisi.en),
                                        }}
                                        bahasa={bahasa}
                                        masalah={salah(pilihan.id)}
                                        onChange={(x) => ubahCelah(pilihan.id, x)}
                                        onNomor={(n) =>
                                            ubahBerkas((b) => ({
                                                ...b,
                                                celah: b.celah.map((x) =>
                                                    x.id === pilihan.id
                                                        ? { ...x, nomor: n }
                                                        : x.nomor === n
                                                          ? { ...x, nomor: pilihan.nomor }
                                                          : x,
                                                ),
                                            }))
                                        }
                                        onHapus={() => setDialog("hapus")}
                                        onKembali={() => setPilih(null)}
                                        tandai={() => jadikan(blok)}
                                    />
                                ) : (
                                    <section className="card" aria-labelledby="cl-h">
                                        <div className="card__head">
                                            <h2 id="cl-h">
                                                {t.daftar} <span className="mono small">{file.celah.length}</span>
                                            </h2>
                                            {tombol}
                                        </div>
                                        <p className="small">{t.cara}</p>
                                        {file.celah.length === 0 ? (
                                            <p className="small">{t.kosong}</p>
                                        ) : (
                                            <ol className="gaps">
                                                {urutkanCelah(file.celah).map((c) => {
                                                    const baris = barisKe(src, c.posisi[bahasa]);
                                                    return (
                                                        <li key={c.id}>
                                                            <button
                                                                type="button"
                                                                id={`gap-${c.id}`}
                                                                data-salah={salah(c.id).length ? "" : undefined}
                                                                onClick={() => setPilih(c.id)}
                                                            >
                                                                <span className="gaps__n mono">({c.nomor})</span>
                                                                <span className="mono">{c.jawaban}</span>
                                                                <span className="small">
                                                                    {baris
                                                                        ? t.baris(baris)
                                                                        : t.belumDi(bahasa.toUpperCase())}
                                                                </span>
                                                            </button>
                                                        </li>
                                                    );
                                                })}
                                            </ol>
                                        )}
                                    </section>
                                )}
                            </aside>
                        </div>
                    )}
                    {mode === "berkas" && (
                        <section className="card deck" aria-label={t.berkasLabel(bahasa.toUpperCase())}>
                            <p className="small">{t.berkasHint}</p>
                            <FileDrop
                                accept={jenis(file.path)}
                                maxBytes={1024 * 1024}
                                kinds={jenis(file.path)
                                    .filter((x) => x.startsWith("."))
                                    .join(", ")}
                                lang={lang}
                                compact
                                onFile={(f) => void f.text().then(tulis)}
                            />
                            <CodeArea
                                value={isiBerkas}
                                onChange={tulis}
                                path={file.path}
                                label={t.berkasLabel(bahasa.toUpperCase())}
                                hint={t.tabHint}
                            />
                            <div className="acts justify-end">
                                <button type="button" className="btn" disabled={isiBerkas === src} onClick={lepas}>
                                    {t.batal}
                                </button>
                                <button
                                    type="button"
                                    className="btn btn--primary"
                                    disabled={isiBerkas === src || !isiBerkas.trim()}
                                    onClick={terapkan}
                                >
                                    {t.terapkan}
                                </button>
                            </div>
                        </section>
                    )}
                    {mode === "pratinjau" && (
                        <>
                            <p className="small prsub">{t.pratinjauHint}</p>
                            <CodeView src={templat} path={file.path} tanda={tanda} label={label} />
                        </>
                    )}
                </>
            )}

            {dialog === "terbit" && kerja && (
                <TerbitDialog
                    lang={lang}
                    nama={nama}
                    masalah={masalah}
                    kerja={kerja}
                    sibuk={k.sibuk}
                    onLompat={lompat}
                    onTerbit={(catatan) => void k.terbitkan(catatan).then((ok) => ok && setDialog(null))}
                    onClose={() => setDialog(null)}
                />
            )}
            {dialog === "riwayat" && data && (
                <RiwayatDialog
                    lang={lang}
                    data={data}
                    dirty={k.dirty}
                    sibuk={k.sibuk}
                    onPulihkan={(v) => void k.pulihkan(v).then((ok) => ok && (setPilih(null), setDialog(null)))}
                    onClose={() => setDialog(null)}
                />
            )}
            {dialog === "buang" && (
                <Confirm
                    title={t.buangTitle}
                    body={t.buangBody}
                    no={PS[lang].cancel}
                    yes={t.buang}
                    danger
                    busy={k.sibuk}
                    onYes={() => void k.buang().then((ok) => ok && (setPilih(null), setDialog(null)))}
                    onNo={() => setDialog(null)}
                    lang={lang}
                />
            )}
            {dialog === "hapus" && pilihan && (
                <Confirm
                    title={t.hapusTitle(pilihan.nomor)}
                    body={t.hapusBody}
                    no={PS[lang].cancel}
                    yes={t.hapus}
                    danger
                    onYes={() => {
                        ubahBerkas((b) => ({
                            ...b,
                            celah: rapikanNomor(b.celah.filter((c) => c.id !== pilihan.id)),
                        }));
                        setDialog(null);
                        setPilih(null);
                    }}
                    onNo={() => setDialog(null)}
                    lang={lang}
                />
            )}
            {pindah !== null && (
                <Dialog
                    open
                    onClose={() => setPindah(null)}
                    title={t.pindahTitle}
                    sub={t.pindahBody}
                    lang={lang}
                    actions={
                        <>
                            <button type="button" className="btn dlg__left" onClick={() => setPindah(null)}>
                                {t.tetap}
                            </button>
                            <button type="button" className="btn btn--danger" onClick={() => keModul(pindah)}>
                                {t.buangPindah}
                            </button>
                            <button
                                type="button"
                                className="btn btn--primary"
                                disabled={k.sibuk}
                                aria-busy={k.sibuk || undefined}
                                onClick={() => void k.simpan().then((ok) => (ok ? keModul(pindah) : setPindah(null)))}
                            >
                                {t.simpanPindah}
                            </button>
                        </>
                    }
                >
                    {null}
                </Dialog>
            )}
        </>
    );
}
