import type { IncomingMessage } from "node:http";
import { describe, expect, it, vi } from "vitest";
import { createSessionCookie, readSessionCookie, SESSION_TTL_SEC } from "../../src/lib/auth";
import { bacaTokenOprec } from "../../api/_lib/recruitment/accounts";
import { parseCookies } from "../../api/_lib/shared/http";
import { buatLihat, KUE_LIHAT, type Dilihat } from "../../api/_lib/zsh/view-as";
import { readSiteState } from "../../src/lib/site-state";
import { buatJaga, type KeadaanJaga } from "../zsh-jaga";

process.env.SESSION_SECRET = "x".repeat(40);

const kue = (nim = "1101", role: "asisten" | "praktikan" = "asisten") =>
    `__Host-iris_session=${createSessionCookie({ role, nim, nama: "Uji" })}`;
const minta = (cookie: string, method = "GET", lebih: object = {}) =>
    ({ method, headers: { cookie, ...lebih } }) as IncomingMessage;
/** The state as the settings of the database give it. */
const situs = (setelan: Record<string, unknown>) => ({ situs: readSiteState(setelan, Date.now()) });
const rawat = (isi: object = {}) => situs({ perawatan: { nyala: true, pesan: "Sebentar", ...isi } });
const siapa = (q: IncomingMessage) => readSessionCookie(parseCookies(q as never)["__Host-iris_session"])?.nim ?? null;
const ZSH = `__Host-zsh=${"z".repeat(43)}`;

async function jaga(k: Partial<KeadaanJaga> = {}, sesi: { id: number; terbuka: boolean } | null = null) {
    const keadaan: KeadaanJaga = { ...situs({}), putus: new Map(), ...k };
    const toko = {
        baca: vi.fn(async () => keadaan),
        zsh: vi.fn(async (t?: string) => (t ? sesi : null)),
    };
    const j = buatJaga(toko);
    await j.segarkan();
    return { j, toko, keadaan };
}
const PAGI = Date.now();
const lihat = (d: Partial<Dilihat> = {}, zid = 7, sampai = Date.now() + 60_000) =>
    `${KUE_LIHAT}=${buatLihat({ zid, sampai, siapa: { jenis: "asisten", nim: "2202", nama: "Orang", ...d } as Dilihat })}`;

describe("an ordinary day", () => {
    it("touches nothing and asks nothing", async () => {
        const { j, toko } = await jaga();
        const q = minta(kue());
        expect(await j.periksa(q, "/api/session/now")).toEqual({ tolak: null, lihat: false });
        expect(siapa(q)).toBe("1101");
        expect(toko.zsh).not.toHaveBeenCalled();
        expect(toko.baca).toHaveBeenCalledTimes(1);
    });
});

describe("Keluarkan", () => {
    it("a sign-in from before it is gone, the rest of the cookies stay", async () => {
        const { j } = await jaga({ putus: new Map([["1101", PAGI + 5_000]]) });
        const q = minta(`a=1; ${kue()}; b=2`);
        await j.periksa(q, "/api/session/now");
        expect(q.headers.cookie).toBe("a=1; b=2");
    });
    it("other people and a newer sign-in stay in", async () => {
        const { j } = await jaga({ putus: new Map([["1101", PAGI - 60_000]]) });
        for (const nim of ["1101", "3303"]) {
            const q = minta(kue(nim));
            await j.periksa(q, "/");
            expect(siapa(q)).toBe(nim);
        }
    });
    it("a sign-in of the same second is from before it, too", async () => {
        const { exp } = readSessionCookie(kue().split("=")[1])!;
        const { j } = await jaga({ putus: new Map([["1101", (exp - SESSION_TTL_SEC) * 1000]]) });
        const q = minta(kue());
        await j.periksa(q, "/");
        expect(siapa(q)).toBeNull();
    });
    it("however the cookie is written down", async () => {
        const { j } = await jaga({ putus: new Map([["1101", PAGI + 5_000]]) });
        for (const c of [kue().replace("=", " ="), kue().replace("=", "\t="), `${kue()}; ${kue()}`]) {
            const q = minta(c);
            expect(siapa(q), c.slice(0, 16)).toBe("1101");
            await j.periksa(q, "/");
            expect(siapa(q), c.slice(0, 16)).toBeNull();
        }
    });
    it("the age of a cookie is counted from its own end", () => {
        const p = readSessionCookie(kue().split("=")[1])!;
        expect(Math.abs((p.exp - SESSION_TTL_SEC) * 1000 - PAGI)).toBeLessThan(5_000);
    });
});

describe("Mode Perawatan", () => {
    const tutup = rawat();
    it.each([
        "/",
        "/dashboard",
        "/api/session/now",
        "/api/agent",
        "/api/upgrade/deploy",
        "/siaran",
        "/zshx",
        "/api/zshx",
    ])("%s is closed", async (jalur) => {
        const { j } = await jaga(tutup);
        expect((await j.periksa(minta(kue()), jalur)).tolak).toEqual({
            status: 503,
            kode: "perawatan",
            pesan: "Sebentar",
            sampai: null,
        });
    });
    it.each(["/zsh", "/zsh/", "/api/zsh/masuk", "/api/sehat", "/_astro/x.js", "/fonts/a.woff2"])(
        "%s stays open",
        async (jalur) => {
            const { j } = await jaga(tutup);
            expect((await j.periksa(minta(""), jalur)).tolak).toBeNull();
        },
    );
    it("open for ZSH, only with an open sign-in", async () => {
        const buka = await jaga(tutup, { id: 7, terbuka: true });
        expect((await buka.j.periksa(minta(ZSH), "/dashboard")).tolak).toBeNull();
        for (const sesi of [null, { id: 7, terbuka: false }]) {
            const { j } = await jaga(tutup, sesi);
            expect((await j.periksa(minta(ZSH), "/dashboard")).tolak?.status).toBe(503);
        }
    });
});

describe("at its time, without anybody doing anything", () => {
    it("planned maintenance starts and ends", async () => {
        vi.useFakeTimers({ now: PAGI });
        const { j } = await jaga(rawat({ mulai: PAGI + 60_000, sampai: PAGI + 120_000 }));
        const status = async () => (await j.periksa(minta(""), "/")).tolak?.status ?? 200;
        const kabar = () => j.kabar(minta(""), "/");
        expect([await status(), await kabar()]).toEqual([
            200,
            { shut: false, planned: { from: PAGI + 60_000, until: PAGI + 120_000 }, announcement: null },
        ]);
        vi.setSystemTime(PAGI + 60_000);
        expect([await status(), await kabar()]).toEqual([503, { shut: true, planned: null, announcement: null }]);
        vi.setSystemTime(PAGI + 120_000);
        expect([await status(), (await kabar()).shut]).toEqual([200, false]);
        vi.useRealTimers();
    });
});

describe("one part closed", () => {
    const tutup = situs({ bagian_tutup: { tp: { sampai: null }, kuis: { sampai: null } } });
    it("its page and its calls, with a code of their own; the rest runs", async () => {
        const { j } = await jaga(tutup);
        const tolak = { status: 503, kode: "bagian_tutup", bagian: "tp", sampai: null };
        expect((await j.periksa(minta(kue()), "/en/tp")).tolak).toEqual(tolak);
        expect((await j.periksa(minta(kue(), "POST"), "/api/tp/unggah")).tolak).toEqual(tolak);
        for (const jalur of ["/", "/grading", "/api/tp/kelompok", "/zsh", "/api/zsh/perawatan", "/api/site"])
            expect((await j.periksa(minta(kue()), jalur)).tolak, jalur).toBeNull();
    });
    it("open for ZSH, whose page is not told to go", async () => {
        const { j } = await jaga(tutup, { id: 7, terbuka: true });
        expect((await j.periksa(minta(ZSH), "/tp")).tolak).toBeNull();
        expect((await j.kabar(minta(ZSH), "/tp")).shut).toBe(false);
        expect((await j.kabar(minta(""), "/tp")).shut).toBe(true);
    });
});

describe("the announcement", () => {
    const untuk = (x: string) =>
        situs({ pengumuman: { isi: { id: "Halo" }, untuk: x, nada: "info", dibuat: 3, sampai: Date.now() + 60_000 } });
    const terima = async (x: string) => {
        const { j } = await jaga(untuk(x));
        const c = ["", kue(), kue("1", "praktikan")];
        return Promise.all(c.map(async (k) => (await j.kabar(minta(k), "/")).announcement !== null));
    };
    it("reaches whom it is for", async () => {
        expect(await terima("semua")).toEqual([true, true, true]);
        expect(await terima("asisten")).toEqual([false, true, false]);
        expect(await terima("praktikan")).toEqual([false, false, true]);
    });
    it("does not say who else it is for", async () => {
        const { j } = await jaga(untuk("asisten"));
        expect((await j.kabar(minta(kue()), "/")).announcement).toEqual({
            id: 3,
            text: { id: "Halo", en: "" },
            tone: "info",
        });
    });
});

describe("who is here", () => {
    const dari = (referer: string) => ({ referer });
    it("one line per person: the page they are on, and since when", async () => {
        vi.useFakeTimers({ now: PAGI });
        const { j } = await jaga();
        await j.periksa(minta(kue()), "/en/modules/2");
        vi.setSystemTime(PAGI + 60_000);
        await j.periksa(minta(kue(), "GET", dari("https://x.test/reports?sesi=1")), "/api/session/now");
        await j.periksa(minta(""), "/");
        expect(j.online()).toMatchObject([
            { role: "asisten", nim: "1101", nama: "Uji", halaman: "/reports", sejak: PAGI, terakhir: PAGI + 60_000 },
        ]);
        vi.setSystemTime(PAGI + 7 * 60_000);
        await j.segarkan();
        expect(j.online()).toEqual([]);
        vi.useRealTimers();
    });
    it("gone once put out, and ZSH looking as somebody is not them", async () => {
        const { j, keadaan } = await jaga({}, { id: 7, terbuka: true });
        await j.periksa(minta(`${ZSH}; ${lihat()}`), "/dashboard");
        expect(j.online()).toEqual([]);
        await j.periksa(minta(kue()), "/");
        keadaan.putus = new Map([["1101", Date.now() + 1000]]);
        await j.segarkan();
        await j.periksa(minta(kue()), "/");
        expect(j.online()).toEqual([]);
    });
});

describe("Lihat Sebagai", () => {
    const terbuka = { id: 7, terbuka: true };
    it("reads as that Asisten", async () => {
        const { j } = await jaga({}, terbuka);
        const q = minta(`${kue()}; ${ZSH}; ${lihat()}`);
        expect(await j.periksa(q, "/api/session/now")).toEqual({ tolak: null, lihat: true });
        expect(siapa(q)).toBe("2202");
    });
    it("reads as that CaAs, and as nobody else at the same time", async () => {
        const { j } = await jaga({}, terbuka);
        const q = minta(`${kue()}; ${ZSH}; ${lihat({ jenis: "caas", v: 3, ed: 9 } as never)}`);
        await j.periksa(q, "/api/recruitment/me");
        expect(siapa(q)).toBeNull();
        expect(bacaTokenOprec(parseCookies(q as never)["__Host-iris_oprec"])).toMatchObject({
            nim: "2202",
            v: 3,
            ed: 9,
        });
    });
    it.each(["POST", "PUT", "DELETE", "PATCH"])("%s is refused", async (m) => {
        const { j } = await jaga({}, terbuka);
        expect((await j.periksa(minta(`${kue()}; ${ZSH}; ${lihat()}`, m), "/api/session/nilai")).tolak).toEqual({
            status: 403,
            kode: "lihat_saja",
        });
    });
    it("ZSH's own calls stay ZSH's", async () => {
        const { j } = await jaga({}, terbuka);
        const q = minta(`${kue()}; ${ZSH}; ${lihat()}`, "POST");
        expect(await j.periksa(q, "/api/zsh/keadaan")).toEqual({ tolak: null, lihat: false });
        expect(siapa(q)).toBe("1101");
    });
    it.each<[string, string, { id: number; terbuka: boolean } | null]>([
        ["ZSH locked", lihat(), { id: 7, terbuka: false }],
        ["ZSH signed out", lihat(), null],
        ["another sign-in of ZSH", lihat({}, 8), terbuka],
        ["time is up", lihat({}, 7, Date.now() - 1), terbuka],
    ])("%s: nobody is shown, and nothing is written as somebody else or as oneself", async (_n, k, sesi) => {
        const { j } = await jaga({}, sesi);
        const q = minta(`${kue()}; ${ZSH}; ${k}`);
        expect(await j.periksa(q, "/")).toEqual({ tolak: null, lihat: false });
        expect(siapa(q)).toBe("1101");
        expect((await j.periksa(minta(`${kue()}; ${ZSH}; ${k}`, "POST"), "/api/session/nilai")).tolak?.kode).toBe(
            "lihat_saja",
        );
    });
    it("a cookie somebody made up is no cookie", async () => {
        const { j } = await jaga({}, terbuka);
        const palsu = `${lihat().slice(0, -3)}abc`;
        const q = minta(`${kue()}; ${ZSH}; ${palsu}`, "POST");
        expect((await j.periksa(q, "/api/session/nilai")).tolak).toBeNull();
        expect(siapa(q)).toBe("1101");
    });
});

describe("open sockets", () => {
    const soket = () => ({ destroy: vi.fn(), once: vi.fn() });
    it("a person who is put out loses theirs, others keep them", async () => {
        const { j, keadaan } = await jaga();
        const [a, b] = [soket(), soket()];
        j.soket(minta(kue("1101")), a as never, "/siaran");
        j.soket(minta(kue("3303")), b as never, "/siaran");
        keadaan.putus = new Map([["1101", Date.now() + 5_000]]);
        await j.segarkan();
        expect(a.destroy).toHaveBeenCalled();
        expect(b.destroy).not.toHaveBeenCalled();
    });
    it("maintenance closes them all", async () => {
        const { j, keadaan } = await jaga();
        const a = soket();
        j.soket(minta(""), a as never, "/siaran");
        Object.assign(keadaan, rawat());
        await j.segarkan();
        expect(a.destroy).toHaveBeenCalled();
    });
    it("one that ZSH opened meanwhile stays open", async () => {
        const { j } = await jaga(rawat());
        const a = soket();
        j.soket(minta(ZSH), a as never, "/siaran");
        await j.segarkan();
        expect(a.destroy).not.toHaveBeenCalled();
    });
    it("a closed part closes its own", async () => {
        const { j, keadaan } = await jaga();
        const [ujian, siaran] = [soket(), soket()];
        j.soket(minta(""), ujian as never, "/ujian/3");
        j.soket(minta(""), siaran as never, "/siaran");
        Object.assign(keadaan, situs({ bagian_tutup: { rekrutmen: { sampai: null } } }));
        await j.segarkan();
        expect(ujian.destroy).toHaveBeenCalled();
        expect(siaran.destroy).not.toHaveBeenCalled();
    });
});

it("a database that does not answer changes nothing", async () => {
    const { j, toko } = await jaga(rawat());
    toko.baca.mockRejectedValueOnce(new Error("down"));
    await j.segarkan();
    expect((await j.periksa(minta(""), "/")).tolak?.status).toBe(503);
});
