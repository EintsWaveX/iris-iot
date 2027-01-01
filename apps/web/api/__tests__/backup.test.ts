/** The nightly backup (deploy/backup.sh) with stand-ins for pg_dump, pg_restore, age and curl. */
import { spawnSync } from "node:child_process";
import {
    chmodSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    readFileSync,
    rmSync,
    utimesSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

let k: string;
const tulis = (nama: string, isi: string) => {
    writeFileSync(join(k, "bin", nama), `#!/bin/bash\n${isi}\n`);
    chmodSync(join(k, "bin", nama), 0o755);
};
beforeEach(() => {
    k = mkdtempSync(join(tmpdir(), "iris-backup-"));
    mkdirSync(join(k, "bin"));
    mkdirSync(join(k, "simpan"));
    tulis(
        "pg_dump",
        `echo "$*" > "${k}/dump.arg"; env | grep ^PG | sort > "${k}/dump.env"
for a in "$@"; do case $a in --file=*) head -c 60000 /dev/zero > "\${a#--file=}";; esac; done`,
    );
    tulis("pg_restore", "for i in {1..60}; do echo 'TABLE DATA x'; done");
    tulis("age", 'while [ $# -gt 0 ]; do case $1 in -o) cp "$3" "$2"; exit;; esac; shift; done');
    tulis("curl", `echo "$*" > "${k}/curl.arg"; cat > "${k}/curl.in"; exit \${GAGAL_UNGGAH:-0}`);
});
afterEach(() => rmSync(k, { recursive: true, force: true }));

const jalan = (env: Record<string, string> = {}) =>
    spawnSync("bash", [join(__dirname, "../../deploy/backup.sh")], {
        encoding: "utf8",
        env: {
            PATH: `${k}/bin:${process.env.PATH}`,
            IRIS_BACKUP_DB: "postgresql://iris:pw%2Fuji@127.0.0.1:5433/iris",
            IRIS_BACKUP_DIR: join(k, "simpan"),
            IRIS_BACKUP_KEEP: "2",
            R2_ACCOUNT_ID: "akun",
            R2_BUCKET: "ember",
            R2_KEY_ID: "kunci-id",
            R2_SECRET: "kunci-rahasia",
            ...env,
        },
    });
const baca = (nama: string) => readFileSync(join(k, nama), "utf8");

describe("the nightly backup", () => {
    it("shows no password or key to the other users of the PC", () => {
        expect(jalan().status).toBe(0);
        expect(baca("dump.arg")).not.toContain("uji");
        expect(baca("dump.env").trim().split("\n")).toEqual([
            "PGDATABASE=iris",
            "PGHOST=127.0.0.1",
            "PGPASSWORD=pw/uji",
            "PGPORT=5433",
            "PGUSER=iris",
        ]);
        expect(baca("curl.arg")).not.toMatch(/kunci/);
        expect(baca("curl.in")).toContain("kunci-id:kunci-rahasia");
    });
    it("still takes the plain name of a database", () => {
        expect(jalan({ IRIS_BACKUP_DB: "iris" }).status).toBe(0);
        expect(baca("dump.env")).toContain("PGDATABASE=iris\n");
    });
    it("an address it cannot read is not shown either", () => {
        const r = jalan({ IRIS_BACKUP_DB: "postgresql://iris:pw-uji@" });
        expect(r.status).not.toBe(0);
        expect(r.stderr + r.stdout).not.toContain("pw-uji");
    });
    it("without the internet the dump stays, the old ones go and nothing piles up, and it says that it failed", () => {
        for (const [i, n] of ["01", "02", "03"].entries()) {
            const f = join(k, "simpan", `iris-2026-01-${n}T1900Z.dump`);
            writeFileSync(f, "x");
            utimesSync(f, 1000 + i, 1000 + i);
        }
        expect(jalan({ GAGAL_UNGGAH: "6" }).status).not.toBe(0);
        const ada = readdirSync(join(k, "simpan")).sort();
        expect(ada).toHaveLength(2);
        expect(ada[0]).toBe("iris-2026-01-03T1900Z.dump");
        expect(ada[1]).toMatch(/^iris-20\d\d-.*Z\.dump$/);
    });
});
