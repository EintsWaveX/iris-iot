// The gate in front of the robot's own stand-in for SeeLabs (../iris-iot-server/agent/tools/fake_seelabs.py), whose sign-in form, pages
// and Livewire answers were recorded from the real site. cd rig/e2e && RIG_INSTANCE=1 RIG_DIST=… node slices/v2-build/gerbang-robot.mjs
import { expect, run, until } from "./kit.mjs";
process.env.PALSU_ROBOT = "1";
const { buka, GERBANG, mulaiUlang, siap, tutupChrome } = await import("./gerbang-kit.mjs");
mulaiUlang();

await run({
  async robot() {
    siap(); const { p, close } = await buka("asisten"), [q] = await Promise.all([p.context().waitForEvent("page"), p.locator(".gate").getByRole("button", { name: "Buka di Tab Baru" }).click()]);
    const d = q.frameLocator("#seelabs"), masuk = async (sandi) => { await d.locator("#nim").fill("1101200002"); await d.locator("#sandi").fill(sandi); await d.getByRole("button", { name: "Masuk" }).click(); };
    await masuk("bukan-ini"); expect("refused as the real one refuses", await until(() => d.locator("#kabar").innerText()), "SeeLabs menolak NIM atau sandinya.");
    await masuk("rahasia-sendiri"); expect("signed in", await until(() => d.locator("h4").innerText().catch(() => "")), "Selamat Datang, Asisten Dua!");
    const f = () => q.frames().find((x) => x !== q.mainFrame()), ke = async (jalur) => { await f().goto(`${GERBANG}${jalur}`); return f().locator("main").innerText(); };
    expect("the pages the robot reads", [/Hari Jaga|pilih Praktikum/.test(await ke("/asisten/laporan/bap")), /Kelompok/.test(await ke("/asisten/kelompok")), /Pilih/.test(await ke("/asisten/jadwal/jaga"))], [true, true, true]);
    await ke("/asisten/input/nilai");
    const lw = (perbarui, panggil) => f().evaluate(async ([updates, calls]) => {
      const el = document.querySelector("[wire\\:snapshot]"), s = document.querySelector("script[data-update-uri]");
      const r = await fetch(s.dataset.updateUri, { method: "POST", headers: { "content-type": "application/json", "x-livewire": "" }, body: JSON.stringify({ _token: s.dataset.csrf, components: [{ snapshot: el.getAttribute("wire:snapshot"), updates, calls }] }) });
      return { s: r.status, isi: await r.text() };
    }, [perbarui, panggil]);
    const daftar = await lw({ s_praktikum: "237" }, []); expect("Livewire: the list of groups", [daftar.s, /KLP 1/.test(daftar.isi)], [200, true]);
    const pilih = await lw({ s_praktikum: "237" }, [{ path: "", method: "inputNilai", params: [1] }]); expect("Livewire: choosing one", pilih.s, 200);
    expect("the score form", /Input Nilai Praktikum/.test(await ke("/asisten/input/nilai/praktikum")), true);
    const simpan = await lw({ modul: "1", "tp.0": 80 }, [{ path: "", method: "__dispatch", params: ["input-created", {}] }]); expect("Livewire: saving", [simpan.s, /"tipe": ?"(\w+)"/.exec(simpan.isi)?.[1]], [200, "success"]);
    expect("it is there afterwards", /Tidak ada data/.test((await ke("/asisten/lihat/nilai"), (await lw({ s_praktikum: "237" }, [])).isi)), false);
    await q.getByRole("button", { name: "Selesai" }).click(); expect("over", await until(() => q.locator("#judul").innerText().catch(() => ""), "Giliran sudah berakhir"), "Giliran sudah berakhir"); await close();
  },
}).finally(tutupChrome);
process.exit(0);
