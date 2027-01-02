/** Presentasi and Skema Rangkaian: one card per module with its file and its link, which may both be in use. A deck has a link for each class; a schematic falls back to the module's own image. */
import { useState, type FormEvent } from "react";
import { ArrowSquareOutIcon, CircuitryIcon, EyeIcon, FilePdfIcon, ImageIcon, TrashIcon } from "@phosphor-icons/react";
import { getJson, MODUL_NAMA, postJson, skemaBawaan } from "../../../lib/app";
import { usePoll } from "../../../lib/hooks";
import { bahasaKonten, type Lang } from "../../../lib/language";
import { modulLabel } from "../../../lib/labels";
import { useDirektori } from "../../../lib/team/people";
import { bacaTautan, namaLayanan, TAUTAN_SKEMA, TAUTAN_SLIDES, tautanBingkai } from "../../../lib/module/links";
import { unggahBerkas } from "../../../lib/send-file";
import SlidesDialog from "../../shell/SlidesDialog";
import FileDrop from "../../ui/FileDrop";
import SchematicViewer from "../../ui/SchematicViewer";
import Badge from "../../ui/Badge";
import Confirm from "../../ui/Confirm";
import Dialog from "../../ui/Dialog";
import Field from "../../ui/Field";
import LoadView from "../../ui/LoadView";
import { SKM, SLD } from "./berkasStrings";
import { kapan } from "./kapan";
import { PS } from "./persiapanStrings";
import { TS } from "./tabStrings";
import { useBolehJadwal } from "./TanpaHak";
import { Paged } from "../../ui/Pager";

type Kelas = "id" | "en";
interface Item {
    id: number;
    modul: number | null;
    namaBerkas: string;
    url: string;
    jenis: "berkas" | "tautan";
    aktif: boolean;
    /** Slides only: whose link it is. */
    bahasa?: Kelas;
    diunggahOleh: string;
    diunggahPada: string;
}
type Lihat = { url: string; judul: string; item?: Item };
type Jawab = { ok: boolean; kode?: string };

const MB = 1024 * 1024;
/** What differs between the two tabs; the API is the same under each name. */
const BEDA = {
    slides: {
        api: "slides",
        accept: ["application/pdf"],
        max: 20 * MB,
        kinds: "PDF",
        tautan: TAUTAN_SLIDES,
        contoh: "https://canva.link/…",
    },
    skema: {
        api: "schematic",
        accept: ["image/png", "image/jpeg", "image/webp"],
        max: 8 * MB,
        kinds: "PNG, JPG, WebP",
        tautan: TAUTAN_SKEMA,
        contoh: "https://wokwi.com/projects/…",
    },
} as const;

/** "https://www.canva.com/design/DAF8xQ2.../view?embed" -> "canva.com/design/DAF8xQ2…" */
const pendek = (url: string) =>
    /canva\.com\/design\/[^/]{1,8}/.exec(url)?.[0].concat("…") ?? url.replace(/^https:\/\//, "");

export default function BerkasTab({ jenis, lang }: { jenis: "slides" | "skema"; lang: Lang }) {
    const t = SLD[lang];
    const s = SKM[lang];
    const boleh = useBolehJadwal();
    const dir = useDirektori();
    const { api } = BEDA[jenis];
    const slides = jenis === "slides";
    const daftar = usePoll(
        () =>
            getJson<{ ok: boolean; daftar: Item[] }>(`/api/presentasi/${api}-list`).then((d) =>
                d.ok ? d.daftar : Promise.reject(new Error(api)),
            ),
        120_000,
        true,
        ["presentasi"],
    );
    const [lihat, setLihat] = useState<Lihat | null>(null);
    const [hapus, setHapus] = useState<Item | null>(null);
    const [sibuk, setSibuk] = useState(false);

    if (!daftar.data)
        return (
            <LoadView
                lang={lang}
                poll={daftar}
                loading={<div className="h-96 rounded-card bg-surface-1 motion-safe:animate-pulse" aria-busy="true" />}
                failed={TS[lang].failTitle}
            />
        );

    const nama = (m: number) => modulLabel(m, lang);
    const aktif = daftar.data.filter((d) => d.aktif && d.modul !== null);
    const lama = slides ? daftar.data.filter((d) => d.modul === null) : [];
    const kosong = slides ? [] : [1, 2, 3, 4].filter((m) => !skemaBawaan(m) && !aktif.some((d) => d.modul === m));
    const gambarnya = lihat && !slides && !tautanBingkai(lihat.url);

    async function pasang(d: Item, m: number) {
        const r = await postJson<Jawab>("/api/presentasi/slides-assign", { id: d.id, modul: m }).catch(() => ({
            ok: false,
        }));
        window.Toast?.show(r.ok ? t.assigned(d.namaBerkas, nama(m)) : t.fail, r.ok ? "ok" : "danger");
        daftar.refresh();
    }
    async function buang(d: Item) {
        setSibuk(true);
        const r = await postJson<Jawab>(`/api/presentasi/${api}-delete`, { id: d.id }).catch(() => ({
            ok: false,
        }));
        setSibuk(false);
        daftar.refresh();
        if (!r.ok) return window.Toast?.show(t.fail, "danger");
        setHapus(null);
        const m = d.modul === null ? "" : nama(d.modul);
        window.Toast?.show(
            slides
                ? m
                    ? t.deleted(m)
                    : t.deletedOld
                : (d.jenis === "tautan" ? s.deletedLink : skemaBawaan(d.modul!) ? s.deleted : s.deletedNone)(m),
            "ok",
        );
    }
    const tanya = (d: Item) => {
        const m = d.modul === null ? "" : nama(d.modul);
        if (slides)
            return {
                judul: m ? t.delTitle(m) : t.delOld,
                isi: `${d.namaBerkas}. ${t.delBody}${d.jenis === "berkas" ? ` ${t.delFile}` : ""}`,
            };
        return {
            judul: s.delTitle(m),
            isi:
                d.jenis === "tautan"
                    ? s.delBodyLink
                    : `${skemaBawaan(d.modul!) ? s.delBody : s.delBodyNone} ${s.delFile}`,
        };
    };

    return (
        <>
            <p className="small prsub">
                {slides ? t.accepted : [...kosong.map((m) => s.noneYet(nama(m))), s.accepted].join(" ")}
            </p>
            <div className="decks">
                {[1, 2, 3, 4].map((m) => (
                    <Kartu
                        key={m}
                        jenis={jenis}
                        lang={lang}
                        modul={m}
                        boleh={boleh}
                        punya={aktif.filter((d) => d.modul === m)}
                        onLihat={setLihat}
                        onHapus={setHapus}
                        onUbah={daftar.refresh}
                    />
                ))}
            </div>
            {lama.length > 0 && (
                <section className="card" aria-labelledby="old-h">
                    <div className="card__head">
                        <div>
                            <h2 id="old-h">{t.oldTitle}</h2>
                            <p className="small">{t.oldSub}</p>
                        </div>
                    </div>
                    <Paged items={lama} id="berkas-lama" size={5} lang={lang}>
                        {(hal) => (
                            <ul className="oldlist">
                                {hal.map((d) => (
                                    <li key={d.id}>
                                        <span>
                                            <b>{d.namaBerkas}</b>
                                            <span className="small">
                                                {t.by(dir.nama(d.diunggahOleh), kapan(d.diunggahPada, lang))}
                                            </span>
                                        </span>
                                        <span className="acts">
                                            <button
                                                type="button"
                                                className="btn btn--small"
                                                onClick={() => setLihat({ url: d.url, judul: d.namaBerkas, item: d })}
                                            >
                                                <EyeIcon aria-hidden="true" />
                                                {t.view}
                                            </button>
                                            {boleh && (
                                                <>
                                                    <span className="small">{t.useFor}</span>
                                                    <span className="seg" role="group" aria-label={t.useFor}>
                                                        {[1, 2, 3, 4].map((m) => (
                                                            <button
                                                                key={m}
                                                                type="button"
                                                                onClick={() => void pasang(d, m)}
                                                            >
                                                                {nama(m)}
                                                            </button>
                                                        ))}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        className="btn btn--small btn--danger"
                                                        aria-label={`${t.del} ${d.namaBerkas}`}
                                                        onClick={() => setHapus(d)}
                                                    >
                                                        <TrashIcon aria-hidden="true" />
                                                        {t.del}
                                                    </button>
                                                </>
                                            )}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Paged>
                </section>
            )}

            {slides && (
                <SlidesDialog
                    open={!!lihat}
                    onOpenChange={(o) => !o && setLihat(null)}
                    list={lihat?.item ? [lihat.item as Item & { bahasa: Kelas }] : []}
                    modul={lihat?.item?.modul ?? undefined}
                    lang={lang}
                />
            )}
            {!slides && (
                <SchematicViewer
                    open={!!gambarnya}
                    onOpenChange={(o) => !o && setLihat(null)}
                    src={gambarnya ? lihat.url : ""}
                    title={lihat?.judul ?? ""}
                    lang={lang}
                />
            )}
            {!slides && lihat && !gambarnya && (
                <Dialog
                    open
                    onClose={() => setLihat(null)}
                    title={lihat.judul}
                    size="sheet"
                    lang={lang}
                    actions={
                        <a className="btn" href={lihat.url} target="_blank" rel="noopener noreferrer">
                            <ArrowSquareOutIcon aria-hidden="true" />
                            {s.open}
                        </a>
                    }
                >
                    <iframe
                        className="w-full h-[70vh] rounded-ctl border border-hairline"
                        src={lihat.url}
                        title={lihat.judul}
                        allowFullScreen
                    />
                </Dialog>
            )}
            {hapus && (
                <Confirm
                    title={tanya(hapus).judul}
                    body={tanya(hapus).isi}
                    no={PS[lang].cancel}
                    yes={t.del}
                    danger
                    busy={sibuk}
                    onYes={() => void buang(hapus)}
                    onNo={() => setHapus(null)}
                    lang={lang}
                />
            )}
        </>
    );
}

function Kartu({
    jenis,
    lang,
    modul,
    boleh,
    punya,
    onLihat,
    onHapus,
    onUbah,
}: {
    jenis: "slides" | "skema";
    lang: Lang;
    modul: number;
    boleh: boolean;
    punya: Item[];
    onLihat: (x: Lihat) => void;
    onHapus: (d: Item) => void;
    onUbah: () => void;
}) {
    const t = SLD[lang];
    const s = SKM[lang];
    const beda = BEDA[jenis];
    const slides = jenis === "slides";
    const label = modulLabel(modul, lang);
    const judul = `${label} · ${MODUL_NAMA[modul]}`;
    const berkas = punya.find((d) => d.jenis === "berkas");
    const adaTautan = punya.some((d) => d.jenis === "tautan");
    /** What the card shows; untouched, it is the source in use. */
    const [pilih, setPilih] = useState<"berkas" | "tautan" | null>(null);
    const mode = pilih ?? (!berkas && adaTautan ? "tautan" : "berkas");
    const [kelas, setKelas] = useState<Kelas>(bahasaKonten(lang));
    const [tik, setTik] = useState<Partial<Record<Kelas, { url: string; nama: string }>>>({});
    const [salah, setSalah] = useState<string | null>(null);
    const [besar, setBesar] = useState<number | null>(null);
    const [sibuk, setSibuk] = useState(false);
    const [rusak, setRusak] = useState<string | null>(null);

    const tautan = punya.find((d) => d.jenis === "tautan" && (!slides || (d.bahasa ?? "id") === kelas));
    const kini = mode === "tautan" ? tautan : berkas;
    const src = kini?.url ?? (!slides && mode === "berkas" ? skemaBawaan(modul) : null);
    const asli = {
        url: tautan?.url.replace(/\?embed$/, "") ?? "",
        nama: tautan && tautan.namaBerkas !== "Canva" ? tautan.namaBerkas : "",
    };
    const isi = tik[kelas] ?? asli;
    const ketik = (x: Partial<typeof isi>) => {
        setSalah(null);
        setTik((v) => ({ ...v, [kelas]: { ...isi, ...x } }));
    };
    const kata = slides
        ? { berkas: t.pdf, tautan: t.canva, dua: t.both, kosong: t.none }
        : {
              berkas: s.image,
              tautan: s.link,
              dua: s.both,
              kosong: skemaBawaan(modul) ? s.builtIn : s.none,
          };
    const lencana = berkas && adaTautan ? kata.dua : adaTautan ? kata.tautan : berkas ? kata.berkas : kata.kosong;
    const hampa = !punya.length && (slides || !skemaBawaan(modul));

    async function unggah(f: File) {
        setSibuk(true);
        setBesar(null);
        try {
            const b = await unggahBerkas(
                `/api/presentasi/${beda.api}-unggah`,
                f,
                slides ? f.name : `skema-m${modul}-${f.name}`,
            );
            const r = await postJson<Jawab>(`/api/presentasi/${beda.api}-save`, {
                url: b.url,
                namaBerkas: f.name,
                modul,
            });
            if (!r.ok) throw new Error(r.kode);
            window.Toast?.show(slides ? t.replaced(label) : s.replaced(label), "ok");
            onUbah();
        } catch {
            window.Toast?.show(slides ? t.uploadFail : s.uploadFail, "danger");
        }
        setSibuk(false);
    }
    const galat = (kode?: string) => (slides ? t : s).errors[kode ?? ""];
    async function simpan(e: FormEvent) {
        e.preventDefault();
        const cek = bacaTautan(isi.url, beda.tautan);
        if (!cek.ok) return setSalah(galat(cek.kode) ?? t.fail);
        setSibuk(true);
        const r = await postJson<Jawab>(`/api/presentasi/${beda.api}-link`, {
            modul,
            url: isi.url,
            ...(slides && { nama: isi.nama, bahasa: kelas }),
        }).catch((): Jawab => ({ ok: false }));
        setSibuk(false);
        if (!r.ok) return galat(r.kode) ? setSalah(galat(r.kode)!) : window.Toast?.show(t.fail, "danger");
        window.Toast?.show(
            slides ? t.replacedLink(label, kelas === "en" ? t.kelasEn : t.kelasId) : s.replaced(label),
            "ok",
        );
        setTik((v) => ({ ...v, [kelas]: undefined }));
        onUbah();
    }

    const pratinjau = () => {
        if (!src)
            return (
                <div className="pthumb border border-dashed border-hairline-strong text-muted text-[0.9rem]">
                    {slides ? <FilePdfIcon aria-hidden="true" /> : <ImageIcon aria-hidden="true" />}
                    <span>
                        {slides
                            ? mode === "tautan"
                                ? t.emptyLink
                                : t.emptyPdf
                            : mode === "tautan"
                              ? s.emptyLink
                              : s.empty}
                    </span>
                </div>
            );
        if (!slides && !tautanBingkai(src))
            return rusak === src ? (
                <div className="pthumb border border-dashed border-hairline-strong text-muted text-[0.9rem]">
                    <ImageIcon aria-hidden="true" />
                    <span>{s.broken}</span>
                </div>
            ) : (
                <div className="pthumb pthumb--img">
                    <img src={src} alt={judul} loading="lazy" onError={() => setRusak(src)} />
                </div>
            );
        return (
            <div className={`pthumb${mode === "tautan" ? " pthumb--link" : ""}`}>
                {mode === "tautan" ? (
                    slides ? null : (
                        <CircuitryIcon aria-hidden="true" />
                    )
                ) : (
                    <FilePdfIcon aria-hidden="true" />
                )}
                {mode === "tautan" ? <b>{slides ? t.preview : namaLayanan(src)}</b> : null}
                <span className="mono small">{mode === "tautan" ? pendek(src) : kini?.namaBerkas}</span>
            </div>
        );
    };

    return (
        <article className="card deck" data-tone={hampa && !slides ? "warn" : undefined} aria-label={judul}>
            <div className="card__head">
                <span className="mbadge" data-m={modul}>
                    {label}
                </span>
                <Badge tone={hampa ? "warn" : slides || punya.length ? "ok" : "muted"}>{lencana}</Badge>
            </div>
            <div className="seg" role="group" aria-label={`${slides ? t.src : s.src} ${label}`}>
                {(["berkas", "tautan"] as const).map((x) => (
                    <button key={x} type="button" aria-pressed={x === mode} onClick={() => setPilih(x)}>
                        {kata[x]}
                    </button>
                ))}
            </div>
            {slides && mode === "tautan" && (
                <div className="seg" role="group" aria-label={`${t.kelas} ${label}`}>
                    {(["id", "en"] as const).map((x) => (
                        <button
                            key={x}
                            type="button"
                            aria-pressed={x === kelas}
                            onClick={() => (setKelas(x), setSalah(null))}
                        >
                            {x === "en" ? t.kelasEn : t.kelasId}
                        </button>
                    ))}
                </div>
            )}
            {pratinjau()}
            {src && (
                <div className="acts">
                    {rusak !== src && (
                        <button
                            type="button"
                            className="btn btn--small"
                            aria-label={`${t.view} ${judul}`}
                            onClick={() => onLihat({ url: src, judul, item: kini })}
                        >
                            <EyeIcon aria-hidden="true" />
                            {t.view}
                        </button>
                    )}
                    {boleh && kini && (
                        <button
                            type="button"
                            className="btn btn--small btn--danger"
                            aria-label={`${t.del} ${judul}`}
                            onClick={() => onHapus(kini)}
                        >
                            <TrashIcon aria-hidden="true" />
                            {t.del}
                        </button>
                    )}
                </div>
            )}
            {boleh && mode === "berkas" && besar !== null && (
                <div className="gbanner gbanner--warn" role="alert">
                    <span>
                        {t.bigWhy(String(Math.ceil(besar / MB)))} {t.bigTodo}{" "}
                        <button type="button" className="linkbtn" onClick={() => (setBesar(null), setPilih("tautan"))}>
                            {t.useLink}
                        </button>
                    </span>
                </div>
            )}
            {boleh && mode === "berkas" && (
                <FileDrop
                    accept={[...beda.accept]}
                    maxBytes={beda.max}
                    kinds={beda.kinds}
                    busy={sibuk}
                    lang={lang}
                    compact
                    onFile={(f) => void unggah(f)}
                    onTooBig={slides ? (f) => setBesar(f.size) : undefined}
                />
            )}
            {boleh && mode === "tautan" && (
                <form className="deck__link" noValidate onSubmit={(e) => void simpan(e)}>
                    <Field label={slides ? t.canvaUrl : s.linkLabel} error={salah ?? undefined}>
                        <input
                            type="url"
                            inputMode="url"
                            placeholder={beda.contoh}
                            value={isi.url}
                            aria-invalid={salah ? true : undefined}
                            onChange={(e) => ketik({ url: e.target.value })}
                        />
                    </Field>
                    {slides && (
                        <Field label={t.canvaName}>
                            <input
                                maxLength={200}
                                placeholder={t.canvaNamePh}
                                value={isi.nama}
                                onChange={(e) => ketik({ nama: e.target.value })}
                            />
                        </Field>
                    )}
                    <button
                        type="submit"
                        className="btn"
                        disabled={
                            sibuk || !isi.url.trim() || (isi.url.trim() === asli.url && isi.nama.trim() === asli.nama)
                        }
                    >
                        {t.save}
                    </button>
                </form>
            )}
        </article>
    );
}
