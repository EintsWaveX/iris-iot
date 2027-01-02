/** One person's unsaved edits on the Tim page, merged with what colleagues save meanwhile. */
import { divisiKepala, hakDasar, isKategori, type HakKey, type Orang, type StatusOrang } from "../../lib/rights";

type Pengecualian = Partial<Record<string, boolean>>;

export interface DrafOrang {
    nama: string;
    kode: string;
    /** A head role, or "anggota". */
    jabatan: string;
    /** "" is the Inti. */
    divisi: string;
    status: StatusOrang;
    seelabs: string;
    /** Only the rights an Admin set by hand. */
    hak: Pengecualian;
}

export const drafOrang = (
    p: {
        nama: string;
        kode: string | null;
        divisi: string | null;
        status: StatusOrang;
        seelabsAkun: string | null;
        hakOverride?: Pengecualian;
    },
    kategori: string | null,
): DrafOrang => ({
    nama: p.nama,
    kode: p.kode ?? "",
    jabatan: kategori ?? "anggota",
    divisi: p.divisi ?? "",
    status: p.status,
    seelabs: p.seelabsAkun ?? "",
    hak: p.hakOverride ?? {},
});

/** The stored person changed from `dulu` to `kini` while I edited: what I did not touch follows, what I touched stays mine. */
export function gabungOrang(dulu: DrafOrang, draf: DrafOrang, kini: DrafOrang): DrafOrang {
    const ambil = <K extends keyof DrafOrang>(k: K) => (draf[k] === dulu[k] ? kini[k] : draf[k]);
    const hak: Pengecualian = {};
    for (const k of new Set([...Object.keys(draf.hak), ...Object.keys(kini.hak)])) {
        const v = draf.hak[k] === dulu.hak[k] ? kini.hak[k] : draf.hak[k];
        if (v !== undefined) hak[k] = v;
    }
    return {
        nama: ambil("nama"),
        kode: ambil("kode"),
        jabatan: ambil("jabatan"),
        divisi: ambil("divisi"),
        status: ambil("status"),
        seelabs: ambil("seelabs"),
        hak,
    };
}

/** What Simpan sends: only the differences, rights one by one (null drops the exception). */
export function kirimanOrang(kini: DrafOrang, draf: DrafOrang): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    const nama = draf.nama.trim().replace(/\s+/g, " ");
    if (nama !== kini.nama) out.nama = nama;
    if (draf.kode !== kini.kode) out.kode = draf.kode;
    if (draf.jabatan !== kini.jabatan) out.jabatan = draf.jabatan;
    // The division follows a head role, so it is not sent beside one.
    if (draf.divisi !== kini.divisi && !(isKategori(draf.jabatan) && divisiKepala(draf.jabatan)))
        out.divisi = draf.divisi || null;
    if (draf.status !== kini.status) out.status = draf.status;
    if (draf.seelabs.trim() !== kini.seelabs) out.seelabs = draf.seelabs.trim();
    const beda = [...new Set([...Object.keys(draf.hak), ...Object.keys(kini.hak)])].filter(
        (k) => draf.hak[k] !== kini.hak[k],
    );
    if (beda.length) out.hak = Object.fromEntries(beda.map((k) => [k, draf.hak[k] ?? null]));
    return out;
}

/** A right's switch: on gives back what the position gives (own slot only stays so), off takes it away; equal to the position is no exception. */
export function setelHak(
    o: Pick<Orang, "tier" | "badges" | "divisi">,
    hak: Pengecualian,
    k: HakKey,
    on: boolean,
): Pengecualian {
    const { [k]: _, ...lain } = hak;
    return on === (hakDasar(o, k) !== false) ? lain : { ...lain, [k]: on };
}
