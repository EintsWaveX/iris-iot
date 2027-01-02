/**
 * Reports › Audit: which audit actions belong to each
 * filter tab. The API filters on these lists, so a tab pages through its
 * own lines instead of a slice of everything. Browser-safe.
 */
export const JENIS_AUDIT = ["pair", "seelabs", "tim", "konsol", "hak", "galat"] as const;
export type JenisAudit = (typeof JENIS_AUDIT)[number];

export const AKSI_PER_JENIS: Record<JenisAudit, readonly string[]> = {
    pair: ["penugasan_ubah", "penugasan_ambil_alih"],
    seelabs: [
        "seelabs_akun",
        "seelabs_simpan",
        "seelabs_belum",
        "seelabs_hubung",
        "seelabs_putus",
        "seelabs_robot",
        "seelabs_gerbang",
        "seelabs_kunci",
        "seelabs_tugas",
        "seelabs_baca",
        "transfer_tandai",
        "transfer_batal",
        "tarif_unit",
        "kas_tarif",
        "kas_pengecualian",
        "kas_pengecualian_hapus",
        "potongan_tarif",
    ],
    tim: [
        "tim_tambah",
        "tim_hapus",
        "tim_ubah",
        "tim_serah_terima",
        "rec_pn_alumni",
        "rec_pn_asisten",
        "rec_pn_kembali",
        "rec_pn_aktif",
        "rec_rollback_pn",
        "rec_kode_minta",
        "rec_kode_tarik",
        "rec_kode_setuju",
        "rec_kode_tetap",
        "rec_kode_tolak",
        "rec_pn_kode",
        "rec_pn_minta",
        "rec_pn_kode_tolak",
        "sandi_direset",
        "hadir_masuk",
        "hadir_batal",
        "hadir_geser",
        "hadir_izin",
        "hadir_status",
        "hadir_tandai",
        "penugasan_bantu",
        "penugasan_minta",
        "penugasan_jawab",
        "penugasan_konfirmasi",
        "penugasan_batal",
        "izin_umumkan",
    ],
    konsol: [
        "konsol_minta",
        "konsol_paksa",
        "konsol_setujui",
        "konsol_tolak",
        "konsol_batal",
        "konsol_buka",
        "konsol_akhiri",
        "konsol_putus",
        "konsol_selesai",
        "konsol_oke",
        "konsol_tanya",
        "konsol_gabung",
        "konsol_minta_gabung",
        "konsol_gabung_setujui",
        "konsol_gabung_tolak",
        "konsol_kendali",
    ],
    // tim_ubah lines that change rights are picked out by their detail.
    hak: ["tim_ubah"],
    // Errors the site saved itself (api/_lib/shared/errors.ts).
    // unggah_catat: how a board upload from the browser went (api/_lib/module/upload-log.ts).
    galat: ["galat_server", "galat_klien", "unggah_catat"],
};

export function isJenisAudit(v: unknown): v is JenisAudit {
    return typeof v === "string" && (JENIS_AUDIT as readonly string[]).includes(v);
}

/** The tab a line belongs to; "lain" when none. */
export function jenisAudit(aksi: string, detail: Record<string, unknown>): JenisAudit | "lain" {
    if (aksi === "tim_ubah" && "hakOverride" in detail) return "hak";
    for (const j of JENIS_AUDIT) if (j !== "hak" && AKSI_PER_JENIS[j].includes(aksi)) return j;
    return "lain";
}
