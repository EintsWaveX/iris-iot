import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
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

it("says in words who asked for another code, and what was decided", () => {
    expect(baca("rec_kode_minta", { wanted: ["ZED", "ZOE"] })).toEqual(["meminta kode lain: ZED, ZOE", "tim"]);
    expect(baca("rec_kode_setuju", { nim: "2", lama: "ABC", kode: "ZED" })).toEqual([
        "menyetujui kode baru Orang 2, dari ABC menjadi ZED",
        "tim",
    ]);
    expect(baca("rec_kode_tolak", { nim: "2", wanted: ["ZED"], reason: "Mirip kode lain" })).toEqual([
        "menolak permintaan kode Orang 2 (ZED): Mirip kode lain",
        "tim",
    ]);
    expect(baca("rec_setting", { key: "codeWindow" })[0]).toBe("mengubah pengaturan Oprec: Ganti kode asisten");
    expect(baca("rec_kunci", { stage: "tes_tulis", n: 4 })[0]).toBe("mengunci hasil Tes Tulis, 4 CaAs");
});

it("has words for every action the server writes", () => {
    const api = join(__dirname, "../../../../api");
    const files = readdirSync(api, { recursive: true, encoding: "utf8" }).filter(
        (f) => f.endsWith(".ts") && !f.includes("__tests__"),
    );
    const written = files.flatMap((f) => {
        const code = readFileSync(join(api, f), "utf8");
        // The second argument of writeAudit, and `aksi` in a row written by hand: either can choose between two names.
        const calls = [
            ...code.matchAll(/writeAudit\(\s*[^,]+,([^{;]*)/g),
            ...code.matchAll(/insert\(audit\)[^;]*?\baksi:([^{;]*?)(?:,\s*detail|\})/g),
        ];
        return calls.flatMap((m) => [...m[1]!.matchAll(/(?<!=== )"([a-z0-9]+(?:_[a-z0-9]+)+)"/g)].map((x) => x[1]!));
    });
    expect(written.length).toBeGreaterThan(150);
    // The audit page leaves out who signed in.
    const raw = [...new Set(written)].filter((a) => a !== "masuk_asisten" && baca(a, {})[0] === a.replace(/_/g, " "));
    expect(raw).toEqual([]);
});
