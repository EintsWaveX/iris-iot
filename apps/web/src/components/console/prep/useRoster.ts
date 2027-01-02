/** One roster while it is edited: the saved one kept fresh, my unsaved copy over it, and what someone else saved meanwhile. */
import { useMemo, useRef, useState } from "react";
import { getJson, postJson } from "../../../lib/app";
import { usePoll } from "../../../lib/hooks";
import type { Kelas } from "../../../lib/language";
import { beda, type Grup } from "../../../lib/session/preparation";

export type Target = { jenis: "slot"; hari: number; slot: number; kelas: Kelas } | { jenis: "susulan"; sesiId: number };

interface Versi {
    pada: string;
    nim: string;
    nama: string | null;
    kode: string | null;
}
interface Simpanan {
    ok: boolean;
    versi?: Versi | null;
    jumlahKelompok: number;
    anggotaPerKelompok: number;
    kelompok: { nomor: number; aktif: boolean; klp: string | null }[];
    anggota: { nim: string; nama: string; nomor: number }[];
}
export interface Praktikan {
    nim: string;
    nama: string;
    kelas: Kelas;
    tempat: { hari: number; slot: number; nomor: number } | null;
    /** Registered as a praktikan but an asisten: their code. Never free. */
    asisten?: string | null;
}

const alamat = (t: Target) =>
    `/api/session/rosterslot?${t.jenis === "slot" ? `hari=${t.hari}&slot=${t.slot}` : `sesiId=${t.sesiId}`}`;

const keGrup = (d: Simpanan): Grup[] =>
    Array.from({ length: d.jumlahKelompok }, (_, i) => {
        const info = d.kelompok.find((k) => k.nomor === i + 1);
        return {
            nomor: i + 1,
            aktif: info?.aktif ?? true,
            klp: info?.klp ?? null,
            members: d.anggota.filter((a) => a.nomor === i + 1).map(({ nim, nama }) => ({ nim, nama })),
        };
    });

export function useRoster(target: Target | null) {
    const kunci = target ? alamat(target) : null;
    const simpanan = usePoll(
        () => getJson<Simpanan>(kunci!).then((d) => (d.ok ? d : Promise.reject(new Error("roster")))),
        120_000,
        kunci !== null,
        ["roster"],
        0,
        kunci,
    );
    const daftar = usePoll(
        () =>
            getJson<{ ok: boolean; praktikan: Praktikan[] }>("/api/session/praktikan").then((d) =>
                d.ok ? d.praktikan : Promise.reject(new Error("praktikan")),
            ),
        120_000,
        kunci !== null,
        ["roster"],
    );
    /** My copy, and the saved roster it started from. */
    const [milik, setMilik] = useState<{
        kunci: string;
        grup: Grup[];
        per: number;
        dari: Simpanan;
    } | null>(null);
    /** A makeup's roster stores no group size; here it only says how far to fill, from its biggest group. */
    const [kursi, setKursi] = useState<{ kunci: string; n: number } | null>(null);
    const [sibuk, setSibuk] = useState(false);

    const d = simpanan.data;
    const kini = useRef(kunci);
    kini.current = kunci;
    const punya = milik && milik.kunci === kunci ? milik : null;
    const asli = useMemo(() => (d ? keGrup(d) : null), [d]);
    const perubahan = useMemo(
        () =>
            punya
                ? beda(keGrup(punya.dari), punya.grup) +
                  Number(target?.jenis === "slot" && punya.per !== punya.dari.anggotaPerKelompok)
                : 0,
        [punya, target?.jenis],
    );
    /** Undone back to where it began, my copy follows the saved roster again. */
    const ubah = perubahan > 0 ? punya : null;
    const grup = ubah?.grup ?? asli;
    const per =
        target?.jenis === "slot"
            ? (ubah?.per ?? d?.anggotaPerKelompok ?? 4)
            : kursi?.kunci === kunci
              ? kursi.n
              : Math.max(4, ...(grup ?? []).map((g) => g.members.length));
    const versiDari = ubah?.dari.versi?.pada ?? null;
    /** Someone saved this roster after my copy began. */
    const bentrok =
        perubahan > 0 && d && (d.versi?.pada ?? null) !== versiDari ? { versi: d.versi ?? null, grup: asli! } : null;

    const tulis = (g: Grup[], p = per) => d && kunci && setMilik({ kunci, grup: g, per: p, dari: ubah?.dari ?? d });
    const aturPer = (n: number) =>
        target?.jenis === "slot" ? grup && tulis(grup, n) : kunci && setKursi({ kunci, n });
    const buang = () => setMilik(null);

    /** null when it is saved, else the server's reason. */
    async function simpan(paksa = false): Promise<string | null> {
        if (!grup || !target || !d) return "gagal";
        setSibuk(true);
        const isi = {
            jumlahKelompok: grup.length,
            anggotaPerKelompok: per,
            kelompok: grup.map((g) => ({ nomor: g.nomor, aktif: g.aktif, klp: g.klp })),
            anggota: grup.flatMap((g) => g.members.map((m) => ({ nim: m.nim, nomor: g.nomor }))),
        };
        const r = await postJson<{ ok: boolean; kode?: string; versi?: string }>("/api/session/rosterslot", {
            ...(target.jenis === "slot" ? { hari: target.hari, slot: target.slot } : { sesiId: target.sesiId }),
            versi: versiDari,
            ...(paksa ? { paksa } : {}),
            ...isi,
        }).catch(() => ({ ok: false, kode: "gagal", versi: undefined }));
        setSibuk(false);
        if (!r.ok) {
            simpanan.refresh(); // a refused save is usually someone else's newer one: show it
            return r.kode ?? "gagal";
        }
        const baru = {
            ...d,
            ...isi,
            anggota: grup.flatMap((g) => g.members.map((m) => ({ ...m, nomor: g.nomor }))),
            versi: r.versi ? { pada: r.versi, nim: "", nama: null, kode: null } : d.versi,
        };
        if (kini.current === kunci) simpanan.ubah(() => baru);
        // What was moved while this was being saved stays, now on top of the saved roster.
        setMilik((x) => (x === punya ? null : x?.kunci === kunci ? { ...x, dari: baru } : x));
        simpanan.refresh();
        daftar.refresh();
        return null;
    }

    return {
        grup,
        per,
        perubahan,
        bentrok,
        sibuk,
        daftar: daftar.data,
        daftarGagal: daftar.errors > 0 && !daftar.data,
        gagal: simpanan.errors > 0 && !d,
        muatUlang: () => (simpanan.refresh(), daftar.refresh()),
        tulis,
        aturPer,
        buang,
        simpan,
    };
}
export type Roster = ReturnType<typeof useRoster>;
