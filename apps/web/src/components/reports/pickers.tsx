/**
 * Adding blocks to a written report: the insert menu (search, text blocks, data blocks) and, for each data block, a picker
 * that takes the snapshot the block keeps.
 */
import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import type { IconProps } from "@phosphor-icons/react";
import {
    CalendarBlankIcon,
    CalendarDotsIcon,
    CameraIcon,
    ChartLineUpIcon,
    CheckSquareIcon,
    HandCoinsIcon,
    InfoIcon,
    ListDashesIcon,
    MinusIcon,
    ParagraphIcon,
    StudentIcon,
    TableIcon,
    TerminalWindowIcon,
    TextHIcon,
    UsersThreeIcon,
    WarningIcon,
} from "@phosphor-icons/react";
import { getJson, tanggalPanjang } from "../../lib/app";
import { namaPeriode, rupiah } from "../../lib/bayar";
import { hariIniWib } from "../../lib/jadwal";
import { semesterDariTanggal } from "../../lib/jadwal-parser";
import { jamServer } from "../../lib/jam";
import type { Kelas } from "../../lib/kelas";
import { hariLabel, kelasLabel, kelompokLabel, modulLabel, slotLabel } from "../../lib/labels";
import { BLOK_DATA, BLOK_TEKS, type JenisBlok, type Kejadian, type SesiLaporan } from "../../lib/laporan";
import { useSegar } from "../../lib/siaran";
import { unggahBerkas } from "../../lib/unggah";
import { useBayar } from "../bayar/data";
import { FileDrop } from "../ui/Controls";
import Dialog from "../ui/Dialog";
import Field from "../ui/Field";
import StateView from "../ui/StateView";
import type { VChart, VSesi } from "./blocks";
import { jamKejadian, jamSlot, kalimatKejadian, kirim, labelSesi, type Riwayat } from "./data";
import { DS } from "./dokumen/strings";
import type { Ctx } from "./home/umum";
import type { Rekap } from "./SessionPage";
import { Paged } from "../ui/Pager";

const IKON: Record<JenisBlok, ComponentType<IconProps>> = {
    p: ParagraphIcon,
    h: TextHIcon,
    list: ListDashesIcon,
    check: CheckSquareIcon,
    callout: InfoIcon,
    div: MinusIcon,
    sesi: CalendarBlankIcon,
    kelompok: UsersThreeIcon,
    praktikan: StudentIcon,
    nilai: TableIcon,
    chart: ChartLineUpIcon,
    kejadian: WarningIcon,
    foto: CameraIcon,
    serial: TerminalWindowIcon,
    slot: CalendarDotsIcon,
    bayar: HandCoinsIcon,
};

/** Every kind of block by name; Enter takes the first match. Mounted while open. */
export function InsertMenu({ onClose, onPick, c }: { onClose(): void; onPick(k: JenisBlok): void; c: Ctx }) {
    const { t, lang } = c;
    const [q, setQ] = useState("");
    const cari = useRef<HTMLInputElement>(null);
    useEffect(() => cari.current?.focus(), []);
    const cocok = (list: readonly JenisBlok[]) =>
        list.filter((k) => t.blk[k]!.join(" ").toLowerCase().includes(q.trim().toLowerCase()));
    const grup = [[t.insText, cocok(BLOK_TEKS)] as const, [t.insData, cocok(BLOK_DATA)] as const].filter(
        ([, x]) => x.length,
    );
    return (
        <Dialog open onClose={onClose} title={t.addBlock} sub={t.addBlockDesc} size="wide" lang={lang}>
            <form
                className="fld"
                onSubmit={(e) => {
                    e.preventDefault();
                    const k = grup[0]?.[1][0];
                    if (k) onPick(k);
                }}
            >
                <input
                    ref={cari}
                    type="search"
                    value={q}
                    placeholder={t.findBlock}
                    aria-label={t.findBlock}
                    onChange={(e) => setQ(e.target.value)}
                />
            </form>
            {!grup.length && <p className="small">{DS[lang].tidakAdaBlok}</p>}
            {grup.map(([judul, list]) => (
                <section key={judul} className="isi11" aria-label={judul}>
                    <h3 className="lbl">{judul}</h3>
                    <div>
                        {list.map((k) => {
                            const Ic = IKON[k];
                            const [nama, guna] = t.blk[k]!;
                            return (
                                <button key={k} type="button" className="menu11__i" onClick={() => onPick(k)}>
                                    <Ic aria-hidden="true" />
                                    <span>
                                        <b>{nama}</b>
                                        {guna && <span className="small">{guna}</span>}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </section>
            ))}
        </Dialog>
    );
}

/* ------------------------------------------------------------ pickers */

type Rows = SesiLaporan[];
const DARI_SESI: JenisBlok[] = ["sesi", "kelompok", "praktikan", "nilai", "kejadian", "serial"];

function PilihSesi({ rows, id, onPick, c }: { rows: Rows; id: number; onPick(id: number): void; c: Ctx }) {
    return (
        <Field label={DS[c.lang].sesi}>
            <select value={id} onChange={(e) => onPick(Number(e.target.value))}>
                {rows.map((s) => (
                    <option key={s.id} value={s.id}>
                        {labelSesi(s, c.lang)} · {modulLabel(s.modul, c.lang)}
                    </option>
                ))}
            </select>
        </Field>
    );
}

/** One thing to pick; a click takes it. */
function Pilihan({
    judul,
    sub,
    kanan,
    disabled,
    onClick,
}: {
    judul: ReactNode;
    sub?: ReactNode;
    kanan?: ReactNode;
    disabled?: boolean;
    onClick(): void;
}) {
    return (
        <li>
            <button type="button" className="menu11__i" disabled={disabled} onClick={onClick}>
                <span>
                    <b>{judul}</b>
                    {sub && <span className="small">{sub}</span>}
                </span>
                {kanan && <span className="mono">{kanan}</span>}
            </button>
        </li>
    );
}

/** The dialog behind each data block: it hands back the block's frozen value. Mounted while open. */
export function DataPicker({
    kind,
    sesiAwal,
    laporanId,
    riwayat,
    c,
    onClose,
    onInsert,
}: {
    kind: JenisBlok;
    sesiAwal?: number;
    laporanId: number;
    riwayat: Riwayat;
    c: Ctx;
    onClose(): void;
    onInsert(v: unknown): void;
}) {
    const [sibuk, setSibuk] = useState(false);
    const [judul, sub] = c.t.blk[kind]!;
    const { rows } = riwayat;
    const p = { c, rows: rows ?? [], onInsert, sibuk, setSibuk };
    return (
        <Dialog open onClose={onClose} tahan={() => sibuk} title={judul} sub={sub} size="wide" lang={c.lang}>
            {!rows && (DARI_SESI.includes(kind) || kind === "bayar") ? (
                <TungguSesi riwayat={riwayat} c={c} />
            ) : DARI_SESI.includes(kind) ? (
                <DariSesi {...p} kind={kind} sesiAwal={sesiAwal} />
            ) : kind === "foto" ? (
                <PilihFoto {...p} laporanId={laporanId} />
            ) : kind === "chart" ? (
                <PilihGrafik {...p} />
            ) : kind === "slot" ? (
                <PilihSlot {...p} />
            ) : (
                <PilihBayar {...p} />
            )}
        </Dialog>
    );
}
interface Isian {
    c: Ctx;
    rows: Rows;
    onInsert(v: unknown): void;
    sibuk: boolean;
    setSibuk(v: boolean): void;
}

/** The session list is not here yet, or did not come. */
const TungguSesi = ({ riwayat, c }: { riwayat: Riwayat; c: Ctx }) =>
    riwayat.fail ? (
        <Gagal c={c} onRetry={() => void riwayat.load()} />
    ) : (
        <StateView kind="loading" title={c.l.loading} />
    );

/** The session a report is about. Mounted while open. */
export function PilihKonteks({
    riwayat,
    c,
    onClose,
    onPick,
}: {
    riwayat: Riwayat;
    c: Ctx;
    onClose(): void;
    onPick(id: number): void;
}) {
    const s = DS[c.lang];
    const { rows } = riwayat;
    const [pilih, setPilih] = useState<number>();
    const id = pilih ?? rows?.[0]?.id ?? 0;
    return (
        <Dialog
            open
            onClose={onClose}
            title={s.konteksTitle}
            lang={c.lang}
            actions={
                <button type="button" className="btn btn--primary" disabled={!id} onClick={() => onPick(id)}>
                    {s.kaitkan}
                </button>
            }
        >
            {!rows ? (
                <TungguSesi riwayat={riwayat} c={c} />
            ) : rows.length ? (
                <PilihSesi rows={rows} id={id} onPick={setPilih} c={c} />
            ) : (
                <p className="small">{s.tidakAdaSesi}</p>
            )}
        </Dialog>
    );
}

function DariSesi({
    kind,
    sesiAwal,
    rows,
    c,
    onInsert,
    sibuk,
    setSibuk,
}: Isian & { kind: JenisBlok; sesiAwal?: number }) {
    const { t, lang, dir } = c;
    const [id, setId] = useState(() => (rows.find((r) => r.id === sesiAwal) ?? rows[0])?.id ?? 0);
    const [data, setData] = useState<{ id: number; rekap?: Rekap; kejadian?: Kejadian[] } | null>(null);
    const [gagal, setGagal] = useState(false);
    const [ulang, setUlang] = useState(0);
    const [q, setQ] = useState("");
    const segar = useSegar(["sesi", "nilai", "laporan", "roster"], kind !== "sesi");
    useEffect(() => {
        if (!id || kind === "sesi") return;
        let hidup = true;
        setGagal(false);
        getJson<{ ok: boolean; kejadian: Kejadian[] } & Rekap>(
            `/api/session/${kind === "kejadian" ? "kejadian" : "rekap"}?sesiId=${id}`,
        )
            .then((d) => {
                if (!d.ok) throw new Error(kind);
                if (hidup) setData(kind === "kejadian" ? { id, kejadian: d.kejadian } : { id, rekap: d });
            })
            .catch(() => hidup && setGagal(true));
        return () => {
            hidup = false;
        };
    }, [id, kind, segar, ulang]);

    const r = rows.find((x) => x.id === id);
    if (!r) return <p className="small">{DS[lang].tidakAdaSesi}</p>;
    const sesi = `${labelSesi(r, lang)} · ${modulLabel(r.modul, lang)}`;
    const kini = data?.id === id ? data : null;
    const pilih = <PilihSesi rows={rows} id={id} onPick={setId} c={c} />;

    if (kind === "sesi") {
        const { tanggal, slot, mulai, modul, kelas, status, hadir, dinilai } = r;
        const v: VSesi = {
            id,
            tanggal,
            slot,
            mulai,
            modul,
            kelas,
            status,
            hadir,
            dinilai,
            asisten: [...new Set(r.pasangan.map((p) => p.nim))],
        };
        return (
            <>
                {pilih}
                <button type="button" className="btn btn--primary" onClick={() => onInsert(v)}>
                    {t.insert}
                </button>
            </>
        );
    }
    if (!kini)
        return (
            <>
                {pilih}
                {gagal ? (
                    <Gagal c={c} onRetry={() => setUlang((x) => x + 1)} />
                ) : (
                    <StateView kind="loading" title={c.l.loading} />
                )}
            </>
        );
    if (kini.kejadian)
        return (
            <>
                {pilih}
                {kini.kejadian.length === 0 && <p className="small">{t.noKejadian}</p>}
                <Paged items={kini.kejadian} id="pilih-kejadian" size={10} lang={lang}>
                    {(hal) => (
                        <ul className="pilih11">
                            {hal.map((k) => {
                                const { tag, teks } = kalimatKejadian(k, lang, (n) => dir.nama(n), r.kelompokDari);
                                const jam = jamKejadian(k, lang);
                                return (
                                    <Pilihan
                                        key={k.id}
                                        judul={teks}
                                        sub={`${jam} · ${t.tag[tag]}`}
                                        onClick={() => onInsert({ sesi, jam, tag: t.tag[tag], teks })}
                                    />
                                );
                            })}
                        </ul>
                    )}
                </Paged>
            </>
        );

    const kelompok = kini.rekap!.kelompok;
    // A snapshot keeps the number people saw: in a parallel session the stored one starts after another session's groups.
    const no = (stored: number) => stored - r.kelompokDari;
    if (kind === "praktikan") {
        const dicari = q.trim().toLowerCase();
        return (
            <>
                {pilih}
                <Field label={t.pickPraktikan}>
                    <input type="search" value={q} onChange={(e) => setQ(e.target.value)} />
                </Field>
                <ul className="pilih11">
                    {kelompok.flatMap((g) =>
                        g.anggota
                            .filter((a) => `${a.nama} ${a.nim}`.toLowerCase().includes(dicari))
                            .map((a) => (
                                <Pilihan
                                    key={a.nim}
                                    judul={a.nama}
                                    sub={`${a.nim} · ${kelompokLabel(g.nomor, lang, r.kelompokDari)}`}
                                    onClick={() =>
                                        onInsert({ sesi, nama: a.nama, nim: a.nim, nomor: no(g.nomor), skor: a.skor })
                                    }
                                />
                            )),
                    )}
                </ul>
            </>
        );
    }
    const ambil = async (g: Rekap["kelompok"][number]) => {
        const nomor = no(g.nomor);
        if (kind === "nilai")
            return onInsert({
                sesi,
                nomor,
                baris: g.anggota.map(({ nama, nim, skor }) => ({ nama, nim, skor })),
                pada: new Date(jamServer()).toISOString(),
            });
        if (kind === "kelompok") {
            const nama = g.nama && !/^Kelompok \d+$/.test(g.nama) ? g.nama : null;
            return onInsert({
                sesi,
                nomor,
                nama,
                pemegang: g.pemegang,
                anggota: g.anggota.map((a) => a.nama),
                blank: g.blank,
            });
        }
        setSibuk(true);
        const d = await getJson<{ ok: boolean; baris: unknown[] }>(
            `/api/session/dokumen?serial=1&sesiId=${id}&kelompok=${g.nomor}`,
        ).catch(() => null);
        setSibuk(false);
        if (d?.ok && d.baris.length) return onInsert({ sesi, nomor, baris: d.baris });
        window.Toast?.show(d?.ok ? t.noSerial : DS[lang].gagalAksi, d?.ok ? "warn" : "danger");
    };
    return (
        <>
            {pilih}
            <ul className="pilih11">
                {kelompok.map((g) => (
                    <Pilihan
                        key={g.nomor}
                        judul={kelompokLabel(g.nomor, lang, r.kelompokDari)}
                        sub={g.pemegang ? dir.nama(g.pemegang) : t.noHolder}
                        disabled={sibuk}
                        onClick={() => void ambil(g)}
                    />
                ))}
            </ul>
        </>
    );
}

function PilihFoto({ laporanId, c, onInsert, sibuk, setSibuk }: Isian & { laporanId: number }) {
    const s = DS[c.lang];
    const unggah = async (f: File) => {
        setSibuk(true);
        try {
            const { url } = await unggahBerkas("/api/presentasi/lampiran-unggah", f, `laporan-${laporanId}-${f.name}`);
            const berkas = { nama: f.name.slice(0, 200), url, tipe: f.type, ukuran: f.size };
            const r = await kirim("/api/session/dokumen", { aksi: "lampiran", id: laporanId, ...berkas });
            if (!r.ok) throw new Error(r.kode);
            onInsert({ ...berkas, cap: "" });
        } catch {
            window.Toast?.show(s.gagalLampiran, "danger");
        }
        setSibuk(false);
    };
    return (
        <FileDrop
            accept={["image/png", "image/jpeg", "image/webp", "application/pdf"]}
            maxBytes={10 * 1024 * 1024}
            kinds={c.t.fileKinds}
            busy={sibuk}
            lang={c.lang}
            onFile={(f) => void unggah(f)}
        />
    );
}

function Gagal({ c, onRetry }: { c: Ctx; onRetry(): void }) {
    const s = DS[c.lang];
    return (
        <StateView
            kind="error"
            title={s.gagalAksi}
            action={
                <button type="button" className="btn" onClick={onRetry}>
                    {s.retry}
                </button>
            }
        />
    );
}

/** Reads a picker's own list; `null` while it loads. */
function useDaftar<T>(
    url: string,
    ambil: (d: { ok: boolean } & Record<string, T[]>) => T[],
    topik: Parameters<typeof useSegar>[0],
) {
    const [rows, setRows] = useState<T[] | null>(null);
    const [gagal, setGagal] = useState(false);
    const [ulang, setUlang] = useState(0);
    const segar = useSegar(topik);
    useEffect(() => {
        let hidup = true;
        setGagal(false);
        getJson<{ ok: boolean } & Record<string, T[]>>(url)
            .then((d) => {
                if (!d.ok) throw new Error(url);
                if (hidup) setRows(ambil(d));
            })
            .catch(() => hidup && setGagal(true));
        return () => {
            hidup = false;
        };
    }, [url, segar, ulang]);
    return { rows, gagal: gagal && !rows, coba: () => setUlang((x) => x + 1) };
}

function Pil<T extends string>({
    label,
    pilihan,
    value,
    onPick,
}: {
    label: string;
    pilihan: Record<T, string>;
    value: T;
    onPick(v: T): void;
}) {
    return (
        <div className="fld">
            <span>{label}</span>
            <div className="seg" role="group" aria-label={label}>
                {(Object.keys(pilihan) as T[]).map((k) => (
                    <button key={k} type="button" aria-pressed={value === k} onClick={() => onPick(k)}>
                        {pilihan[k]}
                    </button>
                ))}
            </div>
        </div>
    );
}

interface ServerRow {
    id: number;
    nama: string;
    kode: string;
}

function PilihGrafik({ c, onInsert, sibuk, setSibuk }: Isian) {
    const { t, lang } = c;
    const { rows, gagal, coba } = useDaftar<ServerRow>("/api/server", (d) => d.server ?? [], ["server"]);
    const [pilih, setPilih] = useState<number>();
    const [ukuran, setUkuran] = useState<VChart["ukuran"]>("suhu");
    const [rentang, setRentang] = useState<keyof typeof t.range>("24h");
    if (gagal) return <Gagal c={c} onRetry={coba} />;
    if (!rows) return <StateView kind="loading" title={c.l.loading} />;
    const srv = rows.find((x) => x.id === pilih) ?? rows[0];
    if (!srv) return <p className="small">{t.noServer}</p>;
    const ambil = async () => {
        setSibuk(true);
        const d = await getJson<{
            ok: boolean;
            seri: { pada: string; cpu: number | null; suhu: number | null; memori: number | null }[];
        }>(`/api/server/${srv.id}?aksi=riwayat&rentang=${rentang}`).catch(() => null);
        setSibuk(false);
        if (!d?.ok) return void window.Toast?.show(DS[lang].gagalAksi, "danger");
        const kolom = ukuran === "mem" ? "memori" : ukuran;
        const pts = d.seri
            .filter((r) => r[kolom] != null)
            .map((r) => [new Date(r.pada).getTime(), Number(r[kolom])] as [number, number]);
        if (pts.length < 2) return void window.Toast?.show(t.noChart, "warn");
        onInsert({
            server: `${srv.nama} (${srv.kode})`,
            ukuran,
            rentang: t.range[rentang],
            pts,
            pada: new Date(jamServer()).toISOString(),
        } satisfies VChart);
    };
    return (
        <>
            <Field label={t.pickServer}>
                <select value={srv.id} onChange={(e) => setPilih(Number(e.target.value))}>
                    {rows.map((x) => (
                        <option key={x.id} value={x.id}>
                            {x.nama} ({x.kode})
                        </option>
                    ))}
                </select>
            </Field>
            <Pil<VChart["ukuran"]> label={t.pickMetric} pilihan={t.metric} value={ukuran} onPick={setUkuran} />
            <Pil<keyof typeof t.range> label={t.pickRange} pilihan={t.range} value={rentang} onPick={setRentang} />
            <button
                type="button"
                className="btn btn--primary"
                disabled={sibuk}
                aria-busy={sibuk || undefined}
                onClick={() => void ambil()}
            >
                {t.insert}
            </button>
        </>
    );
}

interface JadwalRow {
    id: number;
    hari: number;
    slot: number;
    kelas: Kelas;
    asisten: string[];
}

function PilihSlot({ c, onInsert }: Isian) {
    const { t, lang, dir, me } = c;
    const { rows, gagal, coba } = useDaftar<JadwalRow>(
        `/api/session/schedule?semester=${semesterDariTanggal(hariIniWib(jamServer()))}`,
        (d) => (d.jadwal ?? []).sort((a, b) => a.hari - b.hari || a.slot - b.slot),
        ["jadwal", "tim"],
    );
    const [pilih, setPilih] = useState<number>();
    const orang = useMemo(
        () => [...dir.byNim.values()].filter((o) => o.nim !== me).sort((a, b) => a.nama.localeCompare(b.nama)),
        [dir, me],
    );
    const [ke, setKe] = useState("");
    if (gagal) return <Gagal c={c} onRetry={coba} />;
    if (!rows) return <StateView kind="loading" title={c.l.loading} />;
    const kodeku = dir.byNim.get(me)?.kode;
    const j = rows.find((r) => r.id === pilih) ?? rows.find((r) => kodeku && r.asisten.includes(kodeku)) ?? rows[0];
    if (!j) return <p className="small">{DS[lang].tidakAdaSesi}</p>;
    return (
        <>
            <Field label={t.pickSlot}>
                <select value={j.id} onChange={(e) => setPilih(Number(e.target.value))}>
                    {rows.map((r) => (
                        <option key={r.id} value={r.id}>
                            {hariLabel(r.hari, lang)} · {slotLabel(r.slot)} · {jamSlot(r.slot)} ·{" "}
                            {kelasLabel(r.kelas, lang)}
                        </option>
                    ))}
                </select>
            </Field>
            <Field label={t.pickSwap}>
                <select value={ke} onChange={(e) => setKe(e.target.value)}>
                    <option value="" disabled />
                    {orang.map((o) => (
                        <option key={o.nim} value={o.nim}>
                            {dir.nama(o.nim)}
                        </option>
                    ))}
                </select>
            </Field>
            <button
                type="button"
                className="btn btn--primary"
                disabled={!ke}
                onClick={() => onInsert({ hari: j.hari, slot: j.slot, kelas: j.kelas, dari: me, ke })}
            >
                {t.insert}
            </button>
        </>
    );
}

function PilihBayar({ c, rows, onInsert }: Isian) {
    const { t, lang, me } = c;
    const { data, fail, load } = useBayar(true);
    if (!data)
        return fail ? <Gagal c={c} onRetry={() => void load()} /> : <StateView kind="loading" title={c.l.loading} />;
    const transfer = data.transfer
        .filter((x) => x.nim === me)
        .slice(-20)
        .reverse()
        .map((x) => ({
            key: `t${x.id}`,
            jenis: x.jenis,
            teks: t.transferLine(x.jenis === "kotor" ? t.kotor : t.balik, namaPeriode(x.periode, lang)),
            jumlah: x.jumlah,
            lunas: true,
        }));
    const unit = data.units
        .filter((u) => u.nimPenilai === me)
        .slice(-40)
        .reverse()
        .map((u) => {
            const nomor = u.kelompokNomor - (rows.find((r) => r.id === u.sesiId)?.kelompokDari ?? 0);
            return {
                key: `u${u.id}`,
                jenis: "unit" as const,
                teks: `${t.unitLine(nomor, tanggalPanjang(u.tanggal, lang))} · ${modulLabel(u.modul, lang)}`,
                jumlah: u.kotor,
                lunas: false,
            };
        });
    if (!transfer.length && !unit.length) return <p className="small">{t.noBayar}</p>;
    return (
        <Paged items={[...transfer, ...unit]} id="pilih-bayar" size={10} lang={lang}>
            {(hal) => (
                <ul className="pilih11">
                    {hal.map(({ key, ...v }) => (
                        <Pilihan key={key} judul={v.teks} kanan={rupiah(v.jumlah)} onClick={() => onInsert(v)} />
                    ))}
                </ul>
            )}
        </Paged>
    );
}
