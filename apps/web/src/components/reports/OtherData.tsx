/** Choosing what a report takes from elsewhere: a server's chart, a slot of the schedule, a payment. */
import { useEffect, useMemo, useState } from "react";
import { getJson, tanggalPanjang } from "../../lib/app";
import { namaPeriode, rupiah } from "../../lib/team/payments";
import { hariIniWib } from "../../lib/schedule/timetable";
import { semesterDariTanggal } from "../../lib/schedule/parser";
import { jamServer } from "../../lib/clock";
import type { Kelas } from "../../lib/language";
import { hariLabel, kelasLabel, modulLabel, slotLabel } from "../../lib/labels";
import { useSegar } from "../../lib/live/broadcast";
import { useBayar } from "../bayar/data";
import Field from "../ui/Field";
import StateView from "../ui/StateView";
import type { VChart } from "./blocks";
import { jamSlot } from "./data";
import { DS } from "./dokumen/strings";
import { Paged } from "../ui/Pager";
import { Pilihan, type Isian, Gagal } from "./SessionData";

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

export function PilihGrafik({ c, onInsert, sibuk, setSibuk }: Isian) {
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

export function PilihSlot({ c, onInsert }: Isian) {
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

export function PilihBayar({ c, rows, onInsert }: Isian) {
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
