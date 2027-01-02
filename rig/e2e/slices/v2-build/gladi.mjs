// The dress rehearsal of 6 January: the whole of Penerimaan through the real screens, run by a Pencipta in their fourth
// year, who is on the list of leavers themselves. cd rig/e2e && RIG_INSTANCE=1 node slices/v2-build/gladi.mjs
import { BASE, shot } from "../../lib.mjs";
import { all, click, expect, kue, n, run, sleep, sql, start, toast, txt, until } from "./kit.mjs";
import { jan, mulai, senior } from "./terima-kit.mjs";

const PN = ".pan-pn", D = "dialog[open]", PANEL = "/recruitment/panel?bagian=penerimaan";
const orang = (nim) => sql(`select kode||':'||status from asisten where nim='${nim}'`);
const coba = (p, nim) =>
    p.context().request.post(`${BASE}/api/auth/assistant`, { headers: { origin: BASE }, data: { nim, password: `${nim}rig` } }).then((r) => r.json());
/** An Asisten signed in by NIM, on `path`. */
const sebagai = (nim, path, wait) => start("guest", path, { wait, before: async (p) => { const r = await coba(p, nim); if (!r.ok) throw new Error(`${nim}: ${r.kode}`); } });
const caas = (c) => start("guest", "/recruitment", { wait: ".rk [role=tab]", before: (p) => p.context().addCookies(kue(c.cookie)) });
const foto = (p, nama) => shot(p, "v2-build", `gladi-${nama}`, { full: false });

await run({
    async hariH() {
        const { admin, k } = await mulai(3);
        const pemilik = senior(1, "OWN", { tier: "admin" }), kepala = senior(2, "SNB", { role: "kepala-ASO" });
        sql(`update asisten set badges='[]' where badges ? 'pencipta'; update asisten set badges='["pencipta","dev"]' where nim='${pemilik}'`);
        await admin("pn-wanted", { id: k[0].id, wanted: ["ZED"] });
        await admin("pn-wanted", { id: k[1].id, wanted: ["WAS", "ZED"] });

        // 5 January: the owner confirms the list.
        let s = await sebagai(pemilik, `${PANEL}&pn=konfirmasi`, `${PN} [role=tab]`);
        await foto(s.p, "1-konfirmasi");
        await click(s.p, `${PN} button:has-text("Konfirmasi Daftar")`);
        await click(s.p, `${D} .btn--primary`);
        expect("confirmed", await until(async () => /^Dikonfirmasi/.test((await txt(s.p, `${PN} .gbanner`)) ?? ""), true), true);
        await s.close();

        // 6 January, a minute before noon: nobody knows yet.
        jan("06T11:59");
        s = await caas(k[0]);
        expect("11:59: nothing about the result", [await n(s.p, ".rk-terima"), /diterima/i.test(await txt(s.p, "main"))], [0, false]);
        await s.close();

        // Noon: both envelopes, then the code.
        jan("06T12:01");
        s = await caas(k[0]);
        const buka = async (isi) => {
            await s.p.goto(`${BASE}/recruitment`);
            await click(s.p, "main button", { hasText: "Buka Amplop" });
            await s.p.waitForSelector(`${D} .btn--hold`);
            const t = await s.p.locator(`${D} .btn--hold`).boundingBox();
            await s.p.mouse.move(t.x + t.width / 2, t.y + t.height / 2);
            await s.p.mouse.down();
            await sleep(1800);
            await s.p.mouse.up();
            await until(async () => (await txt(s.p, D)).includes(isi), true);
            return txt(s.p, D);
        };
        expect("the Mengajar envelope names what comes next", /Sampai ketemu di tahap berikutnya\. Berikutnya Pengumuman Penerimaan/.test(await buka("lolos")), true);
        const akhir = await buka("diterima");
        await foto(s.p, "2-amplop-penerimaan");
        expect("the last one: accepted, and nothing after it", [akhir.includes("Selamat, Ayu. Kamu diterima sebagai Asisten Laboratorium IRIS."), /berikutnya/i.test(akhir)], [true, false]);
        await click(s.p, `${D} .btn--primary`);
        await s.p.waitForSelector(".rk-terima");
        expect("no announcement is left to wait for", /Pengumuman/.test((await txt(s.p, ".rk-lanjut")) ?? ""), false);
        await click(s.p, ".rk-terima li button", { hasText: "ZED" });
        expect("their own code", await until(() => txt(s.p, ".rk-terima__kode dd"), "ZED"), "ZED");
        await foto(s.p, "3-caas-kode");
        const layarCaas = s; // stays open: the page hears of the account by itself

        // The owner makes the accounts, and leaves with them.
        s = await sebagai(pemilik, PANEL, `${PN} [role=tab]`);
        await click(s.p, `${PN} button:has-text("Aktifkan 3 Akun")`);
        await s.p.waitForSelector(`${D} [data-alumni="${pemilik}"]`);
        await foto(s.p, "4-alumni");
        expect("the owner is on the list, and who stays Admin is named", [await n(s.p, `${D} [data-alumni]`), /Admin yang tersisa: /.test(await txt(s.p, D))], [2, true]);
        await click(s.p, `${D} .btn--primary`);
        expect("three accounts, two alumni", await until(() => [pemilik, kepala, k[0].nim].map(orang), ["OWN:alumni", "SNB:alumni", "ZED:aktif"]), ["OWN:alumni", "SNB:alumni", "ZED:aktif"]);
        expect("the owner is told they are signed out", await until(async () => /Kamu sudah keluar/.test((await txt(s.p, D)) ?? ""), true), true);
        expect("and that the accounts were made", (await toast(s.p)).includes("3 akun diaktifkan"), true);
        await foto(s.p, "5-pemilik-keluar");
        await s.close();

        // The CaAs's page, and the sign-in of the new Asisten and of the alumnus.
        expect("the CaAs's page says the account is there", await until(async () => /Akun asistenmu sudah aktif/.test((await txt(layarCaas.p, ".rk-terima")) ?? ""), true, 15000), true);
        await foto(layarCaas.p, "6-caas-akun");
        await layarCaas.close();
        s = await sebagai(k[0].nim, "/dashboard", "main h1");
        await foto(s.p, "7-asisten-baru");
        expect("the new Asisten is greeted on the Konsol", (await txt(s.p, "main h1")).includes("Halo, Ayu"), true);
        await s.close();
        s = await start("guest", "/login", { wait: "main .seg button" });
        expect("the alumnus is refused, and told why", (({ ok, kode }) => [ok, kode])(await coba(s.p, pemilik)), [false, "alumni"]);
        await s.close();

        // Who stays goes on without them.
        s = await start("admin", "/team", { wait: ".t11 tbody tr" });
        await foto(s.p, "8-tim");
        expect("Tim has the new Asisten", (await txt(s.p, ".t11")).includes("Ayu Contoh"), true);
        for (const [url, sel] of [["/servers", "main h1"], ["/recruitment/panel?bagian=panitia", ".pan main, main h1"]]) {
            await s.p.goto(`${BASE}${url}`);
            await s.p.waitForSelector(sel);
            await sleep(900);
            expect(`${url} is open to them`, await n(s.p, ".errview"), 0);
        }
        await s.p.goto(`${BASE}${PANEL}`);
        await s.p.waitForSelector(`${PN} [role=tab]`);
        await sleep(900);
        await foto(s.p, "9-penerimaan-sesudah");
        const shown = await txt(s.p, PN);
        expect("the Admin who stays sees the accounts and who made them", ["ZED", "3 akun diaktifkan"].filter((x) => !shown.includes(x)), []);
        await s.close();
    },
});
