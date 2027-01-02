/**
 * Sets ZSH up on the PC Server, and again whenever the password, the phone or Cloudflare's application changes
 * (deploy/DEPLOY.md, section 12). Only what it is given and what it makes itself goes into the settings file; the
 * password is kept as a hash, and the one-time-code secret is shown once, as a QR for the authenticator app.
 *
 *   sudo /opt/node24/bin/node --import tsx scripts/zsh-siapkan.ts <team>.cloudflareaccess.com <AUD tag> <email>
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmodSync, chownSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import qrcode from "qrcode-generator";
import { setAksesDari } from "../api/_lib/zsh/access.js";
import { alamatOtp, base32, cocokKode } from "../api/_lib/zsh/totp.js";
import { hashPassword } from "../src/lib/auth.js";

const PANJANG = 12;

export interface Alat {
    baca(): string;
    tulis(isi: string): void;
    /** Runs as the database's superuser. */
    psql(sql: string): void;
    /** A question whose answer is not shown. */
    rahasia(tanya: string): Promise<string>;
    tanya(tanya: string): Promise<string>;
    tampil(alamat: string): void;
    kata(teks: string): void;
}

/** The settings with these values: in place where the name is there already, at the end where it is not. */
export function isiEnv(lama: string, nilai: Record<string, string>): string {
    const baris = lama.replace(/\n$/, "").split("\n");
    for (const [nama, v] of Object.entries(nilai)) {
        if (/['\n\r]/.test(v)) throw new Error(`${nama}: a value cannot hold a quote or a line break`);
        // Quoted, because a hash is full of dollar signs and a shell may read this file too.
        const baru = `${nama}='${v}'`;
        const i = baris.findIndex((b) => b.startsWith(`${nama}=`));
        if (i < 0) baris.push(baru);
        else baris[i] = baru;
    }
    return `${baris.join("\n")}\n`;
}

export async function siapkan(d: Alat, [tim, aud, email]: string[]): Promise<void> {
    const akses = { ZSH_AKSES_TIM: tim, ZSH_AKSES_AUD: aud, ZSH_EMAIL: email };
    if (!setAksesDari(akses) || !/^[0-9a-f]{64}$/.test(aud) || !/^[^@\s]+@[^@\s]+$/.test(email))
        throw new Error("give <team>.cloudflareaccess.com, the application's AUD tag (64 characters) and your email");
    const lama = d.baca();
    const alamat = /^DATABASE_URL=(['"]?)(.+)\1$/m.exec(lama)?.[2];
    if (!alamat) throw new Error("the settings file has no DATABASE_URL");

    const sandi = await d.rahasia(`New ZSH password (at least ${PANJANG} characters): `);
    if (sandi.length < PANJANG) throw new Error("too short, nothing was changed");
    if ((await d.rahasia("Again: ")) !== sandi) throw new Error("not the same, nothing was changed");

    const totp = randomBytes(20);
    d.kata("Scan this with your authenticator app. It is shown once:");
    d.tampil(alamatOtp(totp, "irisiotlab.com"));
    for (let i = 0; ; i++) {
        if (cocokKode(totp, (await d.tanya("The code it shows now: ")).trim(), Date.now(), 0)) break;
        if (i === 2) throw new Error("not the right code, nothing was changed; check the PC's clock");
        d.kata("Not the right code. Try the next one.");
    }

    const login = (peran: string) => {
        const u = new URL(alamat);
        u.username = peran;
        u.password = randomBytes(24).toString("hex");
        return u;
    };
    const [bacaDb, tulisDb] = [login("iris_zsh_baca"), login("iris_zsh_tulis")];
    d.psql(
        [
            `\\connect ${bacaDb.pathname.slice(1)}`,
            "set log_statement = 'none'; set log_min_duration_statement = -1; set log_min_error_statement = 'panic';",
            readFileSync(new URL("../deploy/zsh-peran.sql", import.meta.url), "utf8"),
            // Whoever is in with the old password and phone is out.
            "update public.zsh_masuk set selesai = now() where selesai is null;",
            ...[bacaDb, tulisDb].map((u) => `alter role ${u.username} password '${u.password}';`),
        ].join("\n"),
    );
    d.tulis(
        isiEnv(lama, {
            ...akses,
            ZSH_SANDI_HASH: hashPassword(sandi),
            ZSH_TOTP_RAHASIA: base32(totp),
            ZSH_DB_BACA: bacaDb.href,
            ZSH_DB_TULIS: tulisDb.href,
        }),
    );
    d.kata("Done. ZSH is on after: sudo systemctl restart iris-web");
}

function nyata(): Alat {
    const berkas = process.env.ZSH_ENV_BERKAS || "/etc/iris-web/env";
    const tanya = async (teks: string) => {
        // Not as a terminal: readline would then write back what is typed by itself, whatever stty says.
        const rl = createInterface({ input: process.stdin, terminal: false });
        try {
            process.stdout.write(teks);
            return await rl.question("");
        } finally {
            rl.close();
        }
    };
    const gema = (mau: "echo" | "-echo") => spawnSync("stty", [mau], { stdio: "inherit" });
    return {
        baca: () => readFileSync(berkas, "utf8"),
        tulis: (isi) => {
            // Beside it and then in its place, with the same owner and mode: never half a file, never readable in between.
            const s = statSync(berkas);
            const baru = `${berkas}.baru`;
            rmSync(baru, { force: true });
            writeFileSync(baru, isi, { mode: 0o600, flag: "wx" });
            chownSync(baru, s.uid, s.gid);
            chmodSync(baru, s.mode & 0o777);
            renameSync(baru, berkas);
        },
        psql: (sql) => {
            const [cmd, ...a] = (process.env.ZSH_PSQL || "sudo -u postgres psql").split(" ");
            const r = spawnSync(cmd, [...a, "-X", "-q", "-v", "ON_ERROR_STOP=1", "-d", "postgres"], {
                input: sql,
                encoding: "utf8",
                cwd: "/",
            });
            // Its first line only: a longer message can repeat the statement.
            if (r.status !== 0) throw new Error(`the database refused: ${r.stderr.split("\n")[0]}`);
        },
        rahasia: async (teks) => {
            gema("-echo");
            try {
                return await tanya(teks);
            } finally {
                gema("echo");
                console.log();
            }
        },
        tanya,
        tampil: (alamat) => {
            const q = qrcode(0, "M");
            q.addData(alamat);
            q.make();
            // White on black whatever the terminal's colours are: the library draws the light squares.
            for (const b of q.createASCII(1, 2).split("\n")) console.log(`\x1b[97;40m${b}\x1b[0m`);
        },
        kata: (t) => console.log(t),
    };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1])
    await siapkan(nyata(), process.argv.slice(2)).catch((e: Error) => {
        console.error(`zsh-siapkan: ${e.message}`);
        process.exit(1);
    });
