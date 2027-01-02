// A fictional PC Server for the Server page's suites: registers and enrols through the real API, beats, and answers the
// commands the site queues. Own instance only. The site's clock is set back to the real one, because the database stamps
// heartbeats with its own.
import { BASE } from "../../lib.mjs";
import { rig, sql } from "./kit.mjs";
if (/:8787\b/.test(BASE)) throw new Error("instance 0 is the shared baseline: use your own instance");
const H = { origin: BASE, "content-type": "application/json" };
let kue = "";
const kirim = async (url, data, h = {}) => (await fetch(BASE + url, { method: "POST", headers: { ...H, ...h }, body: JSON.stringify(data) }));
/** The API as the Koordinator (an Admin). */
export async function api(url, data) {
  if (!kue) { const r = await kirim("/api/auth/assistant", { nim: "999000000001", password: "999000000001rig" }); kue = r.headers.getSetCookie().map((x) => x.split(";")[0]).join("; "); }
  return (await kirim(url, data, { cookie: kue })).json();
}
/** Restores rich, on today's clock, signed in anew. */
export const bersih = () => { rig("restore", "rich"); rig("clock", "reset"); kue = ""; };

export const daftar = (kode, nama = kode) => api("/api/server", { nama, kode });
export async function pasang(kode, nama) {
  const r = await daftar(kode, nama), e = await (await kirim("/api/agent", { kode, token: r.token })).json();
  if (!e.ok) throw new Error(`enrol ${kode}: ${JSON.stringify([r.ok, e])}`);
  return { serverId: e.serverId, agenKunci: e.agenKunci };
}
export const ASO = "a1b2c3d4e5f6", IOT = "f6e5d4c3b2a1";
export const INFO = { protokol: 11, distro: { keluarga: "debian", pengelola: "apt" }, apt: { bisa: 12, keamanan: 3, dicek: Math.round(Date.now() / 1000) - 8 * 86400 } };
/** One heartbeat; answers the commands it is handed with `jawab(command)` in a second one. Returns the commands. */
export async function denyut(pc, over = {}, jawab) {
  const isi = (x) => ({
    ...pc, cpu: 34, memori: 62, disk: 47, suhu: 56, uptimeSec: 273_600, jamSelaras: true, modeJaringan: "ethernet-router", jamPc: Date.now() / 1000,
    layanan: { "modul2-ws": "active", mosquitto: "active", modul4: "inactive" }, agenVersi: `${ASO} / ${IOT}`, alamatLan: "10.0.13.21", infoSistem: INFO,
    kondisi: { inti: 8, beban: [0.82, 0.71, 0.66], memori: [9.9e9, 16e9], swap: [0, 4e9], disk: [2.4e11, 5.1e11], jaringan: { antarmuka: "enp3s0", masuk: 48_000, keluar: 21_000 }, jamSelisihMs: 40, layar: "siap" }, ...x,
  });
  const r = await (await kirim("/api/agent", isi(over))).json();
  const hasil = jawab ? r.perintah.flatMap((p) => { const x = jawab(p); return x ? [{ id: p.id, status: x.gagal ? "gagal" : "selesai", keluaran: x.gagal ?? x.teks ?? "" }] : []; }) : [];
  if (hasil.length) await kirim("/api/agent", isi({ ...over, hasilPerintah: hasil }));
  return r.perintah;
}
/** Beats every second until stopped, answering with `jawab`. */
export function hidup(pc, over = {}, jawab = jawaban) {
  let jalan = true; const o = { ...over };
  const p = (async () => { while (jalan) { await denyut(pc, o, jawab).catch(() => {}); await new Promise((r) => setTimeout(r, 1000)); } })();
  return { ubah: (x) => Object.assign(o, x), henti: async () => { jalan = false; await p; } };
}
const cek = (id, status, judul, perbaikan = "") => ({ id, status, judul, perbaikan });
export const siap = (modul = "", over = {}) => JSON.stringify({
  modul, waktu: new Date().toISOString(), lulus: false,
  cek: [cek("agen", "ok", "Agent is running"), cek("chrony", over.jam ?? "ok", "Clock is synchronised", "Press Sinkronkan Jam."), cek("disk", "info", "Disk 47 % used"),
    cek("iris-modul2-ws.service", "ok", "Module 2 WebSocket service is active"), cek("iris-modul2-ws-port", "ok", "Port 8080 accepts connections"),
    cek("mosquitto", "ok", "Mosquitto is active"), cek("mosquitto-dns", "gagal", "broker.irisiotlab.com does not point at this PC", "The address is still 10.0.13.20. Ask DEV to update DNS."),
    cek("modul4.service", over.modul4 ?? "gagal", "The Module 4 service is not running", "Start it from the site."), cek("modul4-hunt", "ok", "hunt.irisiotlab.com points at this PC")],
});
export const RINCI = JSON.stringify({
  skema: 1, waktu: new Date().toISOString(), inti: [31, 12, 44, 8, 27, 19, 62, 5], beban: [0.82, 0.71, 0.66], frekuensiMhz: 3400, memori: [9.9e9, 16e9], swap: [0, 4e9],
  mount: [{ m: "/", pakai: 2.4e11, total: 5.1e11 }, { m: "/boot", pakai: 3e8, total: 1e9 }], antarmuka: [{ nama: "enp3s0", alamat: ["10.0.13.21/24"], masuk: 48000, keluar: 21000, keadaan: "up", uplink: true }, { nama: "wlp2s0", alamat: [], masuk: 0, keluar: 0, keadaan: "down", uplink: false }],
  hotspot: { menyala: false, klien: null }, ntp: { tersinkron: true, stratum: 3, selisihMs: 0.4, sumber: "10.0.0.1" }, dns: { server: "10.0.0.1", ms: 6 },
  layanan: [{ unit: "iris-modul2-ws.service", keadaan: "active", sejak: "Sun 2026-12-20 02:00:00 WIB", mulaiUlang: 0, memori: 4.1e7 }, { unit: "mosquitto.service", keadaan: "active", sejak: "Sun 2026-12-20 02:00:00 WIB", mulaiUlang: 1, memori: 9e6 }, { unit: "modul4.service", keadaan: "inactive", sejak: "", mulaiUlang: 0, memori: null }],
  proses: [{ pid: 912, cpu: 6.1, memori: 2.4, nama: "python3" }, { pid: 1204, cpu: 1.2, memori: 0.4, nama: "mosquitto" }], paket: { os: "Ubuntu 24.04.3 LTS", kernel: "6.8.0-88-generic", python: "3.12.3" },
  galatJurnal24j: 4, konfigAp: [["ssid", "IRIS_IOT", false], ["wpa_passphrase", "", true]], timer: [{ unit: "iris-pulih.timer", berikut: "Wed 2026-12-23 23:30:00 WIB" }],
});
/** What the PC answers to each command. */
export const jawaban = (p) => ({
  "diag.siap": { teks: siap(p.argumen?.modul ?? "") }, "diag.rinci": { teks: RINCI }, "jam.selaraskan": { teks: "Clock stepped by 0.4 s" }, "diag.log": { teks: Array.from({ length: 60 }, (_, i) => `Dec 23 06:${String(i).padStart(2, "0")}:01 iris-pc ${p.argumen?.layanan}[912]: line ${i + 1}`).join("\n") },
  "diag.jaringan": { teks: "enp3s0 UP 10.0.13.21/24\ndefault via 10.0.13.1\nping 1.1.1.1: 12 ms" }, "layanan.henti": { gagal: "Unit is busy" },
}[p.aksi] ?? { teks: `${p.aksi} done` });

/** A week of heartbeats, one a minute, with one reboot, one 5 h gap and one service failure. */
export const riwayat = (id) => sql(`insert into denyut (server_id,pada,cpu,memori,disk,suhu,jaringan,uptime_sec,jam_selaras,mode_jaringan,layanan)
 select ${id}, now()-i*interval '1 min', (32+12*sin(i/90.0)+4*sin(i/17.0))::int, (61+4*sin(i/200.0))::int, 47, (55+7*sin(i/90.0+1))::int, (60000+30000*sin(i/50.0))::int,
  case when i>2300 then 900000-i*60 else 273600-i*60 end, true, 'ethernet-router', jsonb_build_object('modul2-ws','active','mosquitto',case when i between 600 and 620 then 'failed' else 'active' end,'modul4','inactive')
 from generate_series(1,10000) i where i not between 2000 and 2300`);
/** Finished commands of a few people, over the last days. */
export const perintahLama = (id) => sql(`insert into perintah (server_id,aksi,argumen,status,diminta_oleh,diminta_pada,terkirim_pada,selesai_pada,keluaran)
 select ${id}, (array['layanan.mulai_ulang','jam.selaraskan','diag.siap','pembaruan.apt','diag.jaringan'])[1+i%5], case i%5 when 0 then '{"layanan":"mosquitto"}'::jsonb when 2 then '{"modul":""}'::jsonb else '{}'::jsonb end,
  (array['selesai','selesai','selesai','gagal','kedaluwarsa'])[1+(i*3)%5], (array['999000000001','999000000003','999000000016'])[1+i%3], now()-i*interval '5 hours', now()-i*interval '5 hours'+interval '3 s', now()-i*interval '5 hours'+interval '5 s',
  case when i%5=2 then $q$${siap()}$q$ else 'done' end from generate_series(34,1,-1) i`);
