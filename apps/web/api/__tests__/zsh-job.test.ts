/** The job behind ZSH's Layanan, Cadangan and Salinan Uji (deploy/zsh-job.mjs), against a made-up machine. */
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { cekTugas, jalankan, nyata, saringDaftar, sidikSkema, sqlTabel, type JobDeps } from "../../deploy/zsh-job.mjs";

const ID = "0123456789abcdef";
let perintah: string[];
let status: Record<string, unknown>[];
let gagal: (p: string) => boolean;
let skema: Record<string, string>;
/** The newest backup, before and after the job made one. */
let terbaru: (string | null)[];
const d = (req: unknown): JobDeps => ({
    ambil: async () =>
        req === undefined ? null : typeof req === "string" ? req : JSON.stringify({ pada: 1000, ...(req as object) }),
    status: async (s) => void status.push(s),
    kini: () => 1000,
    sudo: async (a) => {
        perintah.push(`sudo ${a.join(" ")}`);
        return gagal(a.join(" ")) ? { code: 1, out: "no" } : { code: 0, out: "" };
    },
    terbaru: async () => (terbaru.length > 1 ? terbaru.shift()! : terbaru[0]),
    pegang: async (n) => {
        perintah.push(`pegang ${n}`);
        return "dipegang";
    },
    lepas: async (n) => void perintah.push(`lepas ${n}`),
    rawat: async () => '{"nyala":true}',
    skema: async (n) => skema[n ?? ""] ?? skema.sama,
    pulihkan: async (n, rawat) => {
        perintah.push(`pulihkan ${n} ${rawat}`);
        return gagal("pulihkan") ? { code: 1, out: "bad dump" } : { code: 0, out: "" };
    },
    tabel: async (n, t, terap) => {
        perintah.push(`tabel ${n} ${t} ${terap}`);
        return gagal("tabel") ? { code: 1, out: "", alasan: "terlarang" } : { code: 0, out: '\n{"hilang":2}\n' };
    },
    peran: async () => {
        perintah.push("peran");
        return gagal("peran") ? { code: 1, out: "no" } : { code: 0, out: "" };
    },
});
const akhir = () => status.at(-1);
beforeEach(() => {
    perintah = [];
    status = [];
    gagal = () => false;
    skema = { sama: "S" };
    terbaru = ["iris-2026-12-28T1900Z.dump", "iris-2026-12-29T0100Z.dump"];
});
const HENTI = "sudo /usr/bin/systemctl stop iris-web";
const NAIK = "sudo /usr/bin/systemctl restart iris-web";
const CADANG = "sudo /usr/bin/systemctl start iris-backup";

describe("what may be asked", () => {
    it.each([
        { id: ID, aksi: "cadang" },
        { id: ID, aksi: "mulai-ulang", arg: "iris-web" },
        { id: ID, aksi: "mulai-ulang", arg: "postgresql" },
        { id: ID, aksi: "mulai-ulang", arg: "cloudflared" },
        { id: ID, aksi: "pulihkan", arg: "iris-2026-12-02T2005Z.dump" },
        { id: ID, aksi: "uji-setel" },
        { id: ID, aksi: "tabel-banding", arg: "iris-2026-12-02T2005Z.dump", tabel: "nilai" },
        { id: ID, aksi: "tabel-pulihkan", arg: "iris-2026-12-02T2005Z.dump", tabel: "rec_slot" },
    ])("%j", (r) => expect(cekTugas(r)).toMatchObject(r));
    it.each([
        null,
        "x",
        {},
        { id: ID },
        { id: ID, aksi: "sh" },
        { id: "../x", aksi: "cadang" },
        { id: ID, aksi: "mulai-ulang" },
        { id: ID, aksi: "mulai-ulang", arg: "sshd" },
        { id: ID, aksi: "mulai-ulang", arg: "iris-web; id" },
        { id: ID, aksi: "mulai-ulang", arg: ["iris-web"] },
        { id: ID, aksi: "pulihkan", arg: "../../etc/passwd" },
        { id: ID, aksi: "pulihkan", arg: "iris-2026-12-02T2005Z.dump/.." },
        { id: ID, aksi: "pulihkan", arg: "-d x" },
        { id: ID, aksi: "constructor" },
        { id: ID, aksi: "tabel-banding", arg: "iris-2026-12-02T2005Z.dump" },
        { id: ID, aksi: "tabel-pulihkan", arg: "../x", tabel: "nilai" },
        { id: ID, aksi: "tabel-pulihkan", arg: "iris-2026-12-02T2005Z.dump", tabel: "nilai; drop table x" },
        { id: ID, aksi: "tabel-pulihkan", arg: "iris-2026-12-02T2005Z.dump", tabel: ["nilai"] },
    ])("refuses %j", (r) => expect(cekTugas(r)).toBeNull());
});

describe("doing it", () => {
    it("nothing waiting: nothing done", async () => {
        await jalankan(d(undefined));
        expect(status).toEqual([]);
    });
    it.each(["{", { id: ID, aksi: "sh" }])("a bad request runs nothing", async (r) => {
        await jalankan(d(r));
        expect(perintah).toEqual([]);
        expect(akhir()).toMatchObject({ keadaan: "gagal" });
    });
    it("restart: one exact command", async () => {
        await jalankan(d({ id: ID, aksi: "mulai-ulang", arg: "cloudflared" }));
        expect(perintah).toEqual(["sudo /usr/bin/systemctl restart cloudflared"]);
        expect(status.map((s) => s.keadaan)).toEqual(["jalan", "ok"]);
    });
    it("a command that fails is said to have failed", async () => {
        gagal = () => true;
        await jalankan(d({ id: ID, aksi: "cadang" }));
        expect(akhir()).toMatchObject({ id: ID, keadaan: "gagal" });
    });
    const pulih = { id: ID, aksi: "pulihkan", arg: "iris-2026-12-02T2005Z.dump" };
    it("restore: the site stops, a fresh backup, the data, the rights, and the site again", async () => {
        await jalankan(d(pulih));
        expect(perintah).toEqual([
            "pegang iris-2026-12-02T2005Z.dump", // before the backup, which removes the oldest one
            HENTI,
            CADANG,
            'pulihkan dipegang {"nyala":true}', // with the data, in one transaction: open or closed, and everyone signed out
            "peran",
            "lepas dipegang",
            NAIK,
        ]);
        expect(akhir()).toMatchObject({ keadaan: "ok", cadangan: "iris-2026-12-29T0100Z.dump" });
    });
    /** What must hold however a restore ends. */
    const kembali = () => expect(perintah.slice(-2)).toEqual(["lepas dipegang", NAIK]);
    it("no fresh backup, no restore", async () => {
        gagal = (p) => p.includes("iris-backup");
        terbaru = ["iris-2026-12-28T1900Z.dump"];
        await jalankan(d(pulih));
        expect(perintah.join()).not.toContain("pulihkan");
        expect(akhir()).toMatchObject({ keadaan: "gagal", alasan: "cadangan" });
        kembali();
    });
    it("a backup that only could not be uploaded is one", async () => {
        gagal = (p) => p.includes("iris-backup");
        await jalankan(d(pulih));
        expect(akhir()).toMatchObject({ keadaan: "ok", cadangan: "iris-2026-12-29T0100Z.dump" });
        terbaru = ["iris-2026-12-28T1900Z.dump", "iris-2026-12-29T0100Z.dump"];
        await jalankan(d({ id: ID, aksi: "cadang" }));
        expect(akhir()).toMatchObject({
            keadaan: "gagal",
            alasan: "unggah",
            cadangan: "iris-2026-12-29T0100Z.dump",
        });
    });
    it("a backup from before a change of the tables is refused", async () => {
        skema = { sama: "S", dipegang: "LAMA" };
        await jalankan(d(pulih));
        expect(perintah.join()).not.toContain("pulihkan");
        expect(akhir()).toMatchObject({ keadaan: "gagal", alasan: "struktur" });
        kembali();
    });
    it.each([
        ["pulihkan", "pulihkan"],
        ["peran", "hak"],
    ])("%s fails: the site comes back and it is said", async (apa, alasan) => {
        gagal = (p) => p === apa;
        await jalankan(d(pulih));
        expect(akhir()).toMatchObject({ keadaan: "gagal", alasan });
        kembali();
    });
    it("the site does not stop: nothing is touched", async () => {
        gagal = (p) => p.includes("stop");
        await jalankan(d(pulih));
        expect(perintah.join()).not.toMatch(/pulihkan|backup/);
        expect(akhir()).toMatchObject({ keadaan: "gagal", alasan: "perintah" });
    });
    it("something unforeseen is said too, and the site comes back", async () => {
        const x = d(pulih);
        x.skema = async () => {
            throw new Error("disk full");
        };
        await jalankan(x);
        expect(akhir()).toMatchObject({ keadaan: "gagal", alasan: "galat", pesan: "Error: disk full" });
        kembali();
    });
    it.each([{ pada: 1000 - 301_000 }, { pada: undefined }, { pada: "1000" }, { pada: 1000 + 301_000 }])(
        "a request that waited for long, or does not say since when, is not carried out: %j",
        async (p) => {
            await jalankan(d({ ...pulih, ...p }));
            expect(perintah).toEqual([]);
            expect(akhir()).toMatchObject({ id: ID, keadaan: "gagal", alasan: "basi" });
        },
    );
});

describe("one table", () => {
    const minta = (aksi: string) => d({ id: ID, aksi, arg: "iris-2026-12-02T2005Z.dump", tabel: "nilai" });
    it("compared: nothing is changed, and the numbers are told", async () => {
        await jalankan(minta("tabel-banding"));
        expect(perintah).toEqual(["pegang iris-2026-12-02T2005Z.dump", "tabel dipegang nilai false", "lepas dipegang"]);
        expect(akhir()).toMatchObject({ keadaan: "ok", tabel: "nilai", hasil: { hilang: 2 } });
    });
    it("put back: a fresh backup first, the site keeps running", async () => {
        await jalankan(minta("tabel-pulihkan"));
        expect(perintah).toEqual([
            "pegang iris-2026-12-02T2005Z.dump",
            CADANG,
            "tabel dipegang nilai true",
            "lepas dipegang",
        ]);
        expect(akhir()).toMatchObject({ keadaan: "ok", cadangan: "iris-2026-12-29T0100Z.dump" });
    });
    it("no fresh backup, nothing put back", async () => {
        gagal = (p) => p.includes("iris-backup");
        terbaru = ["iris-2026-12-28T1900Z.dump"];
        await jalankan(minta("tabel-pulihkan"));
        expect(perintah.join()).not.toContain("tabel dipegang");
        expect(akhir()).toMatchObject({ keadaan: "gagal", alasan: "cadangan" });
    });
    it("a refusal says why", async () => {
        gagal = (p) => p === "tabel";
        await jalankan(minta("tabel-banding"));
        expect(akhir()).toMatchObject({ keadaan: "gagal", alasan: "terlarang" });
        expect(perintah.at(-1)).toBe("lepas dipegang");
    });
    it("the comparison writes nothing, and neither takes a row away", () => {
        const t = { nama: "nilai", kolom: ["id", "isi"], kunci: ["id"] };
        expect(sqlTabel(t, false)).not.toMatch(/\b(update|insert|delete)\b/);
        expect(sqlTabel(t, true)).toMatch(
            /update public\.nilai l set isi = b\.isi [^]*insert into public\.nilai \(id, isi\)/,
        );
        expect(sqlTabel(t, true)).not.toContain("delete");
        expect(sqlTabel({ ...t, kolom: ["id"] }, true)).not.toContain("update");
    });
});

describe("the job's own files", () => {
    it("a link laid in the way by the web process is not followed", async () => {
        const dir = mkdtempSync(join(tmpdir(), "iris-job-"));
        try {
            writeFileSync(join(dir, "milik-lain"), "utuh");
            symlinkSync(join(dir, "milik-lain"), join(dir, "status.json.tmp"));
            await nyata({ ZSH_DIR: dir, DATABASE_URL: "postgresql://a:b@127.0.0.1/c" }).status({
                id: ID,
            });
            expect(readFileSync(join(dir, "milik-lain"), "utf8")).toBe("utuh");
            expect(JSON.parse(readFileSync(join(dir, "status.json"), "utf8"))).toEqual({ id: ID });
        } finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});

describe("the audit survives a restore", () => {
    const toc = [
        "; Archive created",
        "215; 1259 1 TABLE public asisten iris",
        "216; 1259 2 TABLE public audit_zsh iris",
        "217; 1259 3 SEQUENCE public audit_zsh_id_seq iris",
        "3333; 0 2 TABLE DATA public audit_zsh iris",
        "3334; 0 0 SEQUENCE SET public audit_zsh_id_seq iris",
        "3400; 2606 9 CONSTRAINT public audit_zsh audit_zsh_pkey iris",
        "3401; 1259 9 INDEX public audit_zsh_pada_idx iris",
        "3402; 2606 9 FK CONSTRAINT public audit_zsh audit_zsh_urung_dari_audit_zsh_id_fk iris",
        "220; 1259 5 TABLE public zsh_masuk iris",
        "3500; 1259 9 INDEX public zsh_masuk_satu iris",
        "222; 1259 7 TABLE public sesi_putus iris",
        "3335; 0 7 TABLE DATA public sesi_putus iris",
        "3403; 2606 9 CONSTRAINT public sesi_putus sesi_putus_pkey iris",
        "221; 1259 6 TABLE public audit iris",
    ].join("\n");
    it("its tables are left out, and who was signed out, with everything that hangs on them", () =>
        expect(saringDaftar(toc).split("\n")).toEqual([
            "; Archive created",
            "215; 1259 1 TABLE public asisten iris",
            "221; 1259 6 TABLE public audit iris",
        ]));
    it("two dumps of the same tables have the same shape, whatever their random keys", () => {
        const a = "\\restrict abc\n-- Dumped 1\nCREATE TABLE x ();\n\n\\unrestrict abc\n";
        expect(sidikSkema(a)).toBe(sidikSkema(a.replaceAll("abc", "def").replace("Dumped 1", "Dumped 2")));
        expect(sidikSkema(a)).not.toBe(sidikSkema(a.replace("x ()", "x (a int)")));
    });
});
