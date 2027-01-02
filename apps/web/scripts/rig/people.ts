/**
 * Fictional people for the rig. Every name is invented and every NIM sits in the 999xxxxxxxxx range,
 * which no real student has. Nothing here comes from the handbook or from production.
 */
import type { Divisi, Kategori } from "../../src/lib/rights.js";

export interface FakeAsisten {
    nim: string;
    nama: string;
    kode: string;
    divisi: Divisi | null;
    /** The head role this person holds (jabatan_pemegang), if any. */
    jabatan?: Kategori;
    badges?: string[];
    /** What the login picker should say about them. */
    peran: string;
}

const DIV_NAMA: Record<Divisi, { id: string; en: string }> = {
    ASO: { id: "Asisten Operasional", en: "Operations Assistants" },
    ARD: { id: "Riset dan Pengembangan", en: "Research and Development" },
    ADS: { id: "Administrasi dan Sekretariat", en: "Administration" },
    ADC: { id: "Dokumentasi dan Komunikasi", en: "Documentation and Communication" },
    AER: { id: "Hubungan Eksternal", en: "External Relations" },
    ARM: { id: "Perangkat dan Manajemen", en: "Hardware and Management" },
};
export const divisiNama = (d: Divisi | null) => (d ? DIV_NAMA[d] : { id: "Inti", en: "Core" });

/** Password for every fictional asisten: NIM + "rig" (IRIS_SANDI_AWAL in rig/rig; no hash stored). */
export const ASISTEN: FakeAsisten[] = [
    {
        nim: "999000000001",
        nama: "Rina Koordinator",
        kode: "RKO",
        divisi: null,
        jabatan: "ketua",
        peran: "Admin: Koordinator (Ketua)",
    },
    {
        nim: "999000000002",
        nama: "Dimas Wakil",
        kode: "DWK",
        divisi: null,
        jabatan: "wakil",
        peran: "Admin: Wakil",
    },
    {
        nim: "999000000003",
        nama: "Salsa Sekretaris",
        kode: "SSK",
        divisi: null,
        jabatan: "sekretaris",
        peran: "Admin: Sekretaris",
    },
    {
        nim: "999000000004",
        nama: "Bagas Bendahara",
        kode: "BBN",
        divisi: null,
        jabatan: "bendahara",
        peran: "Admin: Bendahara",
    },
    {
        nim: "999000000011",
        nama: "Kirana Kepala ASO",
        kode: "KAS",
        divisi: "ASO",
        jabatan: "kepala-ASO",
        badges: ["dev"],
        peran: "Kepala Divisi ASO (DEV)",
    },
    {
        nim: "999000000012",
        nama: "Raka Kepala ARD",
        kode: "KAR",
        divisi: "ARD",
        jabatan: "kepala-ARD",
        peran: "Kepala Divisi ARD",
    },
    {
        nim: "999000000013",
        nama: "Tiara Kepala ADS",
        kode: "KAD",
        divisi: "ADS",
        jabatan: "kepala-ADS",
        peran: "Kepala Divisi ADS",
    },
    {
        nim: "999000000014",
        nama: "Fajar Kepala ADC",
        kode: "KAC",
        divisi: "ADC",
        jabatan: "kepala-ADC",
        peran: "Kepala Divisi ADC",
    },
    {
        nim: "999000000015",
        nama: "Putri Kepala AER",
        kode: "KAE",
        divisi: "AER",
        jabatan: "kepala-AER",
        peran: "Kepala Divisi AER",
    },
    {
        nim: "999000000016",
        nama: "Yoga Kepala ARM",
        kode: "KRM",
        divisi: "ARM",
        jabatan: "kepala-ARM",
        badges: ["dev"],
        peran: "Kepala Divisi ARM (DEV)",
    },
    {
        nim: "999000000021",
        nama: "Nadia Anggota ASO",
        kode: "NAS",
        divisi: "ASO",
        badges: ["dev"],
        peran: "Asisten ASO (DEV)",
    },
    {
        nim: "999000000022",
        nama: "Eko Anggota ARD",
        kode: "EAR",
        divisi: "ARD",
        peran: "Asisten ARD",
    },
    {
        nim: "999000000023",
        nama: "Laras Anggota ADS",
        kode: "LAD",
        divisi: "ADS",
        peran: "Asisten ADS (hadir)",
    },
    {
        nim: "999000000024",
        nama: "Gilang Anggota ADC",
        kode: "GAC",
        divisi: "ADC",
        peran: "Asisten ADC (profil)",
    },
    {
        nim: "999000000025",
        nama: "Mira Anggota AER",
        kode: "MAE",
        divisi: "AER",
        peran: "Asisten AER",
    },
    {
        nim: "999000000026",
        nama: "Satria Anggota ARM",
        kode: "SAR",
        divisi: "ARM",
        badges: ["dev"],
        peran: "Asisten ARM (server, DEV)",
    },
    {
        nim: "999000000027",
        nama: "Wulan Anggota ASO",
        kode: "WAS",
        divisi: "ASO",
        peran: "Asisten ASO",
    },
    {
        nim: "999000000028",
        nama: "Bima Anggota ARD",
        kode: "BAR",
        divisi: "ARD",
        peran: "Asisten ARD",
    },
    {
        nim: "999000000029",
        nama: "Citra Anggota ADS",
        kode: "CAD",
        divisi: "ADS",
        peran: "Asisten ADS",
    },
    {
        nim: "999000000030",
        nama: "Pencipta Contoh",
        kode: "PCT",
        divisi: "ASO",
        badges: ["dev", "pencipta"],
        peran: "Pencipta (every right)",
    },
];

const DEPAN = [
    "Aldi",
    "Bella",
    "Cahya",
    "Dewi",
    "Evan",
    "Farah",
    "Galih",
    "Hana",
    "Ivan",
    "Jihan",
    "Kevin",
    "Lutfi",
    "Maya",
    "Nando",
    "Olla",
    "Panji",
    "Qori",
    "Rafi",
    "Sinta",
    "Tegar",
];
const BELAKANG = ["Contoh", "Uji", "Demo", "Sampel"];

/** Praktikan in the fake range 999100000001 and up. Names are Depan + Belakang, all invented. */
export function praktikan(n: number): { nim: string; nama: string }[] {
    return Array.from({ length: n }, (_, i) => ({
        nim: String(999100000001 + i),
        nama: `${DEPAN[i % DEPAN.length]} ${BELAKANG[Math.floor(i / DEPAN.length) % BELAKANG.length]}${i >= DEPAN.length * BELAKANG.length ? " " + (i + 1) : ""}`,
    }));
}
