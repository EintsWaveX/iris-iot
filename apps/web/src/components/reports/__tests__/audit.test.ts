import { expect, it } from "vitest";
import { bantuAudit, kalimatAudit } from "../audit";

const b = bantuAudit("id", { sesi: [], kelompok: [], jadwal: [], server: [] }, (nim) => `Orang ${nim}`, String);
const baca = (aksi: string, detail: object) => {
    const { teks, jenis } = kalimatAudit({ id: 1, aksi, detail: JSON.stringify(detail) } as never, b);
    return [teks, jenis];
};

it("says in words what Penerimaan did to the team, under Tim dan Jabatan", () => {
    expect(baca("rec_pn_alumni", { nim: "1" })).toEqual(["menjadikan Orang 1 alumni", "tim"]);
    expect(baca("rec_pn_asisten", { nim: "2", kode: "ZED" })).toEqual(["membuat akun Asisten Orang 2 (ZED)", "tim"]);
    expect(baca("rec_pn_kembali", { nim: "3" })).toEqual(["mengaktifkan lagi akun Asisten Orang 3", "tim"]);
    expect(baca("rec_pn_aktif", { n: 18, alumni: 17 })).toEqual([
        "mengaktifkan 18 akun Asisten, 17 menjadi alumni",
        "tim",
    ]);
    expect(baca("rec_rollback_pn", { n: 18 })).toEqual(["membatalkan pembuatan akun Asisten", "tim"]);
    expect(baca("rec_pn_konfirmasi", { n: 18 })).toEqual(["mengonfirmasi daftar Penerimaan, 18 diterima", "lain"]);
    expect(baca("rec_kode_pilih", { kode: "ZED" })).toEqual(["memilih kode asisten ZED", "lain"]);
});
