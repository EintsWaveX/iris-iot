/** Choosing what a report takes from one session: its attendance, scores, incidents, groups or photos. */
import { useEffect, useState, type ReactNode } from "react";
import { getJson } from "../../lib/app";
import { jamServer } from "../../lib/clock";
import { kelompokLabel, modulLabel } from "../../lib/labels";
import { type JenisBlok, type Kejadian, type SesiLaporan } from "../../lib/reports/reports";
import { useSegar } from "../../lib/live/broadcast";
import { unggahBerkas } from "../../lib/send-file";
import FileDrop from "../ui/FileDrop";
import Field from "../ui/Field";
import StateView from "../ui/StateView";
import type { VSesi } from "./blocks";
import { jamKejadian, kalimatKejadian, kirim, labelSesi, type Riwayat } from "./data";
import { DS } from "./dokumen/strings";
import type { Ctx } from "./home/umum";
import type { Rekap } from "./SessionPage";
import { Paged } from "../ui/Pager";

export type Rows = SesiLaporan[];

export interface Isian {
    c: Ctx;
    rows: Rows;
    onInsert(v: unknown): void;
    sibuk: boolean;
    setSibuk(v: boolean): void;
}

export function Gagal({ c, onRetry }: { c: Ctx; onRetry(): void }) {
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

/** One thing to pick; a click takes it. */
export function Pilihan({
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

export function PilihSesi({ rows, id, onPick, c }: { rows: Rows; id: number; onPick(id: number): void; c: Ctx }) {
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

export const DARI_SESI: JenisBlok[] = ["sesi", "kelompok", "praktikan", "nilai", "kejadian", "serial"];

/** The session list is not here yet, or did not come. */
export const TungguSesi = ({ riwayat, c }: { riwayat: Riwayat; c: Ctx }) =>
    riwayat.fail ? (
        <Gagal c={c} onRetry={() => void riwayat.load()} />
    ) : (
        <StateView kind="loading" title={c.l.loading} />
    );

export function DariSesi({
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

export function PilihFoto({ laporanId, c, onInsert, sibuk, setSibuk }: Isian & { laporanId: number }) {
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
