// Holds a quiz of 12 players in one phase while the page tools look at it: node kuis-tahan.mjs <lobi|soal|buka|papan|podium> <command…>
// The command gets RIG_BASE = the games host.
import { spawn } from "node:child_process";
import { GAMES, asisten, sambung, semua, sesiEmpat } from "./kuis-kit.mjs";
import { fresh, until } from "./kit.mjs";
const [fase, ...perintah] = process.argv.slice(2);
fresh();
const kode = await sesiEmpat(), h = await sambung(await asisten(), "999000000001"), orang = await semua(12, kode);
const maju = async (t, f) => { h.kirim({ t, di: h.lihat.posisi }); await until(() => h.lihat.fase === f, true, 5000); };
h.kirim({ t: "atur", acak: false, detik: 60, di: h.lihat.posisi });
const jalan = [["mulai", "hitung"], ["lanjut", "soal"], ["lanjut", "buka"], ["lanjut", "papan"]];
if (fase !== "lobi") for (const [t, f] of jalan) {
  await maju(t, f);
  if (f === "soal") { orang.slice(0, 10).forEach((o, i) => o.kirim({ t: "jawab", pilih: i % 3 })); if (fase !== "soal") await until(() => h.lihat.fase === "buka" || h.lihat.terjawab === 10, true, 4000); }
  if (f === fase || h.lihat.fase === fase) break;
}
if (fase === "soal") { await until(() => h.lihat.fase, "soal", 1000); h.kirim({ t: "jeda", di: h.lihat.posisi }); }
if (fase === "podium") await maju("akhiri", "podium");
console.log("holding", h.lihat.fase);
const anak = spawn(perintah[0], perintah.slice(1), { stdio: "inherit", env: { ...process.env, RIG_BASE: GAMES } });
anak.on("exit", (k) => process.exit(k ?? 1));
