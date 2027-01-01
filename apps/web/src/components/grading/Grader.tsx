/**
 * Penilaian › grading one Praktikan's TP (mockup 02's grader, a full-screen workspace): the group's members along the
 * top, their file (from R2, through IRIS) on the left, and every question that NIM answers on the right. Each question
 * scores 0, ½ or Penuh in one press or any value in the box; the ring adds up live, out of 100, and a complete TP goes
 * into the session's TP column. J and K move between Praktikan. The grader is a history entry: Esc or the back button
 * goes back to the groups.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
    ArrowLeftIcon,
    CalendarPlusIcon,
    CaretLeftIcon,
    CaretRightIcon,
    ChatTextIcon,
    ClockCounterClockwiseIcon,
    ClockIcon,
    CopyIcon,
    FileIcon,
    HourglassIcon,
    LockSimpleIcon,
    WarningIcon,
    XCircleIcon,
} from "@phosphor-icons/react";
import PdfViewer from "../ui/PdfViewer";
import { gantiLabel } from "../ui/PillGanti";
import Badge from "../v2/Badge";
import { useModal } from "../v2/Dialog";
import StateView from "../v2/StateView";
import PerpanjangDialog from "./PerpanjangDialog";
import HistoryDialog from "./HistoryDialog";
import PesanDialog from "./PesanDialog";
import { KS } from "./kabarStrings";
import { hakPenuh } from "../../lib/hak";
import { getJson, postJson, useMe } from "../../lib/app";
import { usePoll } from "../../lib/hooks";
import type { Lang } from "../../lib/kelas";
import { kelompokLabel, modulLabel } from "../../lib/labels";
import { bahasaKelas, pisahJawaban, poinNomor, totalTp } from "../../lib/tp";
import { TPS } from "../tp/tpStrings";
import { TeksTp, inisial, kunciDari, soalDari, usePaket, waktuPanjang, type PaketData } from "../tp/shared";
import { memberBadge } from "./derive";
import { PEN } from "./penilaianStrings";
import type { DetailPraktikan, GrupDinilai } from "./types";
import "../console/console.css";
import Switch from "../v2/Switch";

type Skor = Record<number, { skor: number | null; catatan: string | null }>;

export default function Grader({
    lang,
    modul,
    grup,
    awal,
    onBack,
    onChanged,
}: {
    lang: Lang;
    modul: number;
    grup: GrupDinilai;
    awal: number;
    onBack: () => void;
    onChanged: () => void;
}) {
    const t = TPS[lang];
    const [i, setI] = useState(Math.min(awal, Math.max(0, grup.anggota.length - 1)));
    const m = grup.anggota[i];
    const ref = useRef<HTMLDialogElement>(null);
    useModal(ref, true, onBack);
    // The final set and its keys, once for the whole group.
    const paket = usePaket(modul).data?.paket ?? null;
    const poll = usePoll(
        () =>
            getJson<DetailPraktikan>(`/api/tp/praktikan?modul=${modul}&nim=${encodeURIComponent(m.nim)}`).then((d) =>
                d.ok ? d : null,
            ),
        60_000,
        !!m,
        ["tp"],
        0,
        `${modul}:${m?.nim}`,
    );
    const d = poll.data && poll.data.nim === m?.nim ? poll.data : null;
    // Kirim Pesan and Beri Perpanjangan: whoever grades this TP, the TP right (ASO) and Admins; the extension itself is the
    // TP right and Admins only.
    const me = useMe();
    const bolehKabar = me?.hak?.tp === true || (!!me?.tier && hakPenuh({ tier: me.tier, badges: me.badges ?? [] }));
    const [pesan, setPesan] = useState(false);
    const [riwayat, setRiwayat] = useState(false);

    const go = (step: number) => {
        const n = grup.anggota.length;
        if (!n) return;
        setI((x) => (x + step + n) % n);
    };
    useEffect(() => {
        const on = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement | null;
            if (el && /INPUT|TEXTAREA|SELECT/.test(el.tagName)) return;
            if (el?.isContentEditable || e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.key === "j" || e.key === "J") {
                e.preventDefault();
                go(1);
            } else if (e.key === "k" || e.key === "K") {
                e.preventDefault();
                go(-1);
            }
        };
        window.addEventListener("keydown", on);
        return () => window.removeEventListener("keydown", on);
    });

    // The strip keeps the picked one in view when it scrolls sideways.
    const strip = useRef<HTMLUListElement>(null);
    useEffect(() => {
        strip.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }, [i]);

    if (!m) return null;
    const nameId = `gr-name-${m.nim}`;
    return (
        <div className="v2">
            <dialog
                ref={ref}
                className="ws-dlg grader"
                aria-labelledby={nameId}
                style={{ "--g": `var(--group-${(((grup.nomor || 1) - 1) % 10) + 1})` } as CSSProperties}
            >
                <div className="grader__in">
                    <header className="flex flex-wrap items-center gap-3">
                        <button type="button" className="btn" onClick={() => ref.current?.close()}>
                            <ArrowLeftIcon aria-hidden="true" />
                            {t.penilaian}
                        </button>
                        <span className="flex flex-wrap items-center gap-2">
                            <span className="mbadge" data-m={modul}>
                                TP {modulLabel(modul, lang)}
                            </span>
                            <span className="grp">
                                <i />
                                <b>{grup.nomor ? kelompokLabel(grup.nomor, lang) : t.tanpaKelompokH}</b>
                            </span>
                            {grup.klp && <Badge tone="muted">KLP {grup.klp}</Badge>}
                            {grup.ganti && <Badge tone="muted">{gantiLabel(grup.ganti, lang)}</Badge>}
                        </span>
                        <h2 className="sr" id={nameId}>
                            {m.nama}
                        </h2>
                        <button type="button" className="btn btn--ghost grader__hist" onClick={() => setRiwayat(true)}>
                            <ClockCounterClockwiseIcon aria-hidden="true" />
                            {PEN[lang].personHistory}
                        </button>
                        {(d?.boleh || bolehKabar) && (
                            <button type="button" className="btn btn--ghost grader__msg" onClick={() => setPesan(true)}>
                                <ChatTextIcon aria-hidden="true" />
                                {KS[lang].pesanBtn}
                            </button>
                        )}
                    </header>
                    <nav
                        className="grid grid-cols-[56px_minmax(0,1fr)_56px] gap-2 items-stretch"
                        aria-label={t.anggota}
                    >
                        <button
                            type="button"
                            className="gstrip__arrow"
                            aria-label={t.praktikanSebelum}
                            onClick={() => go(-1)}
                        >
                            <CaretLeftIcon aria-hidden="true" />
                        </button>
                        <ul className="gstrip__list" ref={strip}>
                            {grup.anggota.map((a, j) => {
                                const b = memberBadge(a, lang);
                                return (
                                    <li key={a.nim}>
                                        <button type="button" aria-current={j === i} onClick={() => setI(j)}>
                                            <span className="av">{inisial(a.nama)}</span>
                                            <b>{a.nama}</b>
                                            <Badge tone={b.tone}>{b.text}</Badge>
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                        <button
                            type="button"
                            className="gstrip__arrow"
                            aria-label={t.praktikanBerikut}
                            onClick={() => go(1)}
                        >
                            <CaretRightIcon aria-hidden="true" />
                        </button>
                    </nav>
                    {d ? (
                        <Isi
                            key={d.nim}
                            lang={lang}
                            modul={modul}
                            paket={paket}
                            d={d}
                            bolehKabar={bolehKabar}
                            go={go}
                            onSaved={() => {
                                poll.refresh();
                                onChanged();
                            }}
                        />
                    ) : (
                        <StateView kind="loading" title={PEN[lang].loadingTp} />
                    )}
                </div>
                {riwayat && (
                    <HistoryDialog
                        lang={lang}
                        modul={modul}
                        members={grup.anggota}
                        who={{ nim: m.nim, nama: m.nama }}
                        onClose={() => setRiwayat(false)}
                    />
                )}
                {pesan && (
                    <PesanDialog open onOpenChange={setPesan} lang={lang} modul={modul} nim={m.nim} nama={m.nama} />
                )}
            </dialog>
        </div>
    );
}

function Isi({
    lang,
    modul,
    paket,
    d,
    bolehKabar,
    go,
    onSaved,
}: {
    lang: Lang;
    modul: number;
    paket: PaketData["paket"] | null;
    d: DetailPraktikan;
    bolehKabar: boolean;
    go: (step: number) => void;
    onSaved: () => void;
}) {
    const t = TPS[lang];
    const p = PEN[lang];
    const bahasa = bahasaKelas(d.kelas);
    const soal = useMemo(() => (paket ? soalDari(paket, bahasa) : []), [paket, bahasa]);
    const kunci = useMemo(() => (paket ? kunciDari(paket, bahasa) : null), [paket, bahasa]);
    const fromApi = () =>
        Object.fromEntries(Object.entries(d.skor).map(([k, v]) => [Number(k), { skor: v.skor, catatan: v.catatan }]));
    const [skor, setSkor] = useState<Skor>(fromApi);
    // Another Asisten's change (live) while nothing is being typed here.
    const sejak = useRef(JSON.stringify(d.skor));
    useEffect(() => {
        const now = JSON.stringify(d.skor);
        if (now === sejak.current) return;
        sejak.current = now;
        setSkor(fromApi());
    }, [d.skor]);
    const nomor = d.nomor;
    // Scores another Asisten gave before the Per Modul list changed.
    const lainDari = (no: number) => d.skor[no]?.lain ?? null;
    const lainNo = nomor.filter((no) => lainDari(no) && skor[no]?.skor != null);
    const lainKode = [...new Set(lainNo.map((no) => lainDari(no)!))].join(", ");
    const per = Object.fromEntries(nomor.map((no) => [no, skor[no]?.skor ?? null]));
    const total = totalTp(per, nomor);
    const nDone = nomor.filter((no) => skor[no]?.skor != null).length;
    const [semuaKunci, setSemuaKunci] = useState(false);
    const [intip, setIntip] = useState<Record<number, boolean>>({});
    const [berkasI, setBerkasI] = useState(0);
    const [teksPdf, setTeksPdf] = useState<string[] | null>(null);
    const [lompat, setLompat] = useState<{ n: number; kali: number } | undefined>(undefined);
    const jawabanPdf = useMemo(() => (teksPdf ? pisahJawaban(teksPdf, nomor) : {}), [teksPdf, nomor.join()]);
    const [pjBuka, setPjBuka] = useState(false);

    const k = d.kiriman;
    const berkas = k?.berkas[berkasI];
    const pdf = !!berkas && /pdf/i.test(berkas.mime || berkas.nama);
    const telat = !!k && k.telatMenit !== null;
    const kunciNilai = !d.boleh || (telat && k?.terimaTelat !== true);
    const marked = k?.tanda === "kosong";
    const noFile = !marked && (!k || !k.berkas.length);

    const tulis = async (no: number, ubah: { skor?: number | null; catatan?: string }) => {
        const lama = skor[no] ?? { skor: null, catatan: null };
        const baru = {
            skor: ubah.skor !== undefined ? ubah.skor : lama.skor,
            catatan: ubah.catatan ?? lama.catatan,
        };
        setSkor((s) => ({ ...s, [no]: baru }));
        if (baru.skor === null && ubah.catatan !== undefined) return true; // a note waits for a score
        const r = await postJson<{ ok: boolean; kode?: string }>("/api/tp/nilai", {
            modul,
            nim: d.nim,
            nomor: no,
            skor: baru.skor,
            ...(ubah.catatan !== undefined ? { catatan: ubah.catatan } : {}),
        }).catch(() => ({ ok: false, kode: "" }));
        if (!r.ok) {
            setSkor((s) => ({ ...s, [no]: lama }));
            window.Toast?.show(
                r.kode === "bukan_pemegang"
                    ? d.pemegang
                        ? t.bukanPemegang
                        : t.bukanAdmin
                    : r.kode === "telat_belum_diterima"
                      ? t.telatBelum
                      : t.gagal,
                "warn",
            );
            return false;
        }
        onSaved();
        return true;
    };
    /** Takes the earlier grader's scores as they are, under my name. */
    const setujui = async () => {
        let semua = true;
        for (const no of lainNo) semua = (await tulis(no, { skor: skor[no]!.skor })) && semua;
        if (semua) window.Toast?.show(t.disetujui, "ok");
    };
    /** A question: into view, and the file to the page its answer was read from. */
    const loncat = (no: number) => {
        document.getElementById(`so-${no}`)?.scrollIntoView({ block: "start", behavior: "smooth" });
        const h = jawabanPdf[no]?.halaman;
        if (h) setLompat({ n: h, kali: Date.now() });
    };

    const aksi = async (url: string, body: Record<string, unknown>, ok?: string, undo?: () => void) => {
        const r = await postJson<{ ok: boolean; kode?: string }>(url, {
            modul,
            nim: d.nim,
            ...body,
        }).catch(() => ({
            ok: false,
            kode: "",
        }));
        if (!r.ok)
            return window.Toast?.show(
                r.kode === "bukan_pemegang" ? (d.pemegang ? t.bukanPemegang : t.bukanAdmin) : t.gagal,
                "warn",
            );
        if (ok) window.Toast?.show(ok, "ok", undo ? { undo } : undefined);
        onSaved();
    };
    const unmark = () => void aksi("/api/tp/tanda", { kosong: false });

    /* ----------------------------------------------------------- banners */
    const banners = (
        <>
            {!d.boleh && (
                <div className="gbanner" role="status">
                    <LockSimpleIcon aria-hidden="true" />
                    <p>
                        <b>{d.pemegang ? t.hanyaLihat(d.pemegangKode ?? d.pemegang) : t.hanyaLihatAdmin}</b>
                    </p>
                </div>
            )}
            {d.boleh && lainNo.length > 0 && (
                <div className="gbanner gbanner--warn" role="status">
                    <WarningIcon aria-hidden="true" />
                    <p>{t.nilaiLainBanner(lainKode)}</p>
                    <span className="acts">
                        <button type="button" className="btn" onClick={() => void setujui()}>
                            {t.setujuiNilai}
                        </button>
                    </span>
                </div>
            )}
            {d.tpSeelabs != null && (
                <div className="gbanner" role="status">
                    <CopyIcon aria-hidden="true" />
                    <p>{t.tpSeelabs(d.tpSeelabs)}</p>
                </div>
            )}
            {k?.perpanjangan && k.dikirimPada && (
                <div className="gbanner" role="status">
                    <CalendarPlusIcon aria-hidden="true" />
                    <p>{t.panjangBanner(waktuPanjang(k.dikirimPada, lang), waktuPanjang(k.perpanjangan, lang))}</p>
                </div>
            )}
            {telat && k.dikirimPada && (
                <div className={`gbanner${k.terimaTelat === true ? "" : " gbanner--warn"}`} role="status">
                    <ClockIcon aria-hidden="true" />
                    <p>
                        <b>{t.telatBanner(waktuPanjang(k.dikirimPada, lang), t.telatMenit(k.telatMenit!))}</b>{" "}
                        {k.terimaTelat !== true && (
                            <span>{k.terimaTelat === null ? t.telatPutuskan : t.telatTolak}</span>
                        )}
                    </p>
                    {d.boleh && (
                        <span className="acts">
                            <button
                                type="button"
                                className={k.terimaTelat === true ? "btn" : "btn btn--primary"}
                                aria-pressed={k.terimaTelat === true}
                                onClick={() => void aksi("/api/tp/telat", { terima: true })}
                            >
                                {t.terima}
                            </button>
                            <button
                                type="button"
                                className="btn"
                                aria-pressed={k.terimaTelat === false}
                                onClick={() => void aksi("/api/tp/telat", { terima: false })}
                            >
                                {t.tolakTelat}
                            </button>
                        </span>
                    )}
                </div>
            )}
            {marked && (
                <div className="gbanner gbanner--warn" role="status">
                    <XCircleIcon aria-hidden="true" />
                    <p>
                        <b>{t.ditandaiH}</b>
                    </p>
                    {d.boleh && (
                        <span className="acts">
                            <button type="button" className="btn" onClick={unmark}>
                                {t.batalTanda}
                            </button>
                        </span>
                    )}
                </div>
            )}
            {noFile && d.perpanjang && (
                <div className="gbanner" role="status">
                    <CalendarPlusIcon aria-hidden="true" />
                    <p>
                        {t.perpanjangAktif(waktuPanjang(d.perpanjang.sampai, lang))}
                        {d.perpanjang.alasan ? ` · ${d.perpanjang.alasan}` : ""}
                    </p>
                    {bolehKabar && (
                        <span className="acts">
                            <button type="button" className="btn" onClick={() => setPjBuka(true)}>
                                {t.ubahPerpanjang}
                            </button>
                        </span>
                    )}
                </div>
            )}
            {noFile && (
                <div className="gbanner" role="status">
                    <HourglassIcon aria-hidden="true" />
                    <p>
                        <b>{t.belumBerkas}.</b>{" "}
                        <span>{t.belumBerkasBody(d.nama.split(" ")[0] ?? d.nama, d.keadaan === "tutup")}</span>
                    </p>
                    {d.keadaan === "tutup" && (d.boleh || bolehKabar) && (
                        <span className="acts">
                            {bolehKabar && !d.perpanjang && (
                                <button type="button" className="btn" onClick={() => setPjBuka(true)}>
                                    {t.beriPerpanjang}
                                </button>
                            )}
                            {d.boleh && (
                                <button
                                    type="button"
                                    className="btn btn--primary"
                                    onClick={() =>
                                        void aksi("/api/tp/tanda", { kosong: true }, t.ditandaiKosong, unmark)
                                    }
                                >
                                    {t.tandaiKosong}
                                </button>
                            )}
                        </span>
                    )}
                </div>
            )}
        </>
    );

    /* -------------------------------------------------------------- file */
    const file = k && !marked && k.berkas.length > 0 && (
        <section className="gfile" aria-label={t.tabBerkas}>
            {k.berkas.length > 1 && (
                <div className="seg flex flex-wrap gap-2" role="group" aria-label={t.pilihBerkas}>
                    {k.berkas.map((b) => (
                        <button key={b.i} type="button" aria-pressed={b.i === berkasI} onClick={() => setBerkasI(b.i)}>
                            {b.nama}
                        </button>
                    ))}
                </div>
            )}
            {pdf ? (
                <PdfViewer
                    key={`${k.id}-${berkasI}`}
                    url={`/api/tp/berkas?id=${k.id}&i=${berkasI}`}
                    name={berkas!.nama}
                    lang={lang}
                    shape="page"
                    lompat={lompat}
                    onTeks={setTeksPdf}
                />
            ) : (
                <StateView
                    kind="empty"
                    title={t.bukanPdfH}
                    body={t.bukanPdfBody}
                    action={
                        <a className="btn" href={`/api/tp/berkas?id=${k.id}&i=${berkasI}&unduh=1`}>
                            <FileIcon aria-hidden="true" />
                            {t.unduh}
                        </a>
                    }
                />
            )}
        </section>
    );

    /* ---------------------------------------------------------- Per soal */
    const c = 2 * Math.PI * 16;
    const question = (no: number) => {
        const q = soal[no - 1];
        const v = skor[no]?.skor ?? null;
        const max = poinNomor(no);
        const dariPdf = jawabanPdf[no];
        const keyOpen = semuaKunci || !!intip[no];
        const key = kunci?.[no - 1] ?? null;
        return (
            <li key={no} id={`so-${no}`} className={`so${v != null ? " is-set" : ""}`}>
                <div className="so__h">
                    <span className="grid place-items-center size-8 flex-none rounded-full bg-accent text-accent-ink font-bold mono">
                        {no}
                    </span>
                    <p>{q?.teks}</p>
                    {lainDari(no) && v != null && <Badge tone="warn">{t.nilaiLainSoal(lainDari(no)!)}</Badge>}
                </div>
                {q?.bagian && (
                    <ol className="m-0 pl-14 grid gap-1 text-[0.94rem] text-muted" type="a">
                        {q.bagian.map((x) => (
                            <li key={x}>{x}</li>
                        ))}
                    </ol>
                )}
                {dariPdf?.teks ? (
                    <div className="so__a">
                        <span className="so__ah">
                            <span className="eyebrow">{t.jawabanPdf}</span>
                            <button
                                type="button"
                                className="linkbtn"
                                onClick={() => setLompat({ n: dariPdf.halaman, kali: Date.now() })}
                            >
                                {t.halaman(dariPdf.halaman)}
                            </button>
                        </span>
                        <p>{dariPdf.teks}</p>
                    </div>
                ) : pdf ? (
                    <div className="so__a so__a--none">
                        <p className="small">
                            {t.tanpaTeks}{" "}
                            {dariPdf && (
                                <button
                                    type="button"
                                    className="linkbtn"
                                    onClick={() => setLompat({ n: dariPdf.halaman, kali: Date.now() })}
                                >
                                    {t.lihatHalaman(dariPdf.halaman)}
                                </button>
                            )}
                        </p>
                    </div>
                ) : null}
                {!semuaKunci && (
                    <button
                        type="button"
                        className="disc justify-self-start"
                        aria-expanded={keyOpen}
                        onClick={() => setIntip({ ...intip, [no]: !intip[no] })}
                    >
                        <CaretRightIcon aria-hidden="true" />
                        {t.intipKunci}
                    </button>
                )}
                {keyOpen && (
                    <div className="so__key small">
                        <b>{t.kunci}</b>
                        {key?.teks.trim() ? (
                            <TeksTp md={key.teks} gambar={key.gambar} lang={lang} />
                        ) : (
                            <span>{t.kunciKosong}</span>
                        )}
                    </div>
                )}
                <div className="so__score">
                    <div className="seg" role="group" aria-label={t.nilaiNo(no)}>
                        {(
                            [
                                [0, "0"],
                                [max / 2, t.setengah],
                                [max, t.penuh],
                            ] as const
                        ).map(([x, l]) => (
                            <button
                                key={l}
                                type="button"
                                data-v={x}
                                aria-pressed={v === x}
                                disabled={kunciNilai}
                                // Pressing the one that is on again takes the score back (empty).
                                onClick={() => void tulis(no, { skor: v === x ? null : x })}
                            >
                                {l}
                            </button>
                        ))}
                    </div>
                    <label className="field so__num">
                        <span className="sr">{t.nilaiBebas}</span>
                        <NilaiBebas nilai={v} maks={max} off={kunciNilai} onSet={(x) => void tulis(no, { skor: x })} />
                    </label>
                    <span className="mono small">/ {max}</span>
                </div>
                <label className="field h-10">
                    <span className="sr">{t.catatan}</span>
                    <CatatanField
                        awal={skor[no]?.catatan ?? ""}
                        off={kunciNilai}
                        placeholder={t.catatanPlaceholder}
                        onSave={(x) => void tulis(no, { catatan: x })}
                    />
                </label>
            </li>
        );
    };

    const all = nDone >= nomor.length;
    return (
        <>
            {banners}
            <PerpanjangDialog
                open={pjBuka}
                onOpenChange={setPjBuka}
                lang={lang}
                modul={modul}
                nim={d.nim}
                nama={d.nama}
                ada={d.perpanjang ?? null}
                onSaved={onSaved}
            />
            {/* No file, or marked as none: the banner above says so, and there is nothing to read or score (mockup). */}
            <div className="grader__body" hidden={!nomor.length}>
                {file}
                <section className="gscore" aria-label={p.perSoal}>
                    <div className="gscore__head">
                        <span className="donut donut--lg" role="img" aria-label={p.donut(nDone, nomor.length)}>
                            <svg viewBox="0 0 40 40" aria-hidden="true">
                                <circle r="16" cx="20" cy="20" />
                                <circle
                                    r="16"
                                    cx="20"
                                    cy="20"
                                    className="donut__on"
                                    style={{
                                        strokeDasharray: `${nomor.length ? (c * nDone) / nomor.length : 0} ${c}`,
                                    }}
                                />
                            </svg>
                            <b className="mono">
                                {nDone}/{nomor.length}
                            </b>
                        </span>
                        <span>
                            <b>{all ? t.tpTotal(total ?? 0) : t.dinilaiDari(nDone, nomor.length)}</b>
                            <span className="small">{all ? t.semuaSudah : t.sementara(total ?? 0)}</span>
                        </span>
                        <Switch aria-label={t.semuaKunci} checked={semuaKunci} onChange={setSemuaKunci}>
                            {t.kunci}
                        </Switch>
                    </div>
                    <div className="jump" role="group" aria-label={p.jumpTo}>
                        {nomor.map((no) => (
                            <button
                                key={no}
                                type="button"
                                aria-label={p.jumpN(no)}
                                data-set={skor[no]?.skor != null || undefined}
                                onClick={() => loncat(no)}
                            >
                                {no}
                            </button>
                        ))}
                    </div>
                    <ol className={`sol${kunciNilai ? " is-locked" : ""}`}>{nomor.map(question)}</ol>
                </section>
            </div>
            <footer className="grader__foot">
                <p className="small">{t.graderFoot}</p>
                <span className="acts">
                    <button type="button" className="btn" onClick={() => go(-1)}>
                        <CaretLeftIcon aria-hidden="true" />
                        {t.sebelumnya}
                    </button>
                    <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => {
                            if (nDone) window.Toast?.show(t.tersimpanNama(d.nama), "ok");
                            go(1);
                        }}
                    >
                        {all ? t.simpanLanjutSudah : t.simpanLanjut}
                        <CaretRightIcon aria-hidden="true" />
                    </button>
                </span>
            </footer>
        </>
    );
}

function NilaiBebas({
    nilai,
    maks,
    off,
    onSet,
}: {
    nilai: number | null;
    maks: number;
    off: boolean;
    onSet: (v: number | null) => void;
}) {
    const [v, setV] = useState(nilai == null ? "" : String(nilai));
    useEffect(() => setV(nilai == null ? "" : String(nilai)), [nilai]);
    const simpan = () => {
        const s = v.trim().replace(",", ".");
        if (s === "") return nilai != null && onSet(null);
        const n = Number(s);
        if (!Number.isFinite(n) || n < 0 || n > maks) return setV(nilai == null ? "" : String(nilai));
        if (n !== nilai) onSet(Math.round(n * 10) / 10);
    };
    return (
        <input
            inputMode="decimal"
            placeholder="·"
            disabled={off}
            value={v}
            onChange={(e) => setV(e.target.value)}
            onBlur={simpan}
            onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        />
    );
}

function CatatanField({
    awal,
    off,
    placeholder,
    onSave,
}: {
    awal: string;
    off: boolean;
    placeholder: string;
    onSave: (c: string) => void;
}) {
    const [v, setV] = useState(awal);
    useEffect(() => setV(awal), [awal]);
    return (
        <input
            disabled={off}
            placeholder={placeholder}
            maxLength={500}
            value={v}
            onChange={(e) => setV(e.target.value)}
            onBlur={() => v.trim() !== (awal ?? "").trim() && onSave(v.trim())}
            onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        />
    );
}
