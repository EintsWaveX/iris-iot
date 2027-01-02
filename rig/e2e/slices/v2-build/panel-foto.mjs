// Captures of the panel's frame at 1920x1080, a small laptop and a phone. Look at them; nothing is asserted.
import { clock, fresh, run, sleep, start } from "./kit.mjs";
import { caasBaru, sebagai } from "./caas-kit.mjs";
import { shot } from "../../lib.mjs";
const P = "/recruitment/panel";
await run({
  async rangka() {
    fresh(); clock("10:00"); const a = await sebagai("admin"); await caasBaru(a, "101012300431"); await caasBaru(a, "101012300432");
    for (const [nama, role, url, x] of [["ringkasan", "admin", P], ["kandidat", "admin", `${P}?bagian=kandidat`], ["tes-cutting", "admin", `${P}?bagian=tes&tab=cutting`], ["wawancara", "admin", `${P}?bagian=wawancara`], ["terang", "admin", `${P}?bagian=panitia`, { theme: "light" }], ["latihan", "latihanPanel", P], ["asisten", "asisten", P], ["hp", "latihanPanel", `${P}?bagian=tes`, { w: 390, h: 844 }], ["laptop", "admin", `${P}?bagian=kalender`, { w: 1366, h: 768 }]]) { const { p, close } = await start(role, url, x); await sleep(1500); await shot(p, "v2-build", `panel-${nama}`, { full: false }); await close(); }
  },
  async kalender() {
    fresh(); clock("10:00"); const K = `${P}?bagian=kalender`, buka = async (role, nama, x, f) => { const { p, close } = await start(role, K, x); await sleep(1200); await f?.(p); await sleep(400); await shot(p, "v2-build", `kalender-${nama}`, { full: false }); await close(); };
    const dialog = (p) => p.getByRole("button", { name: "Ubah Techmeet Tubes", exact: true }).click();
    await buka("admin", "bulan"); await buka("admin", "terang", { theme: "light" }); await buka("admin", "dialog", {}, dialog); await buka("admin", "agenda", {}, (p) => p.getByRole("button", { name: "Agenda" }).click()); await buka("asisten", "asisten"); await buka("admin", "hp", { w: 390, h: 844 }); await buka("admin", "hp-dialog", { w: 390, h: 844 }, dialog); await buka("admin", "laptop", { w: 1366, h: 768 });
  },
});
